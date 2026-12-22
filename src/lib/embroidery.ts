// Absolute positions in 0.1 mm units, positive Y down.
export type Point = { x: number; y: number }
export type Move = Point & { kind: 'stitch' | 'jump' | 'trim' | 'color' }
export type Bounds = { minX: number; maxX: number; minY: number; maxY: number }
export type EmbroideryRotation = 0 | 90
export const maxMoves = 250_000
const origin = { x: 0, y: 0 }
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

function corner(a: Point, b: Point, c: Point) {
  const dot = (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y)
  return dot <= Math.cos(Math.PI / 6) * distance(a, b) * distance(b, c)
}

// Sample along the path, keeping turns, repeated penetrations and travel
// boundaries fixed. Each run targets its original mean stitch length.
export function resizeRunningStitches(
  source: readonly Move[],
  percent: number,
  initial: Point = origin,
) {
  if (!Number.isFinite(percent) || percent <= 0)
    throw new Error('Enter a positive scale.')
  if (percent === 100) return source
  const scale = percent / 100
  const output: Move[] = []
  function emit(kind: Move['kind'], point: Point) {
    const x = Math.round(point.x * scale)
    const y = Math.round(point.y * scale)
    if (
      !(Math.max(Math.abs(x), Math.abs(y)) <= 99999) ||
      output.length >= maxMoves
    )
      throw new Error('Design is too large. Reduce the scale.')
    output.push({ x, y, kind })
  }

  let start: Point = initial
  for (let i = 0; i < source.length; i++) {
    const first = source[i]
    if (first.kind !== 'stitch' || distance(start, first) < 4) {
      emit(first.kind, first)
      start = first
      continue
    }
    const begin = i
    let total = distance(start, first)
    while (
      source[i + 1]?.kind === 'stitch' &&
      distance(source[i], source[i + 1]) >= 4 &&
      !corner(i === begin ? start : source[i - 1], source[i], source[i + 1])
    ) {
      total += distance(source[i], source[i + 1])
      i++
    }
    const count = Math.max(
      1,
      Math.round((i - begin + 1) * scale),
      Math.ceil((total * scale) / 120),
    )
    if (count + output.length > maxMoves)
      throw new Error('Too many stitches. Reduce the scale.')
    let segment = begin
    let length = distance(start, first)
    let consumed = 0
    for (let j = 1; j < count; j++) {
      const position = (total * j) / count
      while (segment < i && position > consumed + length) {
        consumed += length
        start = source[segment++]
        length = distance(start, source[segment])
      }
      const t = (position - consumed) / length
      const end = source[segment]
      emit('stitch', {
        x: start.x + (end.x - start.x) * t,
        y: start.y + (end.y - start.y) * t,
      })
    }
    start = source[i]
    emit('stitch', start)
  }
  return output
}

export function inspectMoves(moves: readonly Move[]) {
  let minX = 0,
    maxX = 0,
    minY = 0,
    maxY = 0,
    stitches = 0,
    changes = 0
  let last: Point = origin
  let short = 0
  let stitchBounds: Bounds | null = null
  for (const move of moves) {
    minX = Math.min(minX, move.x)
    maxX = Math.max(maxX, move.x)
    minY = Math.min(minY, move.y)
    maxY = Math.max(maxY, move.y)
    if (move.kind === 'stitch') {
      stitchBounds ??= {
        minX: last.x,
        maxX: last.x,
        minY: last.y,
        maxY: last.y,
      }
      stitchBounds.minX = Math.min(stitchBounds.minX, last.x, move.x)
      stitchBounds.maxX = Math.max(stitchBounds.maxX, last.x, move.x)
      stitchBounds.minY = Math.min(stitchBounds.minY, last.y, move.y)
      stitchBounds.maxY = Math.max(stitchBounds.maxY, last.y, move.y)
      stitches++
      if (distance(last, move) < 4) short++
    }
    if (move.kind === 'color') changes++
    last = move
  }
  return {
    minX,
    maxX,
    minY,
    maxY,
    stitches,
    changes,
    short,
    last,
    stitchBounds,
  }
}

// The preview centers the stitches. Include the origin and every travel
// command without shifting that center to the middle of an asymmetric jump.
export function commandField(stats: Bounds & { stitchBounds: Bounds | null }) {
  const sewn = stats.stitchBounds
  if (!sewn) return null
  const centerX = (sewn.minX + sewn.maxX) / 2
  const centerY = (sewn.minY + sewn.maxY) / 2
  const halfWidth = Math.max(centerX - stats.minX, stats.maxX - centerX)
  const halfHeight = Math.max(centerY - stats.minY, stats.maxY - centerY)
  return {
    minX: centerX - halfWidth,
    maxX: centerX + halfWidth,
    minY: centerY - halfHeight,
    maxY: centerY + halfHeight,
  }
}

export function centeredHoopFit(
  bounds: Bounds,
  widthMm: number,
  heightMm: number,
) {
  const limits = hoopScaleLimits(bounds, widthMm, heightMm)
  return limits === null ? null : limits[0] >= 100
}

export function hoopScaleLimits(
  bounds: Bounds,
  widthMm: number,
  heightMm: number,
) {
  if (!(
    widthMm > 0 &&
    heightMm > 0 &&
    Number.isFinite(widthMm) &&
    Number.isFinite(heightMm)
  ))
    return null
  const width = (bounds.maxX - bounds.minX) / 10
  const height = (bounds.maxY - bounds.minY) / 10
  return {
    0: Math.min(widthMm / width, heightMm / height) * 100,
    90: Math.min(widthMm / height, heightMm / width) * 100,
  }
}

// PES positions are relative to the machine origin, with positive Y down.
export function rotateStitches(
  moves: readonly Move[],
  rotation: EmbroideryRotation,
) {
  if (rotation === 0) return moves
  return moves.map(({ x, y, kind }) => ({ kind, x: y === 0 ? 0 : -y, y: x }))
}

export function fitScaleToHoop(
  maximum: number,
  widthMm: number,
  heightMm: number,
  stitchBoundsAt: (percent: number) => Bounds | null,
) {
  let percent = maximum
  for (let attempt = 0; attempt < 5; attempt++) {
    if (!Number.isFinite(percent) || percent <= 0) break
    const bounds = stitchBoundsAt(percent)
    if (!bounds) break
    if (centeredHoopFit(bounds, widthMm, heightMm)) return percent

    // Leave one coordinate step on the limiting axis before rounding again.
    const width = widthMm - Math.min(0.1, widthMm / 2)
    const height = heightMm - Math.min(0.1, heightMm / 2)
    const limit = hoopScaleLimits(bounds, width, height)
    if (!limit) break
    percent *= limit[0] / 100
  }
  throw new Error('Could not fit the regenerated stitches with these settings.')
}
