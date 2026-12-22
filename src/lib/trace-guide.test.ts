import { expect, it } from 'vitest'
import { traceGuide } from './trace-guide'
const p = (x: number, y: number) => ({ x, y })
const arc = [
  p(0, 0),
  p(5, 2),
  p(10, 3),
  p(15, 2),
  p(20, 0),
  p(20, 40),
  p(0, 40),
]
it('follows the actual vertices between clicks, in both directions and around the start', () => {
  const guide = traceGuide([arc], [])
  const a = guide.snap(p(0.1, 0.1), 6, 4)!
  const b = guide.snap(p(20.1, 0.1), 6, 4)!
  expect(guide.follow(a, [b])).toEqual(arc.slice(1, 5))
  expect(guide.follow(b, [a])).toEqual(arc.slice(0, 4).reverse())
  const d = guide.snap(p(0, 15), 6, 4)!
  expect(guide.between(d, b)).toEqual(arc.slice(0, 4))
  expect(guide.between(b, d)).toEqual(arc.slice(0, 4).reverse())
  expect(guide.snap(p(10, 24), 6, 4)).toBeUndefined()
  expect(guide.between(a, p(20, 0))).toEqual([])
})
it('keeps a drag on its contour and can trace a broken line next to a closed piece', () => {
  const guide = traceGuide(
    [arc, arc.map((v) => p(v.x + 22, v.y))],
    [
      [p(80, 30), p(85, 15)],
      [p(85, 15), p(100, 20)],
    ],
  )
  const start = guide.snap(p(20, 10), 2, 3)!
  expect(guide.snap(p(21.6, 11), 2, 3, start)?.x).toBe(20)
  const a = guide.snap(p(80, 30), 2, 3)!,
    b = guide.snap(p(100, 20), 2, 3)!
  expect(guide.follow(a, [b])).toEqual([p(85, 15), p(100, 20)])
  expect(guide.between(start, b)).toEqual([])
})
