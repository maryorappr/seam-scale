const { app, dialog } = require('electron')
if (process.env.SEAM_AND_SCALE_TEST_DATA_DIR) {
  app.setPath('userData', process.env.SEAM_AND_SCALE_TEST_DATA_DIR)
  app.setPath('sessionData', process.env.SEAM_AND_SCALE_TEST_DATA_DIR)
}
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const PDFKit = require('pdfkit')
const {
  PDFDocument,
  PDFRawStream,
  PDFName,
  PDFNumber,
  decodePDFRawStream,
} = require('pdf-lib')
const { start } = require('../electron/main.cjs')

let temp
const timeout = setTimeout(() => {
  console.error('Encrypted PDF smoke test timed out')
  app.exit(1)
}, 90_000)

function encryptedFixture(password = '') {
  return new Promise((resolve, reject) => {
    const doc = new PDFKit({
      size: [300, 400],
      margin: 0,
      pdfVersion: '1.7',
      userPassword: password,
      ownerPassword: 'fixture-owner',
      permissions: {
        printing: 'highResolution',
        modifying: false,
        copying: false,
      },
    })
    const chunks = []
    doc.on('data', (chunk) => chunks.push(chunk))
    doc.on('error', reject)
    doc.on('end', () => resolve(Buffer.concat(chunks)))
    for (let number = 1; number <= 18; number++) {
      if (number !== 1) doc.addPage()
      const color =
        number < 16
          ? '#ff0000'
          : number === 16
            ? '#008000'
            : number === 17
              ? '#0000ff'
              : '#000000'
      doc.rect(30, 30, 100, 100).fill(color)
      doc
        .fillColor('#000000')
        .fontSize(12)
        .text(
          number < 16 ? `Instruction ${number}` : `Template ${number}`,
          30,
          180,
        )
      doc.moveTo(30, 240).lineTo(260, 350).lineWidth(0.5).stroke()
    }
    doc.end()
  })
}

async function run() {
  temp = await fs.mkdtemp(path.join(os.tmpdir(), 'seam-and-scale-encrypted-'))
  const input = path.join(temp, 'encrypted-pattern.pdf')
  const output = path.join(temp, 'encrypted-output.pdf')
  const fixture = await encryptedFixture()
  // Reproduces the exact failure shown in the user's screenshot.
  await assert.rejects(PDFDocument.load(fixture), /encrypted/)
  await fs.writeFile(input, fixture)
  let openPath = input
  dialog.showOpenDialog = async () => ({
    canceled: false,
    filePaths: [openPath],
  })
  dialog.showSaveDialog = async () => ({ canceled: false, filePath: output })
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
  const evaluate = (code) => contents.executeJavaScript(code)
  await evaluate('(()=>{window.confirm=()=>true})()')
  async function until(expression) {
    const deadline = Date.now() + 40_000
    while (Date.now() < deadline) {
      if (await evaluate(expression)) return
      await new Promise((resolve) => setTimeout(resolve, 100))
    }
    throw new Error(
      `Expected state: ${expression}\n${await evaluate('document.body.innerText')}`,
    )
  }
  await until('!!document.querySelector(".pattern-canvas")')
  await evaluate('document.querySelector(".import").click()')
  await until('!!document.querySelector(".page-selector[open]")')
  assert.ok(
    await evaluate(
      'document.querySelector(".page-selector").textContent.includes("high-resolution page images")',
    ),
  )
  await evaluate(
    'const range = document.querySelector("#page-range"); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(range,"16-18"); range.dispatchEvent(new Event("input",{bubbles:true}));',
  )
  await evaluate('document.querySelector(".range-input button").click()')
  await evaluate(
    'const mode = document.querySelector("#assembly-mode"); mode.value="grid"; mode.dispatchEvent(new Event("change",{bubbles:true}));',
  )
  await evaluate(
    'const overlap = document.querySelector("#source-overlap"); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(overlap,"10"); overlap.dispatchEvent(new Event("input",{bubbles:true}));',
  )
  await evaluate('document.querySelector(".selector-apply").click()')
  await until(
    '!document.querySelector(".page-selector") && document.querySelector(".source strong").textContent === "encrypted-pattern.pdf"',
  )
  assert.equal(
    await evaluate('document.querySelector(".error")?.textContent ?? ""'),
    '',
  )
  assert.equal(
    await evaluate(
      'document.querySelector(".pattern-readout strong").textContent',
    ),
    'PDF pages 16-18',
  )
  assert.ok(
    await evaluate(
      'document.querySelector(".pattern-canvas").getAttribute("aria-label").includes("201.7 mm by 272.2 mm")',
    ),
  )
  assert.ok(
    await evaluate(
      'document.querySelector(".status").textContent.includes("high-resolution images")',
    ),
  )
  await evaluate('document.querySelector(".export").click()')
  await until(
    'document.querySelector(".status").textContent.includes("Saved encrypted-output.pdf")',
  )
  const saved = await PDFDocument.load(await fs.readFile(output))
  assert.equal(saved.isEncrypted, false)
  assert.equal(saved.getPageCount(), 5)
  // Inspect the actual decoded image pixels: selected pages are green/blue/black.
  // A red sample would reveal an accidentally included instruction page.
  const colors = new Set()
  for (const [, object] of saved.context.enumerateIndirectObjects()) {
    if (
      !(object instanceof PDFRawStream) ||
      object.dict.get(PDFName.of('Subtype'))?.toString() !== '/Image' ||
      object.dict.get(PDFName.of('ColorSpace'))?.toString() !== '/DeviceRGB'
    )
      continue
    const width = object.dict.lookup(PDFName.of('Width'), PDFNumber).asNumber()
    const height = object.dict
      .lookup(PDFName.of('Height'), PDFNumber)
      .asNumber()
    assert.equal(width, 1250) // 300 points rendered at 300 dpi
    assert.equal(height, 1667)
    const pixels = decodePDFRawStream(object).decode()
    assert.equal(pixels.length, width * height * 3)
    colors.add(
      [
        ...pixels.slice((200 * width + 200) * 3, (200 * width + 200) * 3 + 3),
      ].join(','),
    )
  }
  assert.deepEqual([...colors].sort(), ['0,0,0', '0,0,255', '0,128,0'].sort())
  const locked = path.join(temp, 'password-required.pdf')
  await fs.writeFile(locked, await encryptedFixture('opening-password'))
  openPath = locked
  await evaluate('document.querySelector(".import").click()')
  await until(
    'document.querySelector(".error")?.textContent.includes("opening password")',
  )
  assert.equal(
    await evaluate('document.querySelector(".source strong").textContent'),
    'encrypted-pattern.pdf',
  )
  clearTimeout(timeout)
  await fs.rm(temp, { recursive: true, force: true })
  console.log(
    'Encrypted PDF regression passed: original failure reproduced, pages 16-18 assembled/exported, 300 dpi pixel content and dimensions verified, instructions excluded, opening-password errors handled without hanging.',
  )
  app.exit(0)
}

run().catch(async (error) => {
  console.error(error)
  clearTimeout(timeout)
  if (temp) await fs.rm(temp, { recursive: true, force: true }).catch(() => {})
  app.exit(1)
})
