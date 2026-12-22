import { describe, it, expect } from 'vitest'
import {
  centeredHoopFit,
  commandField,
  fitScaleToHoop,
  hoopScaleLimits,
  resizeRunningStitches,
  inspectMoves,
  rotateStitches,
  type Move,
} from './embroidery'
import { readPes, writePes } from './pes'

const stitch = (x: number, y = 0): Move => ({ kind: 'stitch', x, y })
const line = [stitch(20), stitch(40), stitch(60), stitch(80)]

it('measures stitched spans independently of the origin and travel-only moves', () => {
  const { stitchBounds } = inspectMoves([
    { kind: 'jump', x: 400, y: 300 },
    stitch(500, 300),
    stitch(500, 360),
    { kind: 'jump', x: 900, y: 900 },
  ])
  expect(stitchBounds).toEqual({ minX: 400, maxX: 500, minY: 300, maxY: 360 })
  expect(centeredHoopFit(stitchBounds!, 10, 6)).toBe(true)
  expect(centeredHoopFit(stitchBounds!, 9.9, 6)).toBe(false)
  expect(centeredHoopFit(stitchBounds!, 10, 5.9)).toBe(false)
  expect(centeredHoopFit(stitchBounds!, 10, 0)).toBeNull()
  expect(centeredHoopFit(stitchBounds!, Infinity, 6)).toBeNull()
})

it('checks all machine commands against the field centered on stitched artwork', () => {
  const moves: Move[] = [stitch(180), { kind: 'jump', x: 900, y: 850 }]
  const stats = inspectMoves(moves)
  expect(centeredHoopFit(stats.stitchBounds!, 20, 10)).toBe(true)
  const field = commandField(stats)!
  expect(centeredHoopFit(field, 20, 10)).toBe(false)
  // Even a field spanning all commands is too small if the stitches remain centered.
  expect(centeredHoopFit(field, 90, 85)).toBe(false)
  expect(centeredHoopFit(field, 162, 170)).toBe(true)
  const rotated = commandField(inspectMoves(rotateStitches(moves, 90)))!
  expect(centeredHoopFit(rotated, 162, 170)).toBe(false)
  expect(centeredHoopFit(rotated, 170, 162)).toBe(true)
  const offset = commandField(
    inspectMoves([{ kind: 'jump', x: -400, y: -200 }, stitch(-300, -200)]),
  )!
  expect(centeredHoopFit(offset, 10, 10)).toBe(false)
  expect(centeredHoopFit(offset, 70, 40)).toBe(true)
})

describe('hoop orientation and maximum scale', () => {
  const rectangle = { minX: -150, maxX: 250, minY: 50, maxY: 250 }

  it('compares both orientations at original size, including ties and invalid fields', () => {
    expect(hoopScaleLimits(rectangle, 60, 90)).toEqual({ 0: 150, 90: 225 })
    expect(hoopScaleLimits(rectangle, 90, 60)).toEqual({ 0: 225, 90: 150 })
    expect(hoopScaleLimits(rectangle, 20, 20)).toEqual({ 0: 50, 90: 50 })
    expect(hoopScaleLimits(rectangle, 0, 90)).toBeNull()
    expect(hoopScaleLimits(rectangle, 60, Infinity)).toBeNull()
    const degenerate = { ...rectangle, maxY: rectangle.minY }
    expect(hoopScaleLimits(degenerate, 60, 90)).toEqual({ 0: 150, 90: 225 })
    expect(
      hoopScaleLimits({ ...degenerate, maxX: degenerate.minX }, 60, 90),
    ).toEqual({
      0: Infinity,
      90: Infinity,
    })
  })

  it('checks the regenerated result and accounts for fixed compensation and stitch rounding', () => {
    const boundsAt = (percent: number) => ({
      minX: 0,
      maxX: Math.round(percent) + 10,
      minY: 0,
      maxY: 60,
    })
    expect(fitScaleToHoop(150, 20, 10, boundsAt)).toBe(150)
    const fitted = fitScaleToHoop(200, 20, 10, boundsAt)
    expect(fitted).toBeGreaterThan(189)
    expect(fitted).toBeLessThan(200)
    expect(centeredHoopFit(boundsAt(fitted), 20, 10)).toBe(true)
    expect(() => fitScaleToHoop(20, 1, 1, () => rectangle)).toThrow(
      /Could not fit/,
    )
  })
})

describe('running stitch regeneration', () => {
  it('adds and removes penetrations while keeping spacing and original geometry', () => {
    expect(resizeRunningStitches(line, 150)).toEqual([
      ...line,
      stitch(100),
      stitch(120),
    ])
    expect(resizeRunningStitches(line, 50)).toEqual(line.slice(0, 2))
    expect(resizeRunningStitches(line, 100)).toEqual(line)
    expect(line).toHaveLength(4)
  })
  it('keeps turns, tie stitches, and travel boundaries', () => {
    const moves: Move[] = [
      ...line,
      stitch(80, 20),
      stitch(80, 40),
      stitch(80, 40),
      { kind: 'trim', x: 0, y: 0 },
      { kind: 'color', x: 0, y: 0 },
      { kind: 'jump', x: -80, y: 0 },
      stitch(-60),
      stitch(-40),
    ]
    expect(resizeRunningStitches(moves, 50)).toEqual([
      stitch(20),
      stitch(40),
      stitch(40, 20),
      stitch(40, 20),
      moves[7],
      moves[8],
      { kind: 'jump', x: -40, y: 0 },
      stitch(-20),
    ])
  })
  it('samples by arc length across uneven segments and anchors the endpoint', () => {
    expect(resizeRunningStitches([stitch(10), stitch(40)], 150)).toEqual([
      stitch(20),
      stitch(40),
      stitch(60),
    ])
  })
  it('rejects invalid and excessive scales', () => {
    for (const scale of [NaN, Infinity, 0, -1, 1e12])
      expect(() => resizeRunningStitches(line, scale)).toThrow()
  })
})

// Hand-encoded PEC stream with negative short and long coordinates,
// jump, trim and color change, independent of the application writer.
function fixture() {
  const stream = [
    0x9f, 0x9c, 0x90, 0, 20, 0, 0x7f, 0, 0xfe, 0xb0, 2, 0xa0, 100, 0xaf, 0x9c,
    0x80, 80, 0, 255,
  ]
  const bytes = new Uint8Array(22 + 528 + stream.length + 3 * 228)
  bytes.set(new TextEncoder().encode('#PES0001'))
  bytes[8] = 22
  bytes.set([76, 65, 58], 22)
  bytes.set([6, 38], 22 + 34)
  bytes.set([1, 5, 12], 22 + 48)
  bytes.set([16 + stream.length, 0, 0, 49, 255, 240], 22 + 514)
  bytes.set(stream, 22 + 528)
  return bytes
}

describe('PES machine file', () => {
  it('round-trips a clockwise rotation with the original command sequence and updated icons', () => {
    const design = readPes(fixture())
    expect(rotateStitches(design.moves, 0)).toBe(design.moves)
    const turned = rotateStitches(design.moves, 90)
    expect(turned).toEqual([
      { kind: 'jump', x: 0, y: -100 },
      stitch(0, -80),
      stitch(0, -81),
      { kind: 'color', x: 0, y: -81 },
      { kind: 'trim', x: 100, y: 19 },
      stitch(100, 99),
    ])
    const bytes = writePes(design, turned, { refreshIcons: true })
    const view = new DataView(bytes.buffer)
    expect(view.getUint16(22 + 520, true)).toBe(100)
    expect(view.getUint16(22 + 522, true)).toBe(199)
    const reopened = readPes(bytes)
    expect(reopened.moves).toEqual(turned)
    expect(reopened.header).toEqual(design.header)
    expect(design.moves.at(-1)).toEqual(stitch(99, -100))
    const composite = reopened.icons.slice(0, 228)
    const first = reopened.icons.slice(228, 456)
    const second = reopened.icons.slice(456)
    expect(first.some((byte) => byte !== 0)).toBe(true)
    expect(second.some((byte) => byte !== 0)).toBe(true)
    expect(composite).toEqual(first.map((byte, index) => byte | second[index]))
  })

  it('decodes signed moves and exports resized commands, bounds and palette', () => {
    const design = readPes(fixture())
    expect(design.moves).toEqual([
      { kind: 'jump', x: -100, y: 0 },
      stitch(-80),
      stitch(-81),
      { kind: 'color', x: -81, y: 0 },
      { kind: 'trim', x: 19, y: -100 },
      stitch(99, -100),
    ])
    const resized = resizeRunningStitches(design.moves, 200)
    const bytes = writePes(design, resized)
    const copy = readPes(bytes)
    expect(copy.moves).toEqual(resized)
    expect(copy.header).toEqual(design.header)
    expect(inspectMoves(copy.moves)).toMatchObject({ stitches: 5, changes: 1 })
    expect(new DataView(bytes.buffer).getUint16(22 + 520, true)).toBe(398)
  })
  it('rejects a bad offset, missing end command, and travel overflow', () => {
    const bytes = fixture()
    expect(() => readPes(bytes.slice(0, 540))).toThrow()
    const design = readPes(bytes)
    expect(() =>
      writePes(design, resizeRunningStitches(design.moves, 3000)),
    ).toThrow(/Travel/)
    bytes[22 + 514]--
    expect(() => readPes(bytes)).toThrow()
    bytes[11] = 255
    expect(() => readPes(bytes)).toThrow()
  })
})
