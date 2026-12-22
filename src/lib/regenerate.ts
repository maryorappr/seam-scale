import {
  distance,
  maxMoves,
  resizeRunningStitches,
  type Point,
  type Move,
} from './embroidery.ts'
import {
  center,
  mix,
  startOf,
  type Section,
  type StitchType,
} from './stitch-sections.ts'

export type Settings = {
  type?: StitchType
  spacing?: number
  length?: number
  pull?: number
  foundation?: 'center' | 'zigzag' | 'none'
  underlaySpacing?: number
}
export type Overrides = Record<number, Settings>
const limit = () => {
  throw Error('Too many stitches. Reduce scale or density.')
}

export function regenerate(
  source: readonly Move[],
  sections: Section[],
  percent: number,
  defaults: Settings = {},
  overrides: Overrides = {},
) {
  if (!Number.isFinite(percent) || percent <= 0)
    throw Error('Enter a positive scale.')
  const scale = percent / 100
  const output: Move[] = []
  const ranges: { from: number; to: number; top: number }[] = []
  let splits = 0
  let cursor = 0
  const scaled = (p: Point) => ({
    x: Math.round(p.x * scale),
    y: Math.round(p.y * scale),
  })
  function push(move: Move) {
    if (output.length >= maxMoves) limit()
    if (!(Math.max(Math.abs(move.x), Math.abs(move.y)) <= 65535))
      throw Error('Design too large for PES.')
    output.push(move)
  }
  function travel(to: number) {
    while (cursor < to) {
      const m = source[cursor++]
      push({ ...scaled(m), kind: m.kind })
    }
  }
  function sew(p: Point, maxLength: number, stagger = false) {
    const a = startOf(output, output.length)
    const b = { x: Math.round(p.x), y: Math.round(p.y) }
    const length = distance(a, b)
    if (!length) return
    const count = Math.ceil(
      length / maxLength + (stagger && length > maxLength ? 0.33 : 0),
    )
    if (count > maxMoves) limit()
    for (let k = 1; k < count; k++) {
      const t = stagger ? (k - 0.33) / (count - 0.33) : k / count
      const q = mix(a, b, t)
      push({ x: Math.round(q.x), y: Math.round(q.y), kind: 'stitch' })
    }
    push({ ...b, kind: 'stitch' })
  }
  for (const [index, section] of sections.entries()) {
    const { from, to, rows } = section
    travel(from)
    const range = { from: output.length, to: 0, top: output.length }
    ranges.push(range)
    const options = {
      ...defaults,
      ...Object.fromEntries(
        Object.entries(overrides[index] ?? {}).filter(
          ([, v]) => v !== undefined,
        ),
      ),
    } as Settings
    const type = options.type ?? section.type
    const initial = startOf(source, from)
    if (type === 'running' || !rows.length) {
      const run = resizeRunningStitches(
        source.slice(from, to),
        percent,
        initial,
      )
      for (const m of run) push(m)
    } else if (
      percent === 100 &&
      !Object.values(options).some((v) => v !== undefined)
    ) {
      travel(to)
    } else {
      const pitch =
        ((type === 'underlay' ? options.underlaySpacing : options.spacing) ??
          section.spacing) * 10
      const length = (options.length ?? 3) * 10
      const pull = type === 'underlay' ? 0 : (options.pull ?? 0) * 10
      const basePitch = (options.underlaySpacing ?? 2) * 10
      if (!(
        pitch >= 0.5 &&
        pitch <= 100 &&
        length >= 5 &&
        length <= 120 &&
        pull >= 0 &&
        pull <= 20 &&
        basePitch >= 3 &&
        basePitch <= 100
      ))
        throw Error('Check spacing, stitch length and compensation limits.')
      // Interpolate corresponding rails by distance along the column, so
      // closely sampled bends do not attract extra rows.
      const offsets = [0]
      for (let i = 1; i < rows.length; i++)
        offsets.push(
          offsets[i - 1] +
            distance(center(rows[i - 1]), center(rows[i])) * scale,
        )
      const extent = offsets[offsets.length - 1]
      function rails(position: number) {
        let lo = 0,
          hi = rows.length - 1
        while (hi - lo > 1) {
          const mid = (hi + lo) >> 1
          if (offsets[mid] <= position) lo = mid
          else hi = mid
        }
        const t = (position - offsets[lo]) / (offsets[hi] - offsets[lo])
        const left = mix(
          lo % 2 ? rows[lo].b : rows[lo].a,
          hi % 2 ? rows[hi].b : rows[hi].a,
          t,
        )
        const right = mix(
          lo % 2 ? rows[lo].a : rows[lo].b,
          hi % 2 ? rows[hi].a : rows[hi].b,
          t,
        )
        return [scaled(left), scaled(right)]
      }
      if (
        options.foundation &&
        options.foundation !== 'none' &&
        type !== 'underlay'
      ) {
        const steps = Math.max(1, Math.round(extent / basePitch))
        if (steps > maxMoves) limit()
        for (let i = 0; i <= steps; i++) {
          const [a, b] = rails((extent * i) / steps)
          sew(
            mix(
              a,
              b,
              options.foundation === 'center' ? 0.5 : i % 2 ? 0.85 : 0.15,
            ),
            length,
          )
        }
        for (let i = steps; i >= 0; i--) {
          const [a, b] = rails((extent * i) / steps)
          sew(mix(a, b, 0.5), length)
        }
        sew(scaled(initial), length)
        range.top = output.length
      }
      // Match the exit side even when the requested pitch changes row count.
      const continuous =
        type === 'satin' &&
        rows.every((row, i) => !i || rows[i - 1].to === row.from)
      const lastIndex = rows.length - 1
      const ideal = continuous
        ? ((extent / pitch) * rows.length) / lastIndex - 1
        : extent / pitch
      const intervals = Math.max(
        lastIndex % 2 ? 1 : 2,
        Math.round((ideal - (lastIndex % 2)) / 2) * 2 + (lastIndex % 2),
      )
      if (intervals >= maxMoves) limit()
      for (let i = 0; i <= intervals; i++) {
        const pair = rails((extent * i) / intervals)
        // On a continuous zigzag each needle landing belongs to just one
        // rail. Sample every other original landing to avoid a wavy edge.
        if (continuous) {
          const position = ((i + 1) * rows.length) / (intervals + 1)
          const side = (i + 1) % 2
          const lo = Math.max(
            side,
            Math.min(
              rows.length - 2,
              side + 2 * Math.floor((position - side) / 2),
            ),
          )
          const low = lo % 2 === side ? lo : lo - 1
          const point = (n: number) => (n === 0 ? initial : rows[n - 1].b)
          pair[side] = scaled(
            mix(point(low), point(low + 2), (position - low) / 2),
          )
        }
        const a = pair[i % 2],
          b = pair[1 - (i % 2)]
        const extra = pull / Math.max(1, distance(a, b))
        const entry = mix(a, b, -extra),
          exit = mix(a, b, 1 + extra)
        if (type === 'satin') {
          if (!i) sew(entry, length)
          if (distance(startOf(output, output.length), exit) > 120) splits++
          sew(exit, 120)
        } else {
          sew(entry, length)
          sew(exit, length, !!(i % 2))
        }
      }
      sew(scaled(source[to - 1]), length)
    }
    cursor = to
    range.to = output.length
  }
  travel(source.length)
  return { moves: output, ranges, splits }
}
