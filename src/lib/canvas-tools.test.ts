import { expect, it } from 'vitest'
import {
  decodePDFRawStream,
  PDFArray,
  PDFDocument,
  PDFRawStream,
  rgb,
} from 'pdf-lib'
import { pointDistance, scaleToDistance } from './measurement'
import { extractPiece, outlineBounds, validOutline } from './piece-artwork'
import { emptyDocument } from './document'
import { encodeProject, decodeProject } from './project-file'
import { preparePages } from './pages'
import { MM_TO_PT as P } from './layout'

it('meets the measured distance and preserves independent axis proportions', () => {
  const a = { x: 2, y: 5 }
  const b = { x: 62, y: 85 }
  const result = scaleToDistance(a, b, { scale: 0.7, scaleY: 1.4 }, 150)
  const sx = Number(result.scale) / 100
  const sy = Number(result.heightScale) / 100
  expect(pointDistance(a, b, sx, sy)).toBeCloseTo(150, 9)
  expect(sy / sx).toBeCloseTo(2, 9)
  expect(() => scaleToDistance(a, a, { scale: 1 }, 10)).toThrow('distinct')
  expect(() => scaleToDistance(a, b, { scale: 1 }, 501)).toThrow('500%')
})

it('clips and saves a polygon spanning two source pages with independent size metadata', async () => {
  const source = await PDFDocument.create()
  for (const color of [rgb(1, 0, 0), rgb(0, 0, 1)]) {
    const page = source.addPage([120 * P, 110 * P])
    page.drawRectangle({ x: 0, y: 0, width: 120 * P, height: 110 * P, color })
  }
  const assembly = { mode: 'grid' as const, columns: 2, trim: 0, overlap: 0 }
  const [prepared] = await preparePages(await source.save(), [1, 2], assembly)
  const pattern = { ...prepared, assembly, name: 'Two pages', preview: '' }
  const outline = [
    { x: 80, y: 20 },
    { x: 160, y: 20 },
    { x: 150, y: 80 },
    { x: 90, y: 70 },
  ]
  const piece = {
    id: 'piece',
    name: 'Across pages',
    notes: '',
    patternIndex: 0,
    scalePercent: 150,
    region: outlineBounds(outline),
    outline,
  }
  expect(validOutline(outline, piece.region)).toBe(true)
  expect(
    validOutline(
      [outline[0], outline[2], outline[1], outline[3]],
      piece.region,
    ),
  ).toBe(false)
  const { document } = await decodeProject(
    await encodeProject({
      ...emptyDocument(),
      patterns: [pattern],
      assembly,
      selectedPages: [1, 2],
      pieces: [piece],
    }),
  )
  expect(document.pieces[0]).toEqual(piece)
  const extracted = await extractPiece(document.patterns[0], document.pieces[0])
  const output = await PDFDocument.load(extracted.bytes)
  expect(extracted.width).toBe(80)
  expect(extracted.height).toBe(60)
  const content = output.getPage(0).node.Contents() as PDFArray
  const decoded = new TextDecoder().decode(
    decodePDFRawStream(content.lookup(0, PDFRawStream)).decode(),
  )
  expect(decoded).toMatch(/h\s+W\s+n[\s\S]+ Do\b/)
  const objects = output.context.enumerateIndirectObjects()
  const formOps = objects.flatMap(([, object]) =>
    object instanceof PDFRawStream &&
    object.dict.toString().includes('/Subtype /Form')
      ? [new TextDecoder().decode(decodePDFRawStream(object).decode())]
      : [],
  )
  expect(formOps.some((ins) => ins.includes('1 0 0 rg'))).toBe(true)
  expect(formOps.some((ins) => ins.includes('0 0 1 rg'))).toBe(true)
})
