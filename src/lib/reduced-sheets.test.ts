import { describe, it, expect } from 'vitest'
import {
  PDFDocument,
  PDFRawStream,
  decodePDFRawStream,
  PDFArray,
} from 'pdf-lib'
import { unzipSync, zipSync, strFromU8, strToU8 } from 'fflate'
import { emptyDocument } from './document'
import { encodeProject, decodeProject } from './project-file'
import { gridGeometry, type Assembly } from './grid'
import { patternLayout } from './source-sheets'
import { exportDocument } from './export'
import type { Settings } from './layout'
const grid: Assembly = {
  mode: 'grid',
  columns: 3,
  rows: 2,
  trim: 9.525,
  overlap: 0,
  joins: [{ from: 28, to: 29, axis: 'right' }],
}
const settings: Settings = {
  paper: 'Letter',
  scale: 0.2,
  margin: 10,
  overlap: 10,
  landscape: false,
}
function fixture(assembly = grid, bytes = new Uint8Array()) {
  const sourcePages = [27, 28, 29, 30, 31]
  return {
    name: 'Test',
    preview: '',
    sourcePages,
    bytes,
    assembly,
    ...gridGeometry(
      sourcePages.map((page) => ({ page, width: 190.5, height: 254, bytes })),
      assembly,
    ),
  }
}
function plan(scale: number, assembly = grid, scaleY = scale) {
  return patternLayout(fixture(assembly), { ...settings, scale, scaleY }, false)
}
describe('reduced grids', () => {
  it('keeps the confirmed pair together rather than cutting the pattern between columns two and three', () => {
    const l = plan(0.35)
    expect(l.tiles.map((t) => t.cells?.map((c) => c.sourcePage))).toEqual([
      [27, 30],
      [28, 29, 31],
    ])
    expect(l.tiles[0].width).toBeCloseTo(190.5 * 0.35)
    expect(l.tiles[1].width).toBeCloseTo(381 * 0.35)
    expect(
      l.tiles[1].cutLines?.some(
        (q) =>
          q.x1 === q.x2 && Math.abs(q.x1 - 381 * 0.35) < 0.001 && q.y1 === 0,
      ),
    ).toBe(false)
  })
  it('avoids a break through a joined pair even when that takes an extra band', () => {
    const layout = plan(0.4, { ...grid, columns: 4 })
    expect(layout.tiles.map((t) => t.cells?.map((c) => c.sourcePage))).toEqual([
      [27, 31],
      [28, 29],
      [30],
    ])
  })
  it('keeps all five cells intact, within the paper and at the requested scale', () => {
    for (const [x, y] of [
      [0.05, 0.05],
      [0.2, 0.2],
      [0.35, 0.35],
      [0.42, 0.69],
      [0.69, 0.45],
      [0.85, 0.85],
      [0.99, 0.99],
    ]) {
      const l = plan(x, grid, y)
      expect(
        l.tiles.flatMap((t) => t.cells?.map((c) => c.sourcePage)).sort(),
      ).toEqual([27, 28, 29, 30, 31])
      for (const t of l.tiles) {
        expect(t.width).toBeLessThanOrEqual(l.printableWidth + 0.001)
        expect(t.height).toBeLessThanOrEqual(l.printableHeight + 0.001)
        for (const c of t.cells!) {
          expect(c.width).toBeCloseTo(190.5 * x)
          expect(c.height).toBeCloseTo(254 * y)
          expect(c.x).toBeGreaterThanOrEqual(t.x)
          expect(c.y).toBeGreaterThanOrEqual(t.y)
          expect(c.x + c.width).toBeLessThanOrEqual(t.x + t.width + 0.001)
          expect(c.y + c.height).toBeLessThanOrEqual(t.y + t.height + 0.001)
        }
      }
    }
  })
  it('restores cut edges when a join is moved or split over different sheets', () => {
    expect(plan(0.2).tiles[0].cutLines).toHaveLength(14)
    expect(plan(0.2, { ...grid, joins: [] }).tiles[0].cutLines).toHaveLength(15)
    expect(
      plan(0.2, {
        ...grid,
        offsets: { 28: { x: 190.5, y: 0 }, 29: { x: -190.5, y: 0 } },
      }).tiles[0].cutLines,
    ).toHaveLength(15)
    expect(plan(0.6).tiles.map((t) => t.cutLines?.length)).toEqual([
      4, 4, 4, 4, 4,
    ])
  })
  it('keeps oversized and manually offset pages on the fallback layout', () => {
    expect(
      patternLayout(fixture(), { ...settings, scale: 0.99, margin: 20 }, false)
        .reducedSheets,
    ).toBeUndefined()
    expect(
      plan(0.2, { ...grid, offsets: { 30: { x: 2, y: 0 } } }).sheetWarning,
    ).toContain('off grid')
  })
  it('keeps the cut toggle independent of the large-pattern guide style', () => {
    const layout = patternLayout(
      fixture(),
      { ...settings, guideStyle: 'crosses', printCuts: false },
      false,
    )
    expect(layout.settings.guideStyle).toBe('none')
    expect(
      patternLayout(
        fixture(),
        { ...settings, scale: 1.2, guideStyle: 'crosses', printCuts: false },
        false,
      ).settings.guideStyle,
    ).toBe('crosses')
  })
  it('resets obsolete sheet exclusions only for pre-reduction layouts', async () => {
    const pdf = await PDFDocument.create()
    pdf.addPage([540, 720]).drawText('Page')
    const pattern = fixture(grid, new Uint8Array(await pdf.save()))
    const archive = await encodeProject({
      ...emptyDocument(),
      assembly: grid,
      patterns: [pattern],
      selectedPages: pattern.sourcePages,
      scale: '35',
      excludedTiles: ['0:A2'],
      includedTiles: ['0:A1'],
    })
    expect((await decodeProject(archive)).document.excludedTiles).toEqual([
      '0:A2',
    ])
    const files = unzipSync(archive)
    const manifest = JSON.parse(strFromU8(files['project.json']))
    delete manifest.settings.printCuts
    files['project.json'] = strToU8(JSON.stringify(manifest))
    const { document } = await decodeProject(zipSync(files))
    expect(document.excludedTiles).toEqual([])
    expect(document.includedTiles).toEqual([])
  })
  it('retains image samples and requests filtering at smaller sizes', async () => {
    const pdf = await PDFDocument.create()
    const image = await pdf.embedPng(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    )
    pdf.addPage([540, 720]).drawImage(image)
    const pattern = fixture(grid, new Uint8Array(await pdf.save()))
    const images = (doc: PDFDocument) =>
      doc.context
        .enumerateIndirectObjects()
        .map(([, o]) => o)
        .filter(
          (o): o is PDFRawStream =>
            o instanceof PDFRawStream &&
            o.dict.toString().includes('/Subtype /Image'),
        )
    const before = images(await PDFDocument.load(pattern.bytes))[0]
    const output = await exportDocument(
      [pattern],
      [patternLayout(pattern, settings, false)],
    )
    const after = images(await PDFDocument.load(output.bytes))[0]
    expect(after.dict.toString()).toContain('/Interpolate true')
    expect(after.contents).toEqual(before.contents)
  })
  it('exports dashed vector lines only when enabled, without rasterizing vector art', async () => {
    const sample = await PDFDocument.create()
    sample.addPage([540, 720]).drawText('Artwork')
    const pattern = fixture(grid, new Uint8Array(await sample.save()))
    for (const guideStyle of ['corners', 'none'] as const) {
      const layout = patternLayout(pattern, { ...settings, guideStyle }, false)
      const output = await exportDocument([pattern], [layout])
      const pdf = await PDFDocument.load(output.bytes)
      expect(pdf.getPageCount()).toBe(2)
      const contents = pdf.getPage(1).node.Contents() as PDFArray
      const stream = contents.lookup(0, PDFRawStream)
      const ops = new TextDecoder().decode(decodePDFRawStream(stream).decode())
      expect(ops.match(/\bS\b/g)?.length ?? 0).toBe(
        guideStyle === 'none' ? 0 : 14,
      )
      expect(
        pdf.context
          .enumerateIndirectObjects()
          .some(
            ([, obj]) =>
              obj instanceof PDFRawStream &&
              obj.dict.toString().includes('/Subtype /Image'),
          ),
      ).toBe(false)
    }
  })
})
