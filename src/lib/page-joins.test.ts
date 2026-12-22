import { it, expect } from 'vitest'
import { gridGeometry, seamCuts, type Assembly } from './grid'
import { joinedPages, placePair } from './page-joins'
import { vectorOverlap } from './piece-analysis'
const options: Assembly = { mode: 'grid', trim: 0, overlap: 0, columns: 3 }
const cells = [1, 2, 3].map((page) => ({
  page,
  width: 100,
  height: 120,
  bytes: new Uint8Array(),
}))
const grid = (assembly: Assembly) => gridGeometry(cells, assembly).parts
it('moves attached neighbours with a manual correction and trims the shared overlap once', () => {
  const one = placePair(grid(options), options, 2, 3, { x: 91, y: 0 })
  const both = placePair(grid(one), one, 1, 2, { x: 89, y: 2 })
  expect(grid(both).map((c) => [c.x, c.y])).toEqual([
    [0, 0],
    [89, 2],
    [180, 2],
  ])
  expect(joinedPages(3, both.seams)).toEqual(new Set([1, 2, 3]))
  const adjusted = placePair(grid(both), both, 1, 2, { x: 90, y: 0 })
  expect(adjusted.seams).toHaveLength(2)
  expect(grid(adjusted).map((c) => c.x)).toEqual([0, 90, 181])
  const cuts = seamCuts(grid(adjusted), adjusted.seams)
  expect(cuts.get(1)).toEqual([{ x: 95, y: 0, width: 5, height: 120 }])
  expect(grid(options).map((c) => c.x)).toEqual([0, 100, 200])
  expect(() => placePair(grid(one), one, 1, 2, { x: 110, y: 0 })).toThrow()
})
it('recognizes reversed vector paths with small rounding differences', () => {
  const p = (x: number, y: number) => ({ x, y })
  expect(
    vectorOverlap(
      [
        [p(85, 10), p(96, 18)],
        [p(90, 60), p(96, 64)],
      ],
      [
        [p(106, 18), p(95, 10)],
        [p(106.04, 64), p(100.04, 60)],
      ],
      'x',
      100,
    ),
  ).toBeCloseTo(10.02)
})

it('does not auto-join using one diagonal that matches as both a path and a crossing', () => {
  const p = (x: number, y: number) => ({ x, y })
  expect(
    vectorOverlap(
      [[p(90, 20), p(100, 25)]],
      [[p(100, 20), p(110, 25)]],
      'x',
      100,
      100,
    ),
  ).toBeUndefined()
})
