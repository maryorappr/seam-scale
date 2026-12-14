import { PDFDocument, PDFName, PDFNumber } from 'pdf-lib'
import { MM_TO_PT as P } from './layout'
import { composeGrid } from './grid'
import type { Assembly, GridCell, PlacedCell } from './grid'
export type { Assembly } from './grid'

export const DEFAULT_ASSEMBLY: Assembly = {
  mode: 'grid',
  columns: 2,
  trim: 0,
  overlap: 0,
}
export type PreparedPage = {
  bytes: Uint8Array
  width: number
  height: number
  sourcePages: number[]
  parts?: PlacedCell[]
}

export function validatePageSelection(
  selected: number[],
  count: number,
): number[] {
  const numbers = [...new Set(selected)].sort((a, b) => a - b)
  if (!numbers.length) throw new Error('Select at least one template page.')
  if (numbers.length > 200)
    throw new Error('Select no more than 200 template pages at a time.')
  if (numbers.some((n) => !Number.isInteger(n) || n < 1 || n > count))
    throw new Error('The selection contains an invalid page number.')
  return numbers
}

export function parsePageRange(value: string, count: number): number[] {
  if (!value.trim()) return []
  const selected = new Set<number>()
  for (const part of value.split(',')) {
    const match = part.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/)
    if (!match)
      throw new Error('Use page numbers or ranges, for example 8-12, 15.')
    const start = Number(match[1])
    const end = Number(match[2] ?? match[1])
    if (start < 1 || end < start || end > count)
      throw new Error(
        `Choose PDF pages from 1 to ${count}, with ranges in ascending order.`,
      )
    for (let n = start; n <= end; n++) selected.add(n)
  }
  return [...selected].sort((a, b) => a - b)
}

export function formatPageRange(pages: number[]): string {
  const result: string[] = []
  const sorted = [...new Set(pages)].sort((a, b) => a - b)
  for (let i = 0; i < sorted.length; i++) {
    const start = sorted[i]
    let end = start
    while (sorted[i + 1] === end + 1) end = sorted[++i]
    result.push(start === end ? String(start) : `${start}-${end}`)
  }
  return result.join(', ')
}

export async function preparePages(
  bytes: Uint8Array,
  selected: number[],
  assembly: Assembly,
): Promise<PreparedPage[]> {
  const source = await PDFDocument.load(bytes)
  const numbers = validatePageSelection(selected, source.getPageCount())
  const pages = numbers.map((n) => {
    const page = source.getPage(n - 1)
    if (!page.node.Contents())
      page.drawLine({ start: { x: 0, y: 0 }, end: { x: 0, y: 0 }, opacity: 0 })
    const media = page.getMediaBox()
    const crop = page.getCropBox()
    const unit =
      page.node.lookupMaybe(PDFName.of('UserUnit'), PDFNumber)?.asNumber() ?? 1
    if (
      page.getRotation().angle !== 0 ||
      media.x !== 0 ||
      media.y !== 0 ||
      crop.x !== media.x ||
      crop.y !== media.y ||
      crop.width !== media.width ||
      crop.height !== media.height ||
      unit !== 1
    )
      throw new Error(
        `PDF page ${n} is rotated, cropped, or uses custom units. Normalize that page, or leave it unselected.`,
      )
    return page
  })
  if (assembly.mode === 'separate') {
    return Promise.all(
      pages.map(async (page, i) => {
        const doc = await PDFDocument.create()
        const [copy] = await doc.copyPages(source, [numbers[i] - 1])
        doc.addPage(copy)
        return {
          bytes: await doc.save(),
          width: page.getWidth() / P,
          height: page.getHeight() / P,
          sourcePages: [numbers[i]],
        }
      }),
    )
  }
  const { columns, trim, overlap } = assembly
  if (!Number.isInteger(columns) || columns < 1 || columns > pages.length)
    throw new Error(
      'Grid columns must be between 1 and the number of selected pages.',
    )
  if (![trim, overlap].every(Number.isFinite) || trim < 0 || overlap < 0)
    throw new Error(
      'Source trim and overlap must be zero or positive measurements.',
    )
  const pageWidth = pages[0].getWidth() / P
  const pageHeight = pages[0].getHeight() / P
  if (
    pages.some(
      (p) =>
        Math.abs(p.getWidth() / P - pageWidth) > 0.01 ||
        Math.abs(p.getHeight() / P - pageHeight) > 0.01,
    )
  )
    throw new Error(
      'Grid assembly needs matching page sizes. Use separate templates for mixed-size pages.',
    )
  const cellWidth = pageWidth - trim * 2
  const cellHeight = pageHeight - trim * 2
  if (
    Math.min(cellWidth, cellHeight) <= 0 ||
    overlap >= Math.min(cellWidth, cellHeight) / 2
  )
    throw new Error('Source trim or overlap removes too much of each page.')
  const cells: GridCell[] = []
  for (const [i, page] of pages.entries()) {
    const doc = await PDFDocument.create()
    if (trim === 0) {
      // Keep an independent unmodified page for original-size exports.
      const [copy] = await doc.copyPages(source, [numbers[i] - 1])
      doc.addPage(copy)
      cells.push({
        page: numbers[i],
        bytes: await doc.save(),
        width: pageWidth,
        height: pageHeight,
      })
      continue
    }
    const canvas = doc.addPage([cellWidth * P, cellHeight * P])
    const embedded = await doc.embedPage(page, {
      left: trim * P,
      bottom: trim * P,
      right: (pageWidth - trim) * P,
      top: (pageHeight - trim) * P,
    })
    canvas.drawPage(embedded, {
      x: 0,
      y: 0,
      width: cellWidth * P,
      height: cellHeight * P,
    })
    cells.push({
      page: numbers[i],
      bytes: await doc.save(),
      width: cellWidth,
      height: cellHeight,
    })
  }
  return [await composeGrid(cells, assembly)]
}
