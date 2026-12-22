import { describe, expect, it } from 'vitest'
import {
  decodePDFRawStream,
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFRawStream,
  type PDFPage,
} from 'pdf-lib'
import { demoPattern } from './pattern'
import { exportDocument, exportPattern, exportSingleSheet } from './export'
import { makeLayout, MM_TO_PT as P } from './layout'

describe('printable PDF', () => {
  it('saves exactly the selected retained sheet with the same physical page and content as the full PDF', async () => {
    const pattern = await demoPattern()
    const layout = makeLayout(pattern.width, pattern.height, {
      scale: 1.5,
      paper: 'A4',
      landscape: false,
      margin: 10,
      overlap: 10,
    })
    const document = await exportDocument([pattern], [layout], ['0:A1'])
    expect(document.pages.some((page) => page.key === '0:A1')).toBe(false)
    const index = document.pages.findIndex((page) => page.kind === 'tile')
    expect(index).toBeGreaterThan(0)
    const full = await PDFDocument.load(document.bytes)
    const single = await PDFDocument.load(
      await exportSingleSheet(document, index),
    )
    expect(single.getPageCount()).toBe(1)
    expect(single.getPage(0).getSize()).toEqual(full.getPage(index).getSize())
    const content = (page: PDFPage) =>
      (page.node.Contents() as PDFArray)
        .asArray()
        .map((_ref, i) =>
          new TextDecoder().decode(
            decodePDFRawStream(
              (page.node.Contents() as PDFArray).lookup(i, PDFRawStream),
            ).decode(),
          ),
        )
    expect(content(single.getPage(0))).toEqual(content(full.getPage(index)))
    expect(single.getTitle()).toBe(document.pages[index].title)
    for (const invalid of [-1, 0, document.pages.length])
      await expect(exportSingleSheet(document, invalid)).rejects.toThrow(
        'Select a pattern sheet',
      )
  })

  it.each([false, true])(
    'retains physical size, content, and clipped artwork bounds (landscape=%s)',
    async (landscape) => {
      const pattern = await demoPattern()
      const layout = makeLayout(pattern.width, pattern.height, {
        scale: 1.5,
        paper: 'Letter',
        landscape,
        margin: 10,
        overlap: 10,
      })
      const bytes = await exportPattern(pattern, layout)
      const doc = await PDFDocument.load(bytes)
      expect(doc.getPageCount()).toBe(layout.tiles.length + 1)
      for (const page of doc.getPages()) {
        expect(page.getWidth()).toBeCloseTo(layout.paperWidth * P, 8)
        expect(page.getHeight()).toBeCloseTo(layout.paperHeight * P, 8)
        expect(page.node.Contents()).toBeDefined()
      }
      // Inspect actual embedded Form XObject BBoxes, including the partial last tile.
      for (const [i, tile] of layout.tiles.entries()) {
        const page = doc.getPage(i + 1)
        const resources = page.node.Resources()!
        const objects = resources.lookup(PDFName.of('XObject'), PDFDict)
        expect(objects.keys()).toHaveLength(1)
        const stream = objects.lookup(objects.keys()[0])
        if (!(stream instanceof PDFRawStream))
          throw new Error('Expected embedded PDF artwork stream')
        const bbox = stream.dict
          .lookup(PDFName.of('BBox'), PDFArray)
          .asArray()
          .map((x) => Number(x.toString()))
        expect(bbox[0]).toBeCloseTo((tile.x / 1.5) * P, 6)
        expect(bbox[2] - bbox[0]).toBeCloseTo((tile.width / 1.5) * P, 6)
        expect(bbox[3] - bbox[1]).toBeCloseTo((tile.height / 1.5) * P, 6)
        expect(bbox[1]).toBeGreaterThanOrEqual(-1e-8)
        expect(bbox[3]).toBeLessThanOrEqual(pattern.height * P + 1e-8)
      }
    },
  )
})
