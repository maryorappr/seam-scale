const { app, dialog, Menu, shell } = require('electron')
const fs = require('node:fs/promises')
const path = require('node:path')
const assert = require('node:assert/strict')
const { unzipSync, strFromU8 } = require('fflate')
const profile = process.env.SEAM_AND_SCALE_TEST_DATA_DIR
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
  const alternate = path.join(profile, 'Alternate library')
  await fs.mkdir(alternate)
  dialog.showOpenDialog = async () => ({
    canceled: false,
    filePaths: [alternate],
  })
  shell.trashItem = async (filename) => {
    await fs.rename(filename, path.join(profile, 'trashed-project.seamproject'))
  }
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
  await click('.show-workspace')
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
  await js('document.querySelector(".library-filters input").id="query"')
  await input('query', 'nonexistent')
  await until('!!document.querySelector(".library-empty")')
  await input('query', 'bear')
  await until('document.querySelectorAll(".library-list li").length===1')
  await input('query', '')
  await click('.duplicate-library-project')
  await click('.confirm-library-save')
  await until('document.querySelectorAll(".library-list li").length===2')
  assert.equal(nativeSaves, 0)
  const manifest = async (name) =>
    JSON.parse(
      strFromU8(
        unzipSync(
          await fs.readFile(
            path.join(profile, 'Projects', name, 'Project.seamproject'),
          ),
        )['project.json'],
      ),
    )
  assert.equal((await manifest('Weekend bear')).settings.scale, '100')
  await click('.show-workspace')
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
      .readFile(path.join(profile, 'recovery.seamproject'))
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
  await click('.toggle-project-library')
  await until(`!!document.querySelector('[aria-label="Rename Weekend bear"]')`)
  await click('[aria-label="Rename Weekend bear"]')
  const renameInput = '.library-list .project-name-form input'
  await js(
    'document.querySelector(' +
      JSON.stringify(renameInput) +
      ').id="rename-test"',
  )
  await input('rename-test', 'Weekend bear (2)')
  await click('.library-list .project-name-form button')
  await until(
    'document.querySelector(".project-library .error")?.textContent.includes("already exists")',
  )
  await input('rename-test', 'Renamed bear')
  await click('.library-list .project-name-form button')
  await until(
    `document.querySelector(".project-toolbar strong").textContent.includes("Renamed bear") && !!document.querySelector('[aria-label="Delete Renamed bear"]')`,
  )
  assert.equal((await manifest('Renamed bear')).settings.scale, '100')
  await assert.rejects(manifest('Weekend bear'), { code: 'ENOENT' })
  const notes = path.join(profile, 'Projects', 'Renamed bear', 'notes.txt')
  await fs.writeFile(notes, 'keep')
  await js('void (window.confirm=()=>false)')
  await click('[aria-label="Delete Renamed bear"]')
  assert.equal(await fs.readFile(notes, 'utf8'), 'keep')
  assert.equal((await manifest('Renamed bear')).settings.scale, '100')
  await js('void (window.confirm=()=>true)')
  await click('[aria-label="Delete Renamed bear"]')
  await until(
    'document.querySelectorAll(".library-list li").length===1 && document.querySelector(".project-toolbar strong").textContent.includes("Untitled project")',
  )
  assert.equal(await fs.readFile(notes, 'utf8'), 'keep')
  await fs.access(path.join(profile, 'trashed-project.seamproject'))
  Menu.getApplicationMenu().getMenuItemById('preferences').click()
  await until('!!document.querySelector(".preferences[open]")')
  await click('.preferences-body section button')
  await until(
    'document.querySelector(".preferences .project-folder").textContent.includes("Alternate library")',
  )
  await click('.save-preferences')
  await until(
    'document.querySelector(".project-library .project-folder").textContent.includes("Alternate library") && !document.querySelector(".preferences") && !document.querySelector(".library-list")',
  )
  await click('.save-library-project')
  await input('library-project-name', 'Alternate pattern')
  await click('.confirm-library-save')
  await until(
    `!!document.querySelector('[aria-label="Open Alternate pattern"]')`,
  )
  await fs.access(
    path.join(alternate, 'Alternate pattern', 'Project.seamproject'),
  )
  await fs.access(
    path.join(profile, 'Projects', 'Weekend bear (2)', 'Project.seamproject'),
  )
  assert.equal(nativeSaves, 0)
  const portable = path.join(profile, 'portable.seam')
  await fs.copyFile(
    path.join(alternate, 'Alternate pattern', 'Project.seamproject'),
    portable,
  )
  let selected = portable
  dialog.showOpenDialog = async (_w, options) => {
    assert.ok(
      ['pdf', 'seamproject', 'seam', 'stitchscale'].every((ext) =>
        options.filters[0].extensions.includes(ext),
      ),
    )
    return { canceled: !selected, filePaths: [selected] }
  }
  await click('.close-project')
  await until(
    'document.querySelector(".show-workspace").disabled && !document.querySelector(".new-project").disabled',
  )
  await assert.rejects(fs.stat(path.join(profile, 'recovery.seamproject')), {
    code: 'ENOENT',
  })
  await click('.new-project')
  await until(
    'document.querySelector(".project-toolbar").textContent.includes("portable.seam")',
  )
  await click('#tab-size')
  await input('scale', '185')
  await js('void(window.confirm=()=>false)')
  await click('.close-project')
  assert.equal(await js('document.getElementById("scale").value'), '185')
  await js('void(window.confirm=()=>true)')
  await click('.toggle-project-library')
  selected = null
  await click('.new-project')
  await until('!document.querySelector(".new-project").disabled')
  assert.ok(
    await js(
      'document.querySelector(".project-toolbar").textContent.includes("portable.seam")',
    ),
  )
  const pdf = await require('pdf-lib').PDFDocument.create()
  pdf.addPage([200, 300])
  selected = path.join(profile, 'start.pdf')
  await fs.writeFile(selected, await pdf.save())
  await click('.new-project')
  await until(
    'document.querySelector(".source strong")?.textContent==="start.pdf" && !document.querySelector(".project-library")',
  )
  assert.ok(await js('document.querySelector(".undo-project").disabled'))
  assert.equal(await js('document.getElementById("scale").value'), '100')
  assert.ok(
    await js(
      'document.querySelector(".project-toolbar").textContent.includes("Untitled project")',
    ),
  )
  console.log(
    'Project library passed. Default save, validation, duplicate names, managed recovery, rename, reversible removal and custom folder.',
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
