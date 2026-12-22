const { app } = require('electron')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const path = require('node:path')
const profile = process.env.SEAM_AND_SCALE_TEST_DATA_DIR
if (!profile) throw Error('Run via scripts/electron.mjs.')
app.setPath('userData', profile)
app.setPath('sessionData', profile)
const { start } = require('../electron/main.cjs')

async function run() {
  const win = await start({ show: false })
  const web = win.webContents
  web.setBackgroundThrottling(false)
  const js = (code) => web.executeJavaScript(code)
  const setField = (selector, value) =>
    js(`{
      const field = document.querySelector(${JSON.stringify(selector)})
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(field, ${JSON.stringify(String(value))})
      field.dispatchEvent(new Event('input', { bubbles: true }))
    }`)
  const hoopStatus = () =>
    js("document.querySelector('.embroidery-hoop [role=status]').innerText")
  const rotation = (angle) =>
    js(`{
      const orientation = document.querySelector('#embroidery-rotation')
      orientation.value = '${angle}'
      orientation.dispatchEvent(new Event('change', { bubbles: true }))
    }`)
  const savePes = async (name) => {
    const out = path.join(profile, name)
    const download = new Promise((resolve, reject) => {
      web.session.once('will-download', (_, item) => {
        item.setSavePath(out)
        item.once('done', (_, state) =>
          state === 'completed'
            ? resolve(item.getFilename())
            : reject(Error(state)),
        )
      })
    })
    await js("document.querySelector('.save-pes').click()")
    return { suggestedName: await download, data: await fs.readFile(out) }
  }
  await js(`document.querySelector('dialog.embroidery').previousElementSibling.click()
 const fileInput=document.querySelector('.embroidery input[type=file]')
 const bytes=new Uint8Array(22+528+9+456)
 bytes.set(new TextEncoder().encode('#PES0001'))
 bytes[8]=22
 bytes.set([76,65,58],22)
 bytes.set([6,38],22+34)
 bytes[22+49]=5
 bytes.set([25,0,0,49,255,240],22+514)
 bytes.set([20,0,20,0,20,0,20,0,255],22+528)
 const transfer=new DataTransfer()
 transfer.items.add(new File([bytes],'line.pes'))
 fileInput.files=transfer.files
 fileInput.dispatchEvent(new Event('change',{bubbles:true}))
 `)
  while (
    !(await js("!!document.querySelector('.embroidery input[type=number]')"))
  )
    await new Promise((resolve) => setTimeout(resolve, 50))
  for (const [scale, count] of [
    [50, 2],
    [150, 6],
  ]) {
    await setField('.embroidery input[type=number]', scale)
    assert.match(
      await js("document.querySelector('.embroidery [aria-live]').innerText"),
      new RegExp(count + ' stitches'),
    )
  }
  const hoopWidth = '.embroidery-hoop label:first-child input'
  await setField(hoopWidth, 10)
  await setField('.embroidery-hoop label:last-child input', 5)
  assert.match(await hoopStatus(), /exceed this field/)
  assert.equal(await js("document.querySelector('.save-pes').disabled"), true)
  await setField(hoopWidth, 12)
  assert.match(await hoopStatus(), /fit when centered/)
  await js(`{
    const input = document.querySelector('.embroidery input[type=file]')
    const transfer = new DataTransfer()
    transfer.items.add(new File(['invalid'], 'broken.pes'))
    input.files = transfer.files
    input.dispatchEvent(new Event('change', { bubbles: true }))
  }`)
  while (!(await js("!!document.querySelector('.embroidery [role=alert]')")))
    await new Promise((resolve) => setTimeout(resolve, 50))
  assert.equal(
    await js("document.querySelector('.embroidery-body strong').textContent"),
    'line.pes',
  )
  assert.match(await hoopStatus(), /fit when centered/)
  const { data } = await savePes('copy.pes')
  assert.equal(data.readUInt16LE(22 + 520), 120)
  assert.deepEqual(
    [...data.subarray(550, 563)],
    [20, 0, 20, 0, 20, 0, 20, 0, 20, 0, 20, 0, 255],
  )
  await setField('.hoop-fields label:last-child input', 16)
  assert.deepEqual(
    await js(
      "[...document.querySelectorAll('.hoop-limits span')].map((item) => item.textContent)",
    ),
    ['Original (0°) · 150%', '90° clockwise · 200% · More room'],
  )
  await rotation(90)
  assert.match(await hoopStatus(), /fit when centered/)
  assert.equal(
    await js(
      "document.querySelector('.embroidery [aria-live] strong').textContent",
    ),
    '0.0 × 12.0 mm',
  )
  await js("document.querySelector('.fit-embroidery-hoop').click()")
  assert.equal(
    await js("document.querySelector('.embroidery input[type=number]').value"),
    '200',
  )
  assert.match(await hoopStatus(), /fit when centered/)
  const turned = await savePes('rotated.pes')
  assert.equal(turned.suggestedName, 'line-200pct-90deg.pes')
  assert.equal(turned.data.readUInt16LE(22 + 520), 0)
  assert.equal(turned.data.readUInt16LE(22 + 522), 160)
  assert.deepEqual(
    [...turned.data.subarray(550, 567)],
    [0, 20, 0, 20, 0, 20, 0, 20, 0, 20, 0, 20, 0, 20, 0, 20, 255],
  )
  assert.ok(turned.data.subarray(567).some((byte) => byte !== 0))
  await rotation(0)
  assert.match(await hoopStatus(), /exceed this field/)
  await setField(hoopWidth, '')
  assert.match(await hoopStatus(), /usable width and height/)
  assert.equal(await js("document.querySelector('.save-pes').disabled"), true)
  assert.equal(await js("!!document.querySelector('.hoop-limits')"), false)
  await setField(hoopWidth, 12)
  await js(`{
    const input=document.querySelector('.embroidery input[type=file]')
    const design=new Uint8Array(550+17+456)
    design.set(new TextEncoder().encode('#PES0001'))
    design[8]=22
    design.set([76,65,58],22)
    design.set([6,38],56)
    design[71]=5
    design.set([33,0,0,49,255,240],536)
    design.set([40,4,88,4,40,4,88,4,40,4,88,4,40,4,88,4,255],550)
    const files=new DataTransfer()
    files.items.add(new File([design],'satin.pes'))
    input.files=files.files
    input.dispatchEvent(new Event('change',{bubbles:true}))
  }`)
  while (!(await js("!!document.querySelector('.stitch-fields')")))
    await new Promise((resolve) => setTimeout(resolve, 50))
  await js(`{
    const spacing=document.querySelector('.stitch-fields input')
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(spacing,'0.2')
    spacing.dispatchEvent(new Event('input',{bubbles:true}))
  }`)
  const count = () =>
    js(
      "parseInt(document.querySelector('.embroidery [aria-live] p').innerText)",
    )
  assert.equal(await count(), 16)
  await js(`{
    const layer=document.querySelector('.stitch-fields select')
    layer.value='zigzag'
    layer.dispatchEvent(new Event('change',{bubbles:true}))
  }`)
  assert.ok((await count()) > 16)
  await js(`{
    const input = document.querySelector('.embroidery input[type=file]')
    const bytes = new Uint8Array(550 + 7 + 456)
    bytes.set(new TextEncoder().encode('#PES0001'))
    bytes[8] = 22
    bytes.set([76, 65, 58], 22)
    bytes.set([6, 38], 56)
    bytes[71] = 5
    bytes.set([23, 0, 0, 49, 255, 240], 536)
    bytes.set([20, 0, 0x97, 0xf8, 0x90, 0, 255], 550)
    const files = new DataTransfer()
    files.items.add(new File([bytes], 'travel.pes'))
    input.files = files.files
    input.dispatchEvent(new Event('change', { bubbles: true }))
  }`)
  while (
    (await js(
      "document.querySelector('.embroidery-body strong').textContent",
    )) !== 'travel.pes'
  )
    await new Promise((resolve) => setTimeout(resolve, 50))
  // This jump is encodable in PES, but the entered field cannot contain it.
  assert.equal(
    await js("!!document.querySelector('.embroidery [role=alert]')"),
    false,
  )
  assert.equal(await js("document.querySelector('.save-pes').disabled"), true)
  assert.match(await hoopStatus(), /travel exceeds/i)
  await js("document.querySelector('.fit-embroidery-hoop').click()")
  assert.match(await hoopStatus(), /fit when centered/)
  assert.equal(await js("document.querySelector('.save-pes').disabled"), false)
  await setField('.embroidery input[type=number]', 150)
  assert.match(
    await js("document.querySelector('.embroidery [role=alert]').innerText"),
    /Travel exceeds the PES limit/,
  )
  assert.equal(await js("document.querySelector('.save-pes').disabled"), true)
  assert.equal(await js("!!document.querySelector('.embroidery canvas')"), true)
  assert.match(await hoopStatus(), /travel exceeds/i)
  await js(`{
    const input=document.querySelector('.embroidery input[type=file]')
    const design=new Uint8Array(550+9+456)
    design.set(new TextEncoder().encode('#PES0001'))
    design[8]=22
    design.set([76,65,58],22)
    design.set([6,38],56)
    design[71]=5
    design.set([25,0,0,49,255,240],536)
    design.set([40,0,0x90,60,0x90,0,40,0,255],550)
    const files=new DataTransfer()
    files.items.add(new File([design],'pair.pes'))
    input.files=files.files
    input.dispatchEvent(new Event('change',{bubbles:true}))
  }`)
  while (!(await js("!!document.querySelector('.pes-passes select')")))
    await new Promise((resolve) => setTimeout(resolve, 50))
  assert.match(await hoopStatus(), /exceed this field/)
  await js(`{
    const motif=document.querySelector('.pes-passes select')
    motif.value='1'
    motif.dispatchEvent(new Event('change',{bubbles:true}))
  }`)
  assert.match(await hoopStatus(), /fit when centered/)
  assert.deepEqual(
    await js(
      "[...document.querySelectorAll('.pes-pass-list input')].map(input => input.checked)",
    ),
    [false, true],
  )
  const part = await savePes('motif.pes')
  assert.equal(part.suggestedName, 'pair-part-2-100pct.pes')
  assert.equal(part.data.readUInt16LE(22 + 520), 40)
  assert.deepEqual(
    [...part.data.subarray(550, 561)],
    [0x9f, 0xec, 0x90, 0, 40, 0, 0xa0, 0, 0xa0, 0, 255],
  )
  console.log(
    'PES import recovery, orientation-specific hoop maxima, rotated download, recalculation, density and underlay passed',
  )
}
setTimeout(() => app.exit(1), 30000)
run().then(
  () => app.exit(0),
  (error) => {
    console.error(error)
    app.exit(1)
  },
)
