const {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  session,
  shell,
} = require('electron')
const fs = require('node:fs/promises')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const {
  pdfBytes,
  pieceSvgText,
  readPattern,
  MAX_OUTPUT_BYTES,
} = require('./files.cjs')
const { readProject, atomicWrite } = require('./projects.cjs')
const { loadPreferences, savePreferences } = require('./preferences.cjs')
const { projectLibrary } = require('./project-library.cjs')
const { printPdf } = require('./printing.cjs')
const { randomUUID } = require('node:crypto')

const {
  LEGACY_EXTENSION,
  LEGACY_PROFILE,
  PROJECT_EXTENSION,
  RECOVERY_ARCHIVE,
  migrateProfile,
} = require('./project-migration.cjs')

app.setName('Seam & Scale')
let mainWindow = null
let documentDirty = false
let documentBusy = false
let allowClose = false
let closePrompt = false
let savedForClose = false
const projectPaths = new Map()
let recoveryQueue = Promise.resolve()

function entryUrl() {
  const devUrl = !app.isPackaged && process.env.SEAM_AND_SCALE_DEV_URL
  if (devUrl) {
    const url = new URL(devUrl)
    if (
      url.protocol !== 'http:' ||
      url.hostname !== '127.0.0.1' ||
      url.username ||
      url.password ||
      url.pathname !== '/'
    ) {
      throw new Error(
        'The desktop development server must use http://127.0.0.1:<port>/.',
      )
    }
    return url.href
  }
  return pathToFileURL(path.join(__dirname, '../dist/index.html')).href
}

function requireMainFrame(event) {
  if (
    !mainWindow ||
    event.sender !== mainWindow.webContents ||
    event.senderFrame !== event.sender.mainFrame ||
    event.senderFrame.url !== entryUrl()
  ) {
    throw new Error(
      'File access is only available to the main application window.',
    )
  }
}

function registerFiles() {
  const preferences = path.join(app.getPath('userData'), 'preferences.json')
  const defaultFolder = path.join(app.getPath('userData'), 'Projects')
  async function currentLibrary() {
    const settings = await loadPreferences(preferences).catch(() => null)
    return projectLibrary(settings?.projectsFolder || defaultFolder)
  }
  function rememberProject(filename, key, created, root) {
    const id = randomUUID()
    projectPaths.set(id, { filename, key, created, root })
    return {
      id,
      name:
        key ??
        (path.extname(filename).toLowerCase() === '.' + LEGACY_EXTENSION
          ? path.parse(filename).name
          : path.basename(filename)),
      libraryKey: key,
      libraryCreated: created,
      libraryRoot: root,
    }
  }
  ipcMain.handle('library:list', async (event) => {
    requireMainFrame(event)
    return (await currentLibrary()).list()
  })
  ipcMain.handle('library:folder', async (event) => {
    requireMainFrame(event)
    const error = await shell.openPath(
      await (await currentLibrary()).directory(),
    )
    if (error) throw Error(error)
  })
  ipcMain.handle('library:open', async (event, key) => {
    requireMainFrame(event)
    const { file, created, root } = await (await currentLibrary()).locate(key)
    const bytes = await readProject(file)
    return { ...rememberProject(file, key, created, root), bytes }
  })
  ipcMain.handle('library:resume', async (event, key, expectedCreated) => {
    requireMainFrame(event)
    const entry = await (await currentLibrary()).locate(key).catch(() => null)
    return entry && entry.created === expectedCreated
      ? rememberProject(entry.file, key, entry.created, entry.root)
      : null
  })
  ipcMain.handle('library:create', async (event, name, bytes) => {
    requireMainFrame(event)
    const { file, key, created, root } = await (
      await currentLibrary()
    ).create(name, bytes)
    savedForClose = true
    return rememberProject(file, key, created, root)
  })
  ipcMain.handle(
    'library:rename',
    async (event, key, created, name, activeId) => {
      requireMainFrame(event)
      const entry = await (await currentLibrary()).rename(key, created, name)
      let active = null
      for (const [id, ref] of projectPaths) {
        if (
          ref.key !== key ||
          ref.created !== created ||
          ref.root !== entry.root
        )
          continue
        projectPaths.set(id, {
          ...ref,
          key: entry.key,
          filename: entry.file,
          created: entry.created,
        })
        if (id === activeId)
          active = {
            id,
            name: entry.key,
            libraryKey: entry.key,
            libraryCreated: entry.created,
            libraryRoot: entry.root,
          }
      }
      return active
    },
  )
  ipcMain.handle('library:trash', async (event, key, created) => {
    requireMainFrame(event)
    const entry = await (await currentLibrary()).checked(key, created)
    await shell.trashItem(entry.file)
    for (const [id, ref] of projectPaths)
      if (ref.filename === entry.file) projectPaths.delete(id)
  })
  ipcMain.handle('library:choose-folder', async (event) => {
    requireMainFrame(event)
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Choose the Projects folder',
      defaultPath: await (
        await currentLibrary()
      )
        .directory()
        .catch(() => defaultFolder),
      properties: ['openDirectory', 'createDirectory'],
    })
    return result.canceled ? null : (result.filePaths[0] ?? null)
  })
  ipcMain.handle('preferences:load', (event) => {
    requireMainFrame(event)
    return loadPreferences(preferences)
  })
  ipcMain.handle('preferences:save', async (event, value) => {
    requireMainFrame(event)
    if (value?.projectsFolder) {
      if (
        typeof value.projectsFolder !== 'string' ||
        !path.isAbsolute(value.projectsFolder)
      )
        throw Error('Choose an absolute Projects folder.')
      if (!(await fs.stat(value.projectsFolder)).isDirectory())
        throw Error('Choose a folder for Projects.')
      value = {
        ...value,
        projectsFolder: await fs.realpath(value.projectsFolder),
      }
    }
    return savePreferences(preferences, value)
  })
  ipcMain.handle('project:open', async (event) => {
    requireMainFrame(event)
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'New project or open file',
      properties: ['openFile'],
      filters: [
        {
          name: 'Patterns and projects',
          extensions: [
            'pdf',
            PROJECT_EXTENSION,
            'seam',
            LEGACY_EXTENSION,
            'png',
            'jpg',
            'jpeg',
          ],
        },
        {
          name: 'Seam & Scale projects',
          extensions: [PROJECT_EXTENSION, 'seam', LEGACY_EXTENSION],
        },
        { name: 'PDF patterns', extensions: ['pdf'] },
        { name: 'Scans', extensions: ['png', 'jpg', 'jpeg'] },
        { name: 'All files', extensions: ['*'] },
      ],
    })
    if (result.canceled || !result.filePaths.length) return null
    const filename = result.filePaths[0]
    if (
      !['.' + PROJECT_EXTENSION, '.seam', '.' + LEGACY_EXTENSION].includes(
        path.extname(filename).toLowerCase(),
      )
    )
      return readPattern(filename)
    const bytes = await readProject(filename)
    return { ...rememberProject(filename), bytes }
  })
  ipcMain.handle('project:save', async (event, bytes, id) => {
    requireMainFrame(event)
    const saved = typeof id === 'string' ? projectPaths.get(id) : undefined
    const existing =
      saved?.filename.toLowerCase().endsWith('.' + LEGACY_EXTENSION) &&
      !saved.key
        ? undefined
        : saved
    let filename = existing?.filename
    if (existing?.key) {
      const entry = await projectLibrary(existing.root).locate(existing.key)
      if (entry.created !== existing.created)
        throw Error(
          'The library folder has changed. Open the project again or save a new copy.',
        )
      filename = entry.file
    }
    if (!filename) {
      const result = await dialog.showSaveDialog(mainWindow, {
        title: 'Save editable project',
        defaultPath: 'my-pattern.seamproject',
        filters: [
          { name: 'Seam & Scale projects', extensions: ['seamproject'] },
        ],
        properties: ['showOverwriteConfirmation'],
      })
      if (result.canceled || !result.filePath) return null
      filename = result.filePath.toLowerCase().endsWith('.seamproject')
        ? result.filePath
        : `${result.filePath}.seamproject`
    }
    await atomicWrite(filename, bytes)
    savedForClose = true
    return existing
      ? {
          id,
          name: existing.key ?? path.basename(filename),
          libraryKey: existing.key,
          libraryCreated: existing.created,
          libraryRoot: existing.root,
        }
      : rememberProject(filename)
  })
  ipcMain.handle('project:status', (event, status) => {
    requireMainFrame(event)
    documentDirty = status?.dirty === true
    documentBusy = status?.busy === true
    const menu = Menu.getApplicationMenu()
    const enabled = (id, available = true) => {
      const item = menu?.getMenuItemById(id)
      if (item) item.enabled = !documentBusy && available === true
    }
    enabled('undo-project', status?.canUndo === true)
    enabled('redo-project', status?.canRedo === true)
    enabled('redo-alternate', status?.canRedo === true)
    enabled('preferences')
    enabled('pieces')
    enabled('print-pattern')
    if (documentDirty) savedForClose = false
    mainWindow.setDocumentEdited(documentDirty)
  })
  ipcMain.handle('project:finish-close', (event) => {
    requireMainFrame(event)
    if (!savedForClose) return
    allowClose = true
    mainWindow.close()
  })
  const recovery = () => path.join(app.getPath('userData'), RECOVERY_ARCHIVE)
  ipcMain.handle('project:recover', async (event) => {
    requireMainFrame(event)
    try {
      return await readProject(recovery())
    } catch (error) {
      if (error.code === 'ENOENT') return null
      throw error
    }
  })
  ipcMain.handle('project:autosave', (event, bytes) => {
    requireMainFrame(event)
    if (allowClose) return
    const result = recoveryQueue.then(() => atomicWrite(recovery(), bytes))
    recoveryQueue = result.catch(() => {})
    return result
  })
  ipcMain.handle('project:clear-recovery', (event) => {
    requireMainFrame(event)
    const result = recoveryQueue.then(() => fs.rm(recovery(), { force: true }))
    recoveryQueue = result.catch(() => {})
    return result
  })
  ipcMain.handle('pattern:print', (event, bytes) => {
    requireMainFrame(event)
    return printPdf(mainWindow, bytes)
  })
  ipcMain.handle('pattern:save', async (event, value, sheetKey) => {
    requireMainFrame(event)
    const bytes = pdfBytes(value, MAX_OUTPUT_BYTES)
    const result = await dialog.showSaveDialog(mainWindow, {
      title: 'Save printable pattern',
      defaultPath:
        typeof sheetKey === 'string' &&
        /^\d{1,3}:[A-Z]{1,3}\d{1,3}$/.test(sheetKey)
          ? 'seam-and-scale-sheet-' + sheetKey.replace(':', '-') + '.pdf'
          : 'seam-and-scale-pattern.pdf',
      filters: [{ name: 'Printable PDF', extensions: ['pdf'] }],
      properties: ['showOverwriteConfirmation'],
    })
    if (result.canceled || !result.filePath) return null
    const destination =
      path.extname(result.filePath).toLowerCase() === '.pdf'
        ? result.filePath
        : `${result.filePath}.pdf`
    // The native save dialog is the only source of the write destination.
    await fs.writeFile(destination, bytes)
    return { name: path.basename(destination) }
  })
  ipcMain.handle('pattern:save-svg', async (event, value, filename) => {
    requireMainFrame(event)
    const svg = pieceSvgText(value)
    const result = await dialog.showSaveDialog(mainWindow, {
      title: 'Save Cricut SVG',
      defaultPath:
        typeof filename === 'string' &&
        filename.length <= 160 &&
        /^[\p{L}\p{M}\p{N} &()_.-]+\.svg$/iu.test(filename)
          ? filename
          : 'seam-and-scale-piece.svg',
      filters: [{ name: 'Cricut SVG', extensions: ['svg'] }],
      properties: ['showOverwriteConfirmation'],
    })
    if (result.canceled || !result.filePath) return null
    const destination =
      path.extname(result.filePath).toLowerCase() === '.svg'
        ? result.filePath
        : `${result.filePath}.svg`
    await fs.writeFile(destination, svg)
    return { name: path.basename(destination) }
  })
}

function createMenu() {
  const command = (value) => {
    if (mainWindow && !mainWindow.isDestroyed())
      mainWindow.webContents.send('pattern:command', value)
  }
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      {
        label: 'File',
        submenu: [
          {
            label: 'Projects',
            accelerator: 'CmdOrCtrl+Shift+P',
            click: () => command('projects'),
          },
          {
            label: 'New project…',
            accelerator: 'CmdOrCtrl+N',
            click: () => command('open-project'),
          },
          {
            label: 'Save project',
            accelerator: 'CmdOrCtrl+S',
            click: () => command('save-project'),
          },
          {
            label: 'Save project as…',
            accelerator: 'CmdOrCtrl+Alt+S',
            click: () => command('save-project-as'),
          },
          { type: 'separator' },
          {
            label: 'Open file…',
            accelerator: 'CmdOrCtrl+O',
            click: () => command('open'),
          },
          {
            label: 'Close project',
            accelerator: 'CmdOrCtrl+W',
            click: () => command('close-project'),
          },
          {
            id: 'print-pattern',
            label: 'Print…',
            accelerator: 'CmdOrCtrl+P',
            click: () => command('print'),
          },
          {
            label: 'Export printable PDF…',
            accelerator: 'CmdOrCtrl+Shift+S',
            click: () => command('export'),
          },
          { type: 'separator' },
          { role: 'quit' },
        ],
      },
      {
        label: 'Edit',
        submenu: [
          {
            label: 'Undo',
            id: 'undo-project',
            enabled: false,
            accelerator: 'CmdOrCtrl+Z',
            click: () => command('undo'),
          },
          {
            label: 'Redo',
            id: 'redo-project',
            enabled: false,
            accelerator: 'CmdOrCtrl+Shift+Z',
            click: () => command('redo'),
          },
          {
            label: 'Redo',
            id: 'redo-alternate',
            enabled: false,
            visible: false,
            accelerator: 'CmdOrCtrl+Y',
            click: () => command('redo'),
          },
          { type: 'separator' },
          { role: 'cut' },
          { role: 'copy' },
          { role: 'paste' },
          { role: 'selectAll' },
          { type: 'separator' },
          {
            id: 'pieces',
            label: 'Resize individual piece…',
            click: () => command('pieces'),
          },
          {
            id: 'preferences',
            label: 'Preferences…',
            accelerator: 'CmdOrCtrl+,',
            click: () => command('preferences'),
          },
        ],
      },
      {
        label: 'View',
        submenu: [
          { role: 'resetZoom' },
          { role: 'zoomIn' },
          { role: 'zoomOut' },
          { type: 'separator' },
          { role: 'togglefullscreen' },
        ],
      },
      {
        label: 'Help',
        submenu: [
          {
            label: 'About Seam & Scale',
            click: () =>
              dialog.showMessageBox(mainWindow, {
                type: 'info',
                title: 'Seam & Scale',
                message: `Seam & Scale ${app.getVersion()}`,
                detail:
                  'Scale sewing patterns and prepare home-printable PDFs. Files are processed locally. Print at 100% / Actual Size and check the calibration square first.',
              }),
          },
        ],
      },
    ]),
  )
}

async function createWindow({ show = true } = {}) {
  const window = new BrowserWindow({
    title: 'Seam & Scale',
    width: 1320,
    height: 960,
    minWidth: 720,
    minHeight: 640,
    backgroundColor: '#f6f5ee',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  })
  mainWindow = window
  window.on('close', (event) => {
    if (allowClose || (!documentDirty && !documentBusy)) return
    event.preventDefault()
    if (closePrompt) return
    closePrompt = true
    const wasBusy = documentBusy
    void dialog
      .showMessageBox(
        window,
        documentBusy
          ? {
              type: 'info',
              message:
                'Please wait for the current operation to finish before closing.',
              buttons: ['Keep working'],
            }
          : {
              type: 'question',
              message: 'Save your project before closing?',
              detail:
                'Save keeps an editable project with your arrangement and settings.',
              buttons: ['Save project', 'Discard changes', 'Cancel'],
              defaultId: 0,
              cancelId: 2,
            },
      )
      .then((result) => {
        closePrompt = false
        if (wasBusy || documentBusy) return
        if (result.response === 1) {
          allowClose = true
          void recoveryQueue
            .then(() =>
              fs.rm(path.join(app.getPath('userData'), RECOVERY_ARCHIVE), {
                force: true,
              }),
            )
            .then(() => {
              window.close()
            })
            .catch(() => {
              allowClose = false
            })
        } else if (result.response === 0)
          window.webContents.send('pattern:command', 'save-project-and-close')
      })
      .catch(() => {
        closePrompt = false
      })
  })
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', (event) => event.preventDefault())
  window.webContents.on('will-attach-webview', (event) =>
    event.preventDefault(),
  )
  window.on('closed', () => {
    if (mainWindow === window) mainWindow = null
  })
  await window.loadURL(entryUrl())
  if (show) window.show()
  return window
}

async function start(options) {
  await app.whenReady()
  const appData = app.getPath('appData')
  const current = app.getPath('userData')
  if (path.resolve(current) === path.resolve(appData, app.name)) {
    await migrateProfile(path.join(appData, LEGACY_PROFILE), current).catch(
      (error) => {
        dialog.showErrorBox('Could not import previous app data', error.message)
      },
    )
  }
  session.defaultSession.setPermissionRequestHandler(
    (_webContents, _permission, callback) => callback(false),
  )
  session.defaultSession.setPermissionCheckHandler(() => false)
  registerFiles()
  createMenu()
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })
  app.on('activate', () => {
    if (!BrowserWindow.getAllWindows().length) void createWindow()
  })
  return createWindow(options)
}

if (require.main === module) {
  const primary = !app.isPackaged || app.requestSingleInstanceLock()
  if (!primary) app.quit()
  else {
    app.on('second-instance', () => {
      if (mainWindow) {
        if (mainWindow.isMinimized()) mainWindow.restore()
        mainWindow.show()
        mainWindow.focus()
      }
    })
    start().catch((error) => {
      dialog.showErrorBox('Seam & Scale could not start', error.message)
      app.exit(1)
    })
  }
}

module.exports = { start }
