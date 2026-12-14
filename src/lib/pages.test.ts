import { describe, expect, it } from 'vitest'
import {
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFRawStream,
  decodePDFRawStream,
  degrees,
} from 'pdf-lib'
import {
  DEFAULT_ASSEMBLY,
  formatPageRange,
  parsePageRange,
  preparePages,
} from './pages'
import { exportPatterns } from './export'
import { makeLayout, MM_TO_PT as P } from './layout'
const SEPARATE = { ...DEFAULT_ASSEMBLY, mode: 'separate' as const }

async function fixture() {
  const doc = await PDFDocument.create()
  for (let i = 0; i < 4; i++) {
    const page = doc.addPage([210 * P, 297 * P])
    page.drawText(i < 2 ? `INSTRUCTIONS_${i + 1}` : `TEMPLATE_${i + 1}`, {
      x: 30,
      y: 300,
      size: 14,
    })
  }
  doc.getPage(0).setRotation(degrees(90))
  return doc
}

function decodedStreams(doc: PDFDocument): string {
  return doc.context
    .enumerateIndirectObjects()
    .map(([, object]) =>
      object instanceof PDFRawStream
        ? new TextDecoder().decode(decodePDFRawStream(object).decode())
        : '',
    )
    .join('\n')
}
const encoded = (text: string) =>
  [...new TextEncoder().encode(text)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()

describe('page selection', () => {
  it('parses sparse ranges, removes duplicates, and retains PDF order', () => {
    expect(parsePageRange('8-12, 15, 8, 3', 20)).toEqual([
      3, 8, 9, 10, 11, 12, 15,
    ])
    expect(formatPageRange([15, 12, 8, 9, 10, 11, 3, 8])).toBe('3, 8-12, 15')
    expect(parsePageRange('', 20)).toEqual([])
  })
  it.each(['0', '4-2', '1-99', '2,', 'text', '1.5', '-2'])(
    'rejects invalid range %s',
    (value) => {
      expect(() => parsePageRange(value, 20)).toThrow()
    },
  )
  it('copies only template pages and ignores unsupported unselected instruction geometry', async () => {
    const doc = await fixture()
    const results = await preparePages(await doc.save(), [4, 3, 3], SEPARATE)
    expect(results).toHaveLength(2)
    expect(results.map((p) => p.sourcePages)).toEqual([[3], [4]])
    for (const [i, result] of results.entries()) {
      expect(result.width).toBeCloseTo(210)
      expect(result.height).toBeCloseTo(297)
      const parsed = await PDFDocument.load(result.bytes)
      expect(parsed.getPageCount()).toBe(1)
      const contents = decodedStreams(parsed)
      expect(contents).toContain(encoded(`TEMPLATE_${i + 3}`))
      expect(contents).not.toContain(encoded('INSTRUCTIONS'))
    }
  })
  it('rejects an unsupported selected page with its original PDF number', async () => {
    const doc = await fixture()
    await expect(
      preparePages(await doc.save(), [1, 3], DEFAULT_ASSEMBLY),
    ).rejects.toThrow('PDF page 1')
    doc.getPage(2).node.set(PDFName.of('UserUnit'), PDFNumber.of(2))
    await expect(
      preparePages(await doc.save(), [3], DEFAULT_ASSEMBLY),
    ).rejects.toThrow('PDF page 3')
  })
  it('rejects empty, out-of-range, and noninteger selections', async () => {
    const bytes = await (await fixture()).save()
    for (const selection of [[], [0], [5], [2.5]])
      await expect(
        preparePages(bytes, selection, DEFAULT_ASSEMBLY),
      ).rejects.toThrow()
  })
})

describe('multiple template output', () => {
  it('exports both selected templates with one calibration page and no instructions', async () => {
    const prepared = await preparePages(
      await (await fixture()).save(),
      [3, 4],
      SEPARATE,
    )
    const patterns = prepared.map((p) => ({
      ...p,
      name: 'fixture.pdf',
      preview: '',
    }))
    const layouts = patterns.map((p) =>
      makeLayout(p.width, p.height, {
        scale: 0.5,
        separateCalibration: true,
        paper: 'Letter',
        landscape: false,
        margin: 10,
        overlap: 10,
      }),
    )
    const output = await PDFDocument.load(
      await exportPatterns(patterns, layouts),
    )
    expect(output.getPageCount()).toBe(5) // two maps, two tiles, one calibration
    const contents = decodedStreams(output)
    expect(contents).toContain(encoded('TEMPLATE_3'))
    expect(contents).toContain(encoded('TEMPLATE_4'))
    expect(contents).not.toContain(encoded('INSTRUCTIONS'))
  })
  it('joins the selected grid before scaling, including trim, overlap and a partial final row', async () => {
    const doc = await fixture()
    doc.getPage(0).setRotation(degrees(0))
    const [prepared] = await preparePages(await doc.save(), [2, 3, 4], {
      mode: 'grid',
      columns: 2,
      trim: 10,
      overlap: 5,
    })
    expect(prepared.width).toBeCloseTo(375)
    expect(prepared.height).toBeCloseTo(549)
    const layout = makeLayout(prepared.width, prepared.height, {
      scale: 1.5,
      paper: 'Letter',
      landscape: false,
      margin: 10,
      overlap: 10,
    })
    expect(layout.width).toBeCloseTo(562.5)
    expect(layout.height).toBeCloseTo(823.5)
    const assembled = await PDFDocument.load(prepared.bytes)
    expect(assembled.getPageCount()).toBe(1)
    expect(assembled.getPage(0).getWidth()).toBeCloseTo(375 * P)
  })
  it('accepts independent templates with mixed sizes but rejects joining them', async () => {
    const doc = await fixture()
    doc.getPage(3).setSize(300, 400)
    const bytes = await doc.save()
    expect(await preparePages(bytes, [3, 4], SEPARATE)).toHaveLength(2)
    await expect(
      preparePages(bytes, [3, 4], { ...DEFAULT_ASSEMBLY, mode: 'grid' }),
    ).rejects.toThrow('matching page sizes')
  })
  it.each([
    { columns: 0 },
    { columns: 3 },
    { trim: 200 },
    { overlap: 200 },
    { trim: NaN },
  ])('rejects invalid grid options %j', async (options) => {
    const bytes = await (await fixture()).save()
    await expect(
      preparePages(bytes, [3, 4], {
        ...DEFAULT_ASSEMBLY,
        mode: 'grid',
        ...options,
      }),
    ).rejects.toThrow()
  })
  it('can preserve a blank selected template', async () => {
    const doc = await PDFDocument.create()
    doc.addPage([300, 400])
    const [prepared] = await preparePages(await doc.save(), [1], SEPARATE)
    const pattern = { ...prepared, name: 'blank.pdf', preview: '' }
    const layout = makeLayout(pattern.width, pattern.height, {
      scale: 1,
      paper: 'Letter',
      landscape: false,
      margin: 10,
      overlap: 10,
    })
    expect(
      (
        await PDFDocument.load(await exportPatterns([pattern], [layout]))
      ).getPageCount(),
    ).toBe(2)
  })
})
