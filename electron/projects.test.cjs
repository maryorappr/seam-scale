const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { atomicWrite, readProject, projectBytes } = require('./projects.cjs')
const archive = Buffer.from([0x50, 0x4b, 3, 4, 1, 2, 3, 4])
test('project saves atomically replace a previous file and failed writes preserve it', async () => {
  const directory = await fs.mkdtemp(
    path.join(os.tmpdir(), 'seam-and-scale-atomic-'),
  )
  try {
    const filename = path.join(directory, 'pattern.seamproject')
    await atomicWrite(filename, archive)
    assert.deepEqual(Buffer.from(await readProject(filename)), archive)
    const updated = Buffer.concat([archive, Buffer.from('updated')])
    await atomicWrite(filename, updated)
    await assert.rejects(
      atomicWrite(filename, Buffer.from('not a project')),
      /valid Seam & Scale/,
    )
    assert.deepEqual(Buffer.from(await fs.readFile(filename)), updated)
    assert.deepEqual(await fs.readdir(directory), ['pattern.seamproject'])
  } finally {
    await fs.rm(directory, { recursive: true, force: true })
  }
})
test('project file validation rejects nonbinary and invalid archive headers', () => {
  for (const value of [null, 'text', Buffer.from('PKxx'), Buffer.from('')])
    assert.throws(() => projectBytes(value), /valid Seam & Scale/)
})
