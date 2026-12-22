import { DEFAULT_CALIBRATION_MM } from './calibration'
import {
  makeLayout,
  MAX_TILES,
  rowName,
  type Layout,
  type Settings,
  type Tile,
} from './layout'

type Rect = { x: number; y: number; width: number; height: number }
export type Box = Rect & { mask?: Rect[] }
export type Placement = Box & { dx: number; dy: number; rotated: boolean }
type Bin = { free: Box[]; items: Placement[]; cols: number; rows: number }
const gap = 2
const epsilon = 1e-7
const right = (b: Box) => b.x + b.width
const bottom = (b: Box) => b.y + b.height

// Subtract the occupied rectangle from every free space. Remaining spaces
// can overlap each other, but never a placed piece.
function occupy(bin: Bin, used: Box) {
  const free = bin.free.flatMap((b) => {
    if (
      b.x >= right(used) ||
      b.y >= bottom(used) ||
      right(b) <= used.x ||
      bottom(b) <= used.y
    )
      return [b]
    const rest: Box[] = []
    if (b.x < used.x) rest.push({ ...b, width: used.x - b.x })
    if (b.y < used.y) rest.push({ ...b, height: used.y - b.y })
    if (right(b) > right(used))
      rest.push({ ...b, x: right(used), width: right(b) - right(used) })
    if (bottom(b) > bottom(used))
      rest.push({ ...b, y: bottom(used), height: bottom(b) - bottom(used) })
    return rest
  })
  bin.free = free.filter(
    (b, i) =>
      !free.some(
        (a, j) =>
          j !== i &&
          a.x <= b.x &&
          a.y <= b.y &&
          right(a) >= right(b) &&
          bottom(a) >= bottom(b) &&
          (j < i || a.width > b.width || a.height > b.height),
      ),
  )
}

function pack(boxes: Box[], probe: Layout, cols: number, rows: number) {
  const {
    printableWidth: w,
    printableHeight: h,
    settings: { overlap },
  } = probe
  const bins: Bin[] = []
  const span = (n: number, size: number) => size + (n - 1) * (size - overlap)
  const count = (length: number, size: number) =>
    Math.max(1, Math.ceil((length - overlap - epsilon) / (size - overlap)))
  let total = 0
  for (const box of boxes) {
    let best:
      { bin: Bin; item: Placement; used: Box; score: number } | undefined
    for (const bin of bins)
      for (const space of bin.free)
        for (const rotated of [false, true]) {
          const width = rotated ? box.height : box.width,
            height = rotated ? box.width : box.height
          if (width > space.width + epsilon || height > space.height + epsilon)
            continue
          const score = Math.min(space.width - width, space.height - height)
          if (!best || score < best.score)
            best = {
              bin,
              item: { ...box, dx: space.x, dy: space.y, rotated },
              used: { x: space.x, y: space.y, width, height },
              score,
            }
        }
    if (!best) {
      const options = [false, true].map((rotated) => {
        const width = rotated ? box.height : box.width,
          height = rotated ? box.width : box.height
        const nx = count(width, w),
          ny = count(height, h)
        return {
          width,
          height,
          rotated,
          nx,
          ny,
          fits: nx <= cols && ny <= rows,
        }
      })
      const choice =
        options.find((o) => o.fits) ??
        options.sort((a, b) => a.nx * a.ny - b.nx * b.ny)[0]
      const { width, height, rotated, nx, ny, fits } = choice
      const bin: Bin = {
        cols: fits ? cols : nx,
        rows: fits ? rows : ny,
        items: [],
        free: [],
      }
      total += bin.cols * bin.rows
      if (total > MAX_TILES) return
      // Oversized artwork gets a dedicated grid in whole-piece mode.
      if (fits)
        bin.free.push({
          x: 0,
          y: 0,
          width: span(cols, w),
          height: span(rows, h),
        })
      bins.push(bin)
      best = {
        bin,
        item: { ...box, dx: 0, dy: 0, rotated },
        used: { x: 0, y: 0, width, height },
        score: 0,
      }
    }
    const { bin, item, used } = best
    bin.items.push(item)
    // Leave clearance on all sides of neighboring pieces.
    occupy(bin, {
      x: used.x - gap,
      y: used.y - gap,
      width: used.width + 2 * gap,
      height: used.height + 2 * gap,
    })
  }
  return bins
}

function arrange(probe: Layout, bins: Bin[]): Layout {
  const {
    printableWidth: w,
    printableHeight: h,
    settings: { overlap },
  } = probe
  const tiles: Tile[] = [],
    placements: Placement[] = []
  let rows = 0,
    cols = 0
  // Wrap independent grids without adding overlap between unrelated sheets.
  const limit = Math.ceil(
    Math.sqrt(bins.reduce((sum, b) => sum + b.cols * b.rows, 0)),
  )
  let firstRow = 0,
    firstCol = 0,
    width = 0
  for (const bin of bins) {
    if (firstCol + bin.cols > limit) {
      firstRow = rows
      firstCol = 0
    }
    const top = firstRow * h,
      left = firstCol * w
    for (const item of bin.items)
      placements.push({ ...item, dx: item.dx + left, dy: item.dy + top })
    for (let r = 0; r < bin.rows; r++)
      for (let col = 0; col < bin.cols; col++) {
        const row = firstRow + r
        const x = col * (w - overlap),
          y = top + r * (h - overlap)
        if (
          !bin.items.some(
            (p) =>
              p.dx < x + w &&
              p.dy < y - top + h &&
              p.dx + (p.rotated ? p.height : p.width) > x &&
              p.dy + (p.rotated ? p.width : p.height) > y - top,
          )
        )
          continue
        tiles.push({
          row,
          col: firstCol + col,
          label: rowName(row) + (firstCol + col + 1),
          x: left + x,
          y,
          width: w,
          height: h,
          group: { col, row: r, rows: bin.rows, cols: bin.cols },
        })
      }
    firstCol += bin.cols
    rows = Math.max(rows, firstRow + bin.rows)
    cols = Math.max(cols, firstCol)
    width = Math.max(width, firstCol * w - (bin.cols - 1) * overlap)
  }
  return { ...probe, tiles, placements, rows, cols, width, height: rows * h }
}

export function packedLayout(
  regions: Box[],
  settings: Settings,
  optimize: boolean,
) {
  const probe = makeLayout(
    1,
    1,
    optimize ? { ...settings, landscape: false } : settings,
  )
  const { scale, scaleY = scale } = settings
  const scaled = ({ x, y, width, height }: Box) => ({
    x: x * scale,
    y: y * scaleY,
    width: width * scale,
    height: height * scaleY,
  })
  const boxes = regions.map((b) =>
    b.mask ? { ...scaled(b), mask: b.mask.map(scaled) } : scaled(b),
  )
  boxes.sort((a, b) => b.width * b.height - a.width * a.height)
  let best: Layout | undefined
  function tryGrid(p: Layout, cols: number, rows: number) {
    if (best?.tiles.length === 1) return
    const bins = pack(boxes, p, cols, rows)
    if (!bins) return
    const layout = arrange(p, bins)
    if (!best || layout.tiles.length < best.tiles.length) best = layout
  }
  tryGrid(probe, 1, 1)
  if (optimize) {
    const other = { ...settings, landscape: true }
    const probes = [probe]
    if (
      settings.includeCalibration === false ||
      (settings.calibrationSize ?? DEFAULT_CALIBRATION_MM) <=
        probe.printableWidth - 60
    )
      probes.push(makeLayout(1, 1, other))
    for (const p of probes) {
      if (p !== probe) tryGrid(p, 1, 1)
      // Also consider the tight original arrangement, including interlocking pieces.
      const x = Math.min(...boxes.map((b) => b.x)),
        y = Math.min(...boxes.map((b) => b.y))
      const width = Math.max(...boxes.map(right)) - x,
        height = Math.max(...boxes.map(bottom)) - y
      const bins = pack([{ x, y, width, height }], p, 1, 1)
      if (bins) {
        const candidate = arrange(p, bins)
        if (!best || candidate.tiles.length < best.tiles.length)
          best = candidate
      }
      // Bound interactive search on text-heavy sheets with many small marks.
      const limit = boxes.length > 250 ? 3 : 12
      for (
        let n = 2;
        n <= Math.min(limit, (best?.tiles.length ?? 201) - 1);
        n++
      )
        for (let c = 1; c <= n; c++) if (n % c === 0) tryGrid(p, c, n / c)
    }
  }
  if (!best)
    throw Error('This layout exceeds 200 tiles. Reduce the scale or margins.')
  return best
}
