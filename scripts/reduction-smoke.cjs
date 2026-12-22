const { app, dialog } = require('electron')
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
  console.error('Reduction regression timed out')
  app.exit(1)
}, 180000)
async function fixture() {
  const pdf = await PDFDocument.create()
  for (let i = 1; i <= 26; i++) pdf.addPage([594, 774]).drawText('Instructions')
  for (let i = 27; i <= 31; i++) {
    const p = pdf.addPage([594, 774])
    p.drawRectangle({
      x: 27,
      y: 27,
      width: 540,
      height: 720,
      borderColor: rgb(0.6, 0.6, 0.6),
      borderWidth: 0.5,
    })
    if (i === 28 || i === 29) {
      const dx = i === 28 ? 0 : 540
      for (let n = 0; n < 6; n++)
        p.drawLine({
          start: { x: 452 - dx, y: 115 + n * 75 },
          end: { x: 690 - dx, y: 288 + n * 45 },
          thickness: 1,
        })
      p.drawLine({
        start: { x: 536 - dx, y: 523 },
        end: { x: 601 - dx, y: 554 },
        thickness: 1,
      })
    } else p.drawText('Independent ' + i, { x: 110, y: 350 })
  }
  const file = path.join(profile, 'five.pdf')
  await fs.writeFile(file, await pdf.save())
  return file
}
async function run() {
  const local = process.argv[2]
  const file = local || (await fixture())
  const target =
    local && process.argv.includes('--keep-output')
      ? path.resolve('private-patterns')
      : profile
  await fs.mkdir(target, { recursive: true })
  const out = path.join(target, 'reduced-' + Date.now())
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
      `(()=>{const r=document.querySelector('#page-range');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(r,'27-31');r.dispatchEvent(new Event('input',{bubbles:true}))})()`,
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
  const scale = async (value) =>
    js(
      '(()=>{const r=document.querySelector("#scale");Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(r,"' +
        value +
        '");r.dispatchEvent(new Event("input",{bubbles:true}))})()',
    )
  await scale(20)
  await until('document.querySelectorAll(".source-cut").length>0')
  assert.equal(await count(), 1)
  const cuts = () => js('document.querySelectorAll(".source-cut").length')
  const before = await cuts()
  await click('.analyze-joins')
  await until('!!document.querySelector(".join-review")')
  console.log(await js('document.querySelector(".join-review").innerText'))
  assert.ok(
    await js(
      'document.querySelector(".strong-join")?.textContent.includes("28 → 29")',
    ),
  )
  assert.equal(await js('document.querySelector("#use-trim")?.checked'), true)
  await click('.apply-alignment')
  await until(
    '!document.querySelector(".export").disabled && !document.querySelector(".join-review")',
  )
  assert.equal(await cuts(), before - 1)
  await scale(35)
  assert.equal(await count(), 2)
  await scale(60)
  assert.equal(await count(), 5)
  await scale(20)
  await click('#tab-print')
  await click('#source-cuts')
  assert.equal(await cuts(), 0)
  await click('#source-cuts')
  assert.equal(await cuts(), before - 1)
  await click('.preview-export')
  await until(
    '!!document.querySelector(".pdf-preview[open]") && !document.querySelector(".save-preview").disabled',
  )
  assert.equal(
    await js('document.querySelectorAll(".pdf-page-list>button").length'),
    2,
  )
  await click('.pdf-page-list button:nth-child(2)')
  await until(
    '!document.querySelector(".save-preview").disabled && document.querySelector(".pdf-sheet:nth-child(2) canvas").width > 0',
  )
  assert.ok(
    await js(
      '(()=>{const c=document.querySelector(".pdf-sheet:nth-child(2) canvas");return c.width>=1.9*parseFloat(c.style.width)})()',
    ),
  )
  await click('.save-preview')
  await until('!document.querySelector(".pdf-preview")')
  const output = await PDFDocument.load(await fs.readFile(out + '.pdf'))
  assert.equal(output.getPageCount(), 2)
  if (target !== profile) console.log('Private test output', out)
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
  assert.equal(await cuts(), before - 1)
  console.log(
    'Reduction passed. Five pages, partial seam, intact sheet planning, printed cuts, supersampling and project round trip.',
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
