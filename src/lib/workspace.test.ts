import { describe, expect, it } from 'vitest'
import {
  PDFDocument,
  PDFDict,
  PDFName,
  PDFRawStream,
  decodePDFRawStream,
} from 'pdf-lib'
import { composeGrid, gridGeometry, moveGridCell } from './grid'
import { DEFAULT_ASSEMBLY } from './pages'
import { makeLayout, MM_TO_PT as P } from './layout'
import { tileGuides } from './guides'
import { fromMm, toMm, measurement } from './units'
import { demoPattern } from './pattern'
import { exportPattern } from './export'

async function cells() {
  return Promise.all(
    [16, 17, 18].map(async (page) => {
      const doc = await PDFDocument.create()
      doc.addPage([100 * P, 150 * P]).drawText(`PAGE ${page}`, { x: 10, y: 10 })
      return {
        page,
        width: 100,
        height: 150,
        bytes: await doc.save(),
        preview: `page-${page}`,
      }
    }),
  )
}

describe('main-screen grid editing', () => {
  it('defaults to a joined pattern', () => {
    expect(DEFAULT_ASSEMBLY.mode).toBe('grid')
  })
  it('supports explicit rows and empty cells without losing pages', async () => {
    const source = await cells()
    const result = await composeGrid(source, {
      ...DEFAULT_ASSEMBLY,
      columns: 2,
      rows: 3,
      overlap: 5,
    })
    expect(result.width).toBe(195)
    expect(result.height).toBe(440)
    expect(result.parts.map((c) => [c.page, c.x, c.y])).toEqual([
      [16, 0, 0],
      [17, 95, 0],
      [18, 0, 145],
    ])
    const doc = await PDFDocument.load(result.bytes)
    expect(doc.getPage(0).getWidth()).toBeCloseTo(195 * P)
    expect(doc.getPage(0).getHeight()).toBeCloseTo(440 * P)
    const objects = doc
      .getPage(0)
      .node.Resources()!
      .lookup(PDFName.of('XObject'), PDFDict)
    expect(objects.keys()).toHaveLength(3)
  })
  it('swaps occupied cells when snapping rather than covering the destination page', async () => {
    const source = await cells()
    const options = { ...DEFAULT_ASSEMBLY, rows: 2 }
    const moved = moveGridCell(source, options, 16, 100, 0, true)
    const result = gridGeometry(source, moved)
    expect(result.parts.map((c) => [c.page, c.x, c.y])).toEqual([
      [16, 100, 0],
      [17, 0, 0],
      [18, 0, 150],
    ])
    expect(gridGeometry(source, { ...moved, offsets: {} }).parts[0].x).toBe(0)
  })
  it('keeps free positions and expands/normalizes the canvas for negative movement', async () => {
    const source = await cells()
    const moved = moveGridCell(source, DEFAULT_ASSEMBLY, 16, -10, 12.5, false)
    const geometry = gridGeometry(source, moved)
    expect(geometry.width).toBe(210)
    expect(geometry.parts[0].x).toBe(0)
    expect(geometry.parts[0].y).toBe(12.5)
    expect(geometry.parts[1].x).toBe(110)
    expect((await composeGrid(source, moved)).parts[0].y).toBe(12.5)
  })
  it('rejects grids that cannot contain the selection and nonfinite offsets', async () => {
    const source = await cells()
    expect(() =>
      gridGeometry(source, { ...DEFAULT_ASSEMBLY, rows: 1 }),
    ).toThrow('leave 1 page out')
    expect(() =>
      gridGeometry(source, {
        ...DEFAULT_ASSEMBLY,
        offsets: { 16: { x: NaN, y: 0 } },
      }),
    ).toThrow('positions')
  })
})

describe('units and independent dimensions', () => {
  it('converts units without changing physical dimensions', () => {
    expect(toMm(1, 'in')).toBe(25.4)
    expect(toMm(1, 'ft')).toBe(304.8)
    expect(fromMm(100, 'cm')).toBe(10)
    for (const unit of ['mm', 'cm', 'in', 'ft'] as const)
      expect(toMm(fromMm(431.8, unit), unit)).toBeCloseTo(431.8, 10)
    expect(measurement(25.4, 'in')).toBe('1.000 in')
  })
  it('scales width and height independently and rejects invalid height scales', () => {
    const options = {
      ...makeLayout(100, 200, {
        scale: 1,
        paper: 'Letter',
        landscape: false,
        margin: 10,
        overlap: 10,
      }).settings,
      scale: 2,
      scaleY: 0.5,
    }
    const layout = makeLayout(100, 200, options)
    expect([layout.width, layout.height]).toEqual([200, 100])
    expect(() => makeLayout(100, 200, { ...options, scaleY: 0 })).toThrow(
      'scale',
    )
  })
  it('exports the independently scaled source region at the correct height', async () => {
    const pattern = await demoPattern()
    const layout = makeLayout(pattern.width, pattern.height, {
      scale: 1.5,
      scaleY: 0.5,
      unit: 'in',
      paper: 'Letter',
      landscape: false,
      margin: 10,
      overlap: 10,
    })
    const doc = await PDFDocument.load(await exportPattern(pattern, layout))
    for (const [i, tile] of layout.tiles.entries()) {
      const objects = doc
        .getPage(i + 1)
        .node.Resources()!
        .lookup(PDFName.of('XObject'), PDFDict)
      const stream = objects.lookup(objects.keys()[0])
      if (!(stream instanceof PDFRawStream))
        throw new Error('Expected source form')
      const bbox = stream.dict
        .lookup(PDFName.of('BBox'))!
        .toString()
        .slice(1, -1)
        .trim()
        .split(/\s+/)
        .map(Number)
      expect(bbox[3] - bbox[1]).toBeCloseTo((tile.height / 0.5) * P)
      expect(bbox[2] - bbox[0]).toBeCloseTo((tile.width / 1.5) * P)
    }
  })
})

describe('optional compact alignment guides', () => {
  it.each([10, 50, 80, 100])(
    'exports guide darkness at %s percent',
    async (guideDarkness) => {
      const pattern = await demoPattern()
      const settings = {
        scale: 1,
        paper: 'Letter' as const,
        landscape: false,
        margin: 10,
        overlap: 10,
        guideDarkness,
      }
      const layout = makeLayout(pattern.width, pattern.height, settings)
      const doc = await PDFDocument.load(await exportPattern(pattern, layout))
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
      const strokes = [...operations.matchAll(/([\d.]+) ([\d.]+) ([\d.]+) RG/g)]
      expect(
        strokes.some((match) =>
          match
            .slice(1)
            .every(
              (value) =>
                Math.abs(Number(value) - (1 - guideDarkness / 100)) < 1e-8,
            ),
        ),
      ).toBe(true)
      for (const invalid of [NaN, 0, 101])
        expect(() =>
          makeLayout(100, 100, { ...settings, guideDarkness: invalid }),
        ).toThrow('Guide darkness')
    },
  )
  const make = (guideStyle: 'corners' | 'crosses' | 'dashed' | 'none') =>
    makeLayout(280, 360, {
      scale: 1,
      paper: 'Letter',
      landscape: false,
      margin: 10,
      overlap: 10,
      guideStyle,
      guideSize: 2,
    })
  it('uses small marks with no full-page lines for corners and crosses', () => {
    for (const style of ['corners', 'crosses'] as const) {
      const layout = make(style)
      for (const line of tileGuides(layout.tiles[0], layout)) {
        expect(
          Math.hypot(line.x2 - line.x1, line.y2 - line.y1),
        ).toBeLessThanOrEqual(2.000001)
        expect(
          Math.min(line.x1, line.x2, line.y1, line.y2),
        ).toBeGreaterThanOrEqual(0)
        expect(Math.max(line.x1, line.x2)).toBeLessThanOrEqual(
          layout.printableWidth,
        )
        expect(Math.max(line.y1, line.y2)).toBeLessThanOrEqual(
          layout.printableHeight,
        )
      }
    }
  })
  it('places matching marks on both sides of an overlap', () => {
    const layout = make('crosses')
    const left = layout.tiles[0]
    const right = layout.tiles[1]
    expect(
      left.x + layout.printableWidth - layout.settings.overlap,
    ).toBeCloseTo(right.x)
    expect(
      tileGuides(left, layout).some(
        (l) =>
          Math.abs((l.x1 + l.x2) / 2 - (layout.printableWidth - 10)) < 1e-8 &&
          Math.abs((l.y1 + l.y2) / 2 - layout.printableHeight / 2) < 1e-8,
      ),
    ).toBe(true)
    expect(
      tileGuides(right, layout).some(
        (l) => l.x1 === 0 && l.y1 === layout.printableHeight / 2,
      ),
    ).toBe(true)
  })
  it('offers dashed edges and an actual off setting', () => {
    expect(
      tileGuides(make('dashed').tiles[0], make('dashed')).every(
        (l) => l.dashed,
      ),
    ).toBe(true)
    expect(tileGuides(make('none').tiles[0], make('none'))).toEqual([])
  })
  it('does not print guide strokes or sheet-label text when both are off', async () => {
    const pattern = await demoPattern()
    const layout = make('none')
    layout.settings.showLabels = false
    const doc = await PDFDocument.load(await exportPattern(pattern, layout))
    const content = doc.getPage(1).node.Contents()!
    const refs = 'asArray' in content ? content.asArray() : [content]
    const operations = refs
      .map((ref) => {
        const object = doc.context.lookup(ref)
        return object instanceof PDFRawStream
          ? new TextDecoder().decode(decodePDFRawStream(object).decode())
          : ''
      })
      .join('\n')
    expect(operations).not.toContain('0.5 0.5 0.5 RG')
    expect(operations).not.toContain('BT')
  })
})
