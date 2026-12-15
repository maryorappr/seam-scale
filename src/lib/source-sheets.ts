import { makeLayout, rowName, type Layout, type Settings } from './layout'
import { reducedSheets } from './reduced-sheets'
import type { Pattern } from './pattern'

export function hasOriginalPages(
  pattern: Pattern,
  assembly = pattern.assembly,
) {
  return (
    !pattern.pieceEdits &&
    !assembly?.seams?.length &&
    !!pattern.sourcePages?.length &&
    (!pattern.parts?.length || (assembly?.trim === 0 && assembly.overlap === 0))
  )
}

// Use the actual occupied cells for both PDF clipping and screen guides.
// No fitting by scaling. Free positioning or an oversized cell falls back to tiling.
export function patternLayout(
  pattern: Pattern,
  settings: Settings,
  keepSheets: boolean,
  assembly = pattern.assembly,
  retileAt100 = false,
): Layout {
  const { parts } = pattern
  const regular = () => makeLayout(pattern.width, pattern.height, settings)
  if (pattern.pieceEdits || assembly?.seams?.length) return regular()
  const sx = settings.scale,
    sy = settings.scaleY ?? sx
  // A new PDF starts in original-page mode. Scale, cropping, source
  // overlap or a deliberate re-tile are what activate print geometry.
  const original =
    !retileAt100 && sx === 1 && sy === 1 && hasOriginalPages(pattern, assembly)
  const reduced =
    sx <= 1 &&
    sy <= 1 &&
    (sx < 1 || sy < 1) &&
    (parts?.length ?? 0) > 1 &&
    assembly?.overlap === 0
  if (original && !parts?.length) {
    return originalLayout(pattern, settings, 1, 1, [
      {
        label: 'A1',
        col: 0,
        row: 0,
        x: 0,
        y: 0,
        width: pattern.width,
        height: pattern.height,
        sourcePage: pattern.sourcePages![0],
      },
    ])
  }
  if (
    (!original && !keepSheets && !reduced) ||
    !parts?.length ||
    !assembly ||
    assembly.mode !== 'grid'
  )
    return regular()
  const width = parts[0].width * sx,
    height = parts[0].height * sy
  const fallback = (reason: string) => ({ ...regular(), sheetWarning: reason })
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
        'Some pages are off grid or share a cell. Check their placement before printing.',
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
  if (original) return originalLayout(pattern, settings, cols, rows, tiles)
  const probe = makeLayout(parts[0].width, parts[0].height, {
    ...settings,
    overlap: 0,
  })
  if (probe.tiles.length !== 1) return regular()
  if (reduced)
    return reducedSheets(
      probe,
      tiles,
      assembly,
      cols,
      rows,
      pattern.width * sx,
      pattern.height * sy,
    )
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

function originalLayout(
  pattern: Pattern,
  settings: Settings,
  cols: number,
  rows: number,
  tiles: Layout['tiles'],
): Layout {
  const { width, height } = tiles[0]
  return {
    originalPages: true,
    sourceSheets: true,
    cols,
    rows,
    tiles,
    width: pattern.width,
    height: pattern.height,
    paperWidth: width,
    paperHeight: height,
    printableWidth: width,
    printableHeight: height,
    settings: {
      ...settings,
      margin: 0,
      overlap: 0,
      guideStyle: 'none',
      showLabels: false,
      includeCalibration: false,
    },
  }
}
