import { edges, stitch } from './contours'
import { pointDistance, type CanvasPoint as Point } from './measurement'
import { outlineCorners, type Segment } from './vector-lines'

type Track = ReturnType<typeof makeTrack>
type Hit = { track: Track; along: number }

function makeTrack(points: Point[], closed: boolean) {
  const lines = edges(points)
  if (!closed) lines.pop()
  const corners = new Set(outlineCorners(lines))
  const distances = [0]
  for (const [a, b] of lines)
    distances.push(distances.at(-1)! + pointDistance(a, b))
  return {
    points,
    lines,
    closed,
    corners,
    distances,
    length: distances.at(-1)!,
  }
}

// Positions along a path stay in the tool. No PDF or guide metadata goes into a project.
export function traceGuide(outlines: Point[][], solid: Segment[]) {
  const cuts = outlines.map((points) => makeTrack(points, true))
  const fragments = stitch(solid)
    .map(({ points, closed }) => makeTrack(points, closed))
    .filter((t) => t.length >= 2)
  const hits = new WeakMap<Point, Hit>()
  const vertices = new WeakSet([...cuts, ...fragments].flatMap((t) => t.points))
  function snap(p: Point, px: number, py: number, previous?: Point) {
    const prior = previous && hits.get(previous)?.track
    function nearest(tracks: Track[], radius: number) {
      let best = radius * radius,
        result: Point | undefined,
        location: Hit | undefined
      for (const track of tracks) {
        for (let i = 0; i < track.lines.length; i++) {
          const [a, b] = track.lines[i]
          const dx = (b.x - a.x) * px,
            dy = (b.y - a.y) * py
          const x = (p.x - a.x) * px,
            y = (p.y - a.y) * py
          const length = dx * dx + dy * dy
          if (!length) continue
          let t = Math.max(0, Math.min(1, (x * dx + y * dy) / length))
          if (track.corners.has(a) && x * x + y * y <= 25) t = 0
          else if (track.corners.has(b) && (x - dx) ** 2 + (y - dy) ** 2 <= 25)
            t = 1
          const d = (x - t * dx) ** 2 + (y - t * dy) ** 2
          if (d >= best) continue
          best = d
          result = { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) }
          location = {
            track,
            along:
              track.distances[i] +
              t * (track.distances[i + 1] - track.distances[i]),
          }
        }
      }
      if (result && location) hits.set(result, location)
      return result
    }
    return (
      (prior && nearest([prior], 12)) ??
      nearest(cuts, 10) ??
      nearest(fragments, 6)
    )
  }

  // Walk the shorter arc in either direction, including the wrap at the first vertex.
  function between(a: Point | undefined, b: Point) {
    const start = a && hits.get(a),
      end = hits.get(b)
    if (!start || !end || start.track !== end.track) return []
    const { track, along } = start
    let delta = end.along - along
    if (track.closed && Math.abs(delta) > track.length / 2)
      delta -= Math.sign(delta) * track.length
    const vertices: { distance: number; point: Point }[] = []
    for (let i = 0; i < track.points.length; i++) {
      let distance = (track.distances[i] - along) * Math.sign(delta)
      if (track.closed && distance < 0) distance += track.length
      if (distance > 0.001 && distance < Math.abs(delta) - 0.001)
        vertices.push({ distance, point: track.points[i] })
    }
    return vertices.sort((x, y) => x.distance - y.distance).map((v) => v.point)
  }
  function follow(previous: Point | undefined, path: Point[]) {
    const result: Point[] = []
    for (const p of path) {
      if (previous && pointDistance(previous, p) < 0.001) continue
      result.push(...between(previous, p), p)
      previous = p
    }
    return result
  }
  function close(points: Point[]) {
    const closing = between(points.at(-1), points[0])
    // Never double back along an unfinished trace.
    if (closing.some((p) => points.includes(p))) return []
    return closing
  }
  return {
    snap,
    between,
    follow,
    close,
    interpolated: (p: Point) => vertices.has(p),
  }
}
export type TraceGuide = ReturnType<typeof traceGuide>
