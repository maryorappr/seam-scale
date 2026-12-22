import { distance, type Move, type Point } from './embroidery.ts'

export type StitchType = 'running' | 'fill' | 'satin' | 'underlay'
export type Row = { a: Point; b: Point; from: number; to: number }
export type Section = {
  from: number
  to: number
  type: StitchType
  rows: Row[]
  spacing: number
}
export const mix = (a: Point, b: Point, t: number) => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
})
export const center = (row: Row) => mix(row.a, row.b, 0.5)
export const startOf = (moves: readonly Move[], index: number): Point =>
  moves[index - 1] ?? { x: 0, y: 0 }
function alignment(a: Point, b: Point, c: Point, d: Point) {
  return (
    ((b.x - a.x) * (d.x - c.x) + (b.y - a.y) * (d.y - c.y)) /
    (distance(a, b) * distance(c, d))
  )
}

// Group collinear penetrations into passes. Indices are half-open and never
// cross a machine command or repeated penetration.
function passes(moves: readonly Move[], from: number, to: number) {
  const rows: Row[] = []
  while (from < to) {
    const a = startOf(moves, from)
    let end = from + 1
    while (
      end < to &&
      alignment(a, moves[end - 1], moves[end - 1], moves[end]) > 0.99
    )
      end++
    rows.push({ from, to: end, a, b: moves[end - 1] })
    from = end
  }
  return rows
}

function follows(first: Row, next: Row) {
  const width = Math.min(distance(first.a, first.b), distance(next.a, next.b))
  if (width < 10 || alignment(first.a, first.b, next.a, next.b) > -0.8)
    return false
  const pitch = distance(center(first), center(next))
  return (
    pitch >= 0.5 &&
    pitch <= Math.min(25, width * 0.6) &&
    Math.max(distance(first.b, next.a), distance(first.a, next.b)) <=
      width * 0.95
  )
}

export function detectSections(moves: readonly Move[]) {
  const sections: Section[] = []
  let cursor = 0
  while (cursor < moves.length) {
    if (moves[cursor].kind !== 'stitch') {
      cursor++
      continue
    }
    let from = cursor
    while (moves[cursor]?.kind === 'stitch') cursor++
    const spans = passes(moves, from, cursor)
    function running(end: number) {
      if (end > from)
        sections.push({ from, to: end, type: 'running', rows: [], spacing: 0 })
      from = end
    }
    for (let i = 0; i < spans.length;) {
      const rows = [spans[i]]
      let j = i + 1
      let advance = 0
      while (j < spans.length) {
        const last = rows[rows.length - 1]
        let candidate = j
        if (!follows(last, spans[j])) {
          // Some fills step along the edge before sewing the return row.
          const step = distance(spans[j].a, spans[j].b)
          if (
            !step ||
            step > 20 ||
            j + 1 >= spans.length ||
            !follows(last, spans[j + 1])
          )
            break
          candidate++
        }
        const next = spans[candidate]
        const a = center(last),
          b = center(next)
        if (
          rows.length > 1 &&
          alignment(center(rows[rows.length - 2]), a, a, b) < 0.25
        )
          break
        advance += distance(a, b)
        rows.push(next)
        j = candidate + 1
      }
      if (rows.length < 4) {
        i++
        continue
      }
      running(rows[0].from)
      const to = rows[rows.length - 1].to
      const multi = rows.filter((row) => row.to - row.from > 1).length
      const type = multi >= rows.length / 2 ? 'fill' : 'satin'
      sections.push({
        from,
        to,
        type,
        rows,
        spacing: advance / (rows.length - 1) / 10,
      })
      from = to
      i = j
    }
    running(cursor)
  }
  return sections
}
