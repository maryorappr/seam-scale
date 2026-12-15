const fs = require('node:fs/promises')
const path = require('node:path')
const { randomUUID } = require('node:crypto')
const MAX_PROJECT_BYTES = 100 * 1024 * 1024
function projectBytes(bytes) {
  if (
    !(bytes instanceof Uint8Array) ||
    bytes.length < 4 ||
    bytes.length > MAX_PROJECT_BYTES ||
    bytes[0] !== 0x50 ||
    bytes[1] !== 0x4b ||
    bytes[2] !== 3 ||
    bytes[3] !== 4
  )
    throw new Error('Choose a valid Seam & Scale project smaller than 100 MB.')
  return bytes
}
async function readProject(filename) {
  const handle = await fs.open(filename, 'r')
  try {
    const stat = await handle.stat()
    if (!stat.isFile() || stat.size > MAX_PROJECT_BYTES)
      throw new Error('Choose a project smaller than 100 MB.')
    return projectBytes(new Uint8Array(await handle.readFile()))
  } finally {
    await handle.close()
  }
}
// Same-directory temporary file + flush + rename keeps the previous save intact
// if writing fails. No caller-supplied temporary paths or renderer paths.
async function atomicWrite(filename, bytes) {
  return atomicWriteFile(filename, projectBytes(bytes))
}
async function atomicWriteFile(filename, bytes) {
  const temporary = path.join(
    path.dirname(filename),
    `.${path.basename(filename)}.${randomUUID()}.tmp`,
  )
  let handle
  try {
    handle = await fs.open(temporary, 'wx')
    await handle.writeFile(bytes)
    await handle.sync()
    await handle.close()
    handle = null
    await fs.rename(temporary, filename)
  } finally {
    await handle?.close()
    await fs.rm(temporary, { force: true })
  }
}
module.exports = {
  projectBytes,
  readProject,
  atomicWrite,
  atomicWriteFile,
  MAX_PROJECT_BYTES,
}
