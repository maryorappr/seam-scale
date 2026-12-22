import type { CanvasPoint } from './measurement'

export type Segment = readonly [CanvasPoint, CanvasPoint]
type Rect = CanvasPoint & { width: number; height: number }

export function clipSegment(
  [a, b]: Segment,
  rect: Rect,
  subtract = false,
): Segment[] {
  let start = 0
  let end = 1
  const dx = b.x - a.x
  const dy = b.y - a.y
  for (const [origin, delta, min, max] of [
    [a.x, dx, rect.x, rect.x + rect.width],
    [a.y, dy, rect.y, rect.y + rect.height],
  ]) {
    if (delta === 0) {
      if (origin < min || origin > max) return subtract ? [[a, b]] : []
      continue
    }
    const low = (min - origin) / delta
    const high = (max - origin) / delta
    start = Math.max(start, Math.min(low, high))
    end = Math.min(end, Math.max(low, high))
    if (start >= end) return subtract ? [[a, b]] : []
  }
  const at = (t: number) => ({ x: a.x + t * dx, y: a.y + t * dy })
  if (!subtract) return [[at(start), at(end)]]
  const visible: Segment[] = []
  if (start > 0) visible.push([a, at(start)])
  if (end < 1) visible.push([at(end), b])
  return visible
}

// Give a nearby sharp corner priority over a projection a few pixels along its side.
export function outlineCorners(lines: Segment[]) {
  const result: CanvasPoint[] = []
  // edges() preserves vertex references, including the last edge of each ring.
  const next = new Map(lines)
  for (const [a, b] of lines) {
    const c = next.get(b)
    if (!c) continue
    const dx = b.x - a.x,
      dy = b.y - a.y,
      ex = c.x - b.x,
      ey = c.y - b.y
    if (
      dx * ex + dy * ey <
      Math.cos(Math.PI / 6) * Math.hypot(dx, dy) * Math.hypot(ex, ey)
    )
      result.push(b)
  }
  return result
}

export function nearestVectorPoint(
  point: CanvasPoint,
  lines: Segment[],
  pixelsPerX: number,
  pixelsPerY: number,
  tolerance = 8,
) {
  let best: CanvasPoint | undefined
  let distance = tolerance ** 2
  for (const [a, b] of lines) {
    const dx = (b.x - a.x) * pixelsPerX
    const dy = (b.y - a.y) * pixelsPerY
    const length = dx * dx + dy * dy
    if (!length) continue
    const x = (point.x - a.x) * pixelsPerX
    const y = (point.y - a.y) * pixelsPerY
    const t = Math.max(0, Math.min(1, (dx * x + dy * y) / length))
    const squared = (x - t * dx) ** 2 + (y - t * dy) ** 2
    if (squared < distance) {
      distance = squared
      best = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
    }
  }
  return best
}

export function pathSegments(
  data: Float32Array,
  map: (x: number, y: number) => CanvasPoint,
  lines: Segment[],
  limit: number,
) {
  // Packed DrawOPS used by pdfjs-dist's constructPath operator.
  let start: CanvasPoint | undefined
  let current: CanvasPoint | undefined
  const lineTo = (point: CanvasPoint) => {
    if (current && lines.length < limit) lines.push([current, point])
    current = point
  }
  for (let i = 0; i < data.length && lines.length < limit;) {
    const op = data[i++]
    if (op === 4) {
      if (start) lineTo(start)
      continue
    }
    const point = map(data[i++], data[i++])
    if (op === 0) start = current = point
    else if (op === 1) lineTo(point)
    else if ((op === 2 || op === 3) && current) {
      const from = current
      const second = map(data[i++], data[i++])
      const end = op === 2 ? map(data[i++], data[i++]) : second
      const curve = (t: number, axis: 'x' | 'y') => {
        const u = 1 - t
        return op === 2
          ? u ** 3 * from[axis] +
              3 * u ** 2 * t * point[axis] +
              3 * u * t ** 2 * second[axis] +
              t ** 3 * end[axis]
          : u ** 2 * from[axis] + 2 * u * t * point[axis] + t ** 2 * end[axis]
      }
      // Sample the actual Bezier outline, including curved cutting lines.
      for (let step = 1; step <= 24; step++) {
        const t = step / 24
        lineTo({ x: curve(t, 'x'), y: curve(t, 'y') })
      }
    } else break
  }
}
