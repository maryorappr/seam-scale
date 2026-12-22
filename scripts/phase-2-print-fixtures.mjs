import { mkdir, writeFile } from 'node:fs/promises'
import { crc32, deflateSync } from 'node:zlib'
import { PDFDocument, rgb } from 'pdf-lib'

const output = new URL('../release/phase-2-printer-checks/', import.meta.url)

async function joinFixture() {
  const point = 72 / 25.4
  const source = await PDFDocument.create()
  const art = source.addPage([280 * point, 130 * point])
  const ink = rgb(0, 0, 0)
  art.drawRectangle({
    x: 20 * point,
    y: 25 * point,
    width: 240 * point,
    height: 80 * point,
    borderWidth: 0.35 * point,
    borderColor: ink,
  })
  art.drawLine({
    start: { x: 20 * point, y: 25 * point },
    end: { x: 260 * point, y: 105 * point },
    thickness: 0.35 * point,
    color: ink,
  })
  art.drawText('240 x 80 mm at 100%   |   Source overlap 20 mm', {
    x: 27 * point,
    y: 12 * point,
    size: 10,
  })
  const split = await PDFDocument.create()
  for (const start of [0, 130]) {
    const page = split.addPage([150 * point, 130 * point])
    const crop = await split.embedPage(art, {
      left: start * point,
      bottom: 0,
      right: (start + 150) * point,
      top: 130 * point,
    })
    page.drawPage(crop)
  }
  return split.save()
}

function scanFixture() {
  const width = 540
  const height = 430
  const corners = [
    [95, 45],
    [495, 145],
    [435, 385],
    [35, 285],
  ]
  const stride = width + 1
  const pixels = Buffer.alloc(stride * height)
  for (let y = 0; y < height; y++) {
    const row = y * stride
    pixels.fill(255, row + 1, row + stride)
    for (let n = 0; n < corners.length; n++) {
      const [x0, y0] = corners[n]
      const [x1, y1] = corners[(n + 1) % corners.length]
      const dx = x1 - x0
      const dy = y1 - y0
      for (let x = Math.min(x0, x1) - 2; x <= Math.max(x0, x1) + 2; x++) {
        const t = Math.max(
          0,
          Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy)),
        )
        if (Math.hypot(x - x0 - t * dx, y - y0 - t * dy) <= 1.5)
          pixels[row + x + 1] = 0
      }
    }
  }
  function chunk(type, contents = Buffer.alloc(0)) {
    const body = Buffer.concat([Buffer.from(type, 'ascii'), contents])
    const length = Buffer.alloc(4)
    const checksum = Buffer.alloc(4)
    length.writeUInt32BE(contents.length)
    checksum.writeUInt32BE(crc32(body))
    return Buffer.concat([length, body, checksum])
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header[8] = 8
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(pixels)),
    chunk('IEND'),
  ])
}

await mkdir(output, { recursive: true })
await Promise.all([
  writeFile(new URL('scan-100-by-60-mm.png', output), scanFixture()),
  writeFile(new URL('overlap-240-by-80-mm.pdf', output), await joinFixture()),
])
