const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { loadPreferences, savePreferences } = require('./preferences.cjs')

test('preferences survive reopen, reject invalid writes and report corrupt files', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'seam-and-scale-prefs-'))
  t.after(() => fs.rm(dir, { recursive: true, force: true }))
  const file = path.join(dir, 'preferences.json')
  const settings = {
    version: 1,
    defaults: { unit: 'in' },
    colors: {
      printedSheets: '#112233',
      sourcePages: '#abcabc',
      namedPieces: '#220022',
    },
    highlightPages: true,
    snapPages: false,
  }
  assert.equal(await loadPreferences(file), null)
  await savePreferences(file, settings)
  await savePreferences(file, { ...settings, snapPages: true })
  await assert.rejects(
    savePreferences(file, { ...settings, colors: {} }),
    /color/,
  )
  await assert.rejects(
    savePreferences(file, { ...settings, extra: 'x'.repeat(17000) }),
    /large/,
  )
  assert.deepEqual(await loadPreferences(file), {
    ...settings,
    snapPages: true,
  })
  assert.deepEqual(await fs.readdir(dir), ['preferences.json'])
  await fs.writeFile(file, '{')
  await assert.rejects(loadPreferences(file), SyntaxError)
  assert.equal(await fs.readFile(file, 'utf8'), '{')
})
