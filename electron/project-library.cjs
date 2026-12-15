const fs = require('node:fs/promises')
const path = require('node:path')
const { atomicWrite, projectBytes } = require('./projects.cjs')

const {
  PROJECT_ARCHIVE: ARCHIVE,
  migrateManagedArchive,
} = require('./project-migration.cjs')

function safeName(input) {
  const name = typeof input === 'string' ? input.trim() : ''
  if (
    !name ||
    name.length > 80 ||
    // Windows filenames exclude ASCII control characters.
    // eslint-disable-next-line no-control-regex
    /[<>:"/\\|?*\u0000-\u001f]/.test(name) ||
    name.endsWith('.') ||
    /^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])(?:\.|$)/i.test(name)
  )
    throw Error(
      'Use a project name of up to 80 characters without reserved Windows names or filename characters.',
    )
  return name
}

function projectLibrary(root) {
  async function directory() {
    await fs.mkdir(root, { recursive: true })
    return fs.realpath(root)
  }
  async function locate(key) {
    if (key !== safeName(key)) throw Error('Invalid project name.')
    const base = await directory()
    const folder = path.join(base, key)
    const file = path.join(folder, ARCHIVE)
    const folderInfo = await fs.lstat(folder)
    if (!folderInfo.isDirectory() || (await fs.realpath(folder)) !== folder)
      throw Error('Choose a regular project from the library.')
    const archiveInfo = await fs.lstat(file).catch(async (error) => {
      if (error.code !== 'ENOENT') throw error
      return fs.lstat(await migrateManagedArchive(folder))
    })
    if (!archiveInfo.isFile() || (await fs.realpath(file)) !== file)
      throw Error('Choose a regular project from the library.')
    return {
      file,
      folder,
      root: base,
      modified: archiveInfo.mtimeMs,
      created: folderInfo.birthtimeMs,
    }
  }
  async function list() {
    const base = await directory()
    const entries = await fs.readdir(base, { withFileTypes: true })
    const projects = []
    for (const entry of entries) {
      if (!entry.isDirectory()) continue
      try {
        const { modified, created } = await locate(entry.name)
        projects.push({ key: entry.name, name: entry.name, modified, created })
      } catch {
        // Ignore folders that are not managed projects or have been moved.
      }
    }
    return {
      folder: base,
      projects: projects.sort(
        (a, b) => b.modified - a.modified || a.name.localeCompare(b.name),
      ),
    }
  }
  async function create(input, bytes) {
    const name = safeName(input)
    projectBytes(bytes)
    const base = await directory()
    for (let copy = 1; copy <= 999; copy++) {
      const suffix = copy === 1 ? '' : ' (' + copy + ')'
      const key = name.slice(0, 80 - suffix.length).trimEnd() + suffix
      const folder = path.join(base, key)
      try {
        await fs.mkdir(folder)
      } catch (error) {
        if (error.code === 'EEXIST') continue
        throw error
      }
      const file = path.join(folder, ARCHIVE)
      try {
        await atomicWrite(file, bytes)
      } catch (error) {
        await fs.rmdir(folder).catch(() => {})
        throw error
      }
      return {
        key,
        file,
        root: base,
        created: (await fs.stat(folder)).birthtimeMs,
      }
    }
    throw Error(
      'There are too many projects with this name. Choose a different name.',
    )
  }
  async function checked(key, created) {
    const entry = await locate(key)
    if (entry.created !== created)
      throw Error(
        'This project changed on disk. Refresh the list and try again.',
      )
    return entry
  }
  async function rename(key, created, input) {
    const name = safeName(input)
    const entry = await checked(key, created)
    if (name === key) return { ...entry, key }
    const target = path.join(entry.root, name)
    try {
      if ((await fs.realpath(target)) !== entry.folder)
        throw Error('A folder with that name already exists.')
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
    }
    await fs.rename(entry.folder, target)
    return { ...(await locate(name)), key: name }
  }
  return { directory, list, locate, create, checked, rename }
}

module.exports = { projectLibrary }
