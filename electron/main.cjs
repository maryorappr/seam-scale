const {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  session,
} = require('electron')
const fs = require('node:fs/promises')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { pdfBytes, readPdf, MAX_OUTPUT_BYTES } = require('./files.cjs')

app.setName('StitchScale')
let mainWindow = null

function entryUrl() {
  const devUrl = !app.isPackaged && process.env.STITCHSCALE_DEV_URL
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
  ipcMain.handle('pattern:open', async (event) => {
    requireMainFrame(event)
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Open sewing pattern',
      properties: ['openFile'],
      filters: [{ name: 'PDF patterns', extensions: ['pdf'] }],
    })
    if (result.canceled || !result.filePaths.length) return null
    return readPdf(result.filePaths[0])
  })
  ipcMain.handle('pattern:save', async (event, value) => {
    requireMainFrame(event)
    const bytes = pdfBytes(value, MAX_OUTPUT_BYTES)
    const result = await dialog.showSaveDialog(mainWindow, {
      title: 'Save printable pattern',
      defaultPath: 'stitchscale-pattern.pdf',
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
            label: 'Open PDF…',
            accelerator: 'CmdOrCtrl+O',
            click: () => command('open'),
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
      { role: 'editMenu' },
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
            label: 'About StitchScale',
            click: () =>
              dialog.showMessageBox(mainWindow, {
                type: 'info',
                title: 'StitchScale',
                message: `StitchScale ${app.getVersion()}`,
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
    title: 'StitchScale',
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
  start().catch((error) => {
    dialog.showErrorBox('StitchScale could not start', error.message)
    app.exit(1)
  })
}

module.exports = { start }
