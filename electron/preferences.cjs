const fs = require('node:fs/promises')
const { atomicWriteFile } = require('./projects.cjs')
const MAX_BYTES = 16 * 1024
function preferenceData(value) {
  if (
    !value ||
    value.version !== 1 ||
    typeof value.defaults !== 'object' ||
    typeof value.colors !== 'object' ||
    !value.defaults ||
    !value.colors ||
    typeof value.highlightPages !== 'boolean' ||
    typeof value.snapPages !== 'boolean'
  )
    throw new Error('Invalid preferences file.')
  for (const key of ['printedSheets', 'sourcePages', 'namedPieces'])
    if (!/^#[a-f\d]{6}$/i.test(value.colors[key] ?? ''))
      throw new Error('Invalid highlight color.')
  const data = JSON.stringify(value)
  if (Buffer.byteLength(data) > MAX_BYTES)
    throw new Error('Preferences file is too large.')
  return data
}
async function loadPreferences(filename) {
  let handle
  try {
    handle = await fs.open(filename, 'r')
    if ((await handle.stat()).size > MAX_BYTES)
      throw new Error('Preferences file is too large.')
    const value = JSON.parse(await handle.readFile('utf8'))
    preferenceData(value)
    return value
  } catch (error) {
    if (error.code === 'ENOENT') return null
    throw error
  } finally {
    await handle?.close()
  }
}
async function savePreferences(filename, value) {
  const data = preferenceData(value)
  await atomicWriteFile(filename, data)
}
module.exports = { loadPreferences, savePreferences }
