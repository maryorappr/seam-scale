// Launches a real hidden Electron window against the production build.
// Only native dialog choices are stubbed; renderer, preload, IPC, PDF import,
// PDF.js worker, export, and filesystem writes use the actual application.
const { app, dialog } = require('electron')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { PDFDocument } = require('pdf-lib')
const { start } = require('../electron/main.cjs')

let temp
const timeout = setTimeout(() => {
  console.error('Desktop smoke test timed out')
  app.exit(1)
}, 45_000)

async function run() {
  temp = await fs.mkdtemp(path.join(os.tmpdir(), 'stitchscale-desktop-'))
  const fixture = await PDFDocument.create()
  const page = fixture.addPage([300, 400])
  page.drawText('StitchScale desktop smoke fixture', {
    x: 20,
    y: 200,
    size: 12,
  })
  const input = path.join(temp, 'smoke-pattern.pdf')
  const output = path.join(temp, 'printed-pattern.pdf')
  await fs.writeFile(input, await fixture.save())
  let cancelOpen = false
  let cancelSave = false
  dialog.showOpenDialog = async () => ({
    canceled: cancelOpen,
    filePaths: cancelOpen ? [] : [input],
  })
  dialog.showSaveDialog = async () => ({
    canceled: cancelSave,
    filePath: cancelSave ? undefined : output,
  })
  const window = await start({ show: false })
  const contents = window.webContents
  const evaluate = (code) => contents.executeJavaScript(code)
  async function until(expression) {
    const deadline = Date.now() + 15_000
    while (Date.now() < deadline) {
      if (await evaluate(expression)) return
      await new Promise((resolve) => setTimeout(resolve, 100))
    }
    throw new Error(
      `Expected renderer state: ${expression}\n${await evaluate('document.body.innerText')}`,
    )
  }
  await until('!!document.querySelector(".pattern-canvas")')
  assert.equal(await evaluate('typeof window.require'), 'undefined')
  assert.equal(await evaluate('typeof window.stitchscale.openPdf'), 'function')
  const prefs = contents.getLastWebPreferences()
  assert.equal(prefs.contextIsolation, true)
  assert.equal(prefs.nodeIntegration, false)
  assert.equal(prefs.sandbox, true)
  await evaluate('document.querySelector("button.import").click()')
  await until(
    'document.querySelector(".source strong").textContent === "smoke-pattern.pdf"',
  )
  assert.equal(
    await evaluate('document.querySelector(".error")?.textContent ?? ""'),
    '',
  )
  await evaluate('document.querySelector("button.export").click()')
  await until(
    'document.querySelector(".status").textContent.includes("Saved printed-pattern.pdf")',
  )
  const saved = await PDFDocument.load(await fs.readFile(output))
  assert.equal(saved.getPageCount(), 3) // map + calibration + one actual-size tile
  assert.ok(Math.abs(saved.getPage(2).getWidth() - 612) < 1e-8)
  assert.ok(Math.abs(saved.getPage(2).getHeight() - 792) < 1e-8)
  cancelOpen = true
  await evaluate('document.querySelector("button.import").click()')
  await until(
    'document.querySelector(".status").textContent.includes("Open canceled")',
  )
  assert.equal(
    await evaluate('document.querySelector(".source strong").textContent'),
    'smoke-pattern.pdf',
  )
  cancelSave = true
  await evaluate('document.querySelector("button.export").click()')
  await until(
    'document.querySelector(".status").textContent.includes("Save canceled")',
  )
  const rejected = await evaluate(
    'window.stitchscale.savePdf(new Uint8Array([1,2,3,4,5])).then(() => false, () => true)',
  )
  assert.equal(rejected, true)
  await fs.mkdir(path.join(__dirname, '../release'), { recursive: true })
  const image = await contents.capturePage()
  await fs.writeFile(
    path.join(__dirname, '../release/desktop-preview.png'),
    image.toPNG(),
  )
  console.log(
    'Desktop smoke test passed: sandbox, native bridge, PDF import/worker, save, cancellation, and payload validation.',
  )
  clearTimeout(timeout)
  await fs.rm(temp, { recursive: true, force: true })
  app.exit(0)
}

run().catch(async (error) => {
  console.error(error)
  clearTimeout(timeout)
  if (temp) await fs.rm(temp, { recursive: true, force: true }).catch(() => {})
  app.exit(1)
})
