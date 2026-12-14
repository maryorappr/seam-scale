const { app, dialog } = require('electron')
const fs = require('node:fs/promises')
const path = require('node:path')
const assert = require('node:assert/strict')
const { unzipSync, strFromU8 } = require('fflate')
const profile = process.env.STITCHSCALE_TEST_DATA_DIR
if (!profile) throw Error('Start using scripts/electron.mjs.')
app.setPath('userData', profile)
app.setPath('sessionData', profile)
const { start } = require('../electron/main.cjs')
const timeout = setTimeout(() => {
  console.error('Project library test timed out.')
  app.exit(1)
}, 65000)

async function run() {
  let nativeSaves = 0
  dialog.showSaveDialog = async () => {
    nativeSaves++
    return { canceled: true }
  }
  const win = await start({ show: false })
  const web = win.webContents
  web.setBackgroundThrottling(false)
  const js = (code) => web.executeJavaScript(code)
  const click = (selector) =>
    js('document.querySelector(' + JSON.stringify(selector) + ').click()')
  const input = (id, value) =>
    js(
      `(()=>{const e=document.getElementById(${JSON.stringify(id)});Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('input',{bubbles:true}))})()`,
    )
  async function until(expression) {
    const deadline = Date.now() + 15000
    while (Date.now() < deadline) {
      if (await js(expression)) return
      await new Promise((resolve) => setTimeout(resolve, 50))
    }
    throw Error(
      expression + ' failed. ' + (await js('document.body.innerText')),
    )
  }

  await until('!document.querySelector(".save-project").disabled')
  await click('.toggle-project-library')
  await until(
    'document.querySelector(".project-library").innerText.includes("No saved projects yet")',
  )
  await click('.toggle-project-library')
  await click('.save-project')
  await until('!!document.querySelector(".project-name-form")')
  await input('library-project-name', 'CON')
  await click('.confirm-library-save')
  await until(
    'document.querySelector(".project-library .error")?.textContent.includes("reserved Windows names")',
  )
  await input('library-project-name', 'Weekend bear')
  await click('.confirm-library-save')
  await until(
    'document.querySelector(".library-list strong")?.textContent==="Weekend bear"',
  )
  await click('.duplicate-library-project')
  await click('.confirm-library-save')
  await until('document.querySelectorAll(".library-list li").length===2')
  assert.equal(nativeSaves, 0)
  const manifest = async (name) =>
    JSON.parse(
      strFromU8(
        unzipSync(
          await fs.readFile(
            path.join(profile, 'Projects', name, 'Project.stitchscale'),
          ),
        )['project.json'],
      ),
    )
  assert.equal((await manifest('Weekend bear')).settings.scale, '100')
  await click('.toggle-project-library')
  await click('#tab-size')
  await input('scale', '130')
  await until('document.querySelector("#scale").value==="130"')
  await click('.save-project')
  await until(
    'document.querySelector(".status").textContent.includes("Saved project Weekend bear (2)") && !document.querySelector(".save-project").disabled',
  )
  assert.equal((await manifest('Weekend bear (2)')).settings.scale, '130')
  assert.equal((await manifest('Weekend bear')).settings.scale, '100')
  await input('scale', '140')
  const deadline = Date.now() + 8000
  for (;;) {
    const recovery = await fs
      .readFile(path.join(profile, 'recovery.stitchscale'))
      .then((bytes) => JSON.parse(strFromU8(unzipSync(bytes)['project.json'])))
      .catch(() => null)
    if (
      recovery?.settings.scale === '140' &&
      recovery.recoveryProject?.key === 'Weekend bear (2)'
    )
      break
    if (Date.now() > deadline)
      throw Error('Managed project identity was not in the recovery archive.')
    await new Promise((resolve) => setTimeout(resolve, 60))
  }
  web.reload()
  await until(
    'document.querySelector(".status")?.textContent.includes("Recovered") && document.querySelector(".project-toolbar strong").textContent.includes("Weekend bear (2)")',
  )
  await click('.save-project')
  await until(
    'document.querySelector(".status").textContent.includes("Saved project Weekend bear (2)") && !document.querySelector(".save-project").disabled',
  )
  assert.equal((await manifest('Weekend bear (2)')).settings.scale, '140')
  await click('.toggle-project-library')
  await until('document.querySelectorAll(".library-list li").length===2')
  await click('[aria-label="Open Weekend bear"]')
  await until(
    '!document.querySelector(".project-library") && document.querySelector("#scale").value==="100"',
  )
  assert.equal(nativeSaves, 0)
  console.log(
    'Project library passed. Default save, validation, duplicate names, managed overwrite and reopening.',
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
