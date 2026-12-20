// Run the packaged executable on Windows. For cross-builds the same app folder
// can also run inside a matching host Electron via NEURARIUM_TEST_ELECTRON.
import { _electron as electron } from 'playwright'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'

const bundle = resolve('dist/Neurarium-Windows-x64')
const root = join(bundle, 'resources/app')
const host = process.env.NEURARIUM_TEST_ELECTRON
const dir = await mkdtemp(join(tmpdir(), 'neurarium-win-'))
const env = { ...process.env, NEUROSCOPE_DATA_DIR: join(dir, '测试 资料库') }
const client = new Client({ name: 'windows-probe', version: '1.0' })
const errors = []
let app
try {
  app = await electron.launch({
    executablePath: host || join(bundle, 'Neurarium.exe'),
    args: ['--user-data-dir=' + join(dir, 'profile'), ...(host ? [root] : [])],
    env, timeout: 30000,
  })
  const page = await app.firstWindow()
  page.setDefaultTimeout(15000)
  page.on('pageerror', error => errors.push(error.message))
  const loc = selector => page.locator(selector)
  const action = name => loc('button[data-act="' + name + '"]').first().click()
  async function waitForClose() {
    await loc('#dialog-body > *').first().waitFor({ state: 'detached' })
  }
  async function close() {
    await action('close')
    await waitForClose()
  }
  const read = () => page.evaluate(() => window.neurarium.library.postMessage({ action: 'read' }))
  await loc('.route-name').waitFor()
  assert.equal(await loc('.chain .node').count(), 5)
  assert.equal(await page.evaluate(() => typeof window.require), 'undefined')
  assert.equal((await read()).revision, 0)
  await action('library')
  await action('mcpInfo')
  const config = JSON.parse(await loc('.config-text').textContent()).mcpServers.neurarium
  assert.deepEqual(config.args, [join(root, 'mcp/server.cjs')])
  await close()
  await action('library')
  await action('newLibrary')
  await loc('[data-field="name"]').fill('图谱测试')
  await loc('[data-cmd="save"]').click()
  await loc('#library-filter').waitFor()
  await close()
  const saved = JSON.parse(await readFile(join(env.NEUROSCOPE_DATA_DIR, 'library.json'), 'utf8'))
  assert.equal(saved.libraries[0].name, '图谱测试')
  assert.deepEqual(await read(), saved)

  // Verify the actual bundled server and its live handoff to the desktop.
  await client.connect(new StdioClientTransport({ command: process.execPath, args: config.args, env }))
  async function call(name, args) {
    const result = await client.callTool({ name, arguments: args })
    assert(!result.isError, JSON.stringify(result.content))
    return result.structuredContent
  }
  const scene = await call('create_scene', {
    libraryId: saved.libraries[0].id, name: '跨进程同步', nodes: ['V1', 'PMv'], expectedRevision: saved.revision,
  })
  await call('show_scene', { sceneId: scene.sceneId, expectedRevision: scene.revision })
  await loc('.route-name').filter({ hasText: '跨进程同步' }).waitFor()
  await assert.rejects(page.evaluate(data => window.neurarium.library.postMessage({ action: 'commit', data }), saved), /CONFLICT/)
  assert.equal((await read()).scenes.length, 1)
  await page.reload()
  await loc('.route-name').waitFor()
  assert.equal((await read()).revision, 3)

  // Stub only the OS dialogs and browser launcher. Exercise real rendering,
  // IPC, on-disk encoding, cancellation and the extension check.
  await app.evaluate(({ shell }) => {
    globalThis.links = []
    shell.openExternal = async link => { globalThis.links.push(link) }
  })
  await action('help')
  assert.match(await loc('.modal-body').textContent(), /Ctrl\+S/)
  await loc('a[href^="https://www.templateflow.org"]').first().click()
  await page.evaluate(() => window.open('file:///blocked.html', '_blank'))
  assert.deepEqual(await app.evaluate(() => globalThis.links), ['https://www.templateflow.org/templates/fsaverage/'])
  assert.equal(app.windows().length, 1)
  await close()
  const setDestination = filePath => app.evaluate(({ dialog }, path) => {
    dialog.showSaveDialog = async () => ({ canceled: !path, filePath: path })
  }, filePath)
  await page.keyboard.press('Control+s')
  await loc('#format').waitFor()
  assert.deepEqual(await loc('#format option').allTextContents(), ['PNG', 'JPEG', 'TIFF'])
  await loc('#resolution').selectOption('1600')
  await setDestination(null)
  await action('save')
  await loc('button[data-act="save"]:enabled').waitFor()
  assert.equal(await loc('dialog').isVisible(), true)
  await setDestination(join(dir, 'wrong.exe'))
  await action('save')
  await loc('button[data-act="save"]:enabled').filter({ hasText: '保存失败' }).waitFor()
  await assert.rejects(readFile(join(dir, 'wrong.exe')), { code: 'ENOENT' })
  for (const [format, signature] of [['png', '89504e47'], ['jpg', 'ffd8ff'], ['tiff', '49492a00']]) {
    if (format !== 'png') await page.keyboard.press('Control+s')
    const path = join(dir, '导出 测试.' + format)
    await setDestination(path)
    await loc('#resolution').selectOption('1600')
    await loc('#format').selectOption(format)
    if (format !== 'jpg') await loc('#bg').selectOption('transparent')
    await action('save')
    await waitForClose()
    const image = await readFile(path)
    assert.equal(image.toString('hex', 0, signature.length / 2), signature)
    assert(image.length > 10000)
  }
  assert.deepEqual(errors, [])
  console.log('Desktop launch, library, MCP, article links and PNG/JPEG/TIFF export passed on ' + process.platform)
} finally {
  await client.close()
  await app?.close()
  await rm(dir, { recursive: true, force: true, maxRetries: 5 })
}
