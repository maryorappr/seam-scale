// Isolate preferences and recovery. Never run against a user's desktop profile.
const { app, dialog, Menu } = require('electron')
const fs = require('node:fs/promises')
const path = require('node:path')
const assert = require('node:assert/strict')
const { PDFDocument, rgb } = require('pdf-lib')
const profile = process.env.SEAM_AND_SCALE_TEST_DATA_DIR
if (!profile) throw Error('Use scripts/electron.mjs to start the smoke test.')
app.setPath('userData', profile)
app.setPath('sessionData', profile)
const { start } = require('../electron/main.cjs')
const output = path.join(__dirname, '../release')
const timeout = setTimeout(() => {
  console.error('Preferences regression timed out')
  app.exit(1)
}, 120000)

async function testPattern() {
  // Scale an original 160 by 80 mm reference rectangle to 200 by 100 mm.
  const mm = 72 / 25.4
  const doc = await PDFDocument.create()
  const page = doc.addPage([200 * mm, 120 * mm])
  const ink = rgb(0.12, 0.29, 0.24)
  page.drawRectangle({
    x: 20 * mm,
    y: 20 * mm,
    width: 160 * mm,
    height: 80 * mm,
    borderWidth: 0.65,
    borderColor: ink,
  })
  for (let x = 20; x <= 180; x += 8) {
    page.drawLine({
      start: { x: x * mm, y: 20 * mm },
      end: { x: x * mm, y: (x === 100 ? 30 : 24) * mm },
      color: ink,
      thickness: 0.65,
    })
  }
  page.drawLine({
    start: { x: 20 * mm, y: 20 * mm },
    end: { x: 180 * mm, y: 100 * mm },
    color: ink,
    thickness: 0.5,
  })
  page.drawText('Seam & Scale   /   125% print check', {
    x: 28 * mm,
    y: 87 * mm,
    size: 13,
    color: ink,
  })
  page.drawText('At 125%, the assembled frame measures 200 x 100 mm.', {
    x: 28 * mm,
    y: 77 * mm,
    size: 9,
    color: ink,
  })
  page.drawText(
    'The ticks are 10 mm apart. Measure from line center to line center.',
    { x: 28 * mm, y: 71 * mm, size: 8, color: ink },
  )
  const filename = path.join(profile, 'scale-check.pdf')
  await fs.writeFile(filename, await doc.save())
  return filename
}
async function run() {
  await fs.mkdir(output, { recursive: true })
  const input = await testPattern()
  let destination
  dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [input] })
  dialog.showSaveDialog = async () => ({
    canceled: false,
    filePath: destination,
  })
  const win = await start({ show: false })
  const web = win.webContents
  web.setBackgroundThrottling(false)
  const js = (code) => web.executeJavaScript(code)
  const click = (selector) =>
    js(`document.querySelector('${selector}').click()`)
  const get = (id) => js(`document.getElementById('${id}').value`)
  const set = (id, v) =>
    js(
      `(()=>{const e=document.getElementById('${id}');Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e),'value').set.call(e,'${v}');e.dispatchEvent(new Event(e.tagName==='SELECT'?'change':'input',{bubbles:true}))})()`,
    )
  async function until(expr) {
    const start = Date.now()
    while (Date.now() - start < 18000) {
      if (await js(expr)) return
      await new Promise((resolve) => setTimeout(resolve, 60))
    }
    throw Error(expr + ' failed. ' + (await js('document.body.innerText')))
  }
  const menu = (id) => Menu.getApplicationMenu().getMenuItemById(id)
  async function capture(name) {
    await js(
      'new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))',
    )
    await fs.writeFile(
      path.join(output, name + '-preview.png'),
      (await web.capturePage()).toPNG(),
    )
  }
  await until('!!document.querySelector(".pattern-canvas")')
  assert.equal(
    await js('!!document.querySelector(".project-toolbar .open-preferences")'),
    false,
  )
  assert.ok(
    Menu.getApplicationMenu()
      .items.find((item) => item.label === 'Edit')
      ?.submenu?.items.includes(menu('preferences')),
  )
  assert.equal(menu('undo-project').enabled, false)
  assert.equal(menu('redo-project').enabled, false)
  assert.equal(menu('redo-alternate').visible, false)
  await click('#tab-size')
  await set('scale', 125)
  menu('preferences').click()
  await until('!!document.querySelector(".preferences[open]")')
  await set('pref-unit', 'in')
  await set('pref-paper', 'A4')
  await set('pref-printedSheets', '#af215d')
  await click('#pref-highlight')
  await capture('preferences')
  assert.ok(
    await js(
      `(()=>{const body=document.querySelector('.preferences-body');const actions=document.querySelector('.preferences-actions');body.scrollTop=body.scrollHeight;return document.querySelector('#pref-skip-blank').getBoundingClientRect().bottom<=actions.getBoundingClientRect().top && actions.getBoundingClientRect().bottom<=innerHeight})()`,
    ),
  )
  await click('.save-preferences')
  await until('!document.querySelector(".preferences")')
  assert.equal(await get('measurement-unit'), 'mm')
  assert.equal(await get('paper'), 'Letter')
  assert.equal(
    await js(
      'document.querySelector(".print-boundary-highlight").getAttribute("stroke")',
    ),
    '#af215d',
  )
  menu('preferences').click()
  await until('!!document.querySelector(".preferences[open]")')
  await click('.restore-preferences')
  assert.equal(await get('pref-unit'), 'mm')
  await click('.cancel-preferences')
  menu('preferences').click()
  await until('!!document.querySelector(".preferences[open]")')
  assert.equal(await get('pref-unit'), 'in')
  await click('#apply-current')
  await click('.save-preferences')
  await until('document.querySelector("#paper").value==="A4"')
  assert.equal(await get('scale'), '125')
  assert.equal(await get('measurement-unit'), 'in')
  assert.ok(menu('undo-project').enabled)
  menu('undo-project').click()
  await until('document.querySelector("#paper").value==="Letter"')
  assert.equal(await get('measurement-unit'), 'mm')
  assert.ok(menu('redo-project').enabled)
  menu('redo-project').click()
  await until('document.querySelector("#paper").value==="A4"')
  menu('undo-project').click()
  await until('document.querySelector("#paper").value==="Letter"')
  await until(
    'document.querySelector(".project-toolbar small").textContent.includes("saved")',
  )
  await new Promise((resolve) => setTimeout(resolve, 1350))
  web.reload()
  await until(
    'document.querySelector(".status")?.textContent.includes("Recovered")',
  )
  assert.equal(await get('measurement-unit'), 'mm')
  assert.equal(await get('scale'), '125')
  assert.equal(
    await js(
      'document.querySelector(".print-boundary-highlight").getAttribute("stroke")',
    ),
    '#af215d',
  )
  win.setSize(720, 640)
  await until('window.innerWidth<=720')
  await click('#tab-print')
  assert.ok(
    await js(
      `(()=>{const el=document.querySelector('#panel-2');const canvas=document.querySelector('.pattern-canvas');const before=canvas.getBoundingClientRect();el.scrollTop=el.scrollHeight;const after=canvas.getBoundingClientRect();return el.scrollTop>0&&before.top===after.top&&after.height>120&&after.bottom<=innerHeight&&after.top>=0&&document.documentElement.scrollHeight<=innerHeight&&document.documentElement.scrollWidth<=innerWidth})()`,
    ),
  )
  await capture('compact')
  win.setSize(1140, 870)
  await click('#tab-pattern')
  await js('(()=>{window.confirm=()=>true})()')
  await click('.import')
  await until(
    'document.querySelector(".source strong").textContent==="scale-check.pdf"',
  )
  assert.equal(await get('measurement-unit'), 'in')
  assert.equal(await get('paper'), 'original')
  assert.equal(await get('scale'), '100')
  await click('#tab-size')
  await set('scale', 125)
  assert.equal(await get('paper'), 'A4')
  await capture('sizing')
  await click('#tab-print')
  for (const paper of ['A4', 'Letter']) {
    await set('paper', paper)
    destination = path.join(output, 'print-check-' + paper + '.pdf')
    await click('.preview-export')
    await until(
      '!!document.querySelector(".pdf-preview[open]") && !document.querySelector(".save-preview").disabled',
    )
    assert.equal(
      await js('document.querySelectorAll(".pdf-page-list > button").length'),
      3,
    )
    assert.ok(
      await js(
        'document.querySelector(".pdf-page-list button").textContent.includes("2 in")',
      ),
    )
    await click('.save-preview')
    await until('!document.querySelector(".pdf-preview")')
    const pdf = await PDFDocument.load(await fs.readFile(destination))
    assert.equal(pdf.getPageCount(), 3)
    assert.ok(
      Math.abs(
        pdf.getPage(0).getWidth() - (paper === 'A4' ? (210 * 72) / 25.4 : 612),
      ) < 0.01,
    )
  }
  console.log(
    'Preferences, menu history, recovery, independent tab scrolling and 125% reference exports passed.',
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
