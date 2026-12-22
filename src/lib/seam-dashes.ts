import { edges } from './contours'
import { pointDistance, type CanvasPoint as Point } from './measurement'
import { outlineBounds } from './piece-artwork'
import type { Segment } from './vector-lines'

// Some pattern generators break a dashed stroke into separate solid paths.
// Require at least three short strokes with similar direction, size and spacing.
export function separateDashes(lines: Segment[]) {
  const bins = new Map<string, number[]>()
  const key = (p: Point) => Math.floor(p.x / 8) + ',' + Math.floor(p.y / 8)
  const candidates = lines.map(([a, b], i) => {
    const length = pointDistance(a, b)
    if (length < 0.25 || length > 7) return
    const bucket = key(a)
    if (!bins.has(bucket)) bins.set(bucket, [])
    bins.get(bucket)!.push(i)
    return { a, b, length, dx: (b.x - a.x) / length, dy: (b.y - a.y) / length }
  })
  const dashed = new Set<number>()
  candidates.forEach((line, i) => {
    if (!line) return
    const { a, b, length, dx, dy } = line
    function neighbor(p: Point, sign: number) {
      let gap = 6,
        index = -1
      for (let u = -1; u <= 1; u++)
        for (let v = -1; v <= 1; v++) {
          const bin = bins.get(key({ x: p.x + u * 8, y: p.y + v * 8 }))
          if (!bin || bin.length > 100) continue
          for (const j of bin) {
            const other = candidates[j]!
            if (j === i || Math.abs(other.length - length) > 0.3 * length)
              continue
            const dot = dx * other.dx + dy * other.dy
            if (Math.abs(dot) < 0.96) continue
            const q = dot * sign > 0 ? other.a : other.b
            const x = q.x - p.x,
              y = q.y - p.y
            const forward = (x * dx + y * dy) * sign
            if (
              forward < 0.15 ||
              forward >= gap ||
              Math.abs(x * dy - y * dx) > 0.25 + 0.15 * forward
            )
              continue
            gap = forward
            index = j
          }
        }
      return { gap, index }
    }
    const before = neighbor(a, -1),
      after = neighbor(b, 1)
    if (
      before.index >= 0 &&
      after.index >= 0 &&
      Math.abs(before.gap - after.gap) < 0.35 + 0.3 * before.gap
    ) {
      dashed.add(before.index)
      dashed.add(i)
      dashed.add(after.index)
    }
  })
  return {
    dashes: lines.filter((_, i) => dashed.has(i)),
    marks: lines.filter((_, i) => !dashed.has(i)),
  }
}

export function scanDetails(ink: Point[][], outlines: Point[][]) {
  const bars: Segment[] = []
  const remaining: Segment[] = []
  const boxes = outlines.map(outlineBounds)
  for (const ring of ink) {
    const box = outlineBounds(ring)
    if (
      boxes.some(
        (other) =>
          Math.abs(box.x - other.x) < 1.2 &&
          Math.abs(box.y - other.y) < 1.2 &&
          Math.abs(box.width - other.width) < 2.4 &&
          Math.abs(box.height - other.height) < 2.4,
      )
    )
      continue
    if (Math.max(box.width, box.height) < 7 && ring.length <= 20) {
      const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
      let xx = 0,
        xy = 0,
        yy = 0
      for (const p of ring) {
        const x = p.x - center.x,
          y = p.y - center.y
        xx += x * x
        xy += x * y
        yy += y * y
      }
      const angle = Math.atan2(2 * xy, xx - yy) / 2
      const dx = Math.cos(angle),
        dy = Math.sin(angle)
      const length = Math.max(
        ...ring.map((p) =>
          Math.abs((p.x - center.x) * dx + (p.y - center.y) * dy),
        ),
      )
      const radius = Math.max(
        ...ring.map((p) =>
          Math.abs((p.y - center.y) * dx - (p.x - center.x) * dy),
        ),
      )
      if (length > 2 * radius && radius < 0.6) {
        bars.push([
          { x: center.x - length * dx, y: center.y - length * dy },
          { x: center.x + length * dx, y: center.y + length * dy },
        ])
        continue
      }
    }
    remaining.push(...edges(ring))
  }
  const { marks, dashes } = separateDashes(bars)
  return { marks: remaining.concat(marks), dashes }
}
