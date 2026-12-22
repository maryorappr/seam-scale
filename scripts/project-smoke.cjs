const { app, dialog, Menu } = require('electron')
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
  PDFName,
  PDFOperator,
  PDFNumber,
  rgb,
  degrees,
} = require('pdf-lib')
const { unzipSync, strFromU8 } = require('fflate')
const { start } = require('../electron/main.cjs')
let temp
const timeout = setTimeout(() => {
  console.error('Project regression timed out')
  app.exit(1)
}, 180_000)
async function run() {
  temp = await fs.mkdtemp(path.join(os.tmpdir(), 'seam-and-scale-project-'))
  await fs.mkdir(path.join(temp, 'user-data'))
  app.setPath(
    'userData',
    process.env.SEAM_AND_SCALE_TEST_DATA_DIR ??
      (await fs.mkdtemp(
        path.join(os.tmpdir(), 'seam-and-scale-test-session-'),
      )),
  )
  const input = path.join(temp, 'layered.pdf')
  const project = path.join(temp, 'saved.seamproject')
  const output = path.join(temp, 'printed.pdf')
  const doc = await PDFDocument.create()
  // Exceed fflate's async ZIP/unzip thresholds so the real renderer exercises
  // Blob workers under the production CSP, rather than only tiny sync fixtures.
  await doc.attach(require('node:crypto').randomBytes(400_000), 'fixture.bin', {
    mimeType: 'application/octet-stream',
  })
  const red = doc.context.register(
    doc.context.obj({ Type: 'OCG', Name: 'Red size' }),
  )
  const blue = doc.context.register(
    doc.context.obj({ Type: 'OCG', Name: 'Blue size' }),
  )
  doc.catalog.set(
    PDFName.of('OCProperties'),
    doc.context.obj({
      OCGs: [red, blue],
      D: { Order: [red, blue], ON: [red, blue], OFF: [] },
    }),
  )
  for (let i = 0; i < 2; i++) {
    const page = doc.addPage([300, 400])
    page.node.set(
      PDFName.of('Resources'),
      doc.context.obj({ Properties: { Red: red, Blue: blue } }),
    )
    page.pushOperators(
      PDFOperator.of('BDC', [PDFName.of('OC'), PDFName.of('Red')]),
    )
    page.drawRectangle({
      x: 20,
      y: 250,
      width: 50,
      height: 60,
      color: rgb(1, 0, 0),
    })
    page.pushOperators(PDFOperator.of('EMC'))
    page.pushOperators(
      PDFOperator.of('BDC', [PDFName.of('OC'), PDFName.of('Blue')]),
    )
    page.drawRectangle({
      x: 150,
      y: 100,
      width: 60,
      height: 60,
      color: rgb(0, 0, 1),
    })
    page.pushOperators(PDFOperator.of('EMC'))
  }
  await fs.writeFile(input, await doc.save())
  let selectedInput = input
  let selectedProject = project
  let cancelSave = false
  let saves = 0
  let closeResponse = 2
  dialog.showOpenDialog = async () => ({
    canceled: false,
    filePaths: [selectedInput],
  })
  dialog.showSaveDialog = async (_window, options) => {
    saves++
    return {
      canceled: cancelSave,
      filePath: options.title.includes('project') ? project : output,
    }
  }
  dialog.showMessageBox = async () => ({ response: closeResponse })
  const window = await start({ show: false })
  const contents = window.webContents
  contents.setBackgroundThrottling(false)
  const evaluate = (code) => contents.executeJavaScript(code)
  async function until(expression) {
    const end = Date.now() + 45_000
    while (Date.now() < end) {
      if (await evaluate(expression)) return
      await new Promise((resolve) => setTimeout(resolve, 100))
    }
    throw new Error(
      `Expected ${expression}\n${await evaluate('document.body.innerText')}`,
    )
  }
  async function inputValue(id, value) {
    await evaluate(
      `(()=>{const e=document.getElementById(${JSON.stringify(id)});Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,${JSON.stringify(String(value))});e.dispatchEvent(new Event('input',{bubbles:true}))})()`,
    )
  }
  async function click(selector) {
    await evaluate(
      `document.querySelector(${JSON.stringify(selector)}).click()`,
    )
  }
  await until(
    '!!document.querySelector(".pattern-canvas") && !document.querySelector(".import").disabled',
  )
  await evaluate('(()=>{window.confirm=()=>true})()')
  await click('.import')
  await until('document.querySelectorAll(".pdf-layers input").length === 2')
  await click('.pdf-layers input') // exclude red, retain blue
  await click('.selection-shortcuts button')
  await click('.selector-apply')
  await until(
    '!document.querySelector(".page-selector") && document.querySelectorAll(".source-page").length === 2',
  )
  const original = await evaluate(
    'document.querySelector(".pattern-canvas").getAttribute("aria-label")',
  )
  await inputValue('grid-columns', 1)
  await inputValue('grid-rows', 2)
  await click('.apply-grid')
  await until(
    'document.querySelector(".status").textContent.includes("arrangement updated")',
  )
  const arranged = await evaluate(
    'document.querySelector(".pattern-canvas").getAttribute("aria-label")',
  )
  assert.notEqual(arranged, original)
  await click('.undo-project')
  assert.equal(
    await evaluate(
      'document.querySelector(".pattern-canvas").getAttribute("aria-label")',
    ),
    original,
  )
  await click('.redo-project')
  assert.equal(
    await evaluate(
      'document.querySelector(".pattern-canvas").getAttribute("aria-label")',
    ),
    arranged,
  )
  await click('#tab-size')
  await inputValue('scale', 150)
  await inputValue('scale', 155)
  await click('.undo-project')
  assert.equal(
    await evaluate('document.querySelector("#scale").value'),
    '100',
    'One typing gesture should undo together',
  )
  await click('.redo-project')
  assert.equal(await evaluate('document.querySelector("#scale").value'), '155')
  await inputValue('scale', 150)
  assert.equal(
    await evaluate('!!document.querySelector(".piece-editor")'),
    false,
  )
  const pieces = () =>
    Menu.getApplicationMenu().getMenuItemById('pieces').click()
  pieces()
  await until(
    '!!document.querySelector(".add-piece") && !document.querySelector(".import").disabled',
  )
  const widths = await evaluate(
    'Array.from(document.querySelectorAll(".piece-row svg"),el=>el.viewBox.baseVal.width)',
  )
  assert.equal(
    widths.length,
    2,
    'Only the two visible size-layer outlines should be detected',
  )
  for (const width of widths)
    assert.ok(
      Math.abs(width - ((60 * 25.4) / 72) * 1.5) < 0.001,
      'Expected the actual visible vector path at 150%',
    )
  await click('.add-piece')
  await inputValue('piece-name', 'Eyes')
  await click('.apply-piece')
  await click('#tab-size')
  await click('.save-project-as')
  await until(
    'document.querySelector(".status").textContent.includes("Saved project saved.seamproject") && !document.querySelector(".save-project").disabled',
  )
  assert.equal(saves, 1)
  const manifest = JSON.parse(
    strFromU8(unzipSync(await fs.readFile(project))['project.json']),
  )
  assert.equal(manifest.settings.scale, '150')
  assert.equal(manifest.assembly.columns, 1)
  assert.equal(manifest.assembly.rows, 2)
  assert.ok(manifest.pieces.some((piece) => piece.name === 'Eyes'))
  assert.equal(
    Object.values(manifest.layerVisibility).filter((value) => !value).length,
    1,
  )
  await fs.rename(input, path.join(temp, 'moved-original.pdf'))
  await inputValue('scale', 175)
  await click('.toggle-project-library')
  selectedInput = selectedProject
  await click('.new-project')
  await until(
    'document.querySelector("#scale").value === "150" && !document.querySelector(".save-project").disabled',
  )
  assert.equal(
    await evaluate('document.querySelector("#grid-columns").value'),
    '1',
  )
  assert.equal(
    await evaluate('document.querySelector(".undo-project").disabled'),
    true,
  )
  pieces()
  await until(
    '!!document.querySelector(".piece-editor") && !document.querySelector(".import").disabled',
  )
  assert.ok(
    await evaluate(
      'document.querySelector(".piece-editor").textContent.includes("Eyes")',
    ),
  )
  await click('#tab-pattern')
  const dialogsBeforeSave = saves
  await click('.save-project')
  await until(
    'document.querySelector(".status").textContent.includes("Saved project saved.seamproject") && !document.querySelector(".save-project").disabled',
  )
  assert.equal(
    saves,
    dialogsBeforeSave,
    'Save should reuse the opened project destination',
  )
  await click('.choose-pages')
  await until('!!document.querySelector(".pdf-layers input")')
  assert.equal(
    await evaluate('document.querySelector(".pdf-layers input").checked'),
    false,
  )
  await click('.selector-cancel')
  await click('.export')
  await until(
    'document.querySelector(".status").textContent.includes("Saved printed.pdf")',
  )
  const pdf = await PDFDocument.load(await fs.readFile(output))
  assert.ok(pdf.getPageCount() >= 3)
  // Inspect source preview pixels: excluded red layer must not reappear after save/load.
  const pixels = await evaluate(
    `(async()=>{const img=new Image();img.src=document.querySelector('.source-page image').getAttribute('href');await img.decode();const c=document.createElement('canvas');c.width=img.width;c.height=img.height;c.getContext('2d').drawImage(img,0,0);const p=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let red=0,blue=0;for(let i=0;i<p.length;i+=4){if(p[i]>170&&p[i+1]<80&&p[i+2]<80)red++;if(p[i+2]>170&&p[i]<80&&p[i+1]<80)blue++}return {red,blue}})()`,
  )
  assert.equal(pixels.red, 0)
  assert.ok(pixels.blue > 100)
  await inputValue('scale', 160)
  cancelSave = true
  await click('.save-project-as')
  await until(
    'document.querySelector(".status").textContent.includes("save canceled")',
  )
  cancelSave = false
  assert.ok(
    await evaluate(
      'document.querySelector(".project-toolbar").textContent.includes("Unsaved changes")',
    ),
  )
  selectedProject = path.join(temp, 'corrupt.seamproject')
  await fs.writeFile(selectedProject, Buffer.from('PK\x03\x04bad archive'))
  await click('.toggle-project-library')
  selectedInput = selectedProject
  await click('.new-project')
  await until(
    'document.querySelector(".error")?.textContent.length > 0 && !document.querySelector(".new-project").disabled',
  )
  assert.equal(await evaluate('document.querySelector("#scale").value'), '160')
  await click('.show-workspace')
  await until(
    'document.querySelector(".project-toolbar").textContent.includes("Recovery copy saved")',
  )
  await new Promise((resolve) => setTimeout(resolve, 1200))
  contents.reload()
  await until(
    'document.querySelector("#scale")?.value === "160" && document.querySelector(".status").textContent.includes("Recovered")',
  )
  await inputValue('scale', 165)
  await new Promise((resolve) => setTimeout(resolve, 200))
  window.close()
  await new Promise((resolve) => setTimeout(resolve, 200))
  assert.equal(
    window.isDestroyed(),
    false,
    'Cancel close must retain the workspace',
  )
  // Normalize a rotated cropped input through PDF.js, retaining visible physical bounds.
  const rotated = await PDFDocument.create()
  const page = rotated.addPage([300, 400])
  page.drawRectangle({
    x: 20,
    y: 30,
    width: 120,
    height: 200,
    color: rgb(0, 1, 0),
  })
  page.setCropBox(20, 30, 120, 200)
  page.setRotation(degrees(90))
  selectedInput = path.join(temp, 'rotated.pdf')
  await fs.writeFile(selectedInput, await rotated.save())
  await evaluate('(()=>{window.confirm=()=>true})()')
  await click('.import')
  await until(
    'document.querySelector(".source strong").textContent === "rotated.pdf" && !document.querySelector(".import").disabled',
  )
  assert.ok(
    await evaluate(
      'document.querySelector(".source small").textContent.includes("70.6 mm") && document.querySelector(".source small").textContent.includes("42.3 mm")',
    ),
  )
  page.node.set(PDFName.of('UserUnit'), PDFNumber.of(2))
  selectedInput = path.join(temp, 'custom-unit.pdf')
  await fs.writeFile(selectedInput, await rotated.save())
  await click('.import')
  await until(
    'document.querySelector(".source strong").textContent === "custom-unit.pdf" && !document.querySelector(".import").disabled',
  )
  assert.ok(
    await evaluate(
      'document.querySelector(".source small").textContent.includes("141.1 mm") && document.querySelector(".source small").textContent.includes("84.7 mm")',
    ),
  )
  await until('!document.querySelector(".save-project").disabled')
  app.quit = () => {} // Keep the harness alive long enough to inspect the final close/save.
  closeResponse = 0
  window.close()
  await until('!!document.querySelector(".project-name-form")')
  await click('.project-name-form button[type="button"]')
  assert.equal(
    window.isDestroyed(),
    false,
    'Canceling Save during close must retain the document',
  )
  await click('.show-workspace')
  const closed = new Promise((resolve) => window.once('closed', resolve))
  window.close()
  await until('!!document.querySelector(".project-name-form")')
  await inputValue('library-project-name', 'Final pattern')
  await click('.confirm-library-save')
  await closed
  const libraryFile = path.join(
    app.getPath('userData'),
    'Projects',
    'Final pattern',
    'Project.seamproject',
  )
  const finalManifest = JSON.parse(
    strFromU8(unzipSync(await fs.readFile(libraryFile))['project.json']),
  )
  assert.equal(finalManifest.source.name, 'custom-unit.pdf')
  clearTimeout(timeout)
  console.log(
    'Project regression passed: layers, atomic save/load without original PDF, arrangement undo/redo, named pieces, canceled saves, corrupt-file preservation, recovery after reload, close cancellation, and rotated/cropped physical dimensions.',
  )
  app.exit(0)
}
run().catch((error) => {
  console.error(error)
  clearTimeout(timeout)
  app.exit(1)
})
app.on('will-quit', () => {
  if (temp)
    require('node:fs').rmSync(temp, {
      recursive: true,
      force: true,
      maxRetries: 5,
      retryDelay: 100,
    })
})
