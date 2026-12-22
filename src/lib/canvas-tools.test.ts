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
import { gridGeometry, seamCuts } from './grid'
import { materializePattern } from './pattern'
import { nearestVectorPoint, pathSegments, type Segment } from './vector-lines'
import { pieceFragments } from './pieces'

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

it('snaps to transformed vector paths within the screen tolerance', () => {
  const lines: Segment[] = []
  pathSegments(
    new Float32Array([0, 0, 0, 1, 10, 0, 2, 10, 10, 20, 10, 20, 0]),
    (x, y) => ({ x: x + 3, y: y + 7 }),
    lines,
    100,
  )
  expect(nearestVectorPoint({ x: 8, y: 9 }, lines, 2, 3)).toEqual({
    x: 8,
    y: 7,
  })
  expect(nearestVectorPoint({ x: 18, y: 15 }, lines, 5, 5)?.y).toBeCloseTo(
    14.5,
    0,
  )
  expect(nearestVectorPoint({ x: 8, y: 10 }, lines, 2, 3)).toBeUndefined()
})

it('splits overlap across the seam, preserves it through reopen, and tiles the joined artwork', async () => {
  const doc = await PDFDocument.create()
  for (let i = 0; i < 2; i++) {
    doc.addPage([120 * P, 110 * P]).drawText('Pattern')
  }
  const assembly = {
    mode: 'grid' as const,
    columns: 2,
    trim: 0,
    overlap: 20,
    seams: [{ first: 1, second: 2, axis: 'x' as const }],
  }
  const [prepared] = await preparePages(await doc.save(), [1, 2], assembly)
  const { document } = await decodeProject(
    await encodeProject({
      ...emptyDocument(),
      scale: '50',
      selectedPages: [1, 2],
      assembly,
      patterns: [
        {
          ...prepared,
          assembly,
          autoJoin: true,
          beforeJoin: { mode: 'grid', columns: 2, trim: 0, overlap: 0 },
          name: 'Joined',
          preview: '',
        },
      ],
    }),
  )
  const pattern = document.patterns[0]
  expect(pattern.width).toBeCloseTo(220)
  expect(pattern.beforeJoin?.overlap).toBe(0)
  expect(pattern.autoJoin).toBe(true)
  expect(pattern.assembly?.seams).toEqual(assembly.seams)
  const { parts } = gridGeometry(pattern.parts!, assembly)
  const cuts = seamCuts(parts, assembly.seams)
  expect(cuts.get(1)?.[0].x).toBeCloseTo(110)
  expect(cuts.get(2)?.[0].x).toBeCloseTo(100)
  expect(cuts.get(1)?.[0].width).toBeCloseTo(10)
  expect(cuts.get(2)?.[0].width).toBeCloseTo(10)
  const output = await PDFDocument.load(
    (await materializePattern(pattern)).bytes,
  )
  expect(output.getPage(0).getWidth() / P).toBeCloseTo(220)
  const content = output.getPage(0).node.Contents() as PDFArray
  const operators = new TextDecoder().decode(
    decodePDFRawStream(content.lookup(0, PDFRawStream)).decode(),
  )
  expect(operators.match(/W\*\s+n/g)).toHaveLength(2)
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

it('clips a single outline across four source pages with literal fragment offsets', async () => {
  const pdf = await PDFDocument.create()
  for (let i = 0; i < 4; i++)
    pdf.addPage([100 * P, 100 * P]).drawText(String(i))
  const [prepared] = await preparePages(await pdf.save(), [1, 2, 3, 4], {
    mode: 'grid',
    columns: 2,
    trim: 0,
    overlap: 0,
  })
  const pattern = { ...prepared, name: 'Four pages', preview: '' }
  const piece = {
    id: 'four',
    name: 'Four',
    patternIndex: 0,
    notes: '',
    region: { x: 80, y: 80, width: 40, height: 40 },
  }
  expect(pieceFragments(piece, pattern)).toEqual([
    {
      sourcePage: 1,
      sourceRegion: {
        x: 80,
        y: 80,
        width: expect.closeTo(20, 9),
        height: expect.closeTo(20, 9),
      },
      piecePosition: { x: 0, y: 0 },
    },
    {
      sourcePage: 2,
      sourceRegion: {
        x: 0,
        y: 80,
        width: expect.closeTo(20, 9),
        height: expect.closeTo(20, 9),
      },
      piecePosition: { x: expect.closeTo(20, 9), y: 0 },
    },
    {
      sourcePage: 3,
      sourceRegion: {
        x: 80,
        y: 0,
        width: expect.closeTo(20, 9),
        height: expect.closeTo(20, 9),
      },
      piecePosition: { x: 0, y: expect.closeTo(20, 9) },
    },
    {
      sourcePage: 4,
      sourceRegion: {
        x: 0,
        y: 0,
        width: expect.closeTo(20, 9),
        height: expect.closeTo(20, 9),
      },
      piecePosition: { x: expect.closeTo(20, 9), y: expect.closeTo(20, 9) },
    },
  ])
})

it('accepts concave outlines but rejects zero-area, duplicate, nonfinite and crossing outlines', () => {
  const region = { x: 0, y: 0, width: 10, height: 10 }
  const concave = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 5, y: 5 },
    { x: 10, y: 10 },
    { x: 0, y: 10 },
  ]
  expect(validOutline(concave, region)).toBe(true)
  for (const points of [
    [],
    concave.slice(0, 2),
    [
      { x: 0, y: 0 },
      { x: 5, y: 5 },
      { x: 10, y: 10 },
    ],
    [concave[0], concave[0], ...concave.slice(1)],
    [{ x: NaN, y: 0 }, ...concave.slice(1)],
    [
      { x: 0, y: 0 },
      { x: 10, y: 10 },
      { x: 10, y: 0 },
      { x: 0, y: 10 },
    ],
  ])
    expect(validOutline(points, region)).toBe(false)
})

it.each(['x', 'y'] as const)(
  'splits a %s overlap once after negative-origin registration',
  (axis) => {
    const cells = [1, 2].map((page) => ({
      page,
      width: 100,
      height: 100,
      bytes: new Uint8Array(),
    }))
    const options = {
      mode: 'grid' as const,
      columns: axis === 'x' ? 2 : 1,
      trim: 0,
      overlap: 20,
      offsets: { 1: { x: -10, y: -10 }, 2: { x: -10, y: -10 } },
    }
    const { parts } = gridGeometry(cells, options)
    const cuts = seamCuts(parts, [{ first: 1, second: 2, axis }])
    expect(parts[0].x).toBe(0)
    expect(parts[0].y).toBe(0)
    const first = cuts.get(1)![0],
      second = cuts.get(2)![0]
    expect(first[axis]).toBe(90)
    expect(second[axis]).toBe(80)
    const span = axis === 'x' ? 'width' : 'height'
    expect(first[span]).toBe(10)
    expect(second[span]).toBe(10)
  },
)
