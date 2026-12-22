const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('seamAndScale', {
  platform: process.platform,
  loadPreferences: () => ipcRenderer.invoke('preferences:load'),
  savePreferences: (value) => ipcRenderer.invoke('preferences:save', value),
  printPdf: (bytes) => ipcRenderer.invoke('pattern:print', bytes),
  clearRecovery: () => ipcRenderer.invoke('project:clear-recovery'),
  savePdf: (bytes, sheetKey) =>
    ipcRenderer.invoke('pattern:save', bytes, sheetKey),
  savePieceSvg: (svg, filename) =>
    ipcRenderer.invoke('pattern:save-svg', svg, filename),
  chooseProjectsFolder: () => ipcRenderer.invoke('library:choose-folder'),
  renameLibraryProject: (key, created, name, id) =>
    ipcRenderer.invoke('library:rename', key, created, name, id),
  trashLibraryProject: (key, created) =>
    ipcRenderer.invoke('library:trash', key, created),
  listProjects: () => ipcRenderer.invoke('library:list'),
  showProjectsFolder: () => ipcRenderer.invoke('library:folder'),
  openLibraryProject: (key) => ipcRenderer.invoke('library:open', key),
  resumeLibraryProject: (key, created) =>
    ipcRenderer.invoke('library:resume', key, created),
  createLibraryProject: (name, bytes) =>
    ipcRenderer.invoke('library:create', name, bytes),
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
          'close-project',
          'projects',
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
