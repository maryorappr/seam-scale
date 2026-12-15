const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const assert = require('node:assert/strict')
const { test } = require('node:test')
const {
  migrateProfile,
  migrateManagedArchive,
  LEGACY_EXTENSION,
  PROJECT_ARCHIVE,
  RECOVERY_ARCHIVE,
} = require('./project-migration.cjs')

test('imports a previous profile once with new archive names and keeps the source intact', async (t) => {
  const root = await fs.mkdtemp(
    path.join(os.tmpdir(), 'seam-and-scale-migration-'),
  )
  t.after(() => fs.rm(root, { recursive: true, force: true }))
  const previous = path.join(root, 'previous')
  const current = path.join(root, 'current')
  await fs.mkdir(path.join(previous, 'Projects', 'Bear'), { recursive: true })
  await fs.writeFile(path.join(previous, 'preferences.json'), 'preferences')
  await fs.writeFile(
    path.join(previous, 'recovery.' + LEGACY_EXTENSION),
    'recovery',
  )
  const original = path.join(
    previous,
    'Projects',
    'Bear',
    'Project.' + LEGACY_EXTENSION,
  )
  const imported = path.join(current, 'Projects', 'Bear', PROJECT_ARCHIVE)
  await fs.writeFile(original, 'archive')
  await migrateProfile(previous, current)
  assert.equal(await fs.readFile(imported, 'utf8'), 'archive')
  assert.equal(await fs.readFile(original, 'utf8'), 'archive')
  assert.equal(
    await fs.readFile(path.join(current, RECOVERY_ARCHIVE), 'utf8'),
    'recovery',
  )
  assert.equal(
    await fs.readFile(path.join(current, 'preferences.json'), 'utf8'),
    'preferences',
  )
  await fs.unlink(path.join(current, RECOVERY_ARCHIVE))
  await fs.writeFile(imported, 'new save')
  await migrateProfile(previous, current)
  assert.equal(await fs.readFile(imported, 'utf8'), 'new save')
  await assert.rejects(fs.access(path.join(current, RECOVERY_ARCHIVE)), {
    code: 'ENOENT',
  })
})

test('updates filenames in a custom library without overwriting a current archive', async (t) => {
  const folder = await fs.mkdtemp(
    path.join(os.tmpdir(), 'seam-and-scale-library-'),
  )
  t.after(() => fs.rm(folder, { recursive: true, force: true }))
  const original = path.join(folder, 'Project.' + LEGACY_EXTENSION)
  await fs.writeFile(original, 'previous save')
  const archive = await migrateManagedArchive(folder)
  assert.equal(await fs.readFile(archive, 'utf8'), 'previous save')
  await assert.rejects(fs.access(original), { code: 'ENOENT' })
  await fs.writeFile(original, 'other copy')
  await migrateManagedArchive(folder)
  assert.equal(await fs.readFile(archive, 'utf8'), 'previous save')
  assert.equal(await fs.readFile(original, 'utf8'), 'other copy')
})
