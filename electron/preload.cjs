const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('stitchscale', {
  platform: process.platform,
  openPdf: () => ipcRenderer.invoke('pattern:open'),
  savePdf: (bytes) => ipcRenderer.invoke('pattern:save', bytes),
  onCommand: (callback) => {
    const listener = (_event, command) => {
      if (command === 'open' || command === 'export') callback(command)
    }
    ipcRenderer.on('pattern:command', listener)
    return () => ipcRenderer.removeListener('pattern:command', listener)
  },
})
