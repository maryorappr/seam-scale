const fs = require('node:fs/promises')
const { COPYFILE_EXCL } = require('node:fs').constants
const path = require('node:path')

// Compatibility identifiers for work saved by earlier versions.
const LEGACY_EXTENSION = 'stitchscale'
const LEGACY_PROFILE = 'StitchScale'
const PROJECT_EXTENSION = 'seamproject'
const PROJECT_ARCHIVE = 'Project.' + PROJECT_EXTENSION
const RECOVERY_ARCHIVE = 'recovery.' + PROJECT_EXTENSION

async function copyMissing(from, to) {
  try {
    if (!(await fs.lstat(from)).isFile()) return false
    await fs.copyFile(from, to, COPYFILE_EXCL)
    return true
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'EEXIST') return false
    throw error
  }
}

async function migrateManagedArchive(folder) {
  const oldFile = path.join(folder, 'Project.' + LEGACY_EXTENSION)
  const newFile = path.join(folder, PROJECT_ARCHIVE)
  if (await copyMissing(oldFile, newFile)) await fs.unlink(oldFile)
  return newFile
}

// Copy personal data forward once. The previous location remains a backup.
async function migrateProfile(previous, current) {
  const marker = path.join(current, '.profile-imported')
  if (
    await fs.lstat(marker).catch((error) => {
      if (error.code === 'ENOENT') return null
      throw error
    })
  )
    return
  await fs.mkdir(current, { recursive: true })
  await copyMissing(
    path.join(previous, 'preferences.json'),
    path.join(current, 'preferences.json'),
  )
  await copyMissing(
    path.join(previous, 'recovery.' + LEGACY_EXTENSION),
    path.join(current, RECOVERY_ARCHIVE),
  )
  const oldProjects = path.join(previous, 'Projects')
  const newProjects = path.join(current, 'Projects')
  const projects = await fs
    .readdir(oldProjects, { withFileTypes: true })
    .catch((error) => {
      if (error.code === 'ENOENT') return []
      throw error
    })
  for (const entry of projects) {
    if (!entry.isDirectory()) continue
    const source = path.join(
      oldProjects,
      entry.name,
      'Project.' + LEGACY_EXTENSION,
    )
    if (
      !(
        await fs.lstat(source).catch((error) => {
          if (error.code === 'ENOENT') return null
          throw error
        })
      )?.isFile()
    )
      continue
    const destination = path.join(newProjects, entry.name)
    await fs.mkdir(destination, { recursive: true })
    if (
      !(await fs.lstat(destination)).isDirectory() ||
      (await fs.realpath(destination)) !==
        path.join(await fs.realpath(newProjects), entry.name)
    )
      continue
    await copyMissing(source, path.join(destination, PROJECT_ARCHIVE))
  }
  await fs.writeFile(marker, '1')
}

module.exports = {
  LEGACY_EXTENSION,
  LEGACY_PROFILE,
  PROJECT_EXTENSION,
  PROJECT_ARCHIVE,
  RECOVERY_ARCHIVE,
  migrateProfile,
  migrateManagedArchive,
}
