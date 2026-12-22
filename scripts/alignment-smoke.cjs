const { app, dialog, Menu } = require('electron')
const fs = require('node:fs/promises')
const path = require('node:path')
const assert = require('node:assert/strict')
const { PDFDocument, rgb } = require('pdf-lib')
const profile = process.env.SEAM_AND_SCALE_TEST_DATA_DIR
if (!profile) throw Error('Start using scripts/electron.mjs.')
app.setPath('userData', profile)
app.setPath('sessionData', profile)
const { start } = require('../electron/main.cjs')
const timeout = setTimeout(() => {
  console.error('Alignment regression timed out')
  app.exit(1)
}, 180000)
async function fixture() {
  const doc = await PDFDocument.create()
  for (let i = 0; i < 15; i++) doc.addPage([594, 774]).drawText('Instructions')
  for (const [x, y] of [
    [0, 0],
    [540, 0],
    [540, 720],
  ]) {
    const p = doc.addPage([594, 774])
    p.drawRectangle({
      x: 27,
      y: 27,
      width: 540,
      height: 720,
      borderColor: rgb(0.6, 0.6, 0.6),
      borderWidth: 0.5,
    })
    const line = (x1, y1, x2, y2) =>
      p.drawLine({
        start: { x: x1 - x, y: 774 - (y1 - y) },
        end: { x: x2 - x, y: 774 - (y2 - y) },
        thickness: 1,
      })
    for (let n = 0; n < 5; n++) {
      line(452, 115 + n * 75, 690, 288 + n * 45)
      line(670 + n * 83, 630, 798 + n * 56, 863)
    }
    line(536, 523, 601, 554)
    line(736, 700, 880, 790)
  }
  const filename = path.join(profile, 'alignment.pdf')
  await fs.writeFile(filename, await doc.save())
  return filename
}
async function run() {
  const local = process.argv[2]
  const file = local || (await fixture())
  const target =
    local && process.argv.includes('--keep-output')
      ? path.resolve('private-patterns')
      : profile
  await fs.mkdir(target, { recursive: true })
  const out = path.join(target, 'alignment-' + Date.now())
  let selectedFile = file
  dialog.showOpenDialog = async () => ({
    canceled: false,
    filePaths: [selectedFile],
  })
  dialog.showSaveDialog = async (_w, o) => ({
    canceled: false,
    filePath: out + (o.title.includes('project') ? '.seamproject' : '.pdf'),
  })
  const win = await start({ show: false })
  const web = win.webContents
  web.setBackgroundThrottling(false)
  const js = (c) => web.executeJavaScript(c)
  const click = (q) => js(`document.querySelector('${q}').click()`)
  const count = () =>
    js('document.querySelectorAll(".print-boundary-highlight").length')
  async function until(expr) {
    const end = Date.now() + 40000
    while (Date.now() < end) {
      if (await js(expr)) return
      await new Promise((r) => setTimeout(r, 100))
    }
    throw Error(expr + ' failed. ' + (await js('document.body.innerText')))
  }
  async function load() {
    await click('.import')
    await until('!!document.querySelector(".page-selector[open]")')
    await js(
      `(()=>{const r=document.querySelector('#page-range');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(r,'16-18');r.dispatchEvent(new Event('input',{bubbles:true}))})()`,
    )
    await click('.range-input button')
    await click('.selector-apply')
    await until(
      '!document.querySelector(".page-selector") && !document.querySelector(".export").disabled && !!document.querySelector(".source-page")',
    )
  }
  await until('!!document.querySelector(".pattern-canvas")')
  await js('(()=>{window.confirm=()=>true})()')
  await load()
  await click('.highlight-pages')
  assert.equal(await count(), 3)
  assert.equal(await js('!!document.querySelector(".join-review")'), false)
  // A brand-new, untouched import must have the original page boundaries,
  // even when 10 mm printer margins would force extra Letter tiles.
  const paper = () => js('document.querySelector("#paper").value')
  const selectPaper = async (value) =>
    js(
      '(()=>{const paper=document.querySelector("#paper");paper.value="' +
        value +
        '";paper.dispatchEvent(new Event("change",{bubbles:true}))})()',
    )
  assert.equal(await paper(), 'original')
  assert.deepEqual(
    await js(
      '[...document.querySelector("#paper").options].map(o=>o.textContent)',
    ),
    ['Original PDF', 'Letter', 'A4'],
  )
  assert.equal(
    await js('!!document.querySelector("#retile-at-100,#keep-sheets")'),
    false,
  )
  assert.deepEqual(
    await js(
      '[...document.querySelectorAll(".print-boundary-highlight")].map(e=>e.dataset.sheet)',
    ),
    ['A1', 'A2', 'B1'],
  )
  assert.equal(
    await js(
      'document.querySelectorAll(".alignment-guide,.sheet-label").length',
    ),
    0,
  )
  assert.ok(
    await js(
      'document.querySelector(".export-meta").textContent.includes("3 original PDF pages")',
    ),
  )
  await click('.preview-export')
  await until(
    '!!document.querySelector(".pdf-preview[open]") && !document.querySelector(".save-preview").disabled',
  )
  assert.equal(
    await js('document.querySelectorAll(".pdf-page-list>button").length'),
    3,
  )
  await click('.save-preview')
  await until('!document.querySelector(".pdf-preview")')
  const untouched = await PDFDocument.load(await fs.readFile(out + '.pdf'))
  assert.equal(untouched.getPageCount(), 3)
  for (const page of untouched.getPages()) {
    assert.ok(Math.abs(page.getWidth() - 594) < 0.01)
    assert.ok(Math.abs(page.getHeight() - 774) < 0.01)
  }
  console.log(
    'Fresh import saved exactly 3 original pages at 594 × 774 points.',
  )
  await selectPaper('Letter')
  assert.equal(await count(), 9)
  await selectPaper('A4')
  assert.equal(await paper(), 'A4')
  await click('.undo-project')
  assert.equal(await paper(), 'Letter')
  await selectPaper('original')
  assert.equal(await count(), 3)
  const scale = async (value) =>
    js(
      '(()=>{const r=document.querySelector("#scale");Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(r,"' +
        value +
        '");r.dispatchEvent(new Event("input",{bubbles:true}))})()',
    )
  await scale(125)
  assert.equal(await paper(), 'Letter')
  assert.equal(await js('document.querySelector("#paper").options.length'), 2)
  assert.ok((await count()) > 3)
  assert.equal(await js('!!document.querySelector(".sheet-warning")'), false)
  assert.ok(
    await js(
      'document.querySelector(".sheet-summary").textContent.includes("125% scale")',
    ),
  )
  await scale(100)
  assert.equal(await count(), 3)
  assert.equal(await paper(), 'original')
  await click('.analyze-joins')
  await until('!!document.querySelector(".join-review")')
  console.log(await js('document.querySelector(".join-review").innerText'))
  assert.equal(await js('document.querySelectorAll(".strong-join").length'), 2)
  assert.equal(await count(), 3)
  assert.equal(await js('!!document.querySelector("#match-sheets")'), false)
  await click('.apply-alignment')
  await until('!document.querySelector(".export").disabled')
  console.log(await js('document.querySelector(".preview").innerText'))
  assert.equal(await count(), 3)
  assert.deepEqual(
    await js(
      '[...document.querySelectorAll(".print-boundary-highlight")].map(e=>e.dataset.sheet)',
    ),
    ['A1', 'A2', 'B2'],
  )
  assert.ok(
    await js(
      'document.querySelector(".pattern-canvas").getAttribute("aria-label").includes("381.0 mm by 508.0 mm")',
    ),
  )
  if (target !== profile) {
    await js(
      'new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))',
    )
    await fs.writeFile(out + '.png', (await web.capturePage()).toPNG())
    console.log('Private output', out)
  }
  await click('.undo-project')
  assert.equal(await count(), 3)
  await click('.redo-project')
  assert.equal(await count(), 3)
  // Preserving the source grid is enabled here. Scaling past the paper
  // boundary should report the new count without a warning.
  await scale(45)
  assert.equal(await count(), 1)
  assert.ok(await js('!!document.querySelector("#source-cuts")'))
  await scale(145)
  assert.equal(await count(), 9)
  assert.equal(await js('!!document.querySelector(".sheet-warning")'), false)
  assert.equal(
    await js('document.querySelector(".sheet-summary").textContent'),
    'At 145% scale, this pattern will print across 9 sheets. Your requested dimensions are preserved.',
  )
  await scale(100)
  assert.equal(await js('!!document.querySelector(".sheet-summary")'), false)
  await click('.nudge-buttons button:last-child')
  await until('!!document.querySelector(".sheet-warning")')
  assert.ok((await count()) > 3)
  await click('.undo-project')
  assert.equal(await count(), 3)
  await click('.preview-export')
  await until(
    '!!document.querySelector(".pdf-preview[open]") && !document.querySelector(".save-preview").disabled',
  )
  assert.equal(
    await js('document.querySelectorAll(".pdf-page-list>button").length'),
    4,
  )
  await click('.save-preview')
  await until('!document.querySelector(".pdf-preview")')
  assert.equal(
    (await PDFDocument.load(await fs.readFile(out + '.pdf'))).getPageCount(),
    4,
  )
  await click('.save-project-as')
  await until(
    'document.querySelector(".status").textContent.includes("Saved project")',
  )
  await click('.toggle-project-library')
  selectedFile = out + '.seamproject'
  await click('.new-project')
  await until(
    'document.querySelector(".status").textContent.includes("Project loaded")',
  )
  selectedFile = file
  await until(
    'document.querySelector(".export-meta").textContent.includes("3 pattern sheets")',
  )
  assert.equal(await paper(), 'Letter')
  assert.equal(await js('!!document.querySelector("#overlap")'), false)
  Menu.getApplicationMenu().getMenuItemById('preferences').click()
  await until('!!document.querySelector(".preferences[open]")')
  assert.equal(
    await js(
      '!!document.querySelector("#pref-retile-at-100,#pref-keep-sheets")',
    ),
    false,
  )
  for (const id of [
    'pref-align-arrange',
    'pref-align-overlap',
    'pref-align-trim',
  ]) {
    assert.equal(await js(`document.getElementById('${id}').checked`), false)
    await click('#' + id)
  }
  await click('.save-preferences')
  await until('!document.querySelector(".preferences")')
  await load()
  assert.ok(
    await js(
      'document.querySelector(".pattern-canvas").getAttribute("aria-label").includes("381.0 mm by 508.0 mm")',
    ),
  )
  assert.ok(
    await js(
      'document.querySelector(".export-meta").textContent.includes("3 pattern sheets")',
    ),
  )
  await click('.undo-project')
  assert.ok(
    await js(
      'document.querySelector(".pattern-canvas").getAttribute("aria-label").includes("419.1 mm")',
    ),
  )
  console.log(
    'Alignment regression passed. Original grid, review, correctly placed sparse tiles, undo/redo, preview, export, opt-in defaults.',
  )
}
run().then(
  () => {
    clearTimeout(timeout)
    app.exit(0)
  },
  (e) => {
    console.error(e)
    app.exit(1)
  },
)
