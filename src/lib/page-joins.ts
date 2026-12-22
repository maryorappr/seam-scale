import { gridGeometry, type Assembly, type PlacedCell } from './grid'
import type { CanvasPoint } from './measurement'

export function joinedPages(page: number, seams: Assembly['seams']) {
  const pages = new Set([page])
  for (const id of pages)
    for (const { first, second } of seams ?? []) {
      if (first === id) pages.add(second)
      if (second === id) pages.add(first)
    }
  return pages
}

// Translate the moving side of a join as a unit, so adjusting a pair
// cannot silently disconnect a third sheet attached to that side.
export function placePair(
  parts: PlacedCell[],
  base: Assembly,
  fixed: number,
  moving: number,
  relative: CanvasPoint,
): Assembly {
  const a = parts.find((p) => p.page === fixed),
    b = parts.find((p) => p.page === moving)
  if (!a || !b || a === b) throw Error('Choose two different pages.')
  const { x, y } = relative
  const across = Math.abs(x) / a.width,
    down = Math.abs(y) / a.height
  if (
    !Number.isFinite(across + down) ||
    across > 1.000001 ||
    down > 1.000001 ||
    Math.min(across, down) >= 0.999999 ||
    Math.max(across, down) < 0.0001
  )
    throw Error(
      'The pages must meet along an edge or overlap. Check the two marks.',
    )
  const axis = across >= down ? 'x' : 'y'
  const [first, second] = relative[axis] > 0 ? [fixed, moving] : [moving, fixed]
  const seams = (base.seams ?? []).filter(
    (s) =>
      !(
        (s.first === first && s.second === second) ||
        (s.first === second && s.second === first)
      ),
  )
  const connected = joinedPages(moving, seams)
  const dx = a.x + x - b.x,
    dy = a.y + y - b.y
  if (connected.has(fixed) && Math.hypot(dx, dy) > 0.001)
    throw Error(
      'Another join connects these pages. Remove it before moving this pair.',
    )
  const offsets = { ...base.offsets }
  if (!connected.has(fixed))
    for (const id of connected) {
      const old = offsets[id] ?? { x: 0, y: 0 }
      offsets[id] = { x: old.x + dx, y: old.y + dy }
    }
  const options: Assembly = {
    ...base,
    offsets,
    seams: [...seams, { first, second, axis }],
  }
  gridGeometry(parts, options)
  return options
}
