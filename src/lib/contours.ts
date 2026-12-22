import { followsPageFrame } from './page-furniture'
import { pointDistance, type CanvasPoint as Point } from './measurement'
import {
  MAX_OUTLINE_POINTS,
  outlineBounds,
  validOutline,
} from './piece-artwork'
import { nearestVectorPoint, type Segment } from './vector-lines'

export function inside(p: Point, ring: Point[]) {
  let odd = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i],
      b = ring[j]
    if (
      a.y > p.y !== b.y > p.y &&
      p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x
    )
      odd = !odd
  }
  return odd
}

export function edges(points: Point[]): Segment[] {
  return points.map((p, i) => [p, points[(i + 1) % points.length]])
}

export function area(points: Point[]) {
  let sum = 0
  for (let i = 0; i < points.length; i++) {
    const a = points[i],
      b = points[(i + 1) % points.length]
    sum += a.x * b.y - b.x * a.y
  }
  return Math.abs(sum) / 2
}

// Iterative Douglas-Peucker keeps corners in long pen strokes without recursion.
export function simplify(
  points: Point[],
  tolerance = 0.12,
  limit = MAX_OUTLINE_POINTS,
) {
  if (points.length < 3) return points
  let result: Point[]
  do {
    const keep = new Uint8Array(points.length)
    const last = points.length - 1
    keep[0] = keep[last] = 1
    const stack = [[0, last]]
    while (stack.length) {
      const [lo, hi] = stack.pop()!
      const a = points[lo],
        b = points[hi]
      const dx = b.x - a.x,
        dy = b.y - a.y
      const length = dx * dx + dy * dy
      let max = tolerance * tolerance,
        split = 0
      for (let i = lo + 1; i < hi; i++) {
        const x = points[i].x - a.x,
          y = points[i].y - a.y
        const t = length
          ? Math.max(0, Math.min(1, (x * dx + y * dy) / length))
          : 0
        const d = (x - dx * t) ** 2 + (y - dy * t) ** 2
        if (d > max) {
          max = d
          split = i
        }
      }
      if (split) {
        keep[split] = 1
        stack.push([lo, split], [split, hi])
      }
    }
    result = points.filter((_, i) => keep[i])
    tolerance *= 1.6
  } while (result.length > limit && tolerance < 100000)
  if (result.length > 2 && pointDistance(result[0], result.at(-1)!) < 0.001)
    result.pop()
  return result
}

type Node = { p: Point; links: Set<Node> }
function network(lines: Segment[], tolerance: number) {
  const buckets = new Map<string, Node[]>()
  const nodes: Node[] = []
  function node(p: Point) {
    const x = Math.floor(p.x / tolerance),
      y = Math.floor(p.y / tolerance)
    for (let i = x - 1; i <= x + 1; i++)
      for (let j = y - 1; j <= y + 1; j++) {
        const match = buckets
          .get(i + ',' + j)
          ?.find((n) => pointDistance(p, n.p) <= tolerance)
        if (match) return match
      }
    const n: Node = { p, links: new Set() }
    const key = x + ',' + y
    buckets.set(key, [...(buckets.get(key) ?? []), n])
    nodes.push(n)
    return n
  }
  for (const [a, b] of lines) {
    const first = node(a),
      second = node(b)
    if (first !== second) {
      first.links.add(second)
      second.links.add(first)
    }
  }
  return nodes
}

// Peel off open lines, then follow the outside face at each branch.
// A dart or diagonal attached at a vertex must not break the cutting path.
export function enclosedRings(
  lines: Segment[],
  page?: Point & { width: number; height: number },
) {
  const nodes = network(lines, 0.22)
  // Treat clipped fragments as independent pieces only in per-page mode.
  if (page) {
    const visited = new Set<Node>()
    for (const root of nodes) {
      if (visited.has(root)) continue
      const component = [root]
      visited.add(root)
      for (const n of component)
        for (const other of n.links) {
          if (visited.has(other)) continue
          visited.add(other)
          component.push(other)
        }
      const ends = component.filter((n) => n.links.size === 1)
      for (const axis of ['x', 'y'] as const) {
        const across = axis === 'x' ? 'y' : 'x'
        for (const edge of [
          page[axis],
          page[axis] + (axis === 'x' ? page.width : page.height),
        ]) {
          const hits = ends
            .filter((n) => Math.abs(n.p[axis] - edge) < 0.05)
            .sort((a, b) => a.p[across] - b.p[across])
          for (let i = 1; i < hits.length; i++) {
            hits[i - 1].links.add(hits[i])
            hits[i].links.add(hits[i - 1])
          }
        }
      }
    }
  }
  const leaves = nodes.filter((n) => n.links.size === 1)
  for (const leaf of leaves) {
    for (const other of leaf.links) {
      other.links.delete(leaf)
      if (other.links.size === 1) leaves.push(other)
    }
    leaf.links.clear()
  }
  const turns = new Map<Node, Map<Node, Node>>()
  for (const n of nodes) {
    if (!n.links.size) continue
    const angle = (other: Node) =>
      Math.atan2(other.p.y - n.p.y, other.p.x - n.p.x)
    const around = [...n.links].sort((a, b) => angle(a) - angle(b))
    turns.set(
      n,
      new Map(
        around.map((before, i) => [before, around[(i + 1) % around.length]]),
      ),
    )
  }
  const rings: Point[][] = []
  for (const start of nodes)
    for (const first of start.links) {
      const points: Point[] = [start.p]
      const positions = new Map([[start.p, 0]])
      let a = start,
        b = first
      do {
        a.links.delete(b)
        // Two pieces touching at a vertex (or linked by a guide) share
        // an exterior walk. Close each loop as we revisit its junction.
        const previous = positions.get(b.p)
        if (previous === undefined) {
          positions.set(b.p, points.length)
          points.push(b.p)
        } else {
          const cycle = points.slice(previous)
          let twiceArea = 0
          for (let i = 0; i < cycle.length; i++) {
            const p = cycle[i],
              q = cycle[(i + 1) % cycle.length]
            twiceArea += p.x * q.y - p.y * q.x
            if (i) positions.delete(p)
          }
          if (twiceArea > 0) rings.push(cycle)
          points.length = previous + 1
        }
        const next = turns.get(b)!.get(a)!
        a = b
        b = next
      } while (a !== start || b !== first)
    }
  return rings
}

export function stitch(lines: Segment[], tolerance = 0.22) {
  const nodes = network(lines, tolerance)
  const paths: { points: Point[]; closed: boolean }[] = []
  function walk(start: Node) {
    while (start.links.size) {
      const points = [start.p]
      let current = start
      do {
        const next: Node = current.links.values().next().value!
        current.links.delete(next)
        next.links.delete(current)
        current = next
        if (current === start) break
        points.push(current.p)
      } while (current.links.size === 1)
      paths.push({ points, closed: current === start })
    }
  }
  nodes.filter((n) => n.links.size === 1).forEach(walk)
  nodes.forEach(walk)
  return paths
}

export function outerContours(
  rings: Point[][],
  width: number,
  height: number,
  vector = false,
) {
  const selected: Point[][] = []
  const candidates = rings
    .map((points) => ({ points, size: area(points) }))
    .filter((c) => c.size >= (vector ? 10 : 30))
    .sort((a, b) => b.size - a.size)
  for (const { points, size } of candidates) {
    if (selected.length >= 500)
      throw Error(
        'More than 500 outlines found. Select fewer pages or use a cleaner scan.',
      )
    const box = outlineBounds(points)
    const smallDetail =
      vector && points.length > 8 && Math.max(box.width, box.height) >= 5.5
    if (
      Math.min(box.width, box.height) < (smallDetail ? 2.5 : 4) ||
      (size < 30 && !smallDetail) ||
      size > width * height * 0.96 ||
      (followsPageFrame(points, width, height) &&
        (size < box.width * box.height * 0.9 ||
          (box.width > width * 0.93 && box.height > height * 0.93) ||
          candidates.some(
            (other) =>
              other.size < size * 0.8 && inside(other.points[0], points),
          )))
    )
      continue
    const ring =
      points.length > MAX_OUTLINE_POINTS
        ? simplify([...points, points[0]])
        : points
    if (!validOutline(ring, outlineBounds(ring))) continue
    if (selected.some((other) => ring.every((point) => inside(point, other))))
      continue
    selected.push(ring)
  }
  return selected
}

// Re-detection must keep overlapping cut pieces independent. Match most
// of the boundary in both directions, even after a point was corrected.
export function samePieceOutline(a: Point[], b: Point[]) {
  if (a === b) return true
  const one = outlineBounds(a),
    two = outlineBounds(b)
  const similar = (x: number, y: number) =>
    Math.min(x, y) >= Math.max(x, y) * 0.55
  if (
    !similar(one.width, two.width) ||
    !similar(one.height, two.height) ||
    Math.abs(one.x - two.x) > Math.max(one.width, two.width) * 0.45 ||
    Math.abs(one.y - two.y) > Math.max(one.height, two.height) * 0.45 ||
    !similar(area(a), area(b))
  )
    return false
  const tolerance = Math.max(
    0.25,
    Math.min(2, one.width * 0.04, one.height * 0.04),
  )
  function follows(points: Point[], other: Point[]) {
    const lines = edges(other)
    const step = Math.max(1, Math.floor(points.length / 32))
    let hits = 0,
      total = 0
    for (let i = 0; i < points.length; i += step) {
      total++
      if (nearestVectorPoint(points[i], lines, 1, 1, tolerance)) hits++
    }
    return hits >= total * 0.65
  }
  return follows(a, b) && follows(b, a)
}

// Simplify only the new stroke. Previously placed corners must stay put.
export function appendStroke(existing: Point[], path: Point[], radius: number) {
  const near = (a: Point, b: Point) => pointDistance(a, b) < radius / 3
  const added = simplify(path, Math.max(0.03, radius / 30))
  if (existing.length && added.length && near(existing.at(-1)!, added[0]))
    added.shift()
  const points = [...existing, ...added]
  if (added.length && points.length > 3 && near(points[0], points.at(-1)!))
    points.pop()
  return points
}

// Follow ink boundaries around pixel cells. Inner rings preserve counters in outlined letters.
export function inkContours(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  mmX: number,
  mmY: number,
) {
  const pitch = width + 1
  const ink = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return false
    const i = (y * width + x) * 4
    return data[i + 3] > 100 && data[i] + data[i + 1] + data[i + 2] < 615
  }
  const links = new Map<number, number[]>()
  let count = 0
  function add(a: number, b: number) {
    if (++count > 700000)
      throw Error(
        'Too much image detail. Select fewer pages or use a cleaner scan.',
      )
    const list = links.get(a)
    if (list) list.push(b)
    else links.set(a, [b])
  }
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      if (!ink(x, y)) continue
      const a = y * pitch + x
      if (!ink(x, y - 1)) add(a, a + 1)
      if (!ink(x + 1, y)) add(a + 1, a + 1 + pitch)
      if (!ink(x, y + 1)) add(a + 1 + pitch, a + pitch)
      if (!ink(x - 1, y)) add(a + pitch, a)
    }
  const rings: Point[][] = []
  for (const [start, list] of links)
    while (list.length) {
      let current = start
      const ring: Point[] = []
      do {
        ring.push({
          x: (current % pitch) * mmX,
          y: Math.floor(current / pitch) * mmY,
        })
        current = links.get(current)!.pop()!
      } while (current !== start)
      if (ring.length >= 6) {
        const clean = simplify([...ring, ring[0]], Math.max(mmX, mmY) * 0.72)
        if (clean.length >= 3) rings.push(clean)
      }
    }
  return rings
}
