import { describe, expect, it } from 'vitest'
import { distance, type Move } from './embroidery'
import { regenerate } from './regenerate'
import { detectSections } from './stitch-sections'
import { readPes, writePes } from './pes'
const stitch = (x: number, y: number): Move => ({ x, y, kind: 'stitch' })
const satin = Array.from({ length: 8 }, (_, i) =>
  stitch(i % 2 ? 0 : 40, 4 * (i + 1)),
)
const fill = satin
  .flatMap((m, i) => [
    stitch(20, i * 4),
    stitch(m.x, i * 4),
    stitch(m.x, (i + 1) * 4),
  ])
  .slice(0, -1)
const groups = detectSections(fill)
const columns = detectSections(satin)
describe('inferred stitching sections', () => {
  it('recognizes rotated fill rows, edge steps and continuous satin', () => {
    const rotated = fill.map((m) => stitch(-m.y, m.x))
    expect(detectSections(rotated)).toMatchObject([
      { type: 'fill', spacing: 0.4 },
    ])
    expect(columns).toMatchObject([{ type: 'satin', spacing: 0.4 }])
    expect(detectSections(satin.slice(0, 3))[0].type).toBe('running')
    expect(regenerate(rotated, detectSections(rotated), 100).moves).toEqual(
      rotated,
    )
  })
  it('scales both satin rails while holding the original pitch', () => {
    for (const percent of [50, 150, 200]) {
      const { moves } = regenerate(satin, columns, percent)
      expect(moves).toHaveLength((8 * percent) / 100)
      moves.forEach((m, i) =>
        expect(m).toEqual(
          stitch(i % 2 ? 0 : (40 * percent) / 100, 4 * (i + 1)),
        ),
      )
    }
  })
  it('rebuilds fill rows and caps the staggered stitch lengths', () => {
    const dense = regenerate(fill, groups, 200, {
      spacing: 0.2,
      length: 2,
    }).moves
    const loose = regenerate(fill, groups, 200, {
      spacing: 0.8,
      length: 2,
    }).moves
    expect(dense.length).toBeGreaterThan(loose.length * 2)
    expect(dense.at(-1)).toEqual(stitch(0, 56))
    dense.forEach((m, i) =>
      expect(distance(dense[i - 1] ?? stitch(0, 0), m)).toBeLessThanOrEqual(20),
    )
    expect(regenerate(fill, groups, 50).moves.length).toBeLessThan(fill.length)
  })
  it('adds center or zigzag underlay before the top layer and leaves the top intact', () => {
    const top = regenerate(fill, groups, 150).moves
    for (const foundation of ['center', 'zigzag'] as const) {
      const result = regenerate(fill, groups, 150, {
        foundation,
        underlaySpacing: 0.5,
      })
      expect(result.ranges[0].top).toBeGreaterThan(5)
      expect(result.moves.slice(result.ranges[0].top)).toEqual(top)
      expect(result.moves[result.ranges[0].top - 1]).toEqual(stitch(0, 0))
    }
  })
  it('respects per-section overrides and machine commands through PES export', () => {
    const source: Move[] = [
      ...fill,
      { kind: 'trim', x: 0, y: 0 },
      { kind: 'color', x: 0, y: 0 },
      { kind: 'jump', x: 0, y: 0 },
      ...satin,
    ]
    const sections = detectSections(source)
    const { moves, ranges } = regenerate(
      source,
      sections,
      150,
      { foundation: 'center' },
      {
        0: { type: 'underlay', underlaySpacing: 1 },
        1: { foundation: 'none', spacing: 0.2 },
      },
    )
    expect(ranges[0].top).toBe(0)
    expect(moves.slice(ranges[1].from)).toHaveLength(24)
    expect(moves.filter((m) => m.kind !== 'stitch')).toEqual(
      source.slice(fill.length, fill.length + 3),
    )
    const header = new Uint8Array(512)
    header.set([76, 65, 58])
    header.set([6, 38], 34)
    header.set([1, 5, 12], 48)
    const bytes = writePes(
      { moves: source, header, icons: new Uint8Array(684) },
      moves,
    )
    expect(readPes(bytes).moves).toEqual(moves)
  })
  it('compensates edges, splits wide spans and rejects invalid settings', () => {
    const result = regenerate(satin, columns, 400, { pull: 0.2 })
    expect(result.splits).toBeGreaterThan(0)
    expect(Math.max(...result.moves.map((m) => m.x))).toBe(162)
    expect(() => regenerate(fill, groups, 200, { spacing: 0 })).toThrow()
    expect(() => regenerate(fill, groups, 1e10)).toThrow()
  })
})
