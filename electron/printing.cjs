const { app, BrowserWindow } = require('electron')
const fs = require('node:fs/promises')
const path = require('node:path')
const { setTimeout: pause } = require('node:timers/promises')
const { PDFDocument } = require('pdf-lib')
const { pdfBytes, MAX_OUTPUT_BYTES } = require('./files.cjs')

let printing = false

async function printOptions(bytes) {
  const pdf = await PDFDocument.load(bytes)
  if (!pdf.getPageCount()) throw Error('There are no pattern sheets to print.')
  const first = pdf.getPage(0)
  const box = first.getCropBox()
  const rotated = Math.abs(first.getRotation().angle % 180) === 90
  const width = rotated ? box.height : box.width
  const height = rotated ? box.width : box.height
  const microns = (points) => Math.round((points * 25400) / 72)
  const short = microns(Math.min(width, height))
  const long = microns(Math.max(width, height))
  const paperSizes = [
    [215900, 279400, 'Letter'],
    [210000, 297000, 'A4'],
  ]
  const standard = paperSizes.find(
    ([w, h]) => Math.abs(w - short) <= 100 && Math.abs(h - long) <= 100,
  )
  return {
    silent: false,
    printBackground: true,
    scaleFactor: 100,
    margins: { marginType: 'none' },
    pageSize: standard?.[2] ?? { width: short, height: long },
    landscape: width > height,
  }
}

async function waitForPdf(contents) {
  // Navigation completes before the bundled PDF viewer finishes reading the file.
  const deadline = Date.now() + 30_000
  while (!contents.isDestroyed() && Date.now() < deadline) {
    const viewer = contents.mainFrame.frames.find((frame) =>
      frame.url.startsWith(
        'chrome-extension://mhjfbmdgcfjbbpaeojofohoefgiehjai/',
      ),
    )
    if (
      viewer &&
      (await viewer
        .executeJavaScript(
          'document.querySelector("pdf-viewer")?.loadProgress_ === 100',
        )
        .catch(() => false))
    )
      return
    await pause(100)
  }
  throw Error('The PDF could not open for printing.')
}

function askPrinter(contents, options) {
  return new Promise((resolve, reject) => {
    const onDestroyed = () => reject(Error('The print window closed.'))
    contents.once('destroyed', onDestroyed)
    try {
      contents.print(options, (success, reason) => {
        contents.removeListener('destroyed', onDestroyed)
        if (success) resolve('submitted')
        else if (/cancel/i.test(reason ?? '')) resolve('canceled')
        else reject(Error(reason || 'Windows could not print the pattern.'))
      })
    } catch (error) {
      contents.removeListener('destroyed', onDestroyed)
      reject(error)
    }
  })
}

async function printPdf(parent, value) {
  if (printing) throw Error('A print dialog is already open.')
  const bytes = pdfBytes(value, MAX_OUTPUT_BYTES)
  printing = true
  let directory
  let file
  let window
  try {
    const options = await printOptions(bytes)
    directory = await fs.mkdtemp(
      path.join(app.getPath('temp'), 'seam-and-scale-print-'),
    )
    file = path.join(directory, 'Seam and Scale pattern.pdf')
    await fs.writeFile(file, bytes, { flag: 'wx' })
    window = new BrowserWindow({
      parent,
      modal: true,
      show: false,
      webPreferences: {
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        plugins: true,
        backgroundThrottling: false,
      },
    })
    const contents = window.webContents
    contents.setWindowOpenHandler(() => ({ action: 'deny' }))
    contents.on('will-navigate', (event) => event.preventDefault())
    await window.loadFile(file)
    if (
      process.platform === 'win32' &&
      !(await contents.getPrintersAsync()).length
    )
      throw Error('Windows has no available printers.')
    await waitForPdf(contents)
    return await askPrinter(contents, options)
  } finally {
    if (window && !window.isDestroyed()) window.destroy()
    try {
      if (file) await fs.rm(file, { force: true })
      if (directory) await fs.rmdir(directory)
    } catch (error) {
      console.warn('Could not clean up the temporary print file.', error.code)
    } finally {
      printing = false
    }
  }
}

module.exports = { printPdf }
