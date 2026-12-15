const { app, dialog, Menu } = require('electron')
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
  const first = pdf.addPage([120 * P, 110 * P])
  const second = pdf.addPage([120 * P, 110 * P])
  const mark = (page, x, y, color) =>
    page.drawRectangle({
      x: (x - 2.5) * P,
      y: (110 - y - 2.5) * P,
      width: 5 * P,
      height: 5 * P,
      color,
    })
  mark(first, 88, 40, rgb(1, 0, 0))
  mark(second, 20, 50, rgb(0, 0, 1))
  mark(first, 30, 40, rgb(0, 1, 0))
  const input = path.join(profile, 'two-pages.pdf')
  const output = path.join(profile, 'piece.pdf')
  const project = path.join(
    profile,
    'Projects',
    'Traced pattern',
    'Project.stitchscale',
  )
  await fs.writeFile(input, await pdf.save())
  dialog.showOpenDialog = async () => ({
    canceled: false,
    filePaths: [input],
  })
  dialog.showSaveDialog = async () => ({
    canceled: false,
    filePath: output,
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
  const canvasWidth = () =>
    js(
      'document.querySelector(".pattern-canvas").getBoundingClientRect().width',
    )
  const fitWidth = await canvasWidth()
  assert.equal(await js('document.querySelector("#zoom").type'), 'range')
  await inputValue('#zoom', 175)
  await until(
    'document.querySelector(".canvas-zoom output").textContent === "175%"',
  )
  assert.ok((await canvasWidth()) > fitWidth * 1.7)
  await click('.fit-canvas')
  assert.equal(await js('document.querySelector("#zoom").value'), '100')
  assert.ok(Math.abs((await canvasWidth()) - fitWidth) < 1)
  const pick = (x, y, s = 1) =>
    js(
      `(()=>{const canvas=document.querySelector('.pattern-canvas');const p=new DOMPoint(10+${x * s},10+${y * s}).matrixTransform(canvas.getScreenCTM());document.querySelector('.point-picker rect').dispatchEvent(new MouseEvent('click',{clientX:p.x,clientY:p.y,bubbles:true}))})()`,
    )
  await button('Align pages by marks')
  await pick(112, 50)
  await pick(125, 58)
  assert.match(
    await js(
      'document.querySelector(".canvas-tool [role=status]").textContent',
    ),
    /Page 2 will move. Page 1 will stay in place/,
  )
  await button('Move page 2')
  await until(
    'document.querySelector(".sheet-warning")?.textContent.includes("off grid")',
  )
  await click('.undo-project')
  await until('!document.querySelector(".sheet-warning")')
  await click('#tab-size')
  await button('Resize by distance')
  await until('!!document.querySelector("#panel-1:not([hidden]) .canvas-tool")')
  await pick(30, 40)
  await pick(90, 40)
  await inputValue('[aria-label="Target distance"]', 90)
  await button('Resize pattern')
  await until('!document.querySelector(".canvas-tool")')
  assert.ok(
    Math.abs(Number(await js('document.querySelector("#scale").value')) - 150) <
      1,
  )
  await click('.undo-project')
  assert.equal(await js('document.querySelector("#scale").value'), '100')
  await click('.toggle-piece-editor')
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
  const picker = '[aria-label="Pattern piece"]'
  assert.equal(
    await js(
      `document.querySelector(${JSON.stringify(picker)}).options[0].textContent`,
    ),
    'Select a piece',
  )
  await inputValue('[aria-label="Piece scale"]', 150)
  await until(
    'document.querySelector(".resized-pattern-piece use")?.getAttribute("transform").startsWith("matrix(1.5 0 0 1.5 ")',
  )
  await js(
    'new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))',
  )
  const frame = await web.capturePage()
  const { width: pixelWidth, height: pixelHeight } = frame.getSize()
  const bitmap = frame.toBitmap()
  assert.equal(bitmap.length, pixelWidth * pixelHeight * 4)
  const canvasPixel = async (x, y) => {
    const position = await js(`(() => {
      const matrix = document.querySelector(".pattern-canvas").getScreenCTM()
      const point = new DOMPoint(${10 + x}, ${10 + y}).matrixTransform(matrix)
      return { x: point.x / innerWidth, y: point.y / innerHeight }
    })()`)
    const pixel =
      (Math.round(position.y * pixelHeight) * pixelWidth +
        Math.round(position.x * pixelWidth)) *
      4
    assert.ok(pixel >= 0 && pixel + 3 < bitmap.length)
    return [bitmap[pixel + 2], bitmap[pixel + 1], bitmap[pixel]]
  }
  const showsRed = ([r, g, b]) => r > 180 && g < 100 && b < 100
  const showsBlue = ([r, g, b]) => b > 180 && r < 100 && g < 100
  const redPixel = await canvasPixel(93, 50)
  assert.ok(
    showsRed(redPixel),
    `Canvas shows the enlarged red artwork (pixel ${redPixel})`,
  )
  assert.ok(
    showsBlue(await canvasPixel(171, 65)),
    'Canvas shows the enlarged blue artwork',
  )
  assert.equal(
    showsRed(await canvasPixel(88, 40)),
    false,
    'Canvas removes the original red artwork',
  )
  assert.equal(
    showsBlue(await canvasPixel(140, 50)),
    false,
    'Canvas removes the original blue artwork',
  )
  await click('.apply-piece')
  await until('!!document.querySelector(".movable-piece")')
  const dragPoint = (x, y) =>
    js(`(() => {
    const matrix = document.querySelector(".pattern-canvas").getScreenCTM()
    const point = new DOMPoint(${10 + x}, ${10 + y}).matrixTransform(matrix)
    return { x: Math.round(point.x), y: Math.round(point.y) }
  })()`)
  const dragStart = await dragPoint(93, 50)
  const dragEnd = await dragPoint(73, 75)
  web.sendInputEvent({ type: 'mouseMove', ...dragStart })
  web.sendInputEvent({
    type: 'mouseDown',
    ...dragStart,
    button: 'left',
    clickCount: 1,
  })
  await js('new Promise(resolve => requestAnimationFrame(resolve))')
  web.sendInputEvent({
    type: 'mouseMove',
    ...dragEnd,
    movementX: dragEnd.x - dragStart.x,
    movementY: dragEnd.y - dragStart.y,
  })
  await until('!!document.querySelector(".dragging-piece")')
  web.sendInputEvent({
    type: 'mouseUp',
    ...dragEnd,
    button: 'left',
    clickCount: 1,
  })
  await until(
    'document.querySelector(".status").textContent.includes("The full PDF uses this position")',
  )
  const placementTransform = () =>
    js(
      'document.querySelector(".resized-pattern-piece use").getAttribute("transform")',
    )
  const moved = await placementTransform()
  await click('.undo-project')
  assert.notEqual(await placementTransform(), moved)
  await click('.redo-project')
  assert.equal(await placementTransform(), moved)
  const rotationHandle = '.piece-rotation-handle'
  const turnStart = await js(`(() => {
    const circle = document.querySelector("${rotationHandle} circle").getBoundingClientRect()
    return { x: Math.round(circle.x + circle.width / 2), y: Math.round(circle.y + circle.height / 2) }
  })()`)
  const turnEnd = await dragPoint(175, 90)
  web.sendInputEvent({ type: 'mouseMove', ...turnStart })
  web.sendInputEvent({
    type: 'mouseDown',
    ...turnStart,
    button: 'left',
    clickCount: 1,
  })
  await js('new Promise(resolve => requestAnimationFrame(resolve))')
  web.sendInputEvent({
    type: 'mouseMove',
    ...turnEnd,
    movementX: turnEnd.x - turnStart.x,
    movementY: turnEnd.y - turnStart.y,
  })
  await until(
    `Math.abs(Number(document.querySelector("${rotationHandle}").getAttribute("aria-valuenow")) - 90) < 3`,
  )
  web.sendInputEvent({
    type: 'mouseUp',
    ...turnEnd,
    button: 'left',
    clickCount: 1,
  })
  await until(
    'document.querySelector(".status").textContent.includes("The full PDF uses this angle")',
  )
  const rotateInput = '[aria-label="Piece rotation"]'
  await js(`document.querySelector(${JSON.stringify(rotateInput)}).focus()`)
  await inputValue(rotateInput, 90)
  await js(
    `document.querySelector(${JSON.stringify(rotateInput)}).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))`,
  )
  await until(
    'document.querySelector(".resized-pattern-piece use").getAttribute("transform").startsWith("matrix(0 1.5 -1.5 0 ")',
  )
  const rotated = await placementTransform()
  await click('.undo-project')
  assert.notEqual(await placementTransform(), rotated)
  await click('.redo-project')
  assert.equal(await placementTransform(), rotated)
  await click('.save-piece')
  await until(
    'document.querySelector(".status").textContent.includes("Saved piece.pdf")',
  )
  const piece = await PDFDocument.load(await fs.readFile(output))
  assert.equal(piece.getPageCount(), 2)
  assert.equal(await js('document.querySelector("#scale").value'), '100')
  await click('.preview-export')
  await until(
    '!!document.querySelector(".pdf-preview[open]") && !document.querySelector(".save-preview").disabled',
  )
  await js('document.querySelectorAll(".pdf-page-list > button")[1].click()')
  await until(
    '!!document.querySelector(".pdf-sheet:nth-child(2) canvas")?.width && !document.querySelector(".save-preview").disabled',
  )
  const colors = await js(`(() => {
    const canvas = document.querySelector(".pdf-sheet:nth-child(2) canvas")
    const context = canvas.getContext("2d")
    const sample = (x, y) => [...context.getImageData(
      Math.round((x + 10) * canvas.width / 215.9),
      Math.round((y + 10) * canvas.height / 279.4),
      1, 1,
    ).data].slice(0, 3)
    return {
      oldRed: sample(88, 40),
      oldBlue: sample(140, 50),
      beforeMoveRed: sample(93, 50),
      beforeMoveBlue: sample(171, 65),
      beforeRotateRed: sample(73, 75),
      beforeRotateBlue: sample(151, 90),
      newRed: sample(136, 42),
      newBlue: sample(121, 120),
      reference: sample(30, 40),
    }
  })()`)
  assert.deepEqual(colors, {
    oldRed: [255, 255, 255],
    oldBlue: [255, 255, 255],
    beforeMoveRed: [255, 255, 255],
    beforeMoveBlue: [255, 255, 255],
    beforeRotateRed: [255, 255, 255],
    beforeRotateBlue: [255, 255, 255],
    newRed: [255, 0, 0],
    newBlue: [0, 0, 255],
    reference: [0, 255, 0],
  })
  await click('.save-preview')
  await until('!document.querySelector(".pdf-preview")')
  assert.ok(
    (await PDFDocument.load(await fs.readFile(output))).getPageCount() > 2,
  )
  await click('.save-project')
  await until('!!document.querySelector("#library-project-name")')
  await inputValue('#library-project-name', 'Traced pattern')
  await click('.confirm-library-save')
  await until(
    '!!document.querySelector(\'[aria-label="Open Traced pattern"]\')',
  )
  const manifest = JSON.parse(
    strFromU8(unzipSync(await fs.readFile(project))['project.json']),
  )
  assert.equal(manifest.pieces[0].outline.length, 4)
  assert.equal(manifest.pieces[0].scalePercent, 150)
  assert.equal(manifest.pieces[0].resizeInPattern, true)
  assert.equal(manifest.pieces[0].rotation, 90)
  assert.ok(Math.abs(manifest.pieces[0].position.x - 76) < 1)
  assert.ok(Math.abs(manifest.pieces[0].position.y - 27) < 1)
  await click('[aria-label="Open Traced pattern"]')
  await until(
    '!document.querySelector(".project-library") && document.querySelector(".status").textContent.includes("Project loaded")',
  )
  if (!(await js('!!document.querySelector(".piece-editor")'))) {
    Menu.getApplicationMenu().getMenuItemById('pieces').click()
  }
  await until('!!document.querySelector(' + JSON.stringify(picker) + ')')
  await js(
    `(() => { const e = document.querySelector(${JSON.stringify(picker)}); e.value = e.options[1].value; e.dispatchEvent(new Event('change', { bubbles: true })); })()`,
  )
  await until(
    'document.querySelector(\'[aria-label="Piece scale"]\')?.value === "150" && !!document.querySelector(".piece-highlight polygon") && !!document.querySelector(".resized-pattern-piece use")',
  )
  assert.equal(await placementTransform(), rotated)
  console.log(
    'Canvas tools passed. Resizing, drag placement and rotation, undo and redo, measured artwork at the new angle in the full PDF, and rotation restored from Projects.',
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
