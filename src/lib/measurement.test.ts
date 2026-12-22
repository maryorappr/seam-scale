import { expect, it } from 'vitest'
import { pointDistance, scaleToDistance } from './measurement'
import { toMm } from './units'

it.each([
  [
    { x: 0, y: 0 },
    { x: 60, y: 0 },
  ],
  [
    { x: 0, y: 0 },
    { x: 0, y: 80 },
  ],
  [
    { x: 0, y: 0 },
    { x: 60, y: 80 },
  ],
])(
  'sizes reference %j to %j in both endpoint orders and supported units',
  (a, b) => {
    for (const [value, unit] of [
      [100, 'mm'],
      [10, 'cm'],
      [100 / 25.4, 'in'],
      [100 / 304.8, 'ft'],
    ] as const) {
      const result = scaleToDistance(
        a,
        b,
        { scale: 0.5, scaleY: 1 },
        toMm(value, unit),
      )
      expect(result).toEqual(
        scaleToDistance(b, a, { scale: 0.5, scaleY: 1 }, 100),
      )
      const x = Number(result.scale) / 100
      const y = Number(result.heightScale) / 100
      expect(pointDistance(a, b, x, y)).toBeCloseTo(100, 9)
      expect(y / x).toBeCloseTo(2, 9)
    }
  },
)

it.each([0, -1, NaN, Infinity])('rejects invalid target %s', (target) => {
  expect(() =>
    scaleToDistance({ x: 0, y: 0 }, { x: 10, y: 0 }, { scale: 1 }, target),
  ).toThrow('positive target')
})

it.each([
  [{ x: NaN, y: 0 }, { x: 10, y: 0 }, { scale: 1 }],
  [{ x: 0, y: 0 }, { x: Infinity, y: 0 }, { scale: 1 }],
  [{ x: 0, y: 0 }, { x: 10, y: 0 }, { scale: NaN }],
  [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { scale: 1, scaleY: NaN },
  ],
  [
    { x: 0, y: 0 },
    { x: 10, y: 10 },
    { scale: 0, scaleY: 1 },
  ],
])(
  'rejects nonfinite geometry and invalid starting scales %j',
  (a, b, settings) => {
    expect(() => scaleToDistance(a, b, settings, 10)).toThrow()
  },
)

it('accepts exact scale limits and rejects values beyond them', () => {
  const a = { x: 0, y: 0 },
    b = { x: 100, y: 0 }
  expect(scaleToDistance(a, b, { scale: 1 }, 5).scale).toBe('5')
  expect(scaleToDistance(a, b, { scale: 1 }, 500).scale).toBe('500')
  for (const target of [4.9, 500.1])
    expect(() => scaleToDistance(a, b, { scale: 1 }, target)).toThrow('500%')
})
