const { app, dialog } = require('electron')
if (process.env.SEAM_AND_SCALE_TEST_DATA_DIR) {
  app.setPath('userData', process.env.SEAM_AND_SCALE_TEST_DATA_DIR)
  app.setPath('sessionData', process.env.SEAM_AND_SCALE_TEST_DATA_DIR)
}
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { fileURLToPath } = require('node:url')
const { PDFDocument, PDFArray, PDFRawStream, rgb } = require('pdf-lib')
const { start } = require('../electron/main.cjs')
let temp
const timeout = setTimeout(() => {
  console.error('Print preview regression timed out')
  app.exit(1)
}, 90_000)

async function run() {
  temp = await fs.mkdtemp(
    path.join(os.tmpdir(), 'seam-and-scale-print-preview-'),
  )
  const input = path.join(temp, 'blank-tiles.pdf')
  const output = path.join(temp, 'preview-output.pdf')
  const printJobs = []
  app.on('browser-window-created', (_event, win) => {
    if (!win.getParentWindow()) return
    win.webContents.getPrintersAsync = async () => [{ name: 'Test printer' }]
    win.webContents.print = (options, callback) => {
      const file = fileURLToPath(win.webContents.getURL())
      void fs
        .readFile(file)
        .then((bytes) => {
          printJobs.push({ file, bytes, options })
          if (printJobs.length === 1) callback(false, 'Print job canceled')
          else callback(true)
        })
        .catch((error) => callback(false, error.message))
    }
  })
  const sheetOutput = path.join(temp, 'sheet-output.pdf')
  const P = 72 / 25.4
  const source = await PDFDocument.create()
  const artwork = source.addPage([400 * P, 400 * P])
  artwork.drawRectangle({
    x: 25 * P,
    y: 315 * P,
    width: 60 * P,
    height: 60 * P,
    color: rgb(1, 0, 0),
  })
  artwork.drawRectangle({
    x: 220 * P,
    y: 40 * P,
    width: 40 * P,
    height: 40 * P,
    color: rgb(0, 0, 1),
  })
  await fs.writeFile(input, await source.save())
  let saves = 0
  let sheetSaves = 0
  dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [input] })
  dialog.showSaveDialog = async (_window, options) => {
    if (options.defaultPath.startsWith('seam-and-scale-sheet-')) {
      sheetSaves++
      if (sheetSaves === 1) return { canceled: true }
      return { canceled: false, filePath: sheetOutput }
    }
    saves++
    return { canceled: false, filePath: output }
  }
  await fs.mkdir(path.join(temp, 'user-data'), { recursive: true })
  app.setPath(
    'userData',
    process.env.SEAM_AND_SCALE_TEST_DATA_DIR ??
      (await fs.mkdtemp(
        path.join(os.tmpdir(), 'seam-and-scale-test-session-'),
      )),
  )
  const window = await start({ show: false })
  const contents = window.webContents
  contents.setBackgroundThrottling(false)
  contents.setZoomFactor(1)
  const evaluate = (code) => contents.executeJavaScript(code)
  await evaluate('(()=>{window.confirm=()=>true})()')
  async function until(expression) {
    const end = Date.now() + 40_000
    while (Date.now() < end) {
      if (await evaluate(expression)) return
      await new Promise((resolve) => setTimeout(resolve, 100))
    }
    throw new Error(
      `Expected ${expression}\n${await evaluate('document.body.innerText')}`,
    )
  }
  await until('!!document.querySelector(".pattern-canvas")')
  await evaluate('document.querySelector(".import").click()')
  await until(
    'document.querySelector(".source strong").textContent === "blank-tiles.pdf"',
  )
  assert.equal(
    await evaluate('document.querySelector("#tab-print").textContent'),
    'Print',
  )
  assert.equal(
    await evaluate(
      'document.querySelector(".print-pattern").closest("[role=tabpanel]").hidden',
    ),
    true,
  )
  assert.equal(
    await evaluate(
      '!!document.querySelector(".export-actions .print-pattern")',
    ),
    false,
  )
  await evaluate('document.querySelector("#tab-print").click()')
  assert.equal(
    await evaluate(
      'document.querySelector(".print-pattern").closest("[role=tabpanel]").hidden',
    ),
    false,
  )
  assert.equal(
    await evaluate(
      'document.querySelector("#tab-print").getAttribute("aria-selected")',
    ),
    'true',
  )
  assert.equal(printJobs.length, 0)
  await evaluate(
    '(()=>{const paper=document.querySelector("#paper");paper.value="Letter";paper.dispatchEvent(new Event("change",{bubbles:true}))})()',
  )
  assert.equal(
    await evaluate('document.querySelector("#separate-calibration").checked'),
    false,
  )
  await evaluate('document.querySelector("#separate-calibration").click()')
  await evaluate('document.querySelector(".highlight-pages").click()')
  const highlighted =
    'document.querySelectorAll(".print-boundary-highlight").length'
  await evaluate('document.querySelector("#skip-blank").click()')
  await until(highlighted + ' === 2')
  assert.ok(
    await evaluate(
      'document.querySelector(".sheet-summary").textContent.includes("across 2 sheets")',
    ),
  )
  assert.equal(
    await evaluate('document.querySelector("#calibration-size").value'),
    '2in',
  )
  await evaluate('document.querySelector(".preview-export").click()')
  await until(
    '!!document.querySelector(".pdf-preview[open]") && !document.querySelector(".save-preview").disabled',
  )
  assert.equal(saves, 0)
  assert.equal(await evaluate('!!document.querySelector(".save-sheet")'), false)
  assert.equal(
    await evaluate(
      'document.querySelectorAll(".pdf-page-list > button").length',
    ),
    4,
  )
  assert.ok(
    await evaluate(
      'document.querySelector(".pdf-preview-heading").textContent.includes("4 blank pattern sheets skipped")',
    ),
  )
  const coloredMap = await evaluate(
    '(()=>{const c=document.querySelector(".pdf-page-stage canvas"); const p=c.getContext("2d").getImageData(0,0,c.width,c.height).data;let red=0,blue=0;for(let i=0;i<p.length;i+=4){if(p[i]>170&&p[i+1]<100&&p[i+2]<100)red++;if(p[i+2]>170&&p[i]<100&&p[i+1]<100)blue++;}return {red,blue}})()',
  )
  assert.ok(
    coloredMap.red > 20 && coloredMap.blue > 20,
    'Assembly map must contain both artwork shapes',
  )
  assert.ok(
    await evaluate(
      '(()=>{const stage=document.querySelector(".pdf-page-stage"); return stage.scrollHeight > stage.clientHeight * 2})()',
    ),
    'Preview must have continuous vertical scrolling',
  )
  await evaluate(
    '(()=>{const stage=document.querySelector(".pdf-page-stage");stage.scrollTop=stage.querySelectorAll(".pdf-sheet")[1].offsetTop-24;stage.dispatchEvent(new Event("scroll"))})()',
  )
  await until(
    'document.querySelector("#pdf-page-number").value === "1" && !document.querySelector(".save-preview").disabled',
  )
  await evaluate(
    '(()=>{const e=document.querySelector("#pdf-zoom");e.value="1224";e.dispatchEvent(new Event("change",{bubbles:true}))})()',
  )
  await until(
    'document.querySelector(".pdf-page-stage").scrollWidth > document.querySelector(".pdf-page-stage").clientWidth',
  )
  await evaluate(
    '(()=>{const e=document.querySelector("#pdf-zoom");e.value="fit";e.dispatchEvent(new Event("change",{bubbles:true}))})()',
  )
  await evaluate(
    'document.querySelectorAll(".pdf-page-list > button")[3].click()',
  )
  await until(
    '!document.querySelector(".save-preview").disabled && document.querySelector("#pdf-page-number").value === "3" && document.querySelector(".pdf-sheet:nth-child(4) canvas").width > 0',
  )
  await evaluate(
    'document.querySelectorAll(".pdf-page-list > button")[2].click()',
  )
  await until(
    'document.querySelector("#pdf-page-number").value === "2" && !document.querySelector(".save-sheet")?.disabled',
  )
  await evaluate('document.querySelector(".save-sheet").click()')
  await until('!document.querySelector(".save-sheet").disabled')
  assert.equal(sheetSaves, 1)
  await assert.rejects(fs.access(sheetOutput), { code: 'ENOENT' })
  await evaluate('document.querySelector(".save-sheet").click()')
  await until(
    'document.querySelector(".pdf-preview-footer [role=status]").textContent.startsWith("Saved ")',
  )
  assert.equal(sheetSaves, 2)
  const sheet = await PDFDocument.load(await fs.readFile(sheetOutput))
  assert.equal(sheet.getPageCount(), 1)
  assert.equal(
    await evaluate(
      'document.querySelectorAll(".pdf-page-list > button").length',
    ),
    4,
  )
  await evaluate(
    'document.querySelectorAll(".pdf-page-list > button")[3].click()',
  )
  await until('document.querySelector("#pdf-page-number").value === "3"')
  await evaluate('document.querySelector(".exclude-sheet").click()')
  await until(
    'document.querySelectorAll(".pdf-page-list > button").length === 3 && !document.querySelector(".save-preview").disabled',
  )
  assert.equal(saves, 0)
  await evaluate('document.querySelector(".print-preview").click()')
  await until(
    'document.querySelector(".status").textContent.includes("Printing canceled") && !document.querySelector(".print-preview").disabled',
  )
  assert.equal(printJobs.length, 1)
  assert.equal(printJobs[0].options.pageSize, 'Letter')
  assert.equal(printJobs[0].options.scaleFactor, 100)
  assert.equal(printJobs[0].options.silent, false)
  assert.equal(printJobs[0].options.margins.marginType, 'none')
  await assert.rejects(fs.access(printJobs[0].file), { code: 'ENOENT' })
  assert.equal(saves, 0)
  await evaluate('document.querySelector(".save-preview").click()')
  await until(
    '!document.querySelector(".pdf-preview") && document.querySelector(".status").textContent.includes("Saved preview-output.pdf")',
  )
  assert.equal(saves, 1)
  await until(highlighted + ' === 1')
  assert.ok(
    await evaluate(
      'document.querySelector(".sheet-summary").textContent.includes("on one sheet")',
    ),
  )
  const savedBytes = await fs.readFile(output)
  assert.deepEqual(savedBytes, printJobs[0].bytes)
  const full = await PDFDocument.load(savedBytes)
  assert.equal(full.getPageCount(), 3)
  assert.deepEqual(sheet.getPage(0).getSize(), full.getPage(2).getSize())
  const content = (page) => {
    const streams = page.node.Contents()
    assert.ok(streams instanceof PDFArray)
    return streams
      .asArray()
      .map((_, i) => streams.lookup(i, PDFRawStream).getContents())
  }
  assert.deepEqual(content(sheet.getPage(0)), content(full.getPage(2)))
  await evaluate('document.querySelector(".preview-export").click()')
  await until(
    '!!document.querySelector(".pdf-preview[open]") && !document.querySelector(".save-preview").disabled',
  )
  assert.equal(
    await evaluate(
      'document.querySelectorAll(".pdf-page-list > button").length',
    ),
    3,
  )
  await evaluate('document.querySelector(".excluded-sheets button").click()')
  await until(
    'document.querySelectorAll(".pdf-page-list > button").length === 4 && !document.querySelector(".save-preview").disabled',
  )
  assert.ok(
    await evaluate(
      'document.querySelector(".pdf-preview-heading").textContent.includes("3 blank pattern sheets skipped")',
    ),
  )
  await fs.mkdir(path.join(__dirname, '../release'), { recursive: true })
  await fs.writeFile(
    path.join(__dirname, '../release/print-preview.png'),
    (await contents.capturePage()).toPNG(),
  )
  await evaluate(
    'document.querySelector(".pdf-preview-heading > button").click()',
  )
  await until('!document.querySelector(".pdf-preview")')
  await until(highlighted + ' === 2')
  assert.equal(saves, 1)
  await evaluate('document.querySelector(".print-pattern").click()')
  await until(
    'document.querySelector(".status").textContent.includes("Sent to the printer")',
  )
  assert.equal(printJobs.length, 2)
  assert.equal((await PDFDocument.load(printJobs[1].bytes)).getPageCount(), 4)
  await assert.rejects(fs.access(printJobs[1].file), { code: 'ENOENT' })
  assert.equal(saves, 1)
  clearTimeout(timeout)
  await fs.rm(temp, { recursive: true, force: true })
  console.log(
    'Print preview regression passed: artwork in map, four blank sheets removed despite guides, individual removal/restoration, single-sheet and full-PDF export, direct printing and cancellation, and matching artwork and dimensions.',
  )
  app.exit(0)
}
run().catch(async (error) => {
  console.error(error)
  clearTimeout(timeout)
  if (temp) await fs.rm(temp, { recursive: true, force: true }).catch(() => {})
  app.exit(1)
})
