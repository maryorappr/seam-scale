import type { CanvasPoint as Point } from './measurement'
import type { Segment } from './vector-lines'
import { outlineBounds } from './piece-artwork'

// Classify complete paths in page coordinates before clipping. A neighboring
// page's frame may be mostly off-page, leaving only one rule at the join.
export function isPageFurniture(
  path: Segment[],
  width: number,
  height: number,
  tests: Point[],
) {
  if (!path.length || path.length > 8) return false
  const box = outlineBounds(path.flatMap(([a, b]) => [a, b]))
  const axisAligned = path.every(
    ([a, b]) => Math.abs(a.x - b.x) < 0.0005 || Math.abs(a.y - b.y) < 0.0005,
  )
  if (axisAligned) {
    const w = box.width * width,
      h = box.height * height
    if (
      box.width > 0.76 &&
      box.width <= 1.001 &&
      box.height > 0.76 &&
      box.height <= 1.001 &&
      (Math.abs(box.x + box.width / 2 - 0.5) < 0.03 ||
        Math.abs(box.y + box.height / 2 - 0.5) < 0.03 ||
        box.x < 0 ||
        box.y < 0)
    )
      return true
    if (
      Math.abs(w - h) < 1 &&
      tests.some(
        (p) =>
          p.x >= box.x &&
          p.x <= box.x + box.width &&
          p.y >= box.y &&
          p.y <= box.y + box.height,
      )
    )
      return true
  }
  if (
    path.filter(([a, b]) => Math.hypot(a.x - b.x, a.y - b.y) > 0.00001)
      .length !== 4 ||
    !box.width ||
    !box.height
  )
    return false
  // Registration diamonds straddle a page margin with their long axis
  // perpendicular to the edge. Keep internal diamonds and darts.
  const cx = box.x + box.width / 2,
    cy = box.y + box.height / 2
  const w = box.width * width,
    h = box.height * height
  if (Math.max(w, h) > 45 || Math.min(w, h) < 4) return false
  if (!(
    (w > 1.35 * h && Math.min(cx, 1 - cx) * width < w / 2) ||
    (h > 1.35 * w && Math.min(cy, 1 - cy) * height < h / 2)
  ))
    return false
  return path.every(
    ([p]) =>
      Math.abs(p.x - cx) < box.width * 0.05 ||
      Math.abs(p.y - cy) < box.height * 0.05,
  )
}

// A scan can have a continuous border around a sparse page grid. Reject
// large rectilinear perimeters before they hide every interior candidate.
export function followsPageFrame(
  points: Point[],
  width: number,
  height: number,
) {
  const box = outlineBounds(points)
  if (box.width < width * 0.78 || box.height < height * 0.78) return false
  let straight = 0,
    total = 0
  for (let i = 0; i < points.length; i++) {
    const a = points[i],
      b = points[(i + 1) % points.length]
    const dx = Math.abs(a.x - b.x),
      dy = Math.abs(a.y - b.y),
      length = Math.hypot(dx, dy)
    total += length
    if (Math.min(dx, dy) < 0.3 && length > Math.min(width, height) * 0.12)
      straight += length
  }
  return straight > 0.68 * total
}
