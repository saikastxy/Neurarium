const { contextBridge, ipcRenderer } = require('electron')

if (process.isMainFrame) {
  const prefix = '--neurarium-mcp='
  contextBridge.exposeInMainWorld('neurarium', {
    library: { postMessage: message => ipcRenderer.invoke('neurarium:library', message) },
    saveImage: { postMessage: image => ipcRenderer.invoke('neurarium:save-image', image) },
    retryRendering: process.argv.includes('--neurarium-software') ? null :
      () => ipcRenderer.invoke('neurarium:retry-rendering'),
    mcpPath: process.argv.findLast(arg => arg.startsWith(prefix)).slice(prefix.length),
  })
}
