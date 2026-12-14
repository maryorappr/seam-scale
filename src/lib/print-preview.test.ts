import { describe, expect, it } from 'vitest'
import { PDFDict, PDFDocument, PDFName } from 'pdf-lib'
import { demoPattern } from './pattern'
import { exportDocument } from './export'
import { makeLayout } from './layout'
import { isBlankArtwork } from './blank'

describe('assembly map and selectable PDF sheets', () => {
  it('embeds actual pattern artwork into the assembly map', async () => {
    const pattern = await demoPattern()
    const layout = makeLayout(pattern.width, pattern.height, {
      scale: 1,
      paper: 'Letter',
      landscape: false,
      margin: 10,
      overlap: 10,
    })
    const result = await exportDocument([pattern], [layout])
    const doc = await PDFDocument.load(result.bytes)
    const objects = doc
      .getPage(0)
      .node.Resources()!
      .lookup(PDFName.of('XObject'), PDFDict)
    expect(objects.keys()).toHaveLength(1)
    expect(result.pages[0].kind).toBe('map')
    expect(result.pages[0].title).toContain('calibration')
    expect(result.pages[1].kind).toBe('tile')
  })
  it('removes requested tiles while keeping stable tile IDs and correct preview metadata', async () => {
    const pattern = await demoPattern()
    const layout = makeLayout(pattern.width, pattern.height, {
      scale: 1,
      paper: 'Letter',
      landscape: false,
      margin: 10,
      overlap: 10,
    })
    const result = await exportDocument([pattern], [layout], ['0:A2', '0:B1'])
    expect(
      result.pages.filter((p) => p.kind === 'tile').map((p) => p.key),
    ).toEqual(['0:A1', '0:B2'])
    expect((await PDFDocument.load(result.bytes)).getPageCount()).toBe(
      result.pages.length,
    )
  })
  it('moves calibration to the first retained pattern and omits completely excluded patterns', async () => {
    const pattern = await demoPattern()
    const layout = makeLayout(pattern.width, pattern.height, {
      scale: 0.1,
      paper: 'Letter',
      landscape: false,
      margin: 10,
      overlap: 10,
    })
    const result = await exportDocument(
      [pattern, pattern],
      [layout, layout],
      ['0:A1'],
    )
    expect(result.pages).toHaveLength(2)
    expect(
      result.pages.filter((p) => p.title.includes('calibration')),
    ).toHaveLength(1)
    expect(result.pages.at(-1)?.key).toBe('1:A1')
    await expect(exportDocument([pattern], [layout], ['0:A1'])).rejects.toThrow(
      'at least one',
    )
  })
})

describe('conservative blank-artwork detection', () => {
  it('recognizes white and transparent pixels', () => {
    expect(
      isBlankArtwork(new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 0])),
    ).toBe(true)
  })
  it('keeps faint lines, colored marks, and a single visible pixel', () => {
    for (const pixel of [
      [251, 251, 251, 255],
      [255, 0, 0, 255],
      [0, 0, 0, 255],
    ])
      expect(
        isBlankArtwork(new Uint8ClampedArray([255, 255, 255, 255, ...pixel])),
      ).toBe(false)
  })
})
