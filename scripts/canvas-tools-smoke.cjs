const { app, dialog, Menu } = require('electron')
const fs = require('node:fs/promises')
const path = require('node:path')
const assert = require('node:assert/strict')
const { PDFDocument, rgb } = require('pdf-lib')
const { unzipSync, strFromU8 } = require('fflate')
const profile = process.env.SEAM_AND_SCALE_TEST_DATA_DIR
if (!profile) throw Error('Start using scripts/electron.mjs.')
app.setPath('userData', profile)
app.setPath('sessionData', profile)
const { start } = require('../electron/main.cjs')
const timeout = setTimeout(() => {
  console.error('Canvas tools timed out')
  app.exit(1)
}, 180000)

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
  mark(first, 113.5, 86, rgb(1, 0, 0))
  mark(second, 6.5, 94, rgb(0, 0, 1))
  const input = path.join(profile, 'two-pages.pdf')
  const output = path.join(profile, 'piece.pdf')
  const sheetOutput = path.join(profile, 'selected-sheet.pdf')
  const svgOutput = path.join(profile, 'cut-outline')
  const project = path.join(
    profile,
    'Projects',
    'Traced pattern',
    'Project.seamproject',
  )
  await fs.writeFile(input, await pdf.save())
  let inputFile = input
  let cancelOpen = false
  let cancelSave = false
  let savePath = output
  dialog.showOpenDialog = async () => ({
    canceled: cancelOpen,
    filePaths: cancelOpen ? [] : [inputFile],
  })
  let cancelSvg = false
  let svgSaveCount = 0
  dialog.showSaveDialog = async (_window, options) => {
    if (options.title === 'Save Cricut SVG') {
      assert.equal(options.filters[0].extensions[0], 'svg')
      assert.match(options.defaultPath, /^Pattern - .+ mm\.svg$/)
      return cancelSvg
        ? { canceled: true }
        : { canceled: false, filePath: `${svgOutput}-${++svgSaveCount}` }
    }
    return { canceled: cancelSave, filePath: cancelSave ? undefined : savePath }
  }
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
  await until(
    '!!document.querySelector(".pattern-canvas") && !document.querySelector(".import").disabled',
  )
  await js('void (window.confirm = () => true)')
  cancelOpen = true
  await click('.import')
  await until(
    'document.querySelector(".status").textContent.includes("Open canceled") && !document.querySelector(".import").disabled',
  )
  cancelOpen = false
  await click('.import')
  await until('!!document.querySelector(".page-selector[open]")')
  await click('.select-tail')
  await click('.selector-apply')
  await until('document.querySelectorAll(".source-page").length===2')
  const sourceName = await js(
    'document.querySelector(".source strong").textContent',
  )
  const sourceDimensions = await js(
    'document.querySelector(".pattern-readout span").textContent',
  )
  inputFile = path.join(profile, 'invalid.png')
  await fs.writeFile(inputFile, 'not a PNG')
  await click('.import')
  await until(
    'document.querySelector("[role=alert]")?.textContent.includes("valid PNG or JPEG") && !document.querySelector(".import").disabled',
  )
  assert.equal(
    await js('document.querySelector(".source strong").textContent'),
    sourceName,
  )
  assert.equal(
    await js('document.querySelector(".pattern-readout span").textContent'),
    sourceDimensions,
  )
  assert.equal(await js('document.querySelectorAll(".source-page").length'), 2)
  inputFile = input
  await click('.import')
  await until('!!document.querySelector(".page-selector[open]")')
  await click('.selector-cancel')
  await until(
    '!document.querySelector(".page-selector") && !document.querySelector(".import").disabled',
  )
  assert.equal(await js('document.querySelectorAll(".source-page").length'), 2)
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
  await button('Pan')
  assert.equal(await js('document.querySelector("#zoom").value'), '150')
  await js(`(() => {
    const stage = document.querySelector('.preview-stage')
    const key = stage.scrollWidth > stage.clientWidth ? 'ArrowRight' : 'ArrowDown'
    stage.focus()
    stage.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
  })()`)
  await until(`(() => {
    const stage = document.querySelector('.preview-stage')
    return stage.scrollLeft > 0 || stage.scrollTop > 0
  })()`)
  await button('Pan')
  await click('.fit-canvas')
  const pick = (x, y, altKey = false) =>
    js(
      `(() => {
        const canvas = document.querySelector('.pattern-canvas')
        const matrix = canvas.getScreenCTM()
        const p = new DOMPoint(10 + ${x}, 10 + ${y}).matrixTransform(matrix)
        const event = new MouseEvent('click', {
          clientX: p.x, clientY: p.y, bubbles: true, altKey: ${altKey},
        })
        document.querySelector('.point-picker rect').dispatchEvent(event)
        // Use the browser's actual event coordinates after CSS pixel rounding.
        const picked = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse())
        return [picked.x - 10, picked.y - 10]
      })()`,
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
  await button('Join at overlap midpoint')
  await until(
    'document.querySelectorAll(".source-page image[mask]").length === 2',
  )
  await click('.undo-project')
  await until('!document.querySelector(".source-page image[mask]")')
  await click('.undo-project')
  await until('!document.querySelector(".sheet-warning")')
  await click('#tab-size')
  await button('Resize by distance')
  await until('!!document.querySelector("#panel-1:not([hidden]) .canvas-tool")')
  const keyPick = (key, modifiers = {}) =>
    js(`(() => {
      const picker = document.querySelector('[aria-label="Canvas point picker"]')
      picker.dispatchEvent(new KeyboardEvent('keydown', {
        key: ${JSON.stringify(key)}, bubbles: true, ...${JSON.stringify(modifiers)},
      }))
    })()`)
  const selectedPoints = () =>
    js(
      'document.querySelector(".point-picker polyline").getAttribute("points")',
    )
  await js(
    'document.querySelector(\'[aria-label="Canvas point picker"]\').focus()',
  )
  await until(
    'document.activeElement.getAttribute("aria-label") === "Canvas point picker"',
  )
  await keyPick('Enter')
  assert.equal(await selectedPoints(), '120,55')
  await keyPick('ArrowRight', { shiftKey: true })
  await keyPick('Enter')
  assert.equal(await selectedPoints(), '120,55 130,55')
  await keyPick('Backspace')
  assert.equal(await selectedPoints(), '120,55')
  await keyPick('Escape')
  assert.equal(
    await js('document.activeElement.textContent'),
    'Resize by distance',
  )
  await button('Resize by distance')
  await pick(30, 40)
  await pick(30, 40)
  await inputValue('[aria-label="Target distance"]', 90)
  await until(
    'document.querySelector(".canvas-tool [role=status]").textContent.includes("distinct")',
  )
  assert.equal(
    await js('document.querySelector(".canvas-tool form button").disabled'),
    true,
  )
  await button('Undo point')
  await pick(90, 40)
  await inputValue('[aria-label="Target distance"]', 0)
  await until(
    'document.querySelector(".canvas-tool [role=status]").textContent.includes("positive")',
  )
  assert.equal(await js('document.querySelector("#scale").value'), '100')
  await js(
    `document.querySelector('[aria-label="Target distance"]').dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true}))`,
  )
  await until('!document.querySelector(".canvas-tool")')
  assert.equal(await js('document.querySelector("#scale").value'), '100')
  await button('Resize by distance')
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
  await until(
    '!!document.querySelector(".piece-editor") && !document.querySelector(".import").disabled',
  )
  await button('Trace piece')
  await until(
    'document.querySelector(".canvas-tool label .hint")?.textContent.includes("Hold Alt")',
  )
  await pick(89, 44)
  const snapped = await js(
    'document.querySelector(".point-picker polyline").getAttribute("points").split(",").map(Number)',
  )
  assert.ok(Math.abs(snapped[1] - 42.5) < 0.01)
  await button('Undo point')
  const expectedFree = await pick(89, 44, true)
  const free = await js(
    'document.querySelector(".point-picker polyline").getAttribute("points").split(",").map(Number)',
  )
  assert.ok(
    Math.hypot(free[0] - expectedFree[0], free[1] - expectedFree[1]) < 0.01,
    `Alt places a free point instead of snapping (got ${free}, snapped ${snapped})`,
  )
  await button('Undo point')
  assert.ok(free[1] > snapped[1] + 0.5)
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
  const picker = '.piece-row'
  assert.equal(
    await js('document.querySelector(".piece-row strong").textContent'),
    'Piece 1',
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
  await js(
    `document.querySelector("${rotationHandle}").dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', shiftKey: true, bubbles: true }))`,
  )
  await until(
    `Number(document.querySelector("${rotationHandle}").getAttribute("aria-valuenow")) === 105`,
  )
  await click('.undo-project')
  assert.equal(await placementTransform(), rotated)
  const selectedBounds = () =>
    js(
      '(()=>{const b=document.querySelector(".piece-highlight polygon").getBBox();return [b.width,b.height]})()',
    )
  const originalSize = await selectedBounds()
  await js(require('./load-line-pes.cjs'))
  await until('!!document.querySelector(".pes-piece input")')
  await click('.pes-piece input')
  const pesScale = 'document.querySelector(".embroidery input[type=number]")'
  await until(pesScale + '.disabled && ' + pesScale + '.value === "150"')
  await click('.pes-piece input')
  await until('!' + pesScale + '.disabled && ' + pesScale + '.value === "150"')
  await click('.embroidery-title button')
  let cutSvg
  async function review() {
    await click('.export-formats')
    await click('.export-svg')
    await until('!!document.querySelector(".svg-preview[open]")')
  }
  {
    await review()
    cancelSvg = true
    await click('.save-piece-svg')
    await until(
      'document.querySelector(".status").textContent === "SVG save canceled."',
    )
    await assert.rejects(fs.stat(svgOutput + '-1.svg'), { code: 'ENOENT' })
    cancelSvg = false
  }
  async function saveCutSvg() {
    if (!(await js('!!document.querySelector(".svg-preview")'))) await review()
    const next = svgSaveCount + 1
    await click('.save-piece-svg')
    await until(
      `!document.querySelector(".svg-preview") && document.querySelector(".status").textContent.includes("for Cricut at")`,
    )
    return fs.readFile(`${svgOutput}-${next}.svg`, 'utf8')
  }
  {
    cutSvg = await saveCutSvg()
    const svgBounds = await js(`(() => {
    const svg = new DOMParser().parseFromString(${JSON.stringify(cutSvg)}, 'image/svg+xml').documentElement
    document.body.append(svg)
    try {
      const path = svg.querySelector('path')
      const { x, y, width, height } = path.getBBox()
      const expected = document.querySelector('.piece-highlight polygon').getBBox()
      return {
        count: svg.children.length,
        closed: path.getAttribute('d').endsWith(' Z'),
        size: [svg.width.baseVal.value, svg.height.baseVal.value].map(px => px * 25.4 / 96),
        bounds: [x, y, width, height],
        expected: [expected.width, expected.height],
      }
    } finally {
      svg.remove()
    }
  })()`)
    assert.equal(svgBounds.count, 1)
    assert.equal(svgBounds.closed, true)
    assert.deepEqual(svgBounds.bounds.slice(0, 2), [0, 0])
    for (const [axis, size] of svgBounds.expected.entries()) {
      assert.ok(Math.abs(svgBounds.size[axis] - size) < 0.0001)
      assert.ok(Math.abs(svgBounds.bounds[axis + 2] - size) < 0.0001)
    }
  }
  await click('.save-piece')
  await until(
    'document.querySelector(".status").textContent.includes("Saved piece.pdf")',
  )
  const piece = await PDFDocument.load(await fs.readFile(output))
  assert.equal(piece.getPageCount(), 2)
  assert.equal(await js('document.querySelector("#scale").value'), '100')
  await click('#tab-print')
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
  cancelSave = true
  await click('.save-sheet')
  await until(
    'document.querySelector(".status").textContent.includes("Save canceled") && !document.querySelector(".save-sheet").disabled',
  )
  assert.equal(await js('!!document.querySelector(".pdf-preview[open]")'), true)
  cancelSave = false
  savePath = path.join(profile, 'missing-directory', 'cannot-save.pdf')
  await click('.save-sheet')
  await until(
    'document.querySelector(".pdf-preview [role=alert]")?.textContent.includes("ENOENT") && !document.querySelector(".save-sheet").disabled',
  )
  assert.equal(
    await js('document.querySelector(".save-preview").disabled'),
    false,
  )
  savePath = sheetOutput
  await click('.save-sheet')
  await until(
    'document.querySelector(".pdf-preview footer [role=status]").textContent.includes("Saved ") && !document.querySelector(".save-sheet").disabled',
  )
  const selectedSheet = await PDFDocument.load(await fs.readFile(sheetOutput))
  assert.equal(selectedSheet.getPageCount(), 1)
  assert.ok(Math.abs(selectedSheet.getPage(0).getWidth() / P - 215.9) < 0.001)
  assert.ok(Math.abs(selectedSheet.getPage(0).getHeight() / P - 279.4) < 0.001)
  savePath = output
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
  await until(
    '!!document.querySelector(".piece-row") && !document.querySelector(".import").disabled',
  )
  await click(picker)
  await until(
    'document.querySelector(\'[aria-label="Piece scale"]\')?.value === "150" && !!document.querySelector(".piece-highlight polygon") && !!document.querySelector(".resized-pattern-piece use")',
  )
  assert.equal(await placementTransform(), rotated)
  assert.equal(await saveCutSvg(), cutSvg)
  await click('#link-dimensions')
  await inputValue('#scale', 80)
  await inputValue('[aria-label="Piece scale"]', 120)
  const [shownWidth, shownHeight] = await selectedBounds()
  assert.ok(Math.abs(shownWidth - originalSize[0] * 0.64) < 0.001)
  assert.ok(Math.abs(shownHeight - originalSize[1] * 0.8) < 0.001)
  {
    const resizedSvg = await saveCutSvg()
    const [widthMm, heightMm] = resizedSvg
      .match(/width="([\d.]+)mm" height="([\d.]+)mm"/)
      .slice(1)
      .map(Number)
    assert.ok(Math.abs(widthMm - originalSize[0] * 0.64) < 0.0001)
    assert.ok(Math.abs(heightMm - originalSize[1] * 0.8) < 0.0001)
  }
  await inputValue('[aria-label="Piece scale"]', 150)
  await click('.undo-project')
  await click('.undo-project')
  await until(
    '!document.querySelector(".project-toolbar strong").textContent.includes("Unsaved changes")',
  )
  for (const format of ['png', 'jpeg']) {
    inputFile = path.join(profile, 'scan.' + format)
    const image = await js(`(() => {
      const canvas = document.createElement('canvas')
      canvas.width = 400
      canvas.height = 300
      const context = canvas.getContext('2d')
      context.fillStyle = 'white'
      context.fillRect(0, 0, 400, 300)
      context.beginPath()
      context.moveTo(40, 40)
      context.lineTo(360, 120)
      context.stroke()
      context.lineWidth = 3
      context.strokeRect(60,160,170,90)
      return canvas.toDataURL('image/${format}').split(',')[1]
    })()`)
    await fs.writeFile(inputFile, Buffer.from(image, 'base64'))
    await click('#tab-pattern')
    await click('.import')
    await until(
      `document.querySelector(".source strong")?.textContent === "scan.${format}" &&
        !document.querySelector(".import").disabled`,
    )
    await button('Calibrate scan')
    await pick((40 * 25.4) / 96, (40 * 25.4) / 96)
    await pick((360 * 25.4) / 96, (120 * 25.4) / 96)
    await inputValue('[aria-label="Reference distance"]', 100)
    await button('Apply calibration')
    await until(
      'document.querySelector(".status").textContent.includes("Scan calibrated")',
    )
    const mmPerPixel = 100 / Math.hypot(320, 80)
    await button('Straighten scan')
    await pick(40 * mmPerPixel, 40 * mmPerPixel)
    await pick(360 * mmPerPixel, 120 * mmPerPixel)
    await until(
      '!!document.querySelector(\'[aria-label="Straightened scan preview"]\')',
    )
    await button('Apply straightening')
    await until(
      'document.querySelector(".status").textContent.includes("Scan straightened")',
    )
    const dimensions = await js(
      'document.querySelector(".pattern-readout span").textContent',
    )
    const name = 'Calibrated ' + format
    await click('.save-project')
    await until('!!document.querySelector("#library-project-name")')
    await inputValue('#library-project-name', name)
    await click('.confirm-library-save')
    const openScan = `[aria-label="Open ${name}"]`
    await until(`!!document.querySelector(${JSON.stringify(openScan)})`)
    const archive = await fs.readFile(
      path.join(profile, 'Projects', name, 'Project.seamproject'),
    )
    const scan = JSON.parse(strFromU8(unzipSync(archive)['project.json']))
      .patterns[0].scan
    assert.equal(scan.calibrated, true)
    assert.ok(
      Math.abs(scan.angle + 14.036) < 0.5,
      `Expected about -14° from two canvas clicks, got ${scan.angle}°`,
    )
    assert.ok(
      Math.abs((scan.factor * (Math.hypot(320, 80) * 25.4)) / 96 - 100) < 1,
      `Expected a 100 mm calibrated line, got scale factor ${scan.factor}`,
    )
    await fs.unlink(inputFile)
    await click(openScan)
    await until(
      '!document.querySelector(".project-library") && document.querySelector(".status").textContent.includes("Project loaded")',
    )
    assert.equal(
      await js('document.querySelector(".pattern-readout span").textContent'),
      dimensions,
    )
    await click('#tab-pieces')
    await until(
      '!document.querySelector(".import").disabled && !!document.querySelector(".piece-target")',
    )
    const scanWidth = await js(
      'document.querySelector(".piece-row svg").viewBox.baseVal.width',
    )
    const expectedWidth =
      (mmPerPixel * (173 * 320 + 93 * 80)) / Math.hypot(320, 80)
    assert.ok(
      Math.abs(scanWidth - expectedWidth) < 1.5,
      format + ' scan dimension',
    )
    await click('.undo-project')
    await click('#tab-pattern')
  }
  for (const orientation of [2, 6]) {
    const jpeg = Buffer.from(
      await js(`(() => {
      const canvas = document.createElement('canvas')
      canvas.width = 80
      canvas.height = 40
      const context = canvas.getContext('2d')
      context.fillStyle = 'red'
      context.fillRect(0, 0, 40, 40)
      context.fillStyle = 'blue'
      context.fillRect(40, 0, 40, 40)
      return canvas.toDataURL('image/jpeg', 1).split(',')[1]
    })()`),
      'base64',
    )
    // Synthetic big-endian EXIF IFD containing only the orientation tag.
    const exif = Buffer.from([
      255,
      225,
      0,
      34,
      69,
      120,
      105,
      102,
      0,
      0,
      77,
      77,
      0,
      42,
      0,
      0,
      0,
      8,
      0,
      1,
      1,
      18,
      0,
      3,
      0,
      0,
      0,
      1,
      0,
      orientation,
      0,
      0,
      0,
      0,
      0,
      0,
    ])
    inputFile = path.join(profile, `orientation-${orientation}.jpg`)
    await fs.writeFile(
      inputFile,
      Buffer.concat([jpeg.subarray(0, 2), exif, jpeg.subarray(2)]),
    )
    await click('#tab-pattern')
    await click('.import')
    await until(
      `document.querySelector('.source strong')?.textContent === 'orientation-${orientation}.jpg' && !document.querySelector('.import').disabled`,
    )
    const result = await js(`(async () => {
      const preview = document.querySelector('.pattern-canvas image')
      const image = new Image()
      image.src = preview.getAttribute('href')
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = image.naturalWidth
      canvas.height = image.naturalHeight
      const context = canvas.getContext('2d')
      context.drawImage(image, 0, 0)
      const sample = (x, y) => [...context.getImageData(Math.round(x * canvas.width), Math.round(y * canvas.height), 1, 1).data].slice(0, 3)
      return {
        width: Number(preview.getAttribute('width')) * 96 / 25.4,
        height: Number(preview.getAttribute('height')) * 96 / 25.4,
        first: sample(0.25, 0.25), second: sample(0.75, 0.75),
      }
    })()`)
    assert.ok(Math.abs(result.width - (orientation === 6 ? 40 : 80)) < 0.001)
    assert.ok(Math.abs(result.height - (orientation === 6 ? 80 : 40)) < 0.001)
    assert.ok(
      (orientation === 2 ? showsBlue : showsRed)(result.first),
      `EXIF ${orientation} first mark: ${result.first}`,
    )
    assert.ok(
      (orientation === 2 ? showsRed : showsBlue)(result.second),
      `EXIF ${orientation} second mark: ${result.second}`,
    )
  }
  const scanDimensions = await js(
    'document.querySelector(".pattern-readout span").textContent',
  )
  const badImage = path.join(profile, 'invalid.png')
  await fs.writeFile(badImage, Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  inputFile = badImage
  await click('.import')
  await until(
    'document.querySelector(".preview .error")?.textContent.includes("decode")',
  )
  assert.equal(
    await js('document.querySelector(".pattern-readout span").textContent'),
    scanDimensions,
  )

  const oversized = path.join(profile, 'oversized.pdf')
  await fs.writeFile(oversized, '%PDF-1.7')
  await fs.truncate(oversized, 25 * 1024 * 1024 + 1)
  inputFile = oversized
  await click('.import')
  await until(
    'document.querySelector(".preview .error")?.textContent.includes("25 MB")',
  )
  assert.equal(
    await js('document.querySelector(".pattern-readout span").textContent'),
    scanDimensions,
  )

  const large = await PDFDocument.create()
  large.addPage([915 * P, 1220 * P]).drawRectangle({
    x: 25 * P,
    y: 25 * P,
    width: 865 * P,
    height: 1170 * P,
    borderWidth: P,
    borderColor: rgb(0, 0, 0),
  })
  inputFile = path.join(profile, 'large-format.pdf')
  await fs.writeFile(inputFile, await large.save())
  await click('.import')
  await until(
    'document.querySelector(".source strong")?.textContent === "large-format.pdf"',
  )
  assert.equal(
    await js('document.querySelector(".pattern-readout span").textContent'),
    '915.0 mm × 1220.0 mm',
  )
  await click('#tab-size')
  await inputValue('#scale', 50)
  await click('.export')
  await until(
    'document.querySelector(".status").textContent.includes("Saved piece.pdf")',
  )
  const printed = await PDFDocument.load(await fs.readFile(output))
  assert.equal(printed.getPageCount(), 10)
  assert.ok(Math.abs(printed.getPage(1).getWidth() / P - 215.9) < 0.01)
  assert.ok(Math.abs(printed.getPage(1).getHeight() / P - 279.4) < 0.01)
  await js('void (window.confirm = () => true)')
  inputFile = input
  await click('#tab-pattern')
  await click('.import')
  await until('!!document.querySelector(".page-selector[open]")')
  await click('.select-tail')
  await click('.selector-apply')
  await until('document.querySelectorAll(".source-page").length === 2')
  await button('Align pages by marks')
  await pick(112, 50)
  await pick(125, 58)
  await button('Move page 2')
  await until('!!document.querySelector(".sheet-warning")')
  await button('Join at overlap midpoint')
  await until(
    'document.querySelectorAll(".source-page image[mask]").length === 2',
  )
  await click('.preview-export')
  await until(
    'document.querySelectorAll(".pdf-page-list > button").length >= 2',
  )
  await js('document.querySelectorAll(".pdf-page-list > button")[1].click()')
  await until(
    '!!document.querySelector(".pdf-sheet:nth-child(2) canvas")?.width && !document.querySelector(".save-preview").disabled',
  )
  const seamPixels = await js(`(() => {
    const canvas = document.querySelector('.pdf-sheet:nth-child(2) canvas')
    const ctx = canvas.getContext('2d')
    return [112, 115].map(x => [...ctx.getImageData(
      Math.round((x + 10) * canvas.width / 215.9),
      Math.round(104 * canvas.height / 279.4), 1, 1,
    ).data].slice(0, 3))
  })()`)
  assert.deepEqual(seamPixels, [
    [255, 0, 0],
    [0, 0, 255],
  ])
  console.log(
    'Canvas tools passed, including piece dimensions, keyboard selection, joins, scan reopen, rejected imports, and large-format Letter export.',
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
