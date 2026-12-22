import type { Box } from './packing'

// Use the raster only to locate artwork. Keep all PDF strokes, images and
// text in the original form when placing each crop.
export function artworkBoxes(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  ppm: number,
  known: Box[],
) {
  const step = Math.max(1, Math.round(ppm))
  // A white border gives exterior flood fill a starting point even when ink
  // reaches a page edge.
  const cols = Math.ceil(width / step) + 2
  const rows = Math.ceil(height / step) + 2
  const cells = new Int32Array(rows * cols)
  const visible = (i: number) =>
    pixels[i + 3] && Math.min(pixels[i], pixels[i + 1], pixels[i + 2]) < 254
  for (let y = 0; y < height; y++) {
    const row = (1 + Math.floor(y / step)) * cols + 1
    for (let x = 0, i = y * width * 4; x < width; x++, i += 4)
      if (visible(i)) cells[row + Math.floor(x / step)] = -1
  }
  // Explicit regions keep disconnected marks together.
  for (const b of known) {
    const x = Math.max(0, Math.floor((b.x * ppm) / step)),
      end = Math.min(cols - 2, Math.ceil(((b.x + b.width) * ppm) / step))
    if (x >= end) continue
    for (
      let y = Math.max(0, Math.floor((b.y * ppm) / step));
      y < Math.min(rows - 2, ((b.y + b.height) * ppm) / step);
      y++
    )
      cells.fill(-1, (y + 1) * cols + x + 1, (y + 1) * cols + end + 1)
  }
  // Four-connected background leaves the inside of even a diagonal
  // outline attached to its enclosing piece.
  const stack = [0]
  cells[0] = -2
  const adjacent = [-1, 1, -cols, cols]
  while (stack.length) {
    const i = stack.pop()!
    for (const offset of adjacent)
      if (cells[i + offset] === 0) {
        cells[i + offset] = -2
        stack.push(i + offset)
      }
  }
  const neighbors = [...adjacent, -cols - 1, -cols + 1, cols - 1, cols + 1]
  const boxes: Box[] = []
  for (let start = 0; start < cells.length; start++) {
    if (cells[start] !== -1) continue
    const id = boxes.length + 1
    cells[start] = id
    stack.push(start)
    let left = width,
      top = height,
      right = 0,
      bottom = 0
    while (stack.length) {
      const index = stack.pop()!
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
          stack.push(next)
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
