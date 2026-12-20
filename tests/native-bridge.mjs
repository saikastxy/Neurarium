// Run separately with `node --test tests/native-bridge.mjs` on macOS with WebKit.
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { makeScene } from '../src/library.js'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

const root = fileURLToPath(new URL('../', import.meta.url))
const run = promisify(execFile)
const plist = `<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
  <key>CFBundleIdentifier</key><string>local.neuroscope.bridgeprobe</string>
  <key>CFBundleExecutable</key><string>BridgeProbe</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>LSBackgroundOnly</key><true/>
</dict></plist>`

const fixture = `<!doctype html><meta charset="utf-8">
<script>
(async () => {
  const {library, result} = window.webkit.messageHandlers
  const initial = await library.postMessage({ action: 'read' })
  if (initial.revision) return result.postMessage({ initial })
  const data = {...initial, libraries: [{id: 'lib-probe', name: '测试 · 感知', description: ''}]}
  const written = await library.postMessage({ action: 'commit', data })
  let conflict = ''
  try {
    await library.postMessage({ action: 'commit', data })
  } catch (error) {
    conflict = error.message
  }
  result.postMessage({ initial, written, conflict })
})().catch(error => window.webkit.messageHandlers.result.postMessage({ error: String(error) }))
</script>`

test('isolated background WKWebView reads, commits, rejects stale revisions and reopens the saved library', async t => {
  const temp = await mkdtemp(join(tmpdir(), 'neuroscope-webkit-'))
  t.after(() => rm(temp, { recursive: true, force: true }))
  const dir = join(temp, '测试 资料库')
  const app = join(temp, 'BridgeProbe.app')
  const contents = join(app, 'Contents')
  const web = join(contents, 'Resources', 'web')
  const mac = join(contents, 'MacOS')
  const bin = join(mac, 'BridgeProbe')
  await Promise.all([web, mac].map(path => mkdir(path, { recursive: true })))
  await Promise.all([
    writeFile(join(contents, 'Info.plist'), plist),
    writeFile(join(web, 'index.html'), fixture),
    run('xcrun', ['clang', '-fobjc-arc', '-O2', '-Wall', '-Wextra', '-mmacosx-version-min=13.0',
      '-framework', 'AppKit', '-framework', 'WebKit', '-framework', 'UniformTypeIdentifiers',
      '-framework', 'ImageIO', 'tests/native-bridge.m', 'native/LibraryStore.m', '-o', bin], { cwd: root }),
  ])
  await run('codesign', ['--force', '--sign', '-', '--timestamp=none', app])
  const start = async () => {
    const { stdout } = await run(bin, [], { env: { ...process.env, NEUROSCOPE_DATA_DIR: dir }, timeout: 20000 })
    const reply = JSON.parse(stdout)
    assert.ifError(reply.error)
    return reply
  }
  const first = await start()
  assert.deepEqual(first.initial, { version: 1, revision: 0, libraries: [], scenes: [], request: null })
  assert.deepEqual(first.written, {
    ...first.initial, revision: 1, libraries: [{ id: 'lib-probe', name: '测试 · 感知', description: '' }],
  })
  assert.match(first.conflict, /CONFLICT/)
  assert.deepEqual(JSON.parse(await readFile(join(dir, 'library.json'), 'utf8')), first.written)
  assert.deepEqual((await start()).initial, first.written)
  // Exercise the shipping interface without touching the real library.
  const scene=makeScene({libraryId:'lib-probe',name:'资料库联调',nodes:['V1','PMv'],
    layout:{V1:{x:.13,y:.5}},notes:{V1:{text:'测试标注'}}})
  await writeFile(join(dir,'library.json'),JSON.stringify({...first.written,revision:2,
    scenes:[scene],request:{sceneId:scene.id,nonce:'native-test'}}))
  await cp(join(root,'web'),web,{recursive:true})
  const index=await readFile(join(web,'index.html'),'utf8')
  await writeFile(join(web,'index.html'),index.replace('</body>','<script defer src="probe.js"></script></body>'))
  await writeFile(join(web,'probe.js'),`
  let i=0
  const timer=setInterval(()=>{
    const name=document.querySelector('.route-name')?.textContent
    if(name!=='资料库联调' && ++i<40)return
    clearInterval(timer)
    window.webkit.messageHandlers.result.postMessage({name:name||document.querySelector('#loading').textContent,
      nodeCount:document.querySelectorAll('.chain .node').length,
      controls:!!document.querySelector('#label-menu-trigger'),uuid:typeof crypto.randomUUID,
      toast:document.querySelector('#toast').textContent})
  },120)
  `)
  await run('codesign', ['--force','--sign','-','--timestamp=none',app])
  const result=await start()
  assert.equal(result.name,scene.name,JSON.stringify(result))
  assert.equal(result.nodeCount,2)
  assert(result.controls)
  assert.equal(result.uuid,'function')
})
