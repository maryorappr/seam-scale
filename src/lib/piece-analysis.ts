import { joinedPages, placePair } from './page-joins'
import { separateDashes, scanDetails } from './seam-dashes'
import {
  enclosedRings,
  edges,
  inkContours,
  inside,
  outerContours,
} from './contours'
import {
  gridGeometry,
  overlappingPages,
  seamCuts,
  type Assembly,
  type PlacedCell,
} from './grid'
import type { CanvasPoint as Point } from './measurement'
import { pointDistance } from './measurement'
import type { Pattern } from './pattern'
import { outlineBounds } from './piece-artwork'
import { clipSegment, type Segment } from './vector-lines'
import type { patternVectors, PdfSource } from './import'
import { suggestedAssembly, ALIGNMENT_LIMIT } from './alignment'

type Page = Awaited<ReturnType<typeof patternVectors>>[number]
export type PieceArt = {
  names?: Map<Point[], string>
  outlines: Point[][]
  seams: Segment[]
  dashes: Segment[]
  marks: Segment[]
  lettering: Point[][]
  lines: Segment[]
  joins: Segment[]
}

function adjacent(parts: PlacedCell[], axis: 'x' | 'y') {
  const across = axis === 'x' ? 'y' : 'x'
  return parts.flatMap((a) =>
    parts
      .filter(
        (b) =>
          b[axis] > a[axis] &&
          Math.abs(a[across] - b[across]) < 0.05 &&
          b[axis] - a[axis] <= (axis === 'x' ? a.width : a.height) + 0.01,
      )
      .map((b) => ({ a, b, axis })),
  )
}

// Pages produced by PDF tilers often share entire source paths under different clips.
// Match translation using both endpoints, then require independent supporting strokes.
export function vectorOverlap(
  first: Segment[],
  second: Segment[],
  axis: 'x' | 'y',
  span: number,
  boundary?: number,
) {
  const across = axis === 'x' ? 'y' : 'x'
  const key = ([a, b]: Segment) =>
    (a[axis] < b[axis] || (a[axis] === b[axis] && a[across] < b[across])
      ? [a[across], b[across]]
      : [b[across], a[across]]
    )
      .concat(Math.abs(b[axis] - a[axis]))
      .map((n) => n.toFixed(2))
      .join(',')
  const index = new Map<string, Segment[]>()
  for (const line of first) {
    if (pointDistance(...line) < 2) continue
    const k = key(line)
    const bucket = index.get(k) ?? []
    if (bucket.length < 16) bucket.push(line)
    index.set(k, bucket)
  }
  const votes = new Map<number, Set<string>>()
  for (const line of second) {
    const k = key(line)
    for (const match of index.get(k) ?? []) {
      const shift =
        Math.round(
          (Math.min(line[0][axis], line[1][axis]) -
            Math.min(match[0][axis], match[1][axis])) *
            1000,
        ) / 1000
      if (shift < 0.1 || shift >= span / 2) continue
      const support = votes.get(shift) ?? new Set()
      support.add(k)
      votes.set(shift, support)
    }
  }
  // Some PDFs contain only the clipped fragments. Corresponding oblique
  // strokes constrain the depth by the difference between their intercepts.
  if (boundary !== undefined) {
    const crossing = (lines: Segment[]) =>
      lines.flatMap(([a, b]) => {
        if (
          Math.min(Math.abs(a[axis] - boundary), Math.abs(b[axis] - boundary)) >
            0.05 ||
          Math.abs(a[axis] - b[axis]) < 1
        )
          return []
        const slope = (b[across] - a[across]) / (b[axis] - a[axis])
        if (Math.abs(slope) < 0.05 || Math.abs(slope) > 10) return []
        return [
          {
            key: key([a, b]),
            slope,
            intercept: a[across] + slope * (boundary - a[axis]),
          },
        ]
      })
    const left = crossing(first),
      right = crossing(second)
    if (left.length * right.length < 100000)
      for (const a of left)
        for (const b of right) {
          if (Math.abs(a.slope - b.slope) > 0.002) continue
          const shift =
            Math.round(((a.intercept - b.intercept) / a.slope) * 100) / 100
          if (shift < 0.1 || shift >= span / 2) continue
          const support = votes.get(shift) ?? new Set()
          // A full path can also hit the clip edge. Give that stroke only one vote.
          support.add(a.key)
          votes.set(shift, support)
        }
  }
  // Independent paths often disagree by a few hundredths of a millimetre
  // after PDF coordinate rounding. Use the median within each small cluster.
  const clusters: { values: number[]; support: Set<string> }[] = []
  for (const [depth, keys] of [...votes].sort((a, b) => a[0] - b[0])) {
    let cluster = clusters.at(-1)
    if (!cluster || depth - cluster.values[0] > 0.08) {
      cluster = { values: [], support: new Set() }
      clusters.push(cluster)
    }
    cluster.values.push(depth)
    for (const k of keys) cluster.support.add(k)
  }
  const ranked = clusters
    .map(
      ({ values, support }) =>
        [
          (values[Math.floor(values.length / 2)] +
            values[Math.floor((values.length - 1) / 2)]) /
            2,
          support,
        ] as const,
    )
    .sort((a, b) => b[1].size - a[1].size)
  if (
    ranked.length &&
    ranked[0][1].size >= 2 &&
    ranked[0][1].size > (ranked[1]?.[1].size ?? 0)
  )
    return ranked[0][0]
}

// Put the two source pages edge to edge in a temporary coordinate system.
// Only refine a manual pick when repeated vectors agree with both picked coordinates.
export function refinePair(first: Page, second: Page, delta: Point) {
  const axis =
    Math.abs(delta.x / first.part.width) >=
    Math.abs(delta.y / first.part.height)
      ? 'x'
      : 'y'
  const span = axis === 'x' ? first.part.width : first.part.height
  const sign = Math.sign(delta[axis])
  const [left, right] = sign > 0 ? [first, second] : [second, first]
  const lines = (page: Page, start: number) => {
    const local = (p: Point) => ({
      x: p.x - page.part.x + (axis === 'x' ? start : 0),
      y: p.y - page.part.y + (axis === 'y' ? start : 0),
    })
    return page.raw.map(([a, b]): Segment => [local(a), local(b)])
  }
  const overlap = vectorOverlap(
    lines(left, 0),
    lines(right, span),
    axis,
    span,
    span,
  )
  if (!overlap) return
  const refined = { x: 0, y: 0 }
  refined[axis] = sign * (span - overlap)
  if (pointDistance(refined, delta) < 2.5) return refined
}

function onGrid(value: number, span: number) {
  return Math.abs(value - Math.round(value / span) * span) < 0.01
}

export async function joinPattern(
  pattern: Pattern,
  base: Assembly,
  source: PdfSource | null,
  visibility: Record<string, boolean>,
) {
  const parts = pattern.parts
  if (!parts || parts.length < 2) return pattern
  let assembly = { ...base }
  if (
    !base.overlap &&
    !base.trim &&
    !base.seams?.length &&
    parts.every((p) => onGrid(p.x, p.width) && onGrid(p.y, p.height))
  ) {
    const { patternVectors } = await import('./import')
    const pages = await patternVectors(pattern, source, visibility)
    const byPage = new Map(pages.map((p) => [p.part.page, p.raw]))
    const pairs = [...adjacent(parts, 'x'), ...adjacent(parts, 'y')]
    const depths = pairs.map(({ a, b, axis }) =>
      vectorOverlap(
        byPage.get(a.page)!,
        byPage.get(b.page)!,
        axis,
        axis === 'x' ? a.width : a.height,
        b[axis],
      ),
    )
    const depth = depths[0]
    if (
      pairs.length > 0 &&
      depth &&
      depths.every((d) => d !== undefined && Math.abs(d - depth) < 0.08) &&
      depth < Math.min(parts[0].width, parts[0].height) / 2
    ) {
      // A snapped offset encodes a cell, not an extra margin. Rebase
      // it to the new step when the overlap is removed.
      assembly.overlap = depth
      if (base.offsets)
        assembly.offsets = Object.fromEntries(
          Object.entries(base.offsets).map(([page, p]) => [
            page,
            {
              x: p.x - Math.round(p.x / parts[0].width) * depth,
              y: p.y - Math.round(p.y / parts[0].height) * depth,
            },
          ]),
        )
    } else if (source && parts.length <= ALIGNMENT_LIMIT) {
      const result = await source.analyzeJoins(
        parts.map((p) => p.page),
        visibility,
      )
      if (
        result.positions &&
        result.overlap > 0 &&
        (!Object.values(base.offsets ?? {}).some((p) => p.x || p.y) ||
          result.positions.every(
            (pos, i) =>
              onGrid(parts[i].x, parts[i].width) &&
              Math.round(parts[i].x / parts[i].width) === pos.col &&
              Math.round(parts[i].y / parts[i].height) === pos.row,
          ))
      )
        assembly = suggestedAssembly(result, base, {
          arrange: true,
          overlap: true,
          trim: false,
        })
    }
    if (!assembly.overlap && depths.some((d) => d !== undefined)) {
      // A blank neighbour or a different vertical overlap must not veto
      // confident matches on the rest of a grid.
      for (const [i, { a, b, axis }] of pairs.entries()) {
        const depth = depths[i]
        if (!depth) continue
        const current = gridGeometry(parts, assembly).parts
        const target = { x: 0, y: 0 }
        target[axis] = (axis === 'x' ? a.width : a.height) - depth
        const fixed = current.find((p) => p.page === a.page)!
        const moving = current.find((p) => p.page === b.page)!
        if (
          joinedPages(a.page, assembly.seams).has(b.page) &&
          Math.hypot(
            moving.x - fixed.x - target.x,
            moving.y - fixed.y - target.y,
          ) > 0.001
        )
          continue
        assembly = placePair(current, assembly, a.page, b.page, target)
      }
      if (!assembly.seams?.length) return pattern
      const grid = gridGeometry(parts, assembly)
      return {
        ...pattern,
        assembly,
        parts: grid.parts,
        width: grid.width,
        height: grid.height,
      }
    }
  }
  const grid = gridGeometry(parts, assembly)
  const seams = [...(assembly.seams ?? [])]
  for (const pair of overlappingPages(grid.parts)) {
    const a = grid.parts.find((p) => p.page === pair.first)!
    const b = grid.parts.find((p) => p.page === pair.second)!
    const shared =
      pair.axis === 'x'
        ? 1 - Math.abs(a.y - b.y) / a.height
        : 1 - Math.abs(a.x - b.x) / a.width
    if (
      shared < 0.6 ||
      seams.some((s) => s.first === pair.first && s.second === pair.second)
    )
      continue
    seams.push(pair)
  }
  if (!seams.length) return pattern
  assembly.seams = seams
  return {
    ...pattern,
    assembly,
    parts: grid.parts,
    width: grid.width,
    height: grid.height,
  }
}

export function joinLines(pattern: Pattern, explicitOnly = false): Segment[] {
  const parts = pattern.parts ?? []
  const result: Segment[] = []
  const seams = pattern.assembly?.seams ?? []
  for (const axis of ['x', 'y'] as const) {
    const across = axis === 'x' ? 'y' : 'x'
    const span = axis === 'x' ? 'width' : 'height'
    const length = axis === 'x' ? 'height' : 'width'
    for (const a of parts)
      for (const b of parts) {
        if (a[axis] >= b[axis]) continue
        const depth = a[axis] + a[span] - b[axis]
        if (
          (explicitOnly || Math.abs(depth) > 0.01) &&
          !seams.some(
            (s) => s.first === a.page && s.second === b.page && s.axis === axis,
          )
        )
          continue
        const start = Math.max(a[across], b[across])
        const end = Math.min(a[across] + a[length], b[across] + b[length])
        if (end <= start || depth < -0.01) continue
        const at = b[axis] + depth / 2
        result.push(
          axis === 'x'
            ? [
                { x: at, y: start },
                { x: at, y: end },
              ]
            : [
                { x: start, y: at },
                { x: end, y: at },
              ],
        )
      }
  }
  return result
}

async function rasterContours(pages: Page[], pattern: Pattern) {
  const box =
    pages.length === 1
      ? pages[0].part
      : { x: 0, y: 0, width: pattern.width, height: pattern.height }
  const canvas = document.createElement('canvas')
  const density = Math.min(6, 3900 / Math.max(box.width, box.height))
  canvas.width = Math.ceil(box.width * density)
  canvas.height = Math.ceil(box.height * density)
  const ctx = canvas.getContext('2d')!
  const cuts = seamCuts(pattern.parts ?? [], pattern.assembly?.seams)
  ctx.scale(density, density)
  ctx.translate(-box.x, -box.y)
  try {
    for (const { part } of pages) {
      if (!part.preview) continue
      const img = new Image()
      img.src = part.preview
      await img.decode()
      ctx.save()
      for (const cut of cuts.get(part.page) ?? []) {
        ctx.beginPath()
        ctx.rect(part.x, part.y, part.width, part.height)
        ctx.rect(cut.x, cut.y, cut.width, cut.height)
        ctx.clip('evenodd')
      }
      ctx.drawImage(img, part.x, part.y, part.width, part.height)
      ctx.restore()
    }
    return inkContours(
      ctx.getImageData(0, 0, canvas.width, canvas.height).data,
      canvas.width,
      canvas.height,
      1 / density,
      1 / density,
    ).map((r) =>
      r.map((p) => ({
        x: Math.min(box.x + box.width, box.x + p.x),
        y: Math.min(box.y + box.height, box.y + p.y),
      })),
    )
  } finally {
    canvas.width = 0
  }
}

export function detectLines(
  lines: Segment[],
  width: number,
  height: number,
  page?: { x: number; y: number },
) {
  const faces = enclosedRings(
    lines,
    page ? { ...page, width, height } : undefined,
  )
  return outerContours(faces, width, height, true)
}

export async function analyzePieces(
  pattern: Pattern,
  join: boolean,
  source?: PdfSource | null,
  visibility: Record<string, boolean> = {},
): Promise<PieceArt> {
  const { patternVectors } = await import('./import')
  const pages = await patternVectors(pattern, source, visibility)
  const art: PieceArt = {
    names: new Map(),
    outlines: [],
    seams: [],
    dashes: [],
    marks: [],
    lettering: [],
    lines: [],
    joins: joinLines(pattern, !join),
  }
  // Manual seams remain active with automatic matching turned off.
  const groups: Page[][] = []
  const used = new Set<number>()
  if (join) groups.push(pages)
  else
    for (const page of pages) {
      if (used.has(page.part.page)) continue
      const connected = joinedPages(page.part.page, pattern.assembly?.seams)
      groups.push(pages.filter((p) => connected.has(p.part.page)))
      for (const id of connected) used.add(id)
    }
  for (const group of groups) {
    const solid = group.flatMap((p) => p.solid)
    const dashed = group.flatMap((p) => p.dashed)
    const bounds = group.length === 1 ? group[0].part : pattern
    let outlines = detectLines(
      solid,
      bounds.width,
      bounds.height,
      !join && group.length === 1 ? group[0].part : undefined,
    )
    const split = separateDashes(solid)
    let marks = split.marks
    for (const line of split.dashes) art.dashes.push(line)
    if (group.some((p) => p.hasImage && !p.solid.length)) {
      const ink = await rasterContours(group, pattern)
      const raster = outerContours(ink, bounds.width, bounds.height)
      if (!outlines.length) outlines = raster
      else
        outlines.push(
          ...raster.filter(
            (r) => !outlines.some((o) => inside(r[0], o) || inside(o[0], r)),
          ),
        )
      const details = scanDetails(ink, outlines)
      marks = marks.concat(details.marks)
      for (const line of details.dashes) art.dashes.push(line)
    }
    const captions = group.flatMap((p) => p.captions)
    for (const outline of outlines) {
      const names = [
        ...new Set(
          captions.filter((c) => inside(c.point, outline)).map((c) => c.label),
        ),
      ]
      // Leave oversized labels unnamed so the workspace assigns a unique
      // numbered name that the project reader can reopen.
      if (names.length > 0 && names.length <= 2) {
        const name = names.join(' ')
        if (name.length <= 200) art.names!.set(outline, name)
      }
    }
    art.outlines.push(...outlines)
    for (const line of marks) art.marks.push(line)
    for (const line of dashed) art.seams.push(line)
    for (const p of group) for (const glyph of p.text) art.lettering.push(glyph)
  }
  art.lines = art.marks.concat(pages.flatMap((page) => page.references))
  return art
}

export function joinIndicators(ring: Point[], joins: Segment[]) {
  const points: Point[] = []
  for (const [a, b] of joins) {
    const axis = a.x === b.x ? 'x' : 'y'
    // A corner or a flat side on the seam is not a crossing. Count a
    // run of on-seam vertices once, only if it exits on the other page.
    const side = (p: Point) =>
      Math.abs(p[axis] - a[axis]) < 1e-6 ? 0 : Math.sign(p[axis] - a[axis])
    const last = ring.findLast((p) => side(p))
    if (!last) continue
    let prior = side(last)
    for (const [p, q] of edges(ring)) {
      if (side(p)) prior = side(p)
      if (!side(q) || prior === side(q)) continue
      const t = side(p) ? (a[axis] - p[axis]) / (q[axis] - p[axis]) : 0
      const x = p.x + t * (q.x - p.x),
        y = p.y + t * (q.y - p.y)
      if (
        x >= a.x - 0.001 &&
        x <= b.x + 0.001 &&
        y >= a.y - 0.001 &&
        y <= b.y + 0.001
      )
        points.push({ x, y })
    }
  }
  return points
}

// Split internal artwork at the actual contour, including concave boundaries.
function insideSegments(line: Segment, ring: Point[], boundary: Segment[]) {
  const [a, b] = line
  const dx = b.x - a.x,
    dy = b.y - a.y
  const stops = [0, 1]
  for (const [p, q] of boundary) {
    const u = q.x - p.x,
      v = q.y - p.y
    const det = dx * v - dy * u
    if (Math.abs(det) < 1e-10) continue
    const t = ((p.x - a.x) * v - (p.y - a.y) * u) / det
    const s = ((p.x - a.x) * dy - (p.y - a.y) * dx) / det
    if (t > 0 && t < 1 && s >= 0 && s <= 1) stops.push(t)
  }
  const at = (t: number) => ({ x: a.x + dx * t, y: a.y + dy * t })
  stops.sort((a, b) => a - b)
  const result: Segment[] = []
  for (let i = 1; i < stops.length; i++) {
    const mid = at((stops[i - 1] + stops[i]) / 2)
    if (!inside(mid, ring)) continue
    const segment: Segment = [at(stops[i - 1]), at(stops[i])]
    if (pointDistance(...segment) < 0.001) continue
    if (
      boundary.some(([p, q]) => {
        const length = pointDistance(p, q)
        return (
          Math.abs((mid.x - p.x) * (q.y - p.y) - (mid.y - p.y) * (q.x - p.x)) <
            length * 0.05 &&
          pointDistance(p, mid) + pointDistance(mid, q) < length + 0.1
        )
      })
    )
      continue
    result.push(segment)
  }
  return result
}

export function pieceDetails(ring: Point[], art: PieceArt) {
  const boundary = edges(ring)
  const box = outlineBounds(ring)
  const crop = (lines: Segment[]) =>
    lines.flatMap((line) =>
      clipSegment(line, box).flatMap((part) =>
        insideSegments(part, ring, boundary),
      ),
    )
  const seams = crop(art.seams)
  const marks = crop(art.marks)
  const lettering = art.lettering.filter((path) =>
    path.every((p) => inside(p, ring)),
  )
  return { seams, marks, lettering, dashes: crop(art.dashes) }
}
