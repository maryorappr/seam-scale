import { describe, expect, it } from 'vitest'
import { PDFDocument, rgb } from 'pdf-lib'
import { MM_TO_PT as P } from './layout'
import { emptyDocument } from './document'
import { decodeProject, encodeProject } from './project-file'
import {
  rotatedScanBounds,
  scanProposal,
  scanSize,
  transformScan,
  type Scan,
} from './scan'

const scan: Scan = {
  original: new Uint8Array(),
  width: 120,
  height: 80,
  factor: 2,
  angle: 0,
  calibrated: false,
}

describe('scan reference geometry', () => {
  it.each([
    [{ x: 10, y: 20 }, { x: 70, y: 20 }, 60],
    [{ x: 10, y: 20 }, { x: 10, y: 100 }, 80],
    [{ x: 10, y: 20 }, { x: 70, y: 100 }, 100],
  ] as const)(
    'calibrates either endpoint order for %j to %j',
    (a, b, length) => {
      for (const points of [
        [a, b],
        [b, a],
      ]) {
        const proposal = scanProposal(scan, points, 150)
        expect(proposal.factor).toBeCloseTo((2 * 150) / length, 10)
        expect(proposal.angle).toBe(0)
        expect(proposal.calibrated).toBe(true)
        expect(scan.factor).toBe(2)
      }
    },
  )

  it.each([
    [80, 0, 0],
    [0, 80, 0],
    [80, 20, -14.03624346792648],
    [20, 80, 14.03624346792648],
    [80, 80, 45],
    [-80, 80, 45],
  ])('straightens (%s, %s) independently of endpoint order', (x, y, angle) => {
    const a = { x: 10, y: 10 }
    const b = { x: 10 + x, y: 10 + y }
    const forward = scanProposal(scan, [a, b], undefined)
    const reverse = scanProposal(scan, [b, a], undefined)
    expect(forward.angle).toBeCloseTo(angle, 10)
    expect(reverse.angle).toBeCloseTo(forward.angle, 10)
    expect(forward.factor).toBe(2)
  })

  it.each([0, -1, NaN, Infinity])('rejects target %s', (target) => {
    expect(() =>
      scanProposal(
        scan,
        [
          { x: 0, y: 0 },
          { x: 10, y: 0 },
        ],
        target,
      ),
    ).toThrow('positive reference')
  })

  it.each([
    [],
    [{ x: 0, y: 0 }],
    [
      { x: 0, y: 0 },
      { x: 0, y: 0 },
    ],
    [
      { x: NaN, y: 0 },
      { x: 10, y: 0 },
    ],
    [
      { x: 0, y: 0 },
      { x: Infinity, y: 0 },
    ],
    [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 20, y: 0 },
    ],
  ])('rejects incomplete or invalid references %j', (...points) => {
    expect(() => scanProposal(scan, points, undefined)).toThrow(
      'two different points',
    )
  })

  it.each([
    { factor: -1 },
    { factor: 0 },
    { factor: NaN },
    { factor: Infinity },
    { angle: NaN },
    { angle: 181 },
    { factor: 1000 },
    { factor: 0.000001 },
  ])('rejects unsupported transforms %j before creating a PDF', (patch) => {
    expect(() => scanSize(scan, { ...scan, ...patch })).toThrow(
      'supported range',
    )
  })

  it.each([
    [0, 120, 80],
    [90, 80, 120],
    [-90, 80, 120],
    [180, 120, 80],
    [45, 200 / Math.sqrt(2), 200 / Math.sqrt(2)],
  ])(
    'bounds at %s degrees enclose every rotated corner',
    (angle, width, height) => {
      const bounds = rotatedScanBounds(120, 80, angle)
      expect(bounds.width).toBeCloseTo(width, 9)
      expect(bounds.height).toBeCloseTo(height, 9)
      const radians = (angle * Math.PI) / 180
      for (const [x, y] of [
        [0, 0],
        [120, 0],
        [0, 80],
        [120, 80],
      ]) {
        const px = x * Math.cos(radians) - y * Math.sin(radians) - bounds.x
        const py = x * Math.sin(radians) + y * Math.cos(radians) - bounds.y
        expect(px).toBeGreaterThanOrEqual(-1e-9)
        expect(py).toBeGreaterThanOrEqual(-1e-9)
        expect(px).toBeLessThanOrEqual(bounds.width + 1e-9)
        expect(py).toBeLessThanOrEqual(bounds.height + 1e-9)
      }
    },
  )
})

it('rebuilds repeated scan transforms from the original and retains them after reopen', async () => {
  const pdf = await PDFDocument.create()
  pdf.addPage([120 * P, 80 * P]).drawRectangle({
    x: 10 * P,
    y: 10 * P,
    width: 60 * P,
    height: 10 * P,
    color: rgb(1, 0, 0),
  })
  const original = await pdf.save()
  const initial = {
    name: 'Synthetic scan',
    width: 120,
    height: 80,
    preview: '',
    bytes: original,
    rasterized: true,
    scan: { ...scan, original, factor: 1 },
  }
  const absolute = { factor: 1.5, angle: -30, calibrated: true }
  const first = await transformScan(initial, absolute)
  const intermediate = await transformScan(first, {
    ...absolute,
    factor: 0.5,
    angle: 90,
  })
  // The current generated PDF must never be the source for the next transform.
  const repeated = await transformScan(
    { ...intermediate, bytes: new Uint8Array() },
    absolute,
  )
  const { document } = await decodeProject(
    await encodeProject({
      ...emptyDocument(),
      patterns: [repeated],
    }),
  )
  const reopened = document.patterns[0]
  expect(reopened.scan).toEqual({ ...initial.scan, ...absolute })
  expect(reopened.scan!.original).toEqual(original)
  expect(reopened.bytes).toEqual(repeated.bytes)
  for (const result of [first, repeated, reopened]) {
    expect(result.width).toBeCloseTo(1.5 * (60 * Math.sqrt(3) + 40), 9)
    expect(result.height).toBeCloseTo(1.5 * (60 + 40 * Math.sqrt(3)), 9)
    const page = (await PDFDocument.load(result.bytes)).getPage(0)
    expect(page.getWidth() / P).toBeCloseTo(result.width, 9)
    expect(page.getHeight() / P).toBeCloseTo(result.height, 9)
  }
})
