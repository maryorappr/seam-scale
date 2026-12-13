// Launches a real hidden Electron window against the production build.
// Only native dialog choices are stubbed; renderer, preload, IPC, PDF import,
// PDF.js worker, export, and filesystem writes use the actual application.
const { app, dialog } = require('electron')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const {
  PDFDocument,
  PDFRawStream,
  decodePDFRawStream,
  degrees,
} = require('pdf-lib')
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
  let openPath = input
  dialog.showOpenDialog = async () => ({
    canceled: cancelOpen,
    filePaths: cancelOpen ? [] : [openPath],
  })
  dialog.showSaveDialog = async () => ({
    canceled: cancelSave,
    filePath: cancelSave ? undefined : output,
  })
  const window = await start({ show: false })
  const contents = window.webContents
  contents.setBackgroundThrottling(false)
  const evaluate = async (code) => {
    try {
      return await contents.executeJavaScript(code)
    } catch (error) {
      throw new Error(`Renderer step failed: ${code}`, { cause: error })
    }
  }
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
  async function capture(name) {
    await evaluate(
      'new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))',
    )
    await fs.mkdir(path.join(__dirname, '../release'), { recursive: true })
    await fs.writeFile(
      path.join(__dirname, '../release', name),
      (await contents.capturePage()).toPNG(),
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

  const multi = await PDFDocument.create()
  for (const text of ['INSTRUCTIONS_ONLY', 'TEMPLATE_ALPHA', 'TEMPLATE_BETA']) {
    multi.addPage([300, 400]).drawText(text, { x: 20, y: 200, size: 12 })
  }
  multi.getPage(0).setRotation(degrees(90))
  openPath = path.join(temp, 'multi-pattern.pdf')
  await fs.writeFile(openPath, await multi.save())
  cancelOpen = false
  cancelSave = false
  await evaluate('document.querySelector("button.import").click()')
  await until('!!document.querySelector(".page-selector[open]")')
  await until('document.querySelectorAll(".page-thumbnail img").length === 3')
  await capture('page-selector-preview.png')
  await evaluate('document.querySelectorAll(".select-tail")[1].click()')
  assert.equal(
    await evaluate(
      'document.querySelectorAll(".page-card input:checked").length',
    ),
    2,
  )
  await evaluate('document.querySelector(".selector-apply").click()')
  await until(
    '!document.querySelector(".page-selector") && document.querySelector(".source strong").textContent === "multi-pattern.pdf"',
  )
  assert.equal(
    await evaluate('document.querySelector("#active-template").options.length'),
    2,
  )
  await evaluate(
    'document.querySelector(".template-navigation button:last-child").click()',
  )
  assert.equal(
    await evaluate(
      'document.querySelector("#active-template").selectedOptions[0].textContent',
    ),
    'PDF page 3',
  )
  await evaluate('document.querySelector("button.export").click()')
  await until(
    'document.querySelector(".status").textContent.includes("Saved printed-pattern.pdf")',
  )
  const separate = await PDFDocument.load(await fs.readFile(output))
  assert.equal(separate.getPageCount(), 5)
  function assertTemplatesOnly(document) {
    const contents = document.context
      .enumerateIndirectObjects()
      .map(([, object]) =>
        object instanceof PDFRawStream
          ? Buffer.from(decodePDFRawStream(object).decode()).toString()
          : '',
      )
      .join('\n')
    for (const name of ['TEMPLATE_ALPHA', 'TEMPLATE_BETA'])
      assert.ok(
        contents.includes(Buffer.from(name).toString('hex').toUpperCase()),
      )
    assert.ok(
      !contents.includes(
        Buffer.from('INSTRUCTIONS_ONLY').toString('hex').toUpperCase(),
      ),
    )
  }
  assertTemplatesOnly(separate)
  await evaluate('document.querySelector(".choose-pages").click()')
  await until('!!document.querySelector(".page-selector[open]")')
  assert.equal(
    await evaluate('document.querySelector("#page-range").value'),
    '2-3',
  )
  await evaluate(
    'const field = document.querySelector("#page-range"); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(field,"3"); field.dispatchEvent(new Event("input",{bubbles:true}));',
  )
  await evaluate('document.querySelector(".range-input button").click()')
  assert.equal(
    await evaluate(
      'document.querySelectorAll(".page-card input:checked").length',
    ),
    1,
  )
  await evaluate('document.querySelector(".selector-cancel").click()')
  await until('!document.querySelector(".page-selector")')
  assert.equal(
    await evaluate('document.querySelector("#active-template").options.length'),
    2,
  )
  await evaluate('document.querySelector(".choose-pages").click()')
  await until('!!document.querySelector(".page-selector[open]")')
  await evaluate(
    'const mode = document.querySelector("#assembly-mode"); mode.value = "grid"; mode.dispatchEvent(new Event("change",{bubbles:true}));',
  )
  await evaluate('document.querySelector(".selector-apply").click()')
  await until(
    '!document.querySelector(".page-selector") && document.querySelector("#active-template").options.length === 1',
  )
  await evaluate('document.querySelector("button.export").click()')
  await until(
    'document.querySelector(".status").textContent.includes("Saved printed-pattern.pdf")',
  )
  const joined = await PDFDocument.load(await fs.readFile(output))
  assert.equal(joined.getPageCount(), 4) // map + calibration + two tiles for joined pages
  assertTemplatesOnly(joined)
  await fs.mkdir(path.join(__dirname, '../release'), { recursive: true })
  const image = await contents.capturePage()
  await fs.writeFile(
    path.join(__dirname, '../release/desktop-preview.png'),
    image.toPNG(),
  )
  console.log(
    'Desktop smoke test passed: sandbox, native files, single/multipage import, thumbnails, tail/range selection, preview navigation, separate/grid export, instruction exclusion, cancellation, and payload validation.',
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
