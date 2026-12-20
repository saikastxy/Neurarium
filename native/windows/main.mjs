import { app, BrowserWindow, dialog, ipcMain, Menu, nativeTheme, screen, shell } from 'electron'
import { randomUUID } from 'node:crypto'
import { rename, unlink, writeFile } from 'node:fs/promises'
import { dirname, extname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { readStore, commitStore } from '../../mcp/store.mjs'
import { validateStore } from '../../src/library.js'
import { prepareImage } from './image.mjs'

const root = app.getAppPath()
const web = join(root, 'web')
const localURL = name => pathToFileURL(join(web, name)).href
const home = localURL('index.html')
const assets = new Set([home, ...['style.css', 'atlas.js', 'app.js'].map(localURL)])
const software = app.commandLine.getSwitchValue('use-angle') === 'swiftshader'

function protectWindow(contents) {
  const { session } = contents
  session.setPermissionCheckHandler(() => false)
  session.setPermissionRequestHandler((_sender, _permission, reply) => reply(false))
  session.on('will-download', event => event.preventDefault())
  session.webRequest.onBeforeRequest((details, reply) => {
    reply({ cancel: !assets.has(details.url) && !details.url.startsWith('data:image/') })
  })
  contents.on('will-navigate', event => event.preventDefault())
  contents.setWindowOpenHandler(({ url }) => {
    // Article links are opened outside the privileged local page.
    if (contents.getURL() === home && URL.canParse(url)) {
      const link = new URL(url)
      if (['http:', 'https:'].includes(link.protocol) && !link.username && !link.password) {
        shell.openExternal(link.href).catch(() => dialog.showErrorBox('Neurarium', '无法打开文献链接。'))
      }
    }
    return { action: 'deny' }
  })
}

async function saveImage(window, payload) {
  const { filename, bytes, name, extensions } = prepareImage(payload)
  const { canceled, filePath } = await dialog.showSaveDialog(window, {
    title: '保存图像', defaultPath: join(app.getPath('pictures'), filename),
    filters: [{ name, extensions }],
  })
  if (canceled || !filePath) return 'cancelled'
  if (!extensions.includes(extname(filePath).slice(1).toLowerCase())) return 'error'
  // Never leave a partially written image in place of a previous export.
  const temp = join(dirname(filePath), '.neurarium-' + randomUUID() + '.tmp')
  try {
    await writeFile(temp, bytes, { flag: 'wx', flush: true })
    await rename(temp, filePath)
  } catch (error) {
    if (error.code !== 'EEXIST') await unlink(temp).catch(() => {})
    throw error
  }
  return 'saved'
}

function registerBridge(window) {
  const contents = window.webContents
  function checkSender(event) {
    if (event.sender !== contents || event.senderFrame !== contents.mainFrame ||
        event.senderFrame?.url !== home) throw Error('仅应用内首页可以使用本机接口。')
  }
  ipcMain.handle('neurarium:library', (event, message) => {
    checkSender(event)
    if (message?.action === 'read') return readStore()
    if (message?.action === 'commit') return commitStore(validateStore(message.data))
    throw Error('无法识别资料库操作。')
  })
  if (!software) ipcMain.handle('neurarium:retry-rendering', event => {
    checkSender(event)
    // Explicit one-session fallback for machines unable to create a WebGL 2 context.
    app.relaunch({ args: [...process.argv.slice(1), '--use-angle=swiftshader'] })
    app.quit()
  })
  let saving = false
  ipcMain.handle('neurarium:save-image', async (event, payload) => {
    checkSender(event)
    if (saving) return 'cancelled'
    saving = true
    try {
      return await saveImage(window, payload)
    } catch (error) {
      console.error('保存图像失败', error)
      return 'error'
    } finally {
      saving = false
    }
  })
}

async function launch() {
  Menu.setApplicationMenu(null)
  nativeTheme.themeSource = 'dark'
  const { width, height } = screen.getPrimaryDisplay().workAreaSize
  const window = new BrowserWindow({
    title: 'Neurarium · 人脑功能图谱', backgroundColor: '#141618', show: false,
    width: Math.min(1480, width), height: Math.min(960, height),
    minWidth: Math.min(1024, width), minHeight: Math.min(680, height),
    webPreferences: {
      sandbox: true, contextIsolation: true, nodeIntegration: false,
      preload: join(root, 'preload.cjs'),
      additionalArguments: ['--neurarium-mcp=' + join(root, 'mcp', 'server.cjs'),
        ...(software ? ['--neurarium-software'] : [])],
    },
  })
  protectWindow(window.webContents)
  registerBridge(window)
  window.webContents.on('before-input-event', (event, input) => {
    if (input.key === 'F11' && input.type === 'keyDown' && !input.isAutoRepeat) {
      event.preventDefault()
      window.setFullScreen(!window.isFullScreen())
    }
  })
  // A missing preload must not silently switch desktop users to browser storage.
  let preloadFailed = false
  window.webContents.on('preload-error', () => { preloadFailed = true })
  await window.loadURL(home)
  if (preloadFailed) throw Error('无法载入本机资料库接口。')
  window.show()
}

if (process.platform === 'win32') app.setAppUserModelId('local.neurarium.desktop')
app.on('window-all-closed', () => app.quit())
app.whenReady().then(launch).catch(error => {
  dialog.showErrorBox('Neurarium', '应用载入失败，请将压缩包完整解压后重试。\n' + error.message)
  app.quit()
})
