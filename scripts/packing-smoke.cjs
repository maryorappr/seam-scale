const { app, dialog } = require('electron')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const path = require('node:path')
const { PDFDocument, rgb } = require('pdf-lib')
const profile = process.env.SEAM_AND_SCALE_TEST_DATA_DIR
if (!profile) throw Error('Run through scripts/electron.mjs')
app.setPath('userData', profile)
app.setPath('sessionData', profile)
const { start } = require('../electron/main.cjs')
async function run() {
  let file = path.join(profile, 'packing.pdf')
  const out = path.join(profile, 'packed.pdf')
  const pdf = await PDFDocument.create()
  const P = 72 / 25.4
  const page = pdf.addPage([900 * P, 400 * P])
  for (const x of [60, 360, 660])
    page.drawRectangle({
      x: x * P,
      y: 160 * P,
      width: 104 * P,
      height: 104 * P,
      color: rgb(1, 0, 0),
    })
  await fs.writeFile(file, await pdf.save())
  dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] })
  dialog.showSaveDialog = async () => ({ canceled: false, filePath: out })
  const win = await start({ show: false })
  const web = win.webContents
  web.setBackgroundThrottling(false)
  const js = (code) => web.executeJavaScript(code)
  const click = (q) => js(`document.querySelector('${q}').click()`)
  const select = (value) =>
    js(
      `(()=>{const el=document.querySelector('#print-layout');el.value='${value}';el.dispatchEvent(new Event('change',{bubbles:true}))})()`,
    )
  async function until(test) {
    const end = Date.now() + 20000
    while (Date.now() < end) {
      if (await js(test)) return
      await new Promise((r) => setTimeout(r, 100))
    }
    throw Error(test + ' ' + (await js('document.body.innerText')))
  }
  await until('!!document.querySelector(".pattern-canvas")')
  await js('window.confirm=()=>true;true')
  await click('.import')
  await until(
    'document.querySelector(".source strong").textContent==="packing.pdf"',
  )
  await click('#tab-size')
  await js(
    `(()=>{const el=document.querySelector('#scale');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,'125');el.dispatchEvent(new Event('input',{bubbles:true}))})()`,
  )
  await click('#tab-print')
  await select('whole')
  await until(
    'document.querySelectorAll(".packed-piece").length===3 && document.querySelector(".export-meta").innerText.includes("3 pattern sheets")',
  )
  await click('#skip-blank')
  await until(
    'document.querySelector(".export-meta").innerText.includes("3 pattern sheets")',
  )
  await select('pages')
  await until(
    'document.querySelector(".export-meta").innerText.includes("3 pattern sheets")',
  )
  await click('.preview-export')
  await until(
    'document.querySelectorAll(".pdf-page-list>button").length===4 && !document.querySelector(".save-preview").disabled',
  )
  for (const i of [2, 3, 4]) {
    await click('.pdf-page-list button:nth-child(' + i + ')')
    await until(
      `document.querySelector(".pdf-sheet:nth-child(${i}) canvas")?.width>0 && !document.querySelector(".save-preview").disabled`,
    )
    await until(
      `(()=>{const c=document.querySelector(".pdf-sheet:nth-child(${i}) canvas");const a=c.getContext("2d").getImageData(0,0,c.width,c.height).data;let count=0;for(let i=0;i<a.length;i+=4)if(a[i]>200&&a[i+1]<50)count++;return count>c.width*c.height*0.1})()`,
    )
  }
  await click('.save-preview')
  await until('!document.querySelector(".pdf-preview")')
  assert.equal(
    (await PDFDocument.load(await fs.readFile(out))).getPageCount(),
    4,
  )
  await select('standard')
  await until(
    '!document.querySelector(".packed-piece") && !document.querySelector(".export").disabled',
  )
  // A wide offset piece must turn once, retaining both physical dimensions.
  const wide = await PDFDocument.create()
  wide.addPage([420 * P, 320 * P]).drawRectangle({
    x: 100 * P,
    y: 90 * P,
    width: 230 * P,
    height: 80 * P,
    color: rgb(0, 0, 1),
  })
  file = path.join(profile, 'wide.pdf')
  await fs.writeFile(file, await wide.save())
  await click('.import')
  await until(
    'document.querySelector(".source strong").textContent==="wide.pdf"',
  )
  await click('#tab-print')
  await select('whole')
  await until(
    'document.querySelector(".packed-piece")?.getAttribute("transform").includes("rotate")',
  )
  await click('.preview-export')
  await until(
    'document.querySelectorAll(".pdf-page-list>button").length===2 && !document.querySelector(".save-preview").disabled',
  )
  await click('.pdf-page-list button:nth-child(2)')
  await until(
    'document.querySelector(".pdf-sheet:nth-child(2) canvas")?.width>0 && !document.querySelector(".save-preview").disabled',
  )
  await until(
    `(()=>{const c=document.querySelector(".pdf-sheet:nth-child(2) canvas");const a=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let l=c.width,r=0,t=c.height,b=0;for(let i=0;i<a.length;i+=4)if(a[i+2]>220&&a[i]<50){const x=(i/4)%c.width,y=Math.floor(i/4/c.width);l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)}return Math.abs((r-l+1)*215.9/c.width-80)<1 && Math.abs((b-t+1)*279.4/c.height-230)<1})()`,
  )
  await click('.pdf-preview-heading > button')
  await until('!document.querySelector(".pdf-preview")')
  console.log(
    'Rotated PDF passed. Measured 80 by 230 mm in the rendered sheet.',
  )
  const touching = await PDFDocument.create()
  const pair = touching.addPage([300 * P, 300 * P])
  for (const offset of [10, 140]) {
    pair.drawRectangle({
      x: offset * P,
      y: (170 - offset) * P,
      width: 130 * P,
      height: 130 * P,
      borderColor: rgb(0, 0, 0),
      borderWidth: 0.2 * P,
    })
  }
  file = path.join(profile, 'touching.pdf')
  await fs.writeFile(file, await touching.save())
  await click('.import')
  await until(
    'document.querySelector(".source strong").textContent==="touching.pdf"',
  )
  await click('#tab-pieces')
  await until('document.querySelectorAll(".piece-row").length===2')
  await click('#tab-print')
  for (const mode of ['whole', 'pages']) {
    await select(mode)
    await until(
      'document.querySelectorAll(".packed-piece").length===2 && document.querySelector(".export-meta").innerText.includes("2 pattern sheets")',
    )
  }
  console.log(
    'Packed PDF passed. Scaled artwork, both modes, blank detection, rendered ink and saved sheet count.',
  )
}
run().then(
  () => app.exit(0),
  (e) => {
    console.error(e)
    app.exit(1)
  },
)
