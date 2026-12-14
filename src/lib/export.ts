import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import { MM_TO_PT as P } from './layout'
import type { Layout } from './layout'
import type { Pattern } from './pattern'
import { materializePattern } from './pattern'
import { formatPageRange } from './pages'
import { tileGuides, guideGray } from './guides'
import { measurement } from './units'
import {
  DEFAULT_CALIBRATION_MM,
  calibrationLabel,
  mapPlacement,
} from './calibration'

const ink = rgb(0.13, 0.3, 0.27)
const guide = rgb(0.5, 0.5, 0.5)
export const CALIBRATION_MM = DEFAULT_CALIBRATION_MM
export type ExportPage = {
  kind: 'map' | 'calibration' | 'tile'
  title: string
  key?: string
}
export type ExportDocument = { bytes: Uint8Array; pages: ExportPage[] }

export async function exportPattern(
  pattern: Pattern,
  layout: Layout,
  options: {
    includeCalibration?: boolean
    label?: string
    prefix?: string
    excludedTiles?: string[]
  } = {},
): Promise<Uint8Array> {
  const excluded = new Set(options.excludedTiles ?? [])
  if (layout.originalPages) {
    const result = await PDFDocument.create()
    for (const tile of layout.tiles) {
      if (excluded.has(tile.label)) continue
      const bytes = pattern.parts?.length
        ? pattern.parts.find((p) => p.page === tile.sourcePage)?.bytes
        : pattern.bytes
      if (!bytes) throw new Error('The selected original page is missing.')
      const source = await PDFDocument.load(bytes)
      const [page] = await result.copyPages(source, [0])
      result.addPage(page)
    }
    return result.save()
  }
  pattern = await materializePattern(pattern)
  const doc = await PDFDocument.create()
  doc.setTitle('StitchScale - tiled pattern')
  doc.setCreator('StitchScale')
  const font = await doc.embedFont(StandardFonts.Helvetica)
  const {
    paperWidth: pw,
    paperHeight: ph,
    settings: { margin, scale },
  } = layout
  const size: [number, number] = [pw * P, ph * P]
  const scaleY = layout.settings.scaleY ?? scale
  const gray = guideGray(layout.settings.guideDarkness)
  const alignmentColor = rgb(gray, gray, gray)
  const scaleLabel =
    scaleY === scale
      ? `${(scale * 100).toFixed(1)}%`
      : `${(scale * 100).toFixed(1)}% W / ${(scaleY * 100).toFixed(1)}% H`
  const unit = layout.settings.unit ?? 'mm'
  const calibrationSize =
    layout.settings.calibrationSize ?? DEFAULT_CALIBRATION_MM
  const calibrationText = calibrationLabel(calibrationSize).replaceAll('×', 'x')
  const source = await PDFDocument.load(pattern.bytes)
  const original = source.getPage(0)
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
      size: Math.min(
        fontSize,
        ((pw - margin - x) * P) / font.widthOfTextAtSize(value, 1),
      ),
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
    `${measurement(layout.width, unit)} x ${measurement(layout.height, unit)} | ${scaleLabel} | ${layout.tiles.filter((t) => !excluded.has(t.label)).length} of ${layout.tiles.length} tiles`,
    margin,
    ph - margin - 18,
  )
  text(
    map,
    layout.settings.guideStyle === 'none'
      ? 'Print at 100% / Actual Size. Alignment marks are off.'
      : 'Print at 100% / Actual Size. Match the alignment marks.',
    margin,
    ph - margin - 26,
    9,
  )
  const calibrate =
    options.includeCalibration !== false &&
    layout.settings.includeCalibration !== false
  const onMap = calibrate && !layout.settings.separateCalibration
  const { scale: mapScale, squareX } = mapPlacement(
    layout.printableWidth,
    layout.printableHeight - 38,
    layout.width,
    layout.height,
    onMap ? calibrationSize : 0,
  )
  const overview = await doc.embedPage(original)
  map.drawPage(overview, {
    x: margin * P,
    y: (ph - margin - 38 - layout.height * mapScale) * P,
    width: layout.width * mapScale * P,
    height: layout.height * mapScale * P,
  })
  for (const tile of layout.tiles) {
    const x = margin + tile.x * mapScale
    const y = ph - margin - 38 - (tile.y + tile.height) * mapScale
    map.drawRectangle({
      x: x * P,
      y: y * P,
      width: tile.width * mapScale * P,
      height: tile.height * mapScale * P,
      borderColor: excluded.has(tile.label) ? rgb(0.8, 0.8, 0.8) : guide,
      borderWidth: excluded.has(tile.label) ? 0.3 : 0.6,
    })
    text(
      map,
      excluded.has(tile.label) ? `${tile.label} (skipped)` : tile.label,
      Math.min(x + 1, pw - margin - 8),
      y + 1,
      Math.max(3, Math.min(10, tile.height * mapScale)),
    )
  }
  if (calibrate) {
    const calibration = onMap ? map : doc.addPage(size)
    if (onMap) {
      text(
        map,
        `Calibration - ${calibrationText}`,
        margin + squareX,
        margin + calibrationSize + 4,
        8,
      )
    } else {
      text(calibration, 'Print this page first', margin, ph - margin - 10, 18)
      text(
        calibration,
        `Measure the square in both directions: ${calibrationText}.`,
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
      text(
        calibration,
        calibrationText,
        margin,
        ph - margin - 45 - calibrationSize - 9,
      )
    }
    calibration.drawRectangle({
      x: (margin + squareX) * P,
      y: (onMap ? margin : ph - margin - 45 - calibrationSize) * P,
      width: calibrationSize * P,
      height: calibrationSize * P,
      borderColor: ink,
      borderWidth: 0.5,
    })
  }
  for (const tile of layout.tiles) {
    if (excluded.has(tile.label)) continue
    const sx = tile.x / scale
    const sy = tile.y / scaleY
    const sw = tile.width / scale
    const sh = tile.height / scaleY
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
    for (const line of tileGuides(tile, layout))
      page.drawLine({
        start: { x: (margin + line.x1) * P, y: (ph - margin - line.y1) * P },
        end: { x: (margin + line.x2) * P, y: (ph - margin - line.y2) * P },
        color: alignmentColor,
        thickness: 0.25,
        dashArray: line.dashed ? [1.5, 2.5] : undefined,
      })
    if (layout.settings.showLabels !== false)
      text(
        page,
        `${tile.sourcePage ? 'P' + tile.sourcePage + '-' : (options.prefix ?? '')}${tile.label} | ${scaleLabel} | Actual Size`,
        margin,
        margin / 2 - 1,
        5.5,
      )
  }
  return doc.save()
}

export async function exportDocument(
  patterns: Pattern[],
  layouts: Layout[],
  excludedKeys: readonly string[] = [],
): Promise<ExportDocument> {
  if (!patterns.length || patterns.length !== layouts.length)
    throw new Error('Choose template pages before exporting.')
  if (layouts.reduce((total, layout) => total + layout.tiles.length, 0) > 200)
    throw new Error('The selection exceeds 200 printed tiles.')
  const combined = await PDFDocument.create()
  const information: ExportPage[] = []
  const excluded = new Set(excludedKeys)
  combined.setTitle('StitchScale - selected templates')
  combined.setCreator('StitchScale')
  for (let i = 0; i < patterns.length; i++) {
    const printedTiles = layouts[i].tiles.filter(
      (t) => !excluded.has(`${i}:${t.label}`),
    )
    if (!printedTiles.length) continue
    const numbers = patterns[i].sourcePages
    const range = numbers ? formatPageRange(numbers) : ''
    const label = numbers
      ? `PDF ${numbers.length === 1 ? 'page' : 'pages'} ${range}`
      : undefined
    const document = await PDFDocument.load(
      await exportPattern(patterns[i], layouts[i], {
        includeCalibration:
          information.length === 0 &&
          layouts[i].settings.includeCalibration !== false,
        label,
        prefix: numbers ? `P${numbers[0]}-` : '',
        excludedTiles: layouts[i].tiles
          .filter((t) => excluded.has(`${i}:${t.label}`))
          .map((t) => t.label),
      }),
    )
    const pages = await combined.copyPages(document, document.getPageIndices())
    pages.forEach((page) => combined.addPage(page))
    const first = information.length === 0
    const calibration =
      first && layouts[i].settings.includeCalibration !== false
    const separate = layouts[i].settings.separateCalibration
    const square = calibrationLabel(
      layouts[i].settings.calibrationSize ?? DEFAULT_CALIBRATION_MM,
    )
    if (!layouts[i].originalPages)
      information.push({
        kind: 'map',
        title: `${label ?? 'Pattern'} / assembly map${calibration && !separate ? ' + ' + square + ' calibration' : ''}`,
      })
    if (calibration && separate)
      information.push({
        kind: 'calibration',
        title: `${square} calibration square`,
      })
    information.push(
      ...printedTiles.map((t) => ({
        kind: 'tile' as const,
        title: `${t.sourcePage ? 'PDF page ' + t.sourcePage : (label ?? 'Pattern')} / ${t.label}`,
        key: `${i}:${t.label}`,
      })),
    )
  }
  if (!information.length)
    throw new Error(
      'Keep at least one pattern sheet. All sheets are currently excluded or blank.',
    )
  return { bytes: await combined.save(), pages: information }
}

export async function exportPatterns(
  patterns: Pattern[],
  layouts: Layout[],
  excludedKeys: readonly string[] = [],
): Promise<Uint8Array> {
  return (await exportDocument(patterns, layouts, excludedKeys)).bytes
}
