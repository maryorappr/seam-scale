import { spawn } from 'node:child_process'
import electron from 'electron'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

const env = { ...process.env }
delete env.ELECTRON_RUN_AS_NODE
delete env.SEAM_AND_SCALE_DEV_URL
const testData = process.argv[2]?.endsWith('-smoke.cjs')
  ? await fs.mkdtemp(path.join(os.tmpdir(), 'seam-and-scale-test-session-'))
  : null
if (testData) env.SEAM_AND_SCALE_TEST_DATA_DIR = testData
const child = spawn(
  electron,
  process.argv.slice(2).length ? process.argv.slice(2) : ['.'],
  { env, stdio: 'inherit', windowsHide: true },
)
child.on('error', (error) => {
  console.error(error)
  process.exitCode = 1
})
child.on('close', async (code) => {
  if (testData)
    await fs
      .rm(testData, {
        recursive: true,
        force: true,
        maxRetries: 10,
        retryDelay: 200,
      })
      .catch((error) =>
        console.error('Could not clean temporary test session:', error.message),
      )
  process.exitCode = code ?? 1
})
for (const signal of ['SIGINT', 'SIGTERM'])
  process.on(signal, () => child.kill())
