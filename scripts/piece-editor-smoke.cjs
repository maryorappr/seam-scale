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
  console.error('Piece editor timed out')
  app.exit(1)
}, 90000)

// Three framed sheets form an L. The PDF is normalized to images for
// printing but still contains accurate path geometry for both split shapes.
function framedGrid() {
  const PDFKit = require('pdfkit')
  return new Promise((resolve, reject) => {
    const pdf = new PDFKit({
      size: [300, 400],
      margin: 0,
      ownerPassword: 'fixture',
      permissions: { printing: 'highResolution' },
    })
    const chunks = []
    pdf.on('data', (chunk) => chunks.push(chunk))
    pdf.on('error', reject)
    pdf.on('end', () => resolve(Buffer.concat(chunks)))
    for (const [x, y] of [
      [0, 0],
      [270, 0],
      [270, 370],
    ]) {
      if (x || y) pdf.addPage()
      pdf.rect(15, 15, 270, 370).stroke('#aaaaaa')
      if (!x) {
        pdf.rect(25, 25, 72, 72).stroke('black')
        pdf.fontSize(8).text('TEST SQUARE', 29, 50)
      }
      pdf.save().translate(-x, -y).strokeColor('black')
      pdf.ellipse(260, 180, 115, 55).stroke()
      pdf.ellipse(430, 392, 55, 140).stroke()
      pdf.circle(65, 320, 22).stroke()
      pdf
        .moveTo(260, 54)
        .lineTo(285, 42)
        .lineTo(310, 54)
        .lineTo(285, 66)
        .closePath()
        .stroke()
      pdf.restore()
    }
    pdf.end()
  })
}
async function run() {
  const pdf = await PDFDocument.create()
  const P = 72 / 25.4

  const master = await PDFDocument.create()
  const art = master.addPage([280 * P, 130 * P])
  function box(x, y, w, h, dashed = false) {
    art.drawRectangle({
      x: x * P,
      y: y * P,
      width: w * P,
      height: h * P,
      borderWidth: 1,
      borderColor: rgb(0, 0, 0),
      borderDashArray: dashed ? [4, 2] : [],
    })
  }
  box(20, 50, 240, 60)
  box(24, 54, 232, 52, true)
  box(40, 15, 20, 20)
  art.drawLine({
    start: { x: 30 * P, y: 63 * P },
    end: { x: 220 * P, y: 63 * P },
    thickness: 1,
  })
  art.drawLine({
    start: { x: 20 * P, y: 50 * P },
    end: { x: 260 * P, y: 110 * P },
    thickness: 1,
  })
  art.drawText('Pocket', { x: 60 * P, y: 78 * P, size: 14 })
  // One overlong caption, and two individually valid captions whose
  // combined length with a space exceeds the project name limit.
  art.drawText('A'.repeat(201), { x: 41 * P, y: 22 * P, size: 0.3 })
  art.drawText('B'.repeat(100), { x: 30 * P, y: 88 * P, size: 3 })
  art.drawText('C'.repeat(100), { x: 30 * P, y: 94 * P, size: 3 })
  const shared = await pdf.embedPage(art)
  for (const x of [0, 130])
    pdf.addPage([150 * P, 130 * P]).drawPage(shared, { x: -x * P })
  const input = path.join(profile, 'split.pdf')
  const output = path.join(profile, 'pattern.svg')
  await fs.writeFile(input, await pdf.save())
  dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [input] })
  dialog.showSaveDialog = async () => ({ canceled: false, filePath: output })
  const win = await start({ show: false })
  const web = win.webContents
  web.setBackgroundThrottling(false)
  const js = async (code) => {
    try {
      return await web.executeJavaScript(code)
    } catch (error) {
      throw new Error('Renderer check failed for ' + code, { cause: error })
    }
  }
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
  const inputValue = (selector, value) =>
    js(
      `(()=>{const e=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,${JSON.stringify(String(value))});e.dispatchEvent(new Event('input',{bubbles:true}))})()`,
    )
  await until('!!document.querySelector(".pattern-canvas")')
  await click('.import')
  await until('!!document.querySelector(".page-selector[open]")')
  await click('.select-tail')
  await click('.selector-apply')
  await until('document.querySelectorAll(".source-page").length===2')

  const ready = () =>
    until(
      '!!document.querySelector(".piece-editor") && !document.querySelector(".import").disabled',
    )
  await click('#tab-print')
  const review = async () => {
    await click('.export-formats')
    await click('.export-svg')
    await until(
      'document.querySelector(".svg-preview[open] img")?.naturalWidth>0',
    )
    assert.equal(
      await js('document.querySelectorAll(".svg-items input:checked").length'),
      2,
    )
  }
  await inputValue('#scale', 150)
  await review()
  await click('.size-check summary')
  await click('.save-reference')
  await until(
    'document.querySelector(".svg-preview [role=status]")?.textContent.includes("Saved reference")',
  )
  const reference = await fs.readFile(output, 'utf8')
  assert.match(reference, /width="76\.2mm" height="76\.2mm"/)
  assert.doesNotMatch(reference, /stroke-width/)
  await click('.back-to-pieces')
  await inputValue('#scale', 100)
  await review()
  await click('.select-all input')
  assert.ok(await js('document.querySelector(".save-piece-svg").disabled'))
  await click('.svg-items label:last-child input')
  await click('.save-piece-svg')
  await until('!document.querySelector(".svg-preview")')
  const subset = await fs.readFile(output, 'utf8')
  assert.equal(subset.match(/<path/g).length, 1)
  assert.ok(
    Math.abs(Number(subset.match(/width="([\d.]+)mm"/)[1]) - 20) < 0.0001,
  )
  await ready()
  const count = () =>
    js('document.querySelectorAll(".piece-row svg polygon").length')
  const markers = () => js('document.querySelectorAll(".join-marker").length')
  const status = () => js('document.body.innerText')
  assert.equal(await count(), 2, await status())
  assert.equal(await markers(), 2, await status())
  const toggle = async () => {
    await click('.piece-editor .check-label input')
    await ready()
  }
  await toggle()
  assert.equal(await markers(), 0)
  assert.equal(await count(), 3)
  await toggle()
  assert.equal(await markers(), 2, await status())
  await click('.undo-joins')
  await ready()
  assert.equal(await count(), 3)
  await click('.manual-join')
  await until('!!document.querySelector(".join-dialog[open]")')
  const pickMark = (i, x) =>
    js(`(()=>{
    const page=document.querySelectorAll('.join-sheet')[${i}]
    const p=new DOMPoint(${x},50).matrixTransform(page.getScreenCTM())
    page.dispatchEvent(new MouseEvent('click',{clientX:p.x,clientY:p.y,bubbles:true}))
  })()`)
  await pickMark(0, 140)
  assert.ok(await js('document.querySelector(".apply-page-join").disabled'))
  await pickMark(1, 10)
  await until(
    '!!document.querySelector(".join-dialog input[type=checkbox]:checked")',
  )
  assert.ok(
    Math.abs(
      (await js(
        'document.querySelector(\'[aria-label="Page offset x"]\').value',
      )) - 130,
    ) < 1,
  )
  await inputValue('[aria-label="Page offset x"]', 130)
  await inputValue('[aria-label="Page offset y"]', 0)
  await button('Preview overlay')
  await click('.apply-page-join')
  await until('!document.querySelector(".join-dialog")')
  assert.equal(await count(), 2, await status())
  assert.equal(await markers(), 2)
  await click('.undo-project')
  await until('document.querySelectorAll(".piece-row").length===3')
  await click('.redo-project')
  await until('document.querySelectorAll(".join-marker").length===2')
  await button('Find pieces')
  await ready()
  assert.equal(await count(), 2)
  const shapes = () =>
    js(
      'Array.from(document.querySelectorAll(".piece-row polygon"),el=>el.getAttribute("points"))',
    )
  const names = () =>
    js(
      'Array.from(document.querySelectorAll(".piece-info strong"), el=>el.textContent)',
    )
  assert.deepEqual(await names(), ['Piece 1', 'Piece 2'])
  const original = await shapes()
  const firstWidth = () =>
    js('document.querySelector(".piece-row svg").viewBox.baseVal.width')
  assert.ok(Math.abs((await firstWidth()) - 240) < 0.001)
  assert.equal(await js('document.querySelectorAll(".piece-joined").length'), 1)
  await click('.piece-row')
  assert.equal(
    await js(
      'document.querySelector(".piece-row").getAttribute("aria-pressed")',
    ),
    'true',
  )
  await click('.piece-row')
  {
    const save = async (...layers) => {
      await review()
      for (const i of layers)
        await js(
          'document.querySelectorAll(".layer-options input")[' +
            i +
            '].click()',
        )
      await click('.save-piece-svg')
      await ready()
      assert.match(await status(), /for Cricut at/)
      return fs.readFile(output, 'utf8')
    }
    const cut = await save()
    assert.equal(cut.match(/<path/g).length, 2)
    const [w, h] = cut
      .match(/width="([\d.]+)mm" height="([\d.]+)mm"/)
      .slice(1)
      .map(Number)
    assert.ok(Math.abs(w - 240) < 0.001 && Math.abs(h - 95) < 0.001, cut)
    const seams = await save(1)
    assert.match(seams, /id="seam"/)
    assert.doesNotMatch(seams, /markings/)
    assert.ok(seams.match(/M /g).length > 100)
    const all = await save(1, 2)
    assert.equal(all.split('\n')[0], cut.split('\n')[0])
    if (process.env.PIECE_FIXTURES) {
      await fs.mkdir(process.env.PIECE_FIXTURES, { recursive: true })
      await fs.writeFile(
        path.join(process.env.PIECE_FIXTURES, 'Reference-150-percent.svg'),
        reference,
      )
      await fs.copyFile(
        input,
        path.join(process.env.PIECE_FIXTURES, 'Two-page-pocket.pdf'),
      )
      await fs.writeFile(
        path.join(process.env.PIECE_FIXTURES, 'Pocket-all-layers.svg'),
        all,
      )
    }
    assert.ok(
      all.split('id="markings"')[1].match(/M /g).length >= 7,
      all.slice(-500),
    )
    assert.doesNotMatch(await save(0, 1, 2), /id="outline"/)
  }
  const drag = async (points) => {
    const coords = await js(`(${JSON.stringify(points)}).map(([x,y])=>{
      const p=new DOMPoint(x+10,y+10).matrixTransform(document.querySelector(".pattern-canvas").getScreenCTM())
      return {x:Math.round(p.x),y:Math.round(p.y)}
    })`)

    web.sendInputEvent({ type: 'mouseMove', ...coords[0] })
    web.sendInputEvent({
      type: 'mouseDown',
      ...coords[0],
      button: 'left',
      clickCount: 1,
    })
    for (const p of coords.slice(1)) {
      await js('new Promise(resolve=>requestAnimationFrame(resolve))')
      web.sendInputEvent({
        type: 'mouseMove',
        ...p,
        modifiers: ['leftButtonDown'],
      })
    }
    await js('new Promise(resolve=>requestAnimationFrame(resolve))')
    web.sendInputEvent({
      type: 'mouseUp',
      ...coords.at(-1),
      button: 'left',
      clickCount: 1,
    })
    await js('new Promise(resolve=>requestAnimationFrame(resolve))')
  }
  await button('Trace piece')
  const snap = '.canvas-tool input[type=checkbox]'
  const firstY = () =>
    js('Number(document.querySelector(".trace-node").getAttribute("cy"))')
  await drag([[55, 21]])
  await until('document.querySelectorAll(".trace-node").length===1')
  assert.ok(Math.abs((await firstY()) - 20) < 0.01)
  await button('Undo point')
  await click(snap)
  await drag([[55, 22]])
  assert.ok(Math.abs((await firstY()) - 22) < 0.8)
  await button('Undo point')
  await click(snap)
  await drag([
    [21, 21],
    [259, 21],
    [259, 79],
    [21, 79],
    [21, 21],
  ])
  await until('document.querySelectorAll(".trace-node").length===4')
  await button('Close outline')
  assert.equal(await count(), 2)
  await until('!!document.querySelector(".piece-highlight")')
  await js(
    'new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))',
  )
  if (process.env.PIECE_SCREENSHOT)
    await fs.writeFile(
      process.env.PIECE_SCREENSHOT,
      (await web.capturePage()).toPNG(),
    )
  await button('Edit outline')
  await drag([
    [20, 20],
    [24, 29],
  ])

  await button('Apply outline')
  assert.notDeepEqual(await shapes(), original)
  await inputValue('[aria-label="Piece scale"]', 75)
  await click('.apply-piece')
  const reduced = await shapes()
  assert.ok(Math.abs((await firstWidth()) - 180) < 0.01)
  await click('.delete-piece')
  assert.equal(await count(), 1)
  assert.equal(await js('document.querySelectorAll(".piece-target").length'), 1)
  await click('.undo-project')
  assert.deepEqual(await shapes(), reduced)
  await button('Trace piece')
  await drag([
    [120, 95],
    [135, 90],
    [155, 98],
    [140, 115],
    [110, 110],
  ])
  await until('document.querySelectorAll(".trace-node").length>=4')
  await button('Close outline')
  assert.equal(await count(), 3)
  const edited = await shapes()
  const editedNames = await names()
  await click('.save-project')
  await until('!!document.querySelector("#library-project-name")')
  await inputValue('#library-project-name', 'Edited pieces')
  await click('.confirm-library-save')
  const open = '[aria-label="Open Edited pieces"]'
  await until('!!document.querySelector(' + JSON.stringify(open) + ')')
  await click(open)
  await until(
    '!document.querySelector(".project-library") && document.querySelector(".status").textContent.includes("Project loaded")',
  )
  await click('#tab-pieces')
  await ready()
  await until('document.querySelectorAll(".join-marker").length>=2')
  assert.equal(await count(), 3)
  assert.deepEqual(await shapes(), edited)
  assert.deepEqual(await names(), editedNames)
  await click('#tab-pattern')
  await fs.writeFile(input, await framedGrid())
  await click('.import')
  await until('!!document.querySelector(".page-selector[open]")')
  await click('.select-tail')
  await click('.selector-apply')
  await until(
    'document.querySelectorAll(".source-page").length===3 && !document.querySelector(".import").disabled',
  )
  await js(
    'document.querySelectorAll(".source-page")[2].dispatchEvent(new KeyboardEvent("keydown",{key:"ArrowRight",bubbles:true}))',
  )
  await until(
    'document.querySelectorAll(".source-page")[2].transform.baseVal.consolidate().matrix.e>100',
  )
  await click('#tab-pieces')
  await ready()
  assert.equal(await count(), 3, await status())
  assert.equal(await markers(), 4)
  assert.equal(await js('document.querySelectorAll(".piece-joined").length'), 2)
  const widths = await js(
    'Array.from(document.querySelectorAll(".piece-row svg"),svg=>svg.viewBox.baseVal.width).sort((a,b)=>a-b)',
  )
  for (const [i, pt] of [44, 110, 230].entries())
    assert.ok(Math.abs(widths[i] - pt / P) < 0.1, JSON.stringify(widths))
  const joined = await shapes()
  await toggle()
  assert.equal(await markers(), 0)
  await toggle()
  assert.deepEqual(await shapes(), joined)
  // Outlined lettering can exceed 100k sampled segments before the cut
  // paths appear. A pale placement guide shares vertices with the cut.
  const dense = await PDFDocument.create()
  const sheet = dense.addPage([612, 792])
  for (let i = 0; i < 1100; i++)
    sheet.drawCircle({
      x: 35 + (i % 40) * 13,
      y: 40 + Math.floor(i / 40) * 13,
      size: 4,
    })
  sheet.drawRectangle({
    x: 20,
    y: 20,
    width: 540,
    height: 380,
    borderWidth: 1,
    borderColor: rgb(0, 0, 0),
  })
  sheet.drawCircle({
    x: 210,
    y: 570,
    size: 80,
    borderWidth: 1,
    borderColor: rgb(0, 0, 0),
  })
  sheet.drawCircle({
    x: 250,
    y: 570,
    size: 120,
    borderWidth: 1,
    borderColor: rgb(0.78, 0.78, 0.78),
  })
  await click('#tab-pattern')
  // Replacing the edited grid prompts for confirmation even in a hidden window.
  await js('void (window.confirm = () => true)')
  await fs.writeFile(input, await dense.save())
  await click('.import')
  await until(
    'document.querySelectorAll(".source-page").length===1 && !document.querySelector(".import").disabled',
  )
  await click('#tab-pieces')
  await ready()
  assert.equal(await count(), 2, await status())
  assert.ok(
    await js(
      'Array.from(document.querySelectorAll(".piece-row svg")).some(svg=>Math.abs(svg.viewBox.baseVal.width-160*25.4/72)<0.2)',
    ),
  )
  console.log(
    'Piece editor passed. Verified joins, outline thumbnails, SVG selection, snapping, correction, scaling, delete, undo and freehand drawing.',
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
