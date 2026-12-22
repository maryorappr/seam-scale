import type { Box } from './packing'
import type { CanvasPoint } from './measurement'

type Region = Box & { outline?: CanvasPoint[] }

// Fill the interior of each traced polygon with its own label. Scan across
// cell centers so two shapes meeting at a vertex don't share a cell.
function labelRegion(
  b: Region,
  id: number,
  cells: Int16Array,
  cols: number,
  rows: number,
  unit: number,
) {
  const column = (x: number) =>
    Math.max(0, Math.min(cols - 2, Math.ceil(x / unit - 0.5)))
  const start = Math.max(0, Math.ceil(b.y / unit - 0.5))
  const end = Math.min(rows - 2, Math.ceil((b.y + b.height) / unit - 0.5))
  const ring = b.outline
  for (let row = start; row < end; row++) {
    const offset = (row + 1) * cols + 1
    if (!ring) {
      cells.fill(id, offset + column(b.x), offset + column(b.x + b.width))
      continue
    }
    const y = (row + 0.5) * unit
    const cuts: number[] = []
    let a = ring[ring.length - 1]
    for (const p of ring) {
      if (a.y > y !== p.y > y)
        cuts.push(a.x + ((y - a.y) * (p.x - a.x)) / (p.y - a.y))
      a = p
    }
    cuts.sort((a, b) => a - b)
    for (let i = 1; i < cuts.length; i += 2)
      cells.fill(id, offset + column(cuts[i - 1]), offset + column(cuts[i]))
  }
}

// Use the raster only to locate artwork. Keep all PDF strokes, images and
// text in the original form when placing each crop.
export function artworkBoxes(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  ppm: number,
  known: Region[],
) {
  // Never put facing edges of known pieces in one coarse detection cell.
  // The source render is bounded to 16 megapixels by findArtwork.
  const coarse = Math.max(1, Math.round(ppm))
  const near = coarse / ppm
  const crowded = known.some((a, i) =>
    known.some(
      (b, j) =>
        j < i &&
        a.x < b.x + b.width + near &&
        b.x < a.x + a.width + near &&
        a.y < b.y + b.height + near &&
        b.y < a.y + a.height + near,
    ),
  )
  const step = crowded ? 1 : coarse
  // A white border gives exterior flood fill a starting point even when ink
  // reaches a page edge.
  const cols = Math.ceil(width / step) + 2
  const rows = Math.ceil(height / step) + 2
  const cells = new Int16Array(rows * cols)
  const visible = (i: number) =>
    pixels[i + 3] && Math.min(pixels[i], pixels[i + 1], pixels[i + 2]) < 254
  for (let y = 0; y < height; y++) {
    const row = (1 + Math.floor(y / step)) * cols + 1
    for (let x = 0, i = y * width * 4; x < width; x++, i += 4)
      if (visible(i)) cells[row + Math.floor(x / step)] = -1
  }
  const boxes: Box[] = known.map((b, i) => {
    labelRegion(b, i + 1, cells, cols, rows, step / ppm)
    return { x: b.x, y: b.y, width: b.width, height: b.height }
  })
  // Four-connected background leaves the inside of even a diagonal
  // outline attached to its enclosing piece.
  // Each cell is queued at most once per pass. Reuse the same storage.
  const stack = new Uint32Array(cells.length)
  let size = 1
  cells[0] = -2
  const adjacent = [-1, 1, -cols, cols]
  while (size) {
    const i = stack[--size]
    for (const offset of adjacent)
      if (cells[i + offset] === 0) {
        cells[i + offset] = -2
        stack[size++] = i + offset
      }
  }
  const neighbors = [...adjacent, -cols - 1, -cols + 1, cols - 1, cols + 1]
  // Grow all known regions simultaneously into touching ink. Include the
  // outer halves of strokes in the crop without joining distinct labels.
  if (known.length) {
    for (let i = 0; i < cells.length; i++) {
      if (cells[i] > 0 && neighbors.some((delta) => cells[i + delta] === -1))
        stack[size++] = i
    }
    for (let i = 0; i < size; i++) {
      const index = stack[i]
      for (const delta of neighbors) {
        const next = index + delta
        if (cells[next] !== -1) continue
        cells[next] = cells[index]
        stack[size++] = next
      }
    }
    size = 0
    for (let index = 0; index < cells.length; index++) {
      const id = cells[index]
      if (id <= 0) continue
      const b = boxes[id - 1]
      const x = ((index % cols) - 1) * step,
        y = (Math.floor(index / cols) - 1) * step
      if (
        x >= b.x * ppm &&
        y >= b.y * ppm &&
        x + step <= (b.x + b.width) * ppm &&
        y + step <= (b.y + b.height) * ppm
      )
        continue
      const right = b.x + b.width,
        bottom = b.y + b.height
      let l = b.x,
        t = b.y,
        r = right,
        d = bottom
      for (let j = y; j < Math.min(y + step, height); j++)
        for (let k = x; k < Math.min(x + step, width); k++) {
          if (!visible((j * width + k) * 4)) continue
          l = Math.min(l, k / ppm)
          t = Math.min(t, j / ppm)
          r = Math.max(r, (k + 1) / ppm)
          d = Math.max(d, (j + 1) / ppm)
        }
      Object.assign(b, { x: l, y: t, width: r - l, height: d - t })
    }
  }
  for (let start = 0; start < cells.length; start++) {
    if (cells[start] !== -1) continue
    const id = boxes.length + 1
    cells[start] = id
    stack[size++] = start
    let left = width,
      top = height,
      right = 0,
      bottom = 0
    while (size) {
      const index = stack[--size]
      const x = ((index % cols) - 1) * step,
        y = (Math.floor(index / cols) - 1) * step
      if (x <= left || y <= top || x + step >= right || y + step >= bottom)
        for (let j = y; j < Math.min(y + step, height); j++)
          for (let k = x; k < Math.min(x + step, width); k++) {
            if (!visible((j * width + k) * 4)) continue
            left = Math.min(left, k)
            right = Math.max(right, k + 1)
            top = Math.min(top, j)
            bottom = Math.max(bottom, j + 1)
          }
      for (const offset of neighbors) {
        const next = index + offset
        if (cells[next] === 0 || cells[next] === -1) {
          cells[next] = id
          stack[size++] = next
        }
      }
    }
    boxes.push({
      x: left / ppm,
      y: top / ppm,
      width: (right - left) / ppm,
      height: (bottom - top) / ppm,
    })
    if (boxes.length > 1000)
      throw Error(
        'Too many separate marks to arrange. Choose Standard layout or clean up the scan.',
      )
  }
  // Interlocking pieces can have overlapping rectangles. Clip only these
  // pieces to their own runs of cells, leaving ordinary crops inexpensive.
  const masks = boxes.map((b, i) =>
    boxes.some(
      (a, j) =>
        i !== j &&
        a.x < b.x + b.width &&
        b.x < a.x + a.width &&
        a.y < b.y + b.height &&
        b.y < a.y + a.height,
    ),
  )
  if (masks.some(Boolean)) {
    const unit = step / ppm
    for (let y = 1; y < rows - 1; y++)
      for (let x = 1; x < cols - 1;) {
        const id = cells[y * cols + x]
        const start = x++
        while (x < cols - 1 && cells[y * cols + x] === id) x++
        if (!masks[id - 1]) continue
        const b = boxes[id - 1]
        const mask = (b.mask ??= [])
        mask.push({
          x: (start - 1) * unit,
          y: (y - 1) * unit,
          width: (x - start) * unit,
          height: unit,
        })
      }
  }
  return boxes.filter((b) => b.width > 0 && b.height > 0)
}
