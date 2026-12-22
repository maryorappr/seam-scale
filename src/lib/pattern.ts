import { PDFDocument, rgb } from 'pdf-lib'
import { MM_TO_PT } from './layout'
import type { PlacedCell } from './grid'
import type { Assembly } from './grid'
import { composeGrid } from './grid'
import { composeResizedPieces, type PiecePlacement } from './piece-composition'
import type { Scan } from './scan'

export type Pattern = {
  name: string
  width: number
  height: number
  bytes: Uint8Array
  preview: string
  sourcePages?: number[]
  rasterized?: boolean
  scan?: Scan
  scanPreview?: string
  parts?: PlacedCell[]
  assembly?: Assembly
  beforeJoin?: Assembly
  autoJoin?: boolean
  pieceEdits?: PiecePlacement[]
}

const composed = new WeakMap<Pattern, Promise<Pattern>>()
// Page edits update cheap placement data. Rebuild PDF content only when needed.
export function materializePattern(pattern: Pattern): Promise<Pattern> {
  const { parts, assembly, pieceEdits } = pattern
  if ((!parts || !assembly) && !pieceEdits) return Promise.resolve(pattern)
  let result = composed.get(pattern)
  if (!result) {
    result = (async () => {
      const source =
        parts && assembly ? await composeGrid(parts, assembly) : pattern
      if (!pieceEdits) return { ...pattern, ...source }
      return {
        ...pattern,
        bytes: await composeResizedPieces(source.bytes, pattern),
      }
    })()
    composed.set(pattern, result)
    result.catch(() => composed.delete(pattern))
  }
  return result
}

export async function demoPattern(): Promise<Pattern> {
  const width = 280
  const height = 360
  const points = [
    [35, 35],
    [215, 35],
    [245, 135],
    [235, 300],
    [175, 330],
    [65, 320],
    [30, 270],
    [35, 35],
  ]
  const doc = await PDFDocument.create()
  const page = doc.addPage([width * MM_TO_PT, height * MM_TO_PT])
  const color = rgb(0.13, 0.36, 0.33)
  points.slice(1).forEach((p, i) =>
    page.drawLine({
      start: {
        x: points[i][0] * MM_TO_PT,
        y: (height - points[i][1]) * MM_TO_PT,
      },
      end: { x: p[0] * MM_TO_PT, y: (height - p[1]) * MM_TO_PT },
      thickness: 0.6 * MM_TO_PT,
      color,
    }),
  )
  page.drawLine({
    start: { x: 135 * MM_TO_PT, y: 95 * MM_TO_PT },
    end: { x: 135 * MM_TO_PT, y: 270 * MM_TO_PT },
    thickness: 0.3 * MM_TO_PT,
    color,
  })
  page.drawText('DEMO / CRAFT TEMPLATE', {
    x: 65 * MM_TO_PT,
    y: 200 * MM_TO_PT,
    size: 15,
    color,
  })
  page.drawText('Not a tested sewing pattern', {
    x: 65 * MM_TO_PT,
    y: 188 * MM_TO_PT,
    size: 10,
    color,
  })
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="280" height="360" viewBox="0 0 280 360"><rect width="280" height="360" fill="white"/><polyline points="${points.map((p) => p.join(',')).join(' ')}" fill="none" stroke="#215c54" stroke-width="0.6"/><path d="M135 90V265" stroke="#215c54" stroke-width="0.3"/><g fill="#215c54" font-family="sans-serif"><text x="65" y="160" font-size="5.3">DEMO / CRAFT TEMPLATE</text><text x="65" y="172" font-size="3.53">Not a tested sewing pattern</text></g></svg>`
  return {
    name: 'Craft template · demo',
    width,
    height,
    bytes: await doc.save(),
    preview: `data:image/svg+xml,${encodeURIComponent(svg)}`,
  }
}
