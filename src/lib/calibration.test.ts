import { describe, expect, it } from 'vitest'
import { PDFDocument, PDFRawStream, decodePDFRawStream } from 'pdf-lib'
import {
  CALIBRATION_PRESETS,
  DEFAULT_CALIBRATION_MM,
  mapPlacement,
} from './calibration'
import { makeLayout, MM_TO_PT as P } from './layout'
import { demoPattern } from './pattern'
import { exportDocument } from './export'
import { gridSizeError } from './grid'

const settings = {
  scale: 1,
  paper: 'Letter' as const,
  landscape: false,
  margin: 10,
  overlap: 10,
}
describe('calibration options', () => {
  it.each([undefined, ...CALIBRATION_PRESETS.map((item) => item.mm), 63.5])(
    'exports the chosen physical square size (%s mm)',
    async (size) => {
      const pattern = await demoPattern()
      const layout = makeLayout(pattern.width, pattern.height, {
        ...settings,
        scale: 1.75,
        scaleY: 0.8,
        calibrationSize: size,
      })
      const result = await exportDocument([pattern], [layout])
      const doc = await PDFDocument.load(result.bytes)
      expect(doc.getPageCount()).toBe(layout.tiles.length + 1)
      const contents = doc.getPage(0).node.Contents()!
      const refs = 'asArray' in contents ? contents.asArray() : [contents]
      const operations = refs
        .map((ref) => {
          const stream = doc.context.lookup(ref)
          return stream instanceof PDFRawStream
            ? new TextDecoder().decode(decodePDFRawStream(stream).decode())
            : ''
        })
        .join('\n')
      const lengths = [...operations.matchAll(/0 ([\d.]+) l\n([\d.]+) \1 l/g)]
      expect(
        lengths.some(
          (match) =>
            Math.abs(Number(match[1]) - (size ?? DEFAULT_CALIBRATION_MM) * P) <
              1e-7 && Math.abs(Number(match[2]) - Number(match[1])) < 1e-7,
        ),
      ).toBe(true)
      if (size === undefined) {
        expect(DEFAULT_CALIBRATION_MM * P).toBeCloseTo(144)
        expect(result.pages[0].title).toContain('2 in')
      }
    },
  )
  it('keeps the square and overview disjoint for both orientations and custom sizes', () => {
    for (const paper of ['Letter', 'A4'] as const)
      for (const landscape of [true, false])
        for (const margin of [5, 10, 55]) {
          const l = makeLayout(120, 220, {
            ...settings,
            paper,
            landscape,
            margin,
            includeCalibration: false,
          })
          const w = l.printableWidth,
            h = l.printableHeight - 38
          for (const size of [5, 50.8, Math.min(w, h - 22)])
            for (const [aw, ah] of [
              [100, 1000],
              [1000, 100],
              [200, 250],
            ]) {
              const { scale, squareX } = mapPlacement(w, h, aw, ah, size)
              expect(scale).toBeGreaterThan(0)
              expect(squareX + size).toBeLessThanOrEqual(w + 1e-6)
              expect(
                aw * scale <= squareX - 7 || ah * scale <= h - size - 14,
              ).toBe(true)
            }
        }
  })
  it('can place one separate calibration sheet after the first retained map', async () => {
    const p = await demoPattern()
    const l = makeLayout(p.width, p.height, {
      ...settings,
      separateCalibration: true,
      scale: 0.1,
    })
    const out = await exportDocument([p, p], [l, l])
    expect(out.pages.map((x) => x.kind)).toEqual([
      'map',
      'calibration',
      'tile',
      'map',
      'tile',
    ])
    expect((await PDFDocument.load(out.bytes)).getPageCount()).toBe(5)
  })
  it('omits calibration when disabled and rejects squares that cannot fit', async () => {
    const pattern = await demoPattern()
    const layout = makeLayout(pattern.width, pattern.height, {
      ...settings,
      includeCalibration: false,
      calibrationSize: 999,
    })
    const result = await exportDocument([pattern], [layout])
    expect(result.pages.some((page) => page.kind === 'calibration')).toBe(false)
    for (const size of [0, NaN, 200])
      expect(() =>
        makeLayout(100, 100, { ...settings, calibrationSize: size }),
      ).toThrow('calibration square')
  })
})
describe('grid draft validation', () => {
  it('rejects missing, fractional, negative, excessive and insufficient dimensions', () => {
    for (const [cols, rows] of [
      [0, 2],
      [-1, 2],
      [1.5, 2],
      [NaN, 2],
      [4, 1],
      [1, 2],
    ])
      expect(gridSizeError(cols, rows, 3)).toBeTruthy()
    expect(gridSizeError(1, 2, 3)).toContain('leave 1 page out')
    expect(gridSizeError(3, 1, 3)).toBeNull()
    expect(gridSizeError(2, 2, 3)).toBeNull()
    expect(gridSizeError(21, 21, 21)).toContain('400')
  })
})
