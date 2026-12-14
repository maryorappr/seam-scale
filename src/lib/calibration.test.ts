import { describe, expect, it } from 'vitest'
import { PDFDocument, PDFRawStream, decodePDFRawStream } from 'pdf-lib'
import { CALIBRATION_PRESETS, DEFAULT_CALIBRATION_MM } from './calibration'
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
        calibrationSize: size,
      })
      const result = await exportDocument([pattern], [layout])
      const doc = await PDFDocument.load(result.bytes)
      const contents = doc.getPage(1).node.Contents()!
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
        expect(result.pages[1].title).toContain('2 in')
      }
    },
  )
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
