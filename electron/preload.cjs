const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('stitchscale', {
  platform: process.platform,
  loadPreferences: () => ipcRenderer.invoke('preferences:load'),
  savePreferences: (value) => ipcRenderer.invoke('preferences:save', value),
  printPdf: (bytes) => ipcRenderer.invoke('pattern:print', bytes),
  openPdf: () => ipcRenderer.invoke('pattern:open'),
  savePdf: (bytes, sheetKey) =>
    ipcRenderer.invoke('pattern:save', bytes, sheetKey),
  openProject: () => ipcRenderer.invoke('project:open'),
  saveProject: (bytes, id) => ipcRenderer.invoke('project:save', bytes, id),
  documentStatus: (status) => ipcRenderer.invoke('project:status', status),
  finishClose: () => ipcRenderer.invoke('project:finish-close'),
  recoverProject: () => ipcRenderer.invoke('project:recover'),
  autosaveProject: (bytes) => ipcRenderer.invoke('project:autosave', bytes),
  onCommand: (callback) => {
    const listener = (_event, command) => {
      if (
        [
          'open',
          'export',
          'print',
          'open-project',
          'save-project',
          'save-project-as',
          'save-project-and-close',
          'undo',
          'redo',
          'preferences',
          'pieces',
        ].includes(command)
      )
        callback(command)
    }
    ipcRenderer.on('pattern:command', listener)
    return () => ipcRenderer.removeListener('pattern:command', listener)
  },
})
