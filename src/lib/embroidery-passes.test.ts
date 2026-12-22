import { describe, expect, it } from 'vitest'
import { type Move, inspectMoves } from './embroidery'
import { embroideryPasses, selectEmbroideryPasses } from './embroidery-passes'
import { readPes, writePes } from './pes'
import { regenerate } from './regenerate'
import { detectSections } from './stitch-sections'

const stitch = (x: number, y = 0): Move => ({ x, y, kind: 'stitch' })
const jump = (x: number, y = 0): Move => ({ x, y, kind: 'jump' })
const color = (x: number, y = 0): Move => ({ x, y, kind: 'color' })

function pair() {
  const moves = [
    stitch(40),
    jump(100),
    stitch(140),
    color(140),
    jump(0),
    stitch(20, 20),
    stitch(40),
    jump(100),
    stitch(120, 20),
    stitch(140),
  ]
  const header = new Uint8Array(512)
  header.set([76, 65, 58])
  header.set([6, 38], 34)
  header.set([1, 5, 12], 48)
  return { moves, header, icons: new Uint8Array(684) }
}

describe('disconnected PES motifs', () => {
  it('keeps overlapping colors together, recenters and exports only the selected passes', () => {
    const source = pair()
    const passes = embroideryPasses(source.moves)!
    expect(passes.map((p) => p.group)).toEqual([0, 1, 0, 1])
    const { design, centerX, centerY } = selectEmbroideryPasses(
      source,
      passes,
      [3, 1],
    )
    expect([centerX, centerY]).toEqual([120, 10])
    expect(design.moves).toEqual([
      jump(-20, -10),
      stitch(20, -10),
      { kind: 'trim', x: 20, y: -10 },
      color(20, -10),
      jump(-20, -10),
      stitch(0, 10),
      stitch(20, -10),
      { kind: 'trim', x: 20, y: -10 },
    ])
    const resized = regenerate(
      design.moves,
      detectSections(design.moves),
      150,
    ).moves
    const reopened = readPes(writePes(design, resized, { refreshIcons: true }))
    expect(reopened.moves).toEqual(resized)
    expect(inspectMoves(reopened.moves).stitchBounds).toEqual({
      minX: -30,
      maxX: 30,
      minY: -15,
      maxY: 15,
    })
    expect([...reopened.header.slice(48, 51)]).toEqual([1, 5, 12])
    expect(source).toEqual(pair())
  })
  it('merges a true stitched bridge and keeps touching color passes in one group', () => {
    const connected = [
      stitch(40),
      jump(100),
      stitch(140),
      color(140),
      stitch(10),
    ]
    expect(embroideryPasses(connected)?.map((p) => p.group)).toEqual([0, 0, 0])
  })
  it('remaps a single retained color without leaving blank color changes or sewing a bridge', () => {
    const source = pair()
    const passes = embroideryPasses(source.moves)!
    const { design } = selectEmbroideryPasses(source, passes, [2, 3])
    const reopened = readPes(
      writePes(design, design.moves, { refreshIcons: true }),
    )
    expect([...reopened.header.slice(48, 50)]).toEqual([0, 12])
    expect(reopened.icons).toHaveLength(456)
    expect(reopened.moves.map((m) => m.kind)).toEqual([
      'jump',
      'stitch',
      'stitch',
      'trim',
      'jump',
      'stitch',
      'stitch',
      'trim',
    ])
    expect(() => selectEmbroideryPasses(source, passes, [])).toThrow(/Choose/)
    expect(() => writePes(design, [stitch(0)])).toThrow(/one point/)
  })
  it('bounds grouping work on highly fragmented designs', () => {
    expect(
      embroideryPasses(
        Array.from({ length: 513 }, (_, i) => [
          jump(i * 10),
          stitch(i * 10 + 5),
        ]).flat(),
      ),
    ).toBeNull()
  })
})
