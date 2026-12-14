import { describe, expect, it } from 'vitest'
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFRawStream } from 'pdf-lib'
import { demoPattern } from './pattern'
import { exportPattern } from './export'
import { makeLayout, MM_TO_PT as P } from './layout'

describe('printable PDF', () => {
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
