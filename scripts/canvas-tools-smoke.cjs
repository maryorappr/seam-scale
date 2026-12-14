const { app, dialog } = require('electron')
const fs = require('node:fs/promises')
const path = require('node:path')
const assert = require('node:assert/strict')
const { PDFDocument, rgb } = require('pdf-lib')
const { unzipSync, strFromU8 } = require('fflate')
const profile = process.env.STITCHSCALE_TEST_DATA_DIR
if (!profile) throw Error('Start using scripts/electron.mjs.')
app.setPath('userData', profile)
app.setPath('sessionData', profile)
const { start } = require('../electron/main.cjs')
const timeout = setTimeout(() => {
  console.error('Canvas tools timed out')
  app.exit(1)
}, 90000)

async function run() {
  const pdf = await PDFDocument.create()
  const P = 72 / 25.4
  for (const color of [rgb(1, 0, 0), rgb(0, 0, 1)]) {
    const page = pdf.addPage([120 * P, 110 * P])
    page.drawRectangle({
      x: 10 * P,
      y: 10 * P,
      width: 100 * P,
      height: 80 * P,
      color,
    })
  }
  const input = path.join(profile, 'two-pages.pdf')
  const output = path.join(profile, 'piece.pdf')
  const project = path.join(profile, 'piece.stitchscale')
  await fs.writeFile(input, await pdf.save())
  dialog.showOpenDialog = async (_, opts) => ({
    canceled: false,
    filePaths: [opts.title.includes('project') ? project : input],
  })
  dialog.showSaveDialog = async (_, opts) => ({
    canceled: false,
    filePath: opts.title.includes('project') ? project : output,
  })
  const win = await start({ show: false })
  const web = win.webContents
  web.setBackgroundThrottling(false)
  const js = (code) => web.executeJavaScript(code)
  async function until(expression) {
    const end = Date.now() + 25000
    while (Date.now() < end) {
      if (await js(expression)) return
      await new Promise((resolve) => setTimeout(resolve, 60))
    }
    throw Error(
      expression + ' failed. ' + (await js('document.body.innerText')),
    )
  }
  const click = (selector) =>
    js('document.querySelector(' + JSON.stringify(selector) + ').click()')
  const button = (label) =>
    js(
      'Array.from(document.querySelectorAll("button")).find(b=>b.textContent.trim()===' +
        JSON.stringify(label) +
        ').click()',
    )
  const number = (selector, value) =>
    js(
      `(()=>{const e=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,${JSON.stringify(String(value))});e.dispatchEvent(new Event('input',{bubbles:true}))})()`,
    )
  await until('!!document.querySelector(".pattern-canvas")')
  await click('.import')
  await until('!!document.querySelector(".page-selector[open]")')
  await click('.select-tail')
  await click('.selector-apply')
  await until('document.querySelectorAll(".source-page").length===2')
  await button('Pan')
  assert.equal(await js('document.querySelector("#zoom").value'), '150')
  const axis = await js(
    '(()=>{const stage=document.querySelector(".preview-stage");return stage.scrollWidth>stage.clientWidth?"x":"y"})()',
  )
  const stage = await js(
    '(()=>{const r=document.querySelector(".preview-stage").getBoundingClientRect();return {x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2)}})()',
  )
  const shifted = {
    x: stage.x - (axis === 'x' ? 65 : 0),
    y: stage.y - (axis === 'y' ? 65 : 0),
  }
  web.sendInputEvent({
    type: 'mouseDown',
    button: 'left',
    clickCount: 1,
    ...stage,
  })
  web.sendInputEvent({ type: 'mouseMove', button: 'left', ...shifted })
  web.sendInputEvent({
    type: 'mouseUp',
    button: 'left',
    clickCount: 1,
    ...shifted,
  })
  await until(
    'document.querySelector(".preview-stage").scroll' +
      (axis === 'x' ? 'Left' : 'Top') +
      '>0',
  )
  await button('Pan')
  await js(
    '(()=>{const e=document.querySelector("#zoom");e.value="100";e.dispatchEvent(new Event("change",{bubbles:true}))})()',
  )
  const pick = (x, y, s = 1) =>
    js(
      `(()=>{const canvas=document.querySelector('.pattern-canvas');const p=new DOMPoint(10+${x * s},10+${y * s}).matrixTransform(canvas.getScreenCTM());document.querySelector('.point-picker rect').dispatchEvent(new MouseEvent('click',{clientX:p.x,clientY:p.y,bubbles:true}))})()`,
    )
  await button('Match page marks')
  await pick(112, 50)
  await pick(125, 58)
  await button('Align pages')
  await until(
    'document.querySelector(".sheet-warning")?.textContent.includes("off grid")',
  )
  await click('.undo-project')
  await until('!document.querySelector(".sheet-warning")')
  await button('Resize by distance')
  await pick(30, 40)
  await pick(90, 40)
  await number('[aria-label="Target distance"]', 90)
  await button('Resize pattern')
  await until('!document.querySelector(".canvas-tool")')
  assert.ok(
    Math.abs(Number(await js('document.querySelector("#scale").value')) - 150) <
      1,
  )
  await click('.undo-project')
  assert.equal(await js('document.querySelector("#scale").value'), '100')
  web.send('pattern:command', 'pieces')
  await until('!!document.querySelector(".piece-editor")')
  await button('Trace piece')
  await pick(78, 20)
  await pick(162, 20)
  await pick(155, 70)
  await pick(90, 80)
  await button('Close outline')
  await until('!!document.querySelector(".piece-highlight polygon")')
  assert.match(
    await js('document.querySelector(".piece-form .hint").textContent'),
    /1, 2/,
  )
  await number('[aria-label="Piece scale"]', 150)
  await click('.apply-piece')
  await click('.save-piece')
  await until(
    'document.querySelector(".status").textContent.includes("Saved piece.pdf")',
  )
  const piece = await PDFDocument.load(await fs.readFile(output))
  assert.equal(piece.getPageCount(), 2)
  assert.equal(await js('document.querySelector("#scale").value'), '100')
  await click('.save-project')
  await until(
    'document.querySelector(".status").textContent.includes("Saved project")',
  )
  const manifest = JSON.parse(
    strFromU8(unzipSync(await fs.readFile(project))['project.json']),
  )
  assert.equal(manifest.pieces[0].outline.length, 4)
  assert.equal(manifest.pieces[0].scalePercent, 150)
  await click('.open-project')
  await until(
    'document.querySelector(".status").textContent.includes("Project loaded")',
  )
  console.log(
    'Canvas tools passed. Drag panning, page registration and undo, two-point resizing, tracing across pages, separate export and project reopen.',
  )
}

run().then(
  () => {
    clearTimeout(timeout)
    app.exit(0)
  },
  (error) => {
    console.error(error)
    app.exit(1)
  },
)
