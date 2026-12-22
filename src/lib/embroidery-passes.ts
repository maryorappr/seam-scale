import { inspectMoves, type Bounds, type Move } from './embroidery'
import type { PesDesign } from './pes'

type Pass = {
  from: number
  to: number
  color: number
  bounds: Bounds
  group: number
}

// A real stitch joins its endpoints. Only travel provides a possible split.
// Bounding-box overlap is deliberately conservative for outlines and underlay.
export function embroideryPasses(moves: readonly Move[]) {
  const passes: Pass[] = []
  let color = 0
  for (let i = 0; i < moves.length;) {
    if (moves[i].kind !== 'stitch') {
      if (moves[i].kind === 'color') color++
      i++
      continue
    }
    // Bound the quadratic grouping work and the number of editable controls.
    if (passes.length >= 512) return null
    const from = i
    while (moves[i]?.kind === 'stitch') i++
    const start = moves[from - 1] ?? { x: 0, y: 0 }
    const bounds = inspectMoves([
      { kind: 'jump', x: start.x, y: start.y },
      ...moves.slice(from, i),
    ]).stitchBounds!
    const overlaps = new Set<number>()
    for (const previous of passes) {
      const b = previous.bounds
      if (
        bounds.minX <= b.maxX &&
        bounds.maxX >= b.minX &&
        bounds.minY <= b.maxY &&
        bounds.maxY >= b.minY
      )
        overlaps.add(previous.group)
    }
    const group = overlaps.size ? Math.min(...overlaps) : passes.length
    if (overlaps.size > 1)
      for (const pass of passes)
        if (overlaps.has(pass.group)) pass.group = group
    passes.push({ from, to: i, color, bounds, group })
  }
  return passes
}

export function selectEmbroideryPasses(
  design: PesDesign,
  passes: Pass[],
  selected: number[],
) {
  const kept = passes.filter((_, i) => selected.includes(i))
  if (!kept.length) throw Error('Choose at least one stitch pass.')
  const centerX = Math.round(
    (Math.min(...kept.map((p) => p.bounds.minX)) +
      Math.max(...kept.map((p) => p.bounds.maxX))) /
      2,
  )
  const centerY = Math.round(
    (Math.min(...kept.map((p) => p.bounds.minY)) +
      Math.max(...kept.map((p) => p.bounds.maxY))) /
      2,
  )
  const moves: Move[] = []
  const palette: number[] = []
  let color = -1
  const copy = (m: Move) =>
    moves.push({ ...m, x: m.x - centerX, y: m.y - centerY })
  for (const pass of kept) {
    const previous = moves.at(-1)
    const start = design.moves[pass.from - 1] ?? { x: 0, y: 0 }
    // Never sew across an excluded pass. Trim before repositioning and keep
    // repeated palette entries when the original digitizer requested a stop.
    if (previous) {
      moves.push({ ...previous, kind: 'trim' })
      if (pass.color !== color) moves.push({ ...previous, kind: 'color' })
    }
    if (pass.color !== color) {
      color = pass.color
      palette.push(design.header[49 + color])
    }
    if (
      !previous ||
      previous.x !== start.x - centerX ||
      previous.y !== start.y - centerY
    )
      copy({ ...start, kind: 'jump' })
    for (let i = pass.from; i < pass.to; i++) copy(design.moves[i])
  }
  moves.push({ ...moves[moves.length - 1], kind: 'trim' })
  const header = design.header.slice()
  header.fill(0x20, 49, 50 + design.header[48])
  header[48] = palette.length - 1
  header.set(palette, 49)
  const icons = new Uint8Array(header[34] * header[35] * (palette.length + 1))
  return { design: { moves, header, icons }, centerX, centerY }
}
