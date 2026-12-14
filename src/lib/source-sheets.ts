import { makeLayout, rowName, type Layout, type Settings } from './layout'
import type { Pattern } from './pattern'

// Use the actual occupied cells for both PDF clipping and screen guides.
// No fitting by scaling. Free positioning or an oversized cell falls back to tiling.
export function patternLayout(
  pattern: Pattern,
  settings: Settings,
  keepSheets: boolean,
  assembly = pattern.assembly,
): Layout {
  const { parts } = pattern
  const regular = () => makeLayout(pattern.width, pattern.height, settings)
  if (!keepSheets || !parts?.length || !assembly || assembly.mode !== 'grid')
    return regular()
  const sx = settings.scale,
    sy = settings.scaleY ?? sx
  const width = parts[0].width * sx,
    height = parts[0].height * sy
  const probe = makeLayout(parts[0].width, parts[0].height, {
    ...settings,
    overlap: 0,
  })
  const fallback = (reason: string) => ({ ...regular(), sheetWarning: reason })
  if (probe.tiles.length !== 1)
    return fallback(
      'Source pages exceed the printable area. Using extra sheets to preserve scale. Check source trim, orientation and margins.',
    )
  const stepX = parts[0].width - assembly.overlap,
    stepY = parts[0].height - assembly.overlap
  const cols = assembly.columns,
    rows = assembly.rows ?? Math.ceil(parts.length / cols)
  const used = new Set<string>()
  const tiles = []
  for (const part of parts) {
    const col = Math.round(part.x / stepX),
      row = Math.round(part.y / stepY)
    const label = rowName(row) + String(col + 1)
    if (
      used.has(label) ||
      col >= cols ||
      row >= rows ||
      Math.abs(part.x - col * stepX) > 0.001 ||
      Math.abs(part.y - row * stepY) > 0.001 ||
      Math.abs(part.width * sx - width) > 0.001 ||
      Math.abs(part.height * sy - height) > 0.001
    )
      return fallback(
        'Pages are off grid. Using regular tiling to cover all the artwork.',
      )
    used.add(label)
    tiles.push({
      label,
      row,
      col,
      x: part.x * sx,
      y: part.y * sy,
      width,
      height,
      sourcePage: part.page,
    })
  }
  tiles.sort((a, b) => a.row - b.row || a.col - b.col)
  return {
    ...probe,
    cols,
    rows,
    tiles,
    width: pattern.width * sx,
    height: pattern.height * sy,
    printableWidth: width,
    printableHeight: height,
    sourceSheets: true,
    overlapX: assembly.overlap * sx,
    overlapY: assembly.overlap * sy,
  }
}
