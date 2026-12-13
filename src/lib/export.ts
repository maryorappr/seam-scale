import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import { MM_TO_PT as P } from './layout'
import type { Layout } from './layout'
import type { Pattern } from './pattern'
import { formatPageRange } from './pages'

const ink = rgb(0.13, 0.3, 0.27)
const guide = rgb(0.5, 0.5, 0.5)
export const CALIBRATION_MM = 50

export async function exportPattern(
  pattern: Pattern,
  layout: Layout,
  options: {
    includeCalibration?: boolean
    label?: string
    prefix?: string
  } = {},
): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  doc.setTitle('StitchScale - tiled pattern')
  doc.setCreator('StitchScale')
  const font = await doc.embedFont(StandardFonts.Helvetica)
  const {
    paperWidth: pw,
    paperHeight: ph,
    settings: { margin, overlap, scale },
  } = layout
  const size: [number, number] = [pw * P, ph * P]
  const map = doc.addPage(size)
  const text = (
    page: typeof map,
    value: string,
    x: number,
    y: number,
    fontSize = 10,
  ) =>
    page.drawText(value, {
      x: x * P,
      y: y * P,
      font,
      size: fontSize,
      color: ink,
    })
  text(
    map,
    options.label
      ? `${options.label} / Assembly map`
      : 'StitchScale / Assembly map',
    margin,
    ph - margin - 8,
    18,
  )
  text(
    map,
    `${layout.width.toFixed(1)} x ${layout.height.toFixed(1)} mm | ${(scale * 100).toFixed(1)}% | ${layout.tiles.length} tiles`,
    margin,
    ph - margin - 18,
  )
  text(
    map,
    'Print at 100% / Actual Size. Match dashed overlap guides.',
    margin,
    ph - margin - 26,
    9,
  )
  const mapScale = Math.min(
    (pw - margin * 2) / layout.width,
    (ph - margin * 2 - 55) / layout.height,
  )
  for (const tile of layout.tiles) {
    const x = margin + tile.x * mapScale
    const y = ph - margin - 38 - (tile.y + tile.height) * mapScale
    map.drawRectangle({
      x: x * P,
      y: y * P,
      width: tile.width * mapScale * P,
      height: tile.height * mapScale * P,
      borderColor: guide,
      borderWidth: 0.6,
    })
    text(
      map,
      tile.label,
      x + 1,
      y + 1,
      Math.max(3, Math.min(10, tile.height * mapScale)),
    )
  }
  if (options.includeCalibration !== false) {
    const calibration = doc.addPage(size)
    text(calibration, 'Print this page first', margin, ph - margin - 10, 18)
    text(
      calibration,
      'Measure the square in both directions: 50 mm x 50 mm.',
      margin,
      ph - margin - 23,
      10,
    )
    text(
      calibration,
      'Use 100% / Actual Size. Disable Fit and Shrink.',
      margin,
      ph - margin - 31,
      10,
    )
    calibration.drawRectangle({
      x: margin * P,
      y: (ph - margin - 100) * P,
      width: CALIBRATION_MM * P,
      height: CALIBRATION_MM * P,
      borderColor: ink,
      borderWidth: 0.5,
    })
    text(calibration, '50 mm', margin, ph - margin - 109)
  }
  const source = await PDFDocument.load(pattern.bytes)
  const original = source.getPage(0)
  for (const tile of layout.tiles) {
    const sx = tile.x / scale
    const sy = tile.y / scale
    const sw = tile.width / scale
    const sh = tile.height / scale
    const embedded = await doc.embedPage(original, {
      left: sx * P,
      bottom: (pattern.height - sy - sh) * P,
      right: (sx + sw) * P,
      top: (pattern.height - sy) * P,
    })
    const page = doc.addPage(size)
    page.drawPage(embedded, {
      x: margin * P,
      y: (ph - margin - tile.height) * P,
      width: tile.width * P,
      height: tile.height * P,
    })
    page.drawRectangle({
      x: margin * P,
      y: (ph - margin - layout.printableHeight) * P,
      width: layout.printableWidth * P,
      height: layout.printableHeight * P,
      borderColor: guide,
      borderWidth: 0.3,
    })
    // Paired overlap boundaries land on the same pattern coordinates on adjacent pages.
    const vertical = []
    const horizontal = []
    if (overlap > 0) {
      if (tile.col > 0) vertical.push(overlap)
      if (tile.col < layout.cols - 1)
        vertical.push(layout.printableWidth - overlap)
      if (tile.row > 0) horizontal.push(overlap)
      if (tile.row < layout.rows - 1)
        horizontal.push(layout.printableHeight - overlap)
    }
    for (const x of vertical)
      page.drawLine({
        start: { x: (margin + x) * P, y: margin * P },
        end: { x: (margin + x) * P, y: (ph - margin) * P },
        color: guide,
        thickness: 0.4,
        dashArray: [3, 3],
      })
    for (const y of horizontal)
      page.drawLine({
        start: { x: margin * P, y: (ph - margin - y) * P },
        end: { x: (pw - margin) * P, y: (ph - margin - y) * P },
        color: guide,
        thickness: 0.4,
        dashArray: [3, 3],
      })
    text(
      page,
      `${options.prefix ?? ''}${tile.label} | ${(scale * 100).toFixed(1)}% | Actual Size`,
      margin,
      margin / 2 - 1,
      7,
    )
  }
  return doc.save()
}

export async function exportPatterns(
  patterns: Pattern[],
  layouts: Layout[],
): Promise<Uint8Array> {
  if (!patterns.length || patterns.length !== layouts.length)
    throw new Error('Choose template pages before exporting.')
  if (layouts.reduce((total, layout) => total + layout.tiles.length, 0) > 200)
    throw new Error('The selection exceeds 200 printed tiles.')
  const combined = await PDFDocument.create()
  combined.setTitle('StitchScale - selected templates')
  combined.setCreator('StitchScale')
  for (let i = 0; i < patterns.length; i++) {
    const numbers = patterns[i].sourcePages
    const range = numbers ? formatPageRange(numbers) : ''
    const label = numbers
      ? `PDF ${numbers.length === 1 ? 'page' : 'pages'} ${range}`
      : undefined
    const document = await PDFDocument.load(
      await exportPattern(patterns[i], layouts[i], {
        includeCalibration: i === 0,
        label,
        prefix: numbers ? `P${numbers[0]}-` : '',
      }),
    )
    const pages = await combined.copyPages(document, document.getPageIndices())
    pages.forEach((page) => combined.addPage(page))
  }
  return combined.save()
}
