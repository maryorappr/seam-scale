import { rowName, type Layout, type Tile } from './layout'
import type { Assembly } from './grid'

type Axis = 'right' | 'down'
type Link = { from: Tile; to: Tile; axis: Axis }

// Only retain a verified join while both pages are still neighbors in the
// expected direction. A drag, swap or grid change can invalidate a match.
function neighbors(cells: Tile[], assembly: Assembly): Link[] {
  const pages = new Map(cells.map((c) => [c.sourcePage, c]))
  const links: Link[] = []
  for (const { from, to, axis } of assembly.joins ?? []) {
    const a = pages.get(from),
      b = pages.get(to)
    if (
      a &&
      b &&
      b.col - a.col === Number(axis === 'right') &&
      b.row - a.row === Number(axis === 'down')
    )
      links.push({ from: a, to: b, axis })
  }
  return links
}

// Each split seam costs more than all possible bands combined. Keep
// matched artwork together first, then minimize the number of sheets.
function bands(count: number, capacity: number, seams: number[]) {
  const cost = Array<number>(count + 1).fill(Infinity)
  const end = Array<number>(count)
  cost[count] = 0
  for (let i = count - 1; i >= 0; i--) {
    for (let j = Math.min(count, i + capacity); j > i; j--) {
      const score =
        cost[j] + 1 + (count + 1) * seams.filter((s) => s === j).length
      if (score < cost[i]) {
        cost[i] = score
        end[i] = j
      }
    }
  }
  const band: number[] = []
  for (let i = 0, n = 0; i < count; i = end[i], n++)
    for (let j = i; j < end[i]; j++) band[j] = n
  return band
}

export function reducedSheets(
  probe: Layout,
  cells: Tile[],
  assembly: Assembly,
  cols: number,
  rows: number,
  width: number,
  height: number,
): Layout {
  const joins = neighbors(cells, assembly)
  const capacity = (span: number, cell: number) =>
    Math.max(1, Math.floor((span + 1e-7) / cell))
  const xs = bands(
    cols,
    capacity(probe.printableWidth, cells[0].width),
    joins.filter((j) => j.axis === 'right').map((j) => j.to.col),
  )
  const ys = bands(
    rows,
    capacity(probe.printableHeight, cells[0].height),
    joins.filter((j) => j.axis === 'down').map((j) => j.to.row),
  )
  const groups = new Map<string, Tile>()
  for (const cell of cells) {
    const col = xs[cell.col],
      row = ys[cell.row],
      label = rowName(row) + String(col + 1)
    let tile = groups.get(label)
    if (!tile) {
      tile = {
        row,
        col,
        label,
        x: cell.x,
        y: cell.y,
        width: cell.width,
        height: cell.height,
        cells: [],
      }
      groups.set(label, tile)
    }
    const x = Math.min(tile.x, cell.x),
      y = Math.min(tile.y, cell.y)
    tile.width = Math.max(tile.x + tile.width, cell.x + cell.width) - x
    tile.height = Math.max(tile.y + tile.height, cell.y + cell.height) - y
    tile.x = x
    tile.y = y
    tile.cells!.push(cell)
  }
  const tiles = [...groups.values()].sort(
    (a, b) => a.row - b.row || a.col - b.col,
  )
  for (const tile of tiles) {
    const members = tile.cells!
    const paired = joins.filter(
      (j) => members.includes(j.from) && members.includes(j.to),
    )
    tile.cutLines = cutLines(members, paired)
  }
  return {
    ...probe,
    width,
    height,
    tiles,
    cols: xs[cols - 1] + 1,
    rows: ys[rows - 1] + 1,
    reducedSheets: true,
    settings: {
      ...probe.settings,
      guideStyle:
        (probe.settings.printCuts ?? probe.settings.guideStyle !== 'none')
          ? 'dashed'
          : 'none',
    },
    overlapX: 0,
    overlapY: 0,
  }
}

// Coordinates are in scaled pattern millimeters, shared by canvas and export.
// A verified seam inside one sheet is continuous artwork, never a cut.
function cutLines(cells: Tile[], joins: Link[]) {
  const lines = new Map<
    string,
    { x1: number; y1: number; x2: number; y2: number }
  >()
  function edge(x1: number, y1: number, x2: number, y2: number) {
    const key = [x1, y1, x2, y2].map((v) => v.toFixed(4)).join(',')
    lines.set(key, { x1, y1, x2, y2 })
  }
  for (const c of cells) {
    const { x, y, width: w, height: h } = c
    if (!joins.some((j) => j.to === c && j.axis === 'right'))
      edge(x, y, x, y + h)
    if (!joins.some((j) => j.from === c && j.axis === 'right'))
      edge(x + w, y, x + w, y + h)
    if (!joins.some((j) => j.to === c && j.axis === 'down'))
      edge(x, y, x + w, y)
    if (!joins.some((j) => j.from === c && j.axis === 'down'))
      edge(x, y + h, x + w, y + h)
  }
  return [...lines.values()]
}
