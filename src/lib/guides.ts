import type { Layout, Tile } from './layout'

export function guideGray(darkness = 50): number {
  return 1 - darkness / 100
}
export type GuideLine = {
  x1: number
  y1: number
  x2: number
  y2: number
  dashed?: boolean
}

export function tileGuides(tile: Tile, layout: Layout): GuideLine[] {
  const style = layout.settings.guideStyle ?? 'corners'
  if (style === 'none' || tile.cells) return []
  const size = layout.settings.guideSize ?? 2
  if (!Number.isFinite(size) || size < 0.5 || size > 8)
    throw new Error('Guide size must be between 0.5 and 8 mm.')
  const w = layout.printableWidth
  const h = layout.printableHeight
  const overlapX = layout.overlapX ?? layout.settings.overlap,
    overlapY = layout.overlapY ?? layout.settings.overlap
  const vertical = new Set([0, w])
  const horizontal = new Set([0, h])
  if (overlapX > 0) {
    if ((tile.group?.col ?? tile.col) > 0) vertical.add(overlapX)
    if ((tile.group?.col ?? tile.col) < (tile.group?.cols ?? layout.cols) - 1)
      vertical.add(w - overlapX)
  }
  if (overlapY > 0) {
    if ((tile.group?.row ?? tile.row) > 0) horizontal.add(overlapY)
    if ((tile.group?.row ?? tile.row) < (tile.group?.rows ?? layout.rows) - 1)
      horizontal.add(h - overlapY)
  }
  if (style === 'dashed')
    return [
      ...[...vertical].map((x) => ({
        x1: x,
        y1: 0,
        x2: x,
        y2: h,
        dashed: true,
      })),
      ...[...horizontal].map((y) => ({
        x1: 0,
        y1: y,
        x2: w,
        y2: y,
        dashed: true,
      })),
    ]
  const anchors = new Map<string, [number, number]>()
  for (const x of vertical)
    for (const y of [0, h / 2, h]) anchors.set(`${x},${y}`, [x, y])
  for (const y of horizontal)
    for (const x of [0, w / 2, w]) anchors.set(`${x},${y}`, [x, y])
  const lines: GuideLine[] = []
  for (const [x, y] of anchors.values()) {
    if (style === 'crosses') {
      lines.push(
        {
          x1: Math.max(0, x - size / 2),
          y1: y,
          x2: Math.min(w, x + size / 2),
          y2: y,
        },
        {
          x1: x,
          y1: Math.max(0, y - size / 2),
          x2: x,
          y2: Math.min(h, y + size / 2),
        },
      )
    } else {
      lines.push(
        { x1: x, y1: y, x2: x + (x > w / 2 ? -size : size), y2: y },
        { x1: x, y1: y, x2: x, y2: y + (y > h / 2 ? -size : size) },
      )
    }
  }
  return lines
}
