import { packager } from '@electron/packager'
import { build } from 'esbuild'
import { ZipFile } from 'yazl'
import { execFileSync } from 'node:child_process'
import { createWriteStream, existsSync } from 'node:fs'
import { copyFile, mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { pipeline } from 'node:stream/promises'

const electronVersion = '45.8.2'
const checksums = {
  'electron-v45.8.2-win32-x64.zip': '995589212d0daceb6e37e828dcc565765c343aba9bf2b7acbc4f912c8b1be3b3',
}
const { version } = JSON.parse(await readFile('package.json', 'utf8'))
const name = 'Neurarium-Windows-x64'
const target = resolve('dist', name)

// Both icon containers support the original PNGs, no macOS tools or resampling needed.
async function createIcon(path) {
  const icns = await readFile('assets/AppIcon.icns')
  const images = new Map()
  for (let i = 8; i < icns.length;) {
    const size = icns.readUInt32BE(i + 4)
    if (size < 8 || i + size > icns.length) throw Error('无效的 ICNS 图标')
    const png = icns.subarray(i + 8, i + size)
    if (png.toString('ascii', 1, 4) === 'PNG') images.set(png.readUInt32BE(16), png)
    i += size
  }
  const sizes = [16, 32, 64, 128, 256]
  const header = Buffer.alloc(6 + sizes.length * 16)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(sizes.length, 4)
  let offset = header.length
  const frames = sizes.map((width, i) => {
    const png = images.get(width)
    if (!png || png.readUInt32BE(20) !== width) throw Error('缺少图标尺寸 ' + width)
    const start = 6 + i * 16
    header[start] = header[start + 1] = width % 256
    header.writeUInt16LE(1, start + 4)
    header.writeUInt16LE(32, start + 6)
    header.writeUInt32LE(png.length, start + 8)
    header.writeUInt32LE(offset, start + 12)
    offset += png.length
    return png
  })
  await writeFile(path, Buffer.concat([header, ...frames]))
}

async function stageApplication(dir) {
  await mkdir(join(dir, 'web/licenses'), { recursive: true })
  const manifest = { name: 'neurarium', productName: 'Neurarium', version, main: 'main.cjs' }
  const assets = ['index.html', 'style.css', 'app.js', 'atlas.js',
    'licenses/Three.txt', 'licenses/LICENSE-FreeSurfer.txt', 'licenses/LICENSE-MNI.txt', 'licenses/SOURCES.md']
  await Promise.all([
    writeFile(join(dir, 'package.json'), JSON.stringify(manifest)),
    build({ entryPoints: ['native/windows/main.mjs'], outfile: join(dir, 'main.cjs'),
      bundle: true, platform: 'node', target: 'node24', format: 'cjs', external: ['electron'], legalComments: 'eof' }),
    copyFile('native/windows/preload.cjs', join(dir, 'preload.cjs')),
    copyFile('node_modules/pngjs/LICENSE', join(dir, 'web/licenses/pngjs.txt')),
    ...assets.map(asset => copyFile(join('web', asset), join(dir, 'web', asset))),
  ])
  execFileSync(process.execPath, ['scripts/build-mcp.mjs', join(dir, 'mcp')], { stdio: 'inherit' })
  await copyFile('docs/MCP.md', join(dir, 'mcp/MCP.md'))
}

async function archive(dir, path) {
  const zip = new ZipFile()
  zip.on('error', err => zip.outputStream.destroy(err))
  const files = await readdir(dir, { recursive: true, withFileTypes: true })
  for (const entry of files) {
    if (entry.isDirectory()) continue
    if (!entry.isFile()) throw Error('不支持打包链接 ' + entry.name)
    const file = join(entry.parentPath, entry.name)
    zip.addFile(file, name + '/' + file.slice(dir.length + 1).replaceAll('\\', '/'))
  }
  zip.end()
  await pipeline(zip.outputStream, createWriteStream(path, { flags: 'wx' }))
}

await mkdir('dist', { recursive: true })
const stage = await mkdtemp(resolve('dist/.windows-'))
try {
  const dir = join(stage, 'app')
  const icon = join(stage, 'Neurarium.ico')
  await Promise.all([stageApplication(dir), createIcon(icon)])
  const [built] = await packager({
    dir, out: join(stage, 'package'), tmpdir: stage, name: 'Neurarium',
    platform: 'win32', arch: 'x64', appVersion: version, icon, electronVersion,
    win32metadata: { CompanyName: 'Neurarium', FileDescription: 'Neurarium · 人脑功能图谱' },
    // Keep the MCP entry point accessible to a separate Node process.
    asar: false, prune: false, download: { checksums, cacheRoot: resolve('node_modules/.cache/electron') },
  })
  const guide = await readFile('docs/Windows.txt', 'utf8')
  await writeFile(join(built, '使用说明.txt'), '\ufeff' + guide.replace(/\r?\n/g, '\r\n'))
  await archive(built, join(stage, name + '.zip'))

  const previous = join(stage, 'previous')
  if (existsSync(target)) {
    const manifest = JSON.parse(await readFile(join(target, 'resources/app/package.json'), 'utf8'))
    if (manifest.name !== 'neurarium' || manifest.main !== 'main.cjs') throw Error('目标目录已被占用 ' + target)
    await rename(target, previous)
  }
  try {
    await rename(built, target)
    await rename(join(stage, name + '.zip'), target + '.zip')
  } catch (error) {
    if (existsSync(target)) await rename(target, built)
    if (existsSync(previous)) await rename(previous, target)
    throw error
  }
  console.log(target + '.zip')
} finally {
  await rm(stage, { recursive: true, force: true })
}
