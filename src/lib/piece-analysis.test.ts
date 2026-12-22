import { expect, it } from 'vitest'
import {
  detectLines,
  joinIndicators,
  joinLines,
  vectorOverlap,
  pieceDetails,
  type PieceArt,
} from './piece-analysis'
import {
  edges,
  inkContours,
  outerContours,
  samePieceOutline,
  simplify,
  appendStroke,
} from './contours'
import { isPageFurniture } from './page-furniture'
import { scanDetails, separateDashes } from './seam-dashes'
import { outlineBounds } from './piece-artwork'
import { emptyDocument } from './document'
import { outlineCorners } from './vector-lines'
import { patternSvg } from './pattern-svg'
import type { Segment } from './vector-lines'
const p = (x: number, y: number) => ({ x, y })
const ring = [p(0, 0), p(80, 0), p(80, 50), p(0, 50)]
const pattern = {
  name: 'Panel',
  width: 200,
  height: 100,
  bytes: new Uint8Array(),
  preview: '',
}
const piece = {
  name: 'Front',
  id: '1',
  notes: '',
  patternIndex: 0,
  region: outlineBounds(ring),
  outline: ring,
}
const art: PieceArt = {
  outlines: [ring],
  lines: [],
  marks: [[p(-10, 12), p(100, 12)], ...edges(ring)],
  seams: [[p(3, 20), p(50, 20)]],
  dashes: [],
  lettering: [],
  joins: [],
}

it('rejects a sparse page border and keeps pieces overlapping at a corner', () => {
  const frame = [
    p(3, 3),
    p(197, 3),
    p(197, 197),
    p(100, 197),
    p(100, 100),
    p(3, 100),
  ]
  const main = [p(10, 10), p(90, 10), p(90, 55), p(10, 55)]
  const tooth = [p(45, 50), p(50, 68), p(60, 50)]
  const outlines = outerContours([frame, main, tooth], 200, 200)
  expect(outlines).toEqual([main, tooth])
  expect(samePieceOutline(main, tooth)).toBe(false)
  expect(samePieceOutline([p(15, 13), ...main.slice(1)], main)).toBe(true)
})

it('removes registration diamonds and labeled test squares before clipping', () => {
  const box = edges([p(0.1, 0.1), p(0.3, 0.1), p(0.3, 0.3), p(0.1, 0.3)])
  expect(isPageFurniture(box, 200, 200, [p(0.2, 0.2)])).toBe(true)
  expect(isPageFurniture(box, 200, 200, [])).toBe(false)
  const tag = edges([p(0.88, 0.3), p(0.96, 0.26), p(1.04, 0.3), p(0.96, 0.34)])
  expect(isPageFurniture(tag, 200, 200, [])).toBe(true)
  expect(
    isPageFurniture(
      tag.map(([a, b]) => [p(a.x - 0.5, a.y), p(b.x - 0.5, b.y)]),
      200,
      200,
      [],
    ),
  ).toBe(false)
})

it('requires multiple independent matches including clipped diagonal edges', () => {
  const left: Segment[] = [
    [p(80, 10), p(100, 20)],
    [p(80, 80), p(100, 70)],
  ]
  const right: Segment[] = [
    [p(100, 15), p(120, 25)],
    [p(100, 75), p(120, 65)],
  ]
  expect(vectorOverlap(left, right, 'x', 100, 100)).toBe(10)
  expect(vectorOverlap(left.slice(0, 1), right, 'x', 100, 100)).toBeUndefined()
  expect(vectorOverlap(left, left, 'x', 100, 100)).toBeUndefined()
})

it('shows indicators only along the shared height of vertically offset pages', () => {
  const page = { width: 50, height: 48, bytes: pattern.bytes }
  const joins = joinLines({
    ...pattern,
    parts: [
      { ...page, x: 0, y: 0, page: 1 },
      { ...page, x: 40, y: 8, page: 2 },
    ],
    assembly: {
      mode: 'grid',
      trim: 0,
      columns: 2,
      overlap: 10,
      seams: [{ first: 1, second: 2, axis: 'x' }],
    },
  })
  expect(joins).toEqual([[p(45, 8), p(45, 48)]])
  expect(
    joinIndicators([p(10, 5), p(70, 5), p(70, 40), p(10, 40)], joins),
  ).toEqual([p(45, 40)])
})

it('snaps to corners of each closed contour and skips smooth runs', () => {
  const box = [p(0, 0), p(5, 0), p(10, 0), p(10, 10), p(0, 10)]
  const triangle = [p(20, 0), p(30, 5), p(20, 10)]
  const corners = outlineCorners([...edges(box), ...edges(triangle)])
  expect(corners).toHaveLength(7)
  expect(corners).toContain(box[0])
  expect(corners).toContain(triangle[0])
  expect(corners).not.toContain(box[1])
})

it('keeps earlier points and merges the ends of a freehand stroke', () => {
  const corners = [p(0, 0), p(2, 0), p(12, 0)]
  expect(
    appendStroke(corners, [p(12, 0.2), p(12, 9), p(0, 9), p(0, 0.1)], 3),
  ).toEqual([...corners, p(12, 9), p(0, 9)])
})

it('welds short gaps, rejects crossing outlines and ignores internal frames', () => {
  const outline = edges(ring)
  outline[0] = [p(0.1, 0), ring[1]]
  const inner = [p(20, 10), p(40, 10), p(40, 20), p(20, 20)]
  expect(detectLines([...outline, ...edges(inner)], 100, 100)).toHaveLength(1)
  expect(
    detectLines(edges([p(1, 1), p(40, 40), p(5, 50), p(40, 1)]), 80, 80),
  ).toHaveLength(0)
  expect(simplify([p(0, 0), p(5, 0.01), ...ring.slice(1), ring[0]])).toEqual(
    ring,
  )
})

it('keeps a frame when a diagonal and an open notch share corners', () => {
  const detected = detectLines(
    [...edges(ring), [ring[0], ring[2]], [ring[1], p(70, 5)]],
    120,
    110,
  )
  expect(detected).toHaveLength(1)
  expect(outlineBounds(detected[0])).toEqual(outlineBounds(ring))
})

it('extracts a single scan outline and separates repeated short ink bars from markings', () => {
  const pixels = new Uint8ClampedArray(100 * 80 * 4).fill(255)
  for (let y = 5; y < 75; y++)
    for (let x = 5; x < 95; x++) {
      if (
        x === 5 ||
        x === 94 ||
        y === 5 ||
        y === 74 ||
        (y === 30 && x >= 20 && x < 70 && x % 10 < 6)
      )
        pixels.fill(0, (y * 100 + x) * 4, (y * 100 + x) * 4 + 3)
    }
  const ink = inkContours(pixels, 100, 80, 0.5, 0.5)
  const outlines = outerContours(ink, 50, 40)
  expect(outlines).toHaveLength(1)
  expect(outlineBounds(outlines[0])).toEqual({
    x: 2.5,
    y: 2.5,
    width: 45,
    height: 35,
  })
  const details = scanDetails(ink, outlines)
  expect(details.dashes).toHaveLength(5)
  expect(details.marks).toHaveLength(0)
  expect(separateDashes(details.dashes.slice(0, 2)).dashes).toHaveLength(0)
})

it('clips crossing marks once and maintains registration when only pen paths are saved', () => {
  const details = pieceDetails(ring, art)
  expect(details.marks).toEqual([[p(0, 12), p(80, 12)]])
  const doc = {
    ...emptyDocument(),
    patterns: [pattern],
    pieces: [piece, { ...piece, id: '2', removed: true }],
    scale: '75',
  }
  const marks = patternSvg(doc, [art], {
    outline: false,
    seam: false,
    markings: true,
  })
  expect(marks.svg).toContain('viewBox="0 0 60 37.5"')
  expect(marks.svg).toContain('M 0 9 L 60 9')
  expect(marks.svg).not.toContain('id="outline"')
  expect(marks.count).toBe(1)
  const combined = patternSvg(
    {
      ...doc,
      patterns: [pattern, pattern],
      pieces: [piece, { ...piece, id: '2', patternIndex: 1 }],
    },
    [],
    { outline: true, markings: false, seam: false },
  )
  expect(combined.width).toBe(130)
  expect(combined.count).toBe(2)
})

it('keeps both outlines when separate pieces meet at a corner or share an open guide', () => {
  for (const gap of [0, 10]) {
    const corner = p(80 + gap, 50 + gap)
    const second = [corner, p(120, corner.y), p(120, 85), p(corner.x, 85)]
    const lines = [...edges(ring), ...edges(second)]
    if (gap) lines.push([ring[2], corner])
    expect(detectLines(lines, 150, 100).map(outlineBounds)).toEqual([
      outlineBounds(ring),
      outlineBounds(second),
    ])
  }
})

it('does not label a piece joined when it merely ends at the seam', () => {
  for (const x of [0, 80]) {
    expect(joinIndicators(ring, [[p(x, 0), p(x, 100)]])).toEqual([])
  }
  expect(
    joinIndicators([p(20, 10), p(50, 30), p(20, 50)], [[p(50, 0), p(50, 100)]]),
  ).toEqual([])
  expect(
    joinIndicators(
      [p(20, 10), p(50, 30), p(80, 40), p(20, 50)],
      [[p(50, 0), p(50, 100)]],
    ),
  ).toEqual([p(50, 30), p(50, 45)])
})
