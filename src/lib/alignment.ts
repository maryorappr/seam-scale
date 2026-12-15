import type { Assembly } from './grid'
export const ALIGNMENT_LIMIT = 24
export type Scan = {
  page: number
  width: number
  height: number
  pxPerMm: number
  ink: Uint8Array
}
export type AlignmentChoices = {
  overlap: boolean
  arrange: boolean
  trim: boolean
}
export const alignmentOff: AlignmentChoices = {
  overlap: false,
  arrange: false,
  trim: false,
}
type Axis = 'right' | 'down'
type Match = {
  from: number
  to: number
  axis: Axis
  depth: number
  score: number
  reliable: boolean
}
type Position = { col: number; row: number }
export type Alignment = {
  pages: number[]
  width: number
  height: number
  matches: Match[]
  framed?: boolean
  partialGrid?: boolean
  positions: Position[] | null
  overlap: number
  trim: number
}
type Edge = {
  mask: Uint32Array
  weights: Uint32Array
  margin: number
  blank: number
}
type Edges = { left: Edge; right: Edge; up: Edge; down: Edge }

function bits(x: number) {
  x -= (x >>> 1) & 0x55555555
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333)
  return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24
}

// Each scanline encodes the positions of ink along an edge. Exclude long
// frame rules from the matching score, but retain them as trim evidence.
function edges(s: Scan): Edges {
  const { width: w, height: h, ink, pxPerMm } = s
  const rows = new Uint32Array(h),
    cols = new Uint32Array(w)
  for (let i = 0; i < ink.length; i++)
    if (ink[i] > 35) {
      rows[Math.floor(i / w)]++
      cols[i % w]++
    }
  const depth = Math.floor(Math.min(40 * pxPerMm, Math.min(w, h) * 0.4))
  function edge(horizontal: boolean, reverse: boolean) {
    const mask = new Uint32Array(depth),
      weights = new Uint32Array(depth + 1)
    const span = horizontal ? h : w
    let margin = 0,
      blank = depth
    for (let d = 0; d < depth; d++) {
      const pos = reverse ? (horizontal ? w : h) - 1 - d : d
      const count = horizontal ? cols[pos] : rows[pos]

      if (count > span * 0.58) {
        blank = Math.min(blank, d)
        if (!margin && d > pxPerMm * 1.5) margin = d + 0.5
      } else {
        for (let j = 0; j < span; j++) {
          const x = horizontal ? pos : j,
            y = horizontal ? j : pos
          if (ink[y * w + x] > 3) blank = Math.min(blank, d)
          if (ink[y * w + x] > 45 && cols[x] < h * 0.58 && rows[y] < w * 0.58)
            mask[d] |= 1 << Math.floor((32 * j) / span)
        }
      }
      weights[d + 1] = weights[d] + bits(mask[d])
    }
    return { mask, weights, margin, blank }
  }
  return {
    left: edge(true, false),
    right: edge(true, true),
    up: edge(false, false),
    down: edge(false, true),
  }
}

// Correlate opposing strips in physical order. White pixels never vote for a join.
function compare(a: Edge, b: Edge, min: number) {
  let score = 0,
    depth = 0
  const scores = []
  for (let n = min; n <= a.mask.length; n++) {
    const total = a.weights[n] + b.weights[n]
    if (
      total < Math.max(48, n * 0.75) ||
      Math.min(a.weights[n], b.weights[n]) * 2 < total * 0.6
    )
      continue
    let matched = 0,
      coverage = 0,
      variation = 0
    for (let i = 0; i < n; i++) {
      const common = a.mask[i] & b.mask[n - i - 1]
      matched += bits(common)
      coverage |= common
      if (i > 0 && common !== 0 && common !== a.mask[i - 1]) variation++
    }
    if (bits(coverage) < 3 || variation < 3) continue
    const similarity = (2 * matched) / total
    scores.push({ n, similarity })
    if (similarity > score) {
      score = similarity
      depth = n
    }
  }
  const ambiguous = scores.some(
    (v) => Math.abs(v.n - depth) > 3 && v.similarity > score - 0.045,
  )
  return { depth, score, reliable: score >= 0.83 && !ambiguous }
}

// A connected set of mutually consistent neighbor constraints gives a grid.
// Reject collisions, contradictory cycles and disconnected guesses.
function place(pages: number[], links: Match[]) {
  const coords = new Map<number, Position>([[pages[0], { col: 0, row: 0 }]])
  for (let i = 0; i < pages.length; i++) {
    for (const { from, to, axis } of links) {
      const a = coords.get(from),
        b = coords.get(to)
      const dx = axis === 'right' ? 1 : 0,
        dy = 1 - dx
      if (a && b && (a.col + dx !== b.col || a.row + dy !== b.row)) return null
      if (a && !b) coords.set(to, { col: a.col + dx, row: a.row + dy })
      if (b && !a) coords.set(from, { col: b.col - dx, row: b.row - dy })
    }
  }
  if (coords.size !== pages.length) return null
  const positions = pages.map((p) => coords.get(p)!)
  const x = Math.min(...positions.map((p) => p.col)),
    y = Math.min(...positions.map((p) => p.row))
  if (
    new Set(positions.map((p) => [p.col, p.row].join(','))).size !==
    pages.length
  )
    return null
  const result = positions.map((p) => ({ col: p.col - x, row: p.row - y }))
  if (
    (1 + Math.max(...result.map((p) => p.col))) *
      (1 + Math.max(...result.map((p) => p.row))) >
    400
  )
    return null
  return result
}
export function analyze(
  scans: Scan[],
  width: number,
  height: number,
): Alignment {
  const first = scans[0]
  if (
    !first ||
    scans.length < 2 ||
    scans.length > ALIGNMENT_LIMIT ||
    scans.some(
      (s) =>
        s.width !== first.width ||
        s.height !== first.height ||
        s.pxPerMm !== first.pxPerMm,
    )
  )
    throw Error('Choose 2–24 matching pages to check joins.')
  const pages = scans.map((s) => s.page)
  const profiles = scans.map(edges)
  const px = first.pxPerMm
  const candidates: Match[] = []
  for (const [i, a] of profiles.entries())
    for (const [j, b] of profiles.entries()) {
      if (i === j) continue
      for (const axis of ['right', 'down'] as const) {
        const match = compare(
          a[axis],
          axis === 'right' ? b.left : b.up,
          Math.max(4, Math.round(3 * px)),
        )
        if (match.score >= 0.52)
          candidates.push({ from: pages[i], to: pages[j], axis, ...match })
      }
    }
  candidates.sort((a, b) => b.score - a.score)
  const matches: Match[] = []
  for (const link of candidates) {
    const competitor = (other: Match) =>
      link.axis === other.axis &&
      (link.to === other.to || link.from === other.from)
    if (matches.some(competitor)) continue
    link.reliable &&= !candidates.some(
      (other) =>
        other !== link && competitor(other) && other.score > link.score - 0.08,
    )
    matches.push(link)
  }
  const links = matches.filter((m) => m.reliable)
  const positions = place(pages, links)
  const depths = links.map((m) => m.depth).sort((a, b) => a - b)
  const depth = depths[Math.floor(depths.length / 2)] ?? 0
  const uniform = depths.every((d) => Math.abs(d - depth) <= 1)
  const mm = (n: number) => Number((n / px).toFixed(4))
  const repeated = uniform ? mm(depth) : 0
  const overlap = positions ? repeated : 0
  const borders = profiles.flatMap((profile, i) => {
    const page = pages[i]
    return (Object.keys(profile) as (keyof Edges)[])
      .filter(
        (side) =>
          !links.some((m) =>
            side === 'right' || side === 'down'
              ? m.from === page && m.axis === side
              : m.to === page &&
                m.axis === (side === 'left' ? 'right' : 'down'),
          ),
      )
      .map((side) => profile[side])
  })
  const framed =
    repeated > 0 &&
    borders.every(
      (edge) => edge.margin > 0 && Math.abs(edge.margin - depth / 2) < 2,
    ) &&
    scans.every((s, i) => {
      // Perpendicular frame rules sometimes extend into the otherwise empty outside border.
      const { width: w, height: h, ink } = s
      const frame = depth / 2
      const p = profiles[i]
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          if (ink[y * w + x] <= 3) continue
          if (
            Math.min(
              ...[x, w - 1 - x, y, h - 1 - y].map((d) => Math.abs(d - frame)),
            ) < 2
          )
            continue
          if (
            (x < frame && borders.includes(p.left)) ||
            (w - 1 - x < frame && borders.includes(p.right)) ||
            (y < frame && borders.includes(p.up)) ||
            (h - 1 - y < frame && borders.includes(p.down))
          )
            return false
        }
      return true
    })
  // A plain white border can be trimmed conservatively. Keep 1 mm of clearance.
  const clearance = Math.min(
    ...profiles.flatMap((p) => Object.values(p).map((e) => e.blank)),
  )
  const safeBlank = scans.every((s) => s.ink.some((v) => v > 35))
    ? Math.min(20, Math.floor(clearance / px) - 1)
    : 0
  const trim = framed
    ? repeated / 2
    : !repeated && safeBlank >= 2
      ? safeBlank
      : 0
  return { pages, width, height, matches, positions, overlap, trim, framed }
}

// For a partial match, suggest a different row length only if it satisfies
// every known seam without reordering pages or discarding hand placement.
export function suggestGrid(result: Alignment, base: Assembly): Alignment {
  if (
    result.positions ||
    !result.framed ||
    Object.values(base.offsets ?? {}).some((o) => o.x || o.y)
  )
    return result
  const links = result.matches.filter((m) => m.reliable)
  const pages = result.pages
  const columns = pages
    .map((_, i) => i + 1)
    .sort((a, b) => Math.abs(a - base.columns) - Math.abs(b - base.columns))
    .find((n) =>
      links.every(({ from, to, axis }) => {
        const a = pages.indexOf(from),
          b = pages.indexOf(to)
        return axis === 'down' ? b === a + n : b === a + 1 && b % n !== 0
      }),
    )
  if (!columns || columns === base.columns) return result
  return {
    ...result,
    partialGrid: true,
    positions: pages.map((_, i) => ({
      col: i % columns,
      row: Math.floor(i / columns),
    })),
  }
}

export function suggestedAssembly(
  result: Alignment,
  base: Assembly,
  choices: AlignmentChoices,
): Assembly {
  const { positions, overlap, pages, width, height } = result
  const trim = choices.trim && result.trim ? result.trim : base.trim
  const total =
    choices.overlap && overlap ? overlap : base.overlap + 2 * base.trim
  const next = { ...base, trim, overlap: Math.max(0, total - 2 * trim) }
  if (result.framed && choices.trim && next.overlap === 0)
    next.joins = result.matches
      .filter((m) => m.reliable)
      .map(({ from, to, axis }) => ({ from, to, axis }))
  if (positions && choices.arrange) {
    const columns = Math.max(...positions.map((p) => p.col)) + 1
    const rows = Math.max(...positions.map((p) => p.row)) + 1
    const stepX = width - 2 * trim - next.overlap,
      stepY = height - 2 * trim - next.overlap
    const offsets = Object.fromEntries(
      pages.map((page, i) => [
        page,
        {
          x: (positions[i].col - (i % columns)) * stepX,
          y: (positions[i].row - Math.floor(i / columns)) * stepY,
        },
      ]),
    )
    return { ...next, columns, rows, offsets }
  }
  // Keep previously snapped pages in their cells when only the spacing changes.
  if (base.offsets) {
    const adjust = (offset: number, span: number) => {
      const oldStep = span - 2 * base.trim - base.overlap
      const newStep = span - 2 * trim - next.overlap
      const cells = Math.round(offset / oldStep)
      return Math.abs(offset - cells * oldStep) < 0.001
        ? cells * newStep
        : offset
    }
    next.offsets = Object.fromEntries(
      Object.entries(base.offsets).map(([page, { x, y }]) => [
        page,
        { x: adjust(x, width), y: adjust(y, height) },
      ]),
    )
  }
  return next
}
