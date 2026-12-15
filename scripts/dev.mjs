import { createServer } from 'vite'
import { spawn } from 'node:child_process'
import electron from 'electron'

const server = await createServer({
  server: { host: '127.0.0.1', port: 5174, strictPort: false },
})
await server.listen()
const address = server.httpServer.address()
const env = {
  ...process.env,
  SEAM_AND_SCALE_DEV_URL: `http://127.0.0.1:${address.port}/`,
}
delete env.ELECTRON_RUN_AS_NODE
const child = spawn(
  electron,
  process.argv.includes('--smoke') ? ['scripts/desktop-smoke.cjs'] : ['.'],
  {
    env,
    stdio: 'inherit',
    windowsHide: true,
  },
)
let closing = false
async function close(code = 0) {
  if (closing) return
  closing = true
  child.kill()
  await server.close()
  process.exit(code)
}
child.on('error', (error) => {
  console.error(error)
  void close(1)
})
child.on('exit', (code) => {
  void close(code ?? 0)
})
process.on('SIGINT', () => {
  void close()
})
process.on('SIGTERM', () => {
  void close()
})
console.log(`Seam & Scale desktop is using ${env.SEAM_AND_SCALE_DEV_URL}`)
