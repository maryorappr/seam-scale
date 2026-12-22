import { inspectMoves, maxMoves, type Bounds, type Move } from './embroidery.ts'

export type PesDesign = { moves: Move[]; header: Uint8Array; icons: Uint8Array }
export const maxPesBytes = 32 * 1024 * 1024

function invalid(): never {
  throw new Error('Incomplete or unsupported PES stitch data.')
}

// Read the machine instructions from the embedded PEC block. The optional
// object section before it describes the original geometry only.
export function readPes(bytes: Uint8Array): PesDesign {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length)
  if (
    bytes.length < 12 ||
    bytes.length > maxPesBytes ||
    !/^#PES\d{4}$/.test(new TextDecoder().decode(bytes.subarray(0, 8)))
  )
    invalid()
  const offset = view.getUint32(8, true)
  const block = offset + 512
  if (
    offset < 12 ||
    block + 16 >= bytes.length ||
    new TextDecoder().decode(bytes.subarray(offset, offset + 3)) !== 'LA:'
  )
    invalid()
  const header = bytes.slice(offset, block)
  const end = block + (view.getUint32(block + 2, true) & 0xffffff)
  if (end > bytes.length || bytes[block + 5] !== 0x31) invalid()
  let cursor = block + 16
  function take() {
    if (cursor >= end) invalid()
    return bytes[cursor++]
  }
  let flags = 0
  function axis(high: number) {
    if (high < 128) return high >= 64 ? high - 128 : high
    if (high & 0x40) invalid()
    flags |= high & 0x30
    const value = ((high & 15) << 8) | take()
    return value >= 2048 ? value - 4096 : value
  }
  const moves: Move[] = []
  let x = 0,
    y = 0
  while (true) {
    const first = take()
    if (first === 255) break
    if (moves.length >= maxMoves)
      throw new Error('PES exceeds 250,000 commands.')
    if (first === 254 && take() === 176) {
      take()
      moves.push({ kind: 'color', x, y })
      continue
    }
    flags = 0
    x += axis(first)
    y += axis(take())
    moves.push({
      kind: flags & 32 ? 'trim' : flags & 16 ? 'jump' : 'stitch',
      x,
      y,
    })
  }
  const stats = inspectMoves(moves)
  if (!stats.stitches || stats.changes !== header[48]) invalid()
  const size = header[34] * header[35] * (stats.changes + 2)
  if (!size || size > 1024 * 1024) invalid()
  const icons = new Uint8Array(size)
  icons.set(bytes.subarray(end, end + size))
  return { moves, header, icons }
}

function stitchIcons(
  design: PesDesign,
  moves: readonly Move[],
  bounds: Bounds,
) {
  const stride = design.header[34]
  const width = stride * 8
  const height = design.header[35]
  const frameSize = stride * height
  const icons = new Uint8Array(design.icons.length)
  const scale = Math.min(
    Math.max(0, width - 5) / Math.max(1, bounds.maxX - bounds.minX),
    Math.max(0, height - 5) / Math.max(1, bounds.maxY - bounds.minY),
  )
  const xOffset = (width - 1 - (bounds.maxX + bounds.minX) * scale) / 2
  const yOffset = (height - 1 - (bounds.maxY + bounds.minY) * scale) / 2
  let last = { x: 0, y: 0 }
  let frame = frameSize
  function mark({ x, y }: { x: number; y: number }) {
    const column = Math.round(x * scale + xOffset)
    const row = Math.round(y * scale + yOffset)
    const index = row * stride + (column >> 3)
    const bit = 1 << (column & 7)
    icons[index] |= bit
    icons[frame + index] |= bit
  }
  for (const move of moves) {
    if (move.kind === 'color') frame += frameSize
    if (move.kind === 'stitch') {
      mark(last)
      mark(move)
    }
    last = move
  }
  return icons
}

// Stitch-only PES v1 preserves the PEC palette and omits version-specific
// thread charts and editing objects.
export function writePes(
  design: PesDesign,
  moves: readonly Move[],
  { refreshIcons = false } = {},
) {
  const { minX, maxX, minY, maxY, changes, stitchBounds } = inspectMoves(moves)
  if (
    moves.length > maxMoves ||
    !stitchBounds ||
    maxX - minX > 65535 ||
    maxY - minY > 65535 ||
    changes !== design.header[48]
  )
    invalid()
  if (
    stitchBounds.minX === stitchBounds.maxX &&
    stitchBounds.minY === stitchBounds.maxY
  )
    throw new Error('All stitches land on one point. Increase the scale.')
  const data: number[] = []
  function axis(delta: number, flag: number) {
    if (delta < -2048 || delta > 2047)
      throw new Error('Travel exceeds the PES limit. Reduce the scale.')
    if (!flag && delta >= -63 && delta <= 62) data.push(delta & 127)
    else data.push(128 | flag | ((delta >> 8) & 15), delta & 255)
  }
  let x = 0,
    y = 0,
    color = 0
  for (const move of moves) {
    if (move.kind === 'color') {
      data.push(254, 176, color++ % 2 ? 1 : 2)
      continue
    }
    const flag = move.kind === 'trim' ? 32 : move.kind === 'jump' ? 16 : 0
    axis(move.x - x, flag)
    axis(move.y - y, flag)
    x = move.x
    y = move.y
  }
  data.push(255)
  const offset = 22
  const block = offset + 512
  const length = 16 + data.length
  const out = new Uint8Array(block + length + design.icons.length)
  const view = new DataView(out.buffer)
  out.set(new TextEncoder().encode('#PES0001'))
  view.setUint32(8, offset, true)
  out.set(design.header, offset)
  view.setUint32(block + 2, length, true)
  out.set([0x31, 255, 240], block + 5)
  view.setUint16(block + 8, maxX - minX, true)
  view.setUint16(block + 10, maxY - minY, true)
  view.setUint16(block + 12, 480, true)
  view.setUint16(block + 14, 432, true)
  out.set(data, block + 16)
  out.set(
    refreshIcons ? stitchIcons(design, moves, stitchBounds) : design.icons,
    block + length,
  )
  return out
}
