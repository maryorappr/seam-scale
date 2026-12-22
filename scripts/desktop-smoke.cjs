// Launches a real hidden Electron window against the production build.
// Only native dialog choices are stubbed; renderer, preload, IPC, PDF import,
// PDF.js worker, export, and filesystem writes use the actual application.
const { app, dialog } = require('electron')
if (process.env.SEAM_AND_SCALE_TEST_DATA_DIR) {
  app.setPath('userData', process.env.SEAM_AND_SCALE_TEST_DATA_DIR)
  app.setPath('sessionData', process.env.SEAM_AND_SCALE_TEST_DATA_DIR)
}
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
}, 90_000)

async function run() {
  temp = await fs.mkdtemp(path.join(os.tmpdir(), 'seam-and-scale-desktop-'))
  const fixture = await PDFDocument.create()
  const page = fixture.addPage([300, 400])
  page.drawText('Seam & Scale desktop smoke fixture', {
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
  await evaluate('(()=>{window.confirm=()=>true})()')
  assert.equal(await evaluate('typeof window.require'), 'undefined')
  assert.equal(
    await evaluate('typeof window.seamAndScale.openProject'),
    'function',
  )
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
  // Exercise explicit Letter tiling and the assembly map at 100%.
  await evaluate(
    '(()=>{const paper=document.querySelector("#paper");paper.value="Letter";paper.dispatchEvent(new Event("change",{bubbles:true}))})()',
  )
  await evaluate('document.querySelector("button.export").click()')
  await until(
    'document.querySelector(".status").textContent.includes("Saved printed-pattern.pdf")',
  )
  const saved = await PDFDocument.load(await fs.readFile(output))
  assert.equal(saved.getPageCount(), 2) // map with calibration + one actual-size tile
  assert.ok(Math.abs(saved.getPage(1).getWidth() - 612) < 1e-8)
  assert.ok(Math.abs(saved.getPage(1).getHeight() - 792) < 1e-8)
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
    'window.seamAndScale.savePdf(new Uint8Array([1,2,3,4,5])).then(() => false, () => true)',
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
  assert.equal(
    await evaluate('document.querySelector("#assembly-mode").value'),
    'grid',
  )
  await evaluate(
    'const initialMode = document.querySelector("#assembly-mode"); initialMode.value="separate"; initialMode.dispatchEvent(new Event("change",{bubbles:true}));',
  )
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
  assert.equal(
    await evaluate(
      'getComputedStyle(document.querySelector(".template-navigation button:disabled")).cursor',
    ),
    'default',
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
  assert.equal(separate.getPageCount(), 2)
  for (const page of separate.getPages())
    assert.deepEqual(page.getSize(), { width: 300, height: 400 })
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
    '!document.querySelector(".page-selector") && !document.querySelector(".template-navigation") && !!document.querySelector(".grid-editor")',
  )
  await evaluate('document.querySelector("button.export").click()')
  await until(
    'document.querySelector(".status").textContent.includes("Saved printed-pattern.pdf")',
  )
  const joined = await PDFDocument.load(await fs.readFile(output))
  assert.equal(joined.getPageCount(), 2) // original pages in the joined workspace
  for (const page of joined.getPages())
    assert.deepEqual(page.getSize(), { width: 300, height: 400 })
  assertTemplatesOnly(joined)
  async function inputValue(id, value) {
    await evaluate(
      `(() => { const e=document.getElementById(${JSON.stringify(id)}); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,${JSON.stringify(String(value))}); e.dispatchEvent(new Event('input',{bubbles:true})); })()`,
    )
  }
  async function selectValue(id, value) {
    await evaluate(
      `(() => { const e=document.getElementById(${JSON.stringify(id)}); e.value=${JSON.stringify(String(value))}; e.dispatchEvent(new Event('change',{bubbles:true})); })()`,
    )
  }
  async function applyGrid(columns, rows) {
    await inputValue('grid-columns', columns)
    await inputValue('grid-rows', rows)
    await evaluate('document.querySelector(".apply-grid").click()')
    await until(
      '!document.querySelector(".export").disabled && document.querySelector(".status").textContent.includes("arrangement updated")',
    )
  }
  assert.equal(
    await evaluate('document.querySelectorAll(".source-page").length'),
    2,
  )
  await inputValue('grid-columns', 1)
  assert.ok(
    await evaluate(
      'document.querySelector(".apply-grid").disabled && document.querySelector("#grid-size-error").textContent.includes("leave 1 page out")',
    ),
  )
  assert.equal(
    await evaluate('document.querySelector("#grid-rows").value'),
    '1',
  )
  assert.equal(
    await evaluate('document.querySelectorAll(".source-page").length'),
    2,
  )
  await applyGrid(1, 2)
  assert.ok(
    await evaluate(
      'document.querySelector(".pattern-canvas").getAttribute("aria-label").includes("105.8 mm by 282.2 mm")',
    ),
  )
  await applyGrid(2, 1)
  assert.ok(
    await evaluate(
      'document.querySelector(".pattern-canvas").getAttribute("aria-label").includes("211.7 mm by 141.1 mm")',
    ),
  )
  // Real Chromium mouse input exercises pointer capture and drag/drop.
  window.show()
  window.focus()
  contents.focus()
  await evaluate(
    'document.querySelector(".pattern-canvas").scrollIntoView({block:"center"})',
  )
  const targets = await evaluate(
    '[...document.querySelectorAll(".source-page")].map(e=>{const r=e.getBoundingClientRect();return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+Math.min(40,r.height/2))}})',
  )
  contents.sendInputEvent({
    type: 'mouseMove',
    x: targets[0].x,
    y: targets[0].y,
  })
  contents.sendInputEvent({
    type: 'mouseDown',
    x: targets[0].x,
    y: targets[0].y,
    button: 'left',
    clickCount: 1,
  })
  await evaluate('new Promise(resolve => requestAnimationFrame(resolve))')
  contents.sendInputEvent({
    type: 'mouseMove',
    x: targets[1].x,
    y: targets[1].y,
    movementX: targets[1].x - targets[0].x,
    movementY: targets[1].y - targets[0].y,
  })
  await evaluate('new Promise(resolve => requestAnimationFrame(resolve))')
  contents.sendInputEvent({
    type: 'mouseUp',
    x: targets[1].x,
    y: targets[1].y,
    button: 'left',
    clickCount: 1,
  })
  await evaluate('new Promise(resolve => requestAnimationFrame(resolve))')
  await until(
    '!document.querySelector(".export").disabled && document.querySelectorAll(".source-page")[0].transform.baseVal.consolidate().matrix.e > 100',
  )
  assert.ok(
    await evaluate(
      'Math.abs(document.querySelectorAll(".source-page")[1].transform.baseVal.consolidate().matrix.e) < 0.01',
    ),
  )
  window.hide()
  await evaluate('document.querySelector(".reset-positions").click()')
  await until(
    '!document.querySelector(".export").disabled && Math.abs(document.querySelectorAll(".source-page")[0].transform.baseVal.consolidate().matrix.e) < 0.01',
  )
  await evaluate('document.querySelector("#snap-pages").click()')
  await evaluate(
    'document.querySelectorAll(".source-page")[0].dispatchEvent(new KeyboardEvent("keydown",{key:"ArrowRight",bubbles:true}))',
  )
  await until(
    '!document.querySelector(".export").disabled && Math.abs(document.querySelectorAll(".source-page")[0].transform.baseVal.consolidate().matrix.e - 1) < 0.01',
  )
  await evaluate('document.querySelector(".reset-positions").click()')
  await until(
    '!document.querySelector(".export").disabled && Math.abs(document.querySelectorAll(".source-page")[0].transform.baseVal.consolidate().matrix.e) < 0.01',
  )
  await evaluate('document.querySelector("#tab-size").click()')
  await selectValue('measurement-unit', 'in')
  assert.ok(
    Math.abs(
      Number(await evaluate('document.querySelector("#width").value')) - 8.3333,
    ) < 0.001,
  )
  await inputValue('width', 10)
  assert.ok(
    Math.abs(
      Number(await evaluate('document.querySelector("#height").value')) -
        6.6667,
    ) < 0.001,
  )
  await evaluate('document.querySelector("#link-dimensions").click()')
  await inputValue('height', 4)
  assert.equal(
    Number(await evaluate('document.querySelector("#width").value')),
    10,
  )
  assert.equal(
    Number(await evaluate('document.querySelector("#height").value')),
    4,
  )
  await selectValue('measurement-unit', 'cm')
  assert.equal(
    Number(await evaluate('document.querySelector("#width").value')),
    25.4,
  )
  assert.equal(
    Number(await evaluate('document.querySelector("#height").value')),
    10.16,
  )
  await selectValue('measurement-unit', 'mm')
  assert.equal(
    Number(await evaluate('document.querySelector("#width").value')),
    254,
  )
  assert.equal(
    Number(await evaluate('document.querySelector("#height").value')),
    101.6,
  )
  await evaluate('document.querySelector(".highlight-pages").click()')
  assert.equal(
    await evaluate(
      'document.querySelector(".highlight-pages").getAttribute("aria-pressed")',
    ),
    'true',
  )
  assert.equal(
    await evaluate(
      'document.querySelectorAll(".source-boundary-highlight").length',
    ),
    2,
  )
  assert.ok(
    await evaluate(
      'document.querySelectorAll(".print-boundary-highlight").length > 0',
    ),
  )
  await evaluate('document.querySelector("#tab-print").click()')
  await inputValue('guide-darkness', 80)
  assert.equal(
    await evaluate(
      'document.querySelector(".alignment-guide").getAttribute("stroke")',
    ),
    'rgb(51, 51, 51)',
  )
  await evaluate('document.querySelector(".highlight-pages").click()')
  assert.equal(
    await evaluate('document.querySelectorAll(".page-highlights").length'),
    0,
  )
  await selectValue('guide-style', 'none')
  assert.ok(
    await evaluate('document.querySelector("#guide-darkness").disabled'),
  )
  assert.equal(
    await evaluate('document.querySelectorAll(".pattern-canvas line").length'),
    0,
  )
  await evaluate('document.querySelector("#sheet-labels").click()')
  assert.equal(
    await evaluate('document.querySelectorAll(".sheet-label").length'),
    0,
  )
  await evaluate('document.querySelector(".export").click()')
  await until(
    'document.querySelector(".status").textContent.includes("Saved printed-pattern.pdf")',
  )
  const stretched = await PDFDocument.load(await fs.readFile(output))
  assert.equal(stretched.getPageCount(), 3)
  assertTemplatesOnly(stretched)
  for (const style of ['crosses', 'dashed', 'corners']) {
    await selectValue('guide-style', style)
    assert.ok(
      await evaluate(
        'document.querySelectorAll(".pattern-canvas line").length > 0',
      ),
    )
  }
  await selectValue('measurement-unit', 'in')
  await evaluate('document.querySelector("#sheet-labels").click()')
  await evaluate('document.querySelector("#snap-pages").click()')
  await capture('print-settings-preview.png')
  await evaluate('document.querySelector("#tab-pattern").click()')
  await capture('workspace-editing-preview.png')
  await fs.mkdir(path.join(__dirname, '../release'), { recursive: true })
  const image = await contents.capturePage()
  await fs.writeFile(
    path.join(__dirname, '../release/desktop-preview.png'),
    image.toPNG(),
  )
  console.log(
    'Desktop smoke test passed: native files, page selection, grid rows/columns, real pointer drag/swap, free positioning, units, unlinked sizing, guide styles/off, and exported content.',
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
