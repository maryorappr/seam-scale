import {
  PDFDocument,
  pushGraphicsState,
  popGraphicsState,
  moveTo,
  lineTo,
  closePath,
  clip,
  endPath,
} from 'pdf-lib'
import type { PatternPiece } from './document'
import { MM_TO_PT as P } from './layout'
import type { CanvasPoint } from './measurement'
import { materializePattern, type Pattern } from './pattern'

export const MAX_OUTLINE_POINTS = 256

export function outlineBounds(points: CanvasPoint[]) {
  let x = Infinity,
    y = Infinity,
    right = -Infinity,
    bottom = -Infinity
  for (const p of points) {
    x = Math.min(x, p.x)
    y = Math.min(y, p.y)
    right = Math.max(right, p.x)
    bottom = Math.max(bottom, p.y)
  }
  return { x, y, width: right - x, height: bottom - y }
}

function cross(a: CanvasPoint, b: CanvasPoint, p: CanvasPoint) {
  return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)
}

function intersects(
  a: CanvasPoint,
  b: CanvasPoint,
  c: CanvasPoint,
  d: CanvasPoint,
) {
  for (const k of ['x', 'y'] as const) {
    if (
      Math.max(a[k], b[k]) < Math.min(c[k], d[k]) ||
      Math.max(c[k], d[k]) < Math.min(a[k], b[k])
    )
      return false
  }
  return (
    cross(a, b, c) * cross(a, b, d) <= 0 && cross(c, d, a) * cross(c, d, b) <= 0
  )
}

export function validOutline(
  points: CanvasPoint[],
  region: PatternPiece['region'],
) {
  if (
    !Array.isArray(points) ||
    points.length < 3 ||
    points.length > MAX_OUTLINE_POINTS ||
    points.some((p) => !p || !Number.isFinite(p.x) || !Number.isFinite(p.y))
  )
    return false
  const bounds = outlineBounds(points)
  if (
    bounds.width <= 0 ||
    bounds.height <= 0 ||
    (['x', 'y', 'width', 'height'] as const).some(
      (k) => Math.abs(bounds[k] - region[k]) > 0.001,
    )
  )
    return false
  let area = 0
  for (let i = 0; i < points.length; i++) {
    const a = points[i],
      b = points[(i + 1) % points.length]
    if (a.x === b.x && a.y === b.y) return false
    area += cross(points[0], a, b)
    for (let j = i + 2; j < points.length; j++) {
      if (i === 0 && j === points.length - 1) continue
      if (intersects(a, b, points[j], points[(j + 1) % points.length]))
        return false
    }
  }
  return Math.abs(area) > 0.002
}

export async function extractPiece(
  pattern: Pattern,
  piece: Pick<PatternPiece, 'name' | 'outline' | 'region'>,
): Promise<Pattern> {
  const { x, y, width, height } = piece.region
  const source = await PDFDocument.load(
    (await materializePattern(pattern)).bytes,
  )
  const doc = await PDFDocument.create()
  const page = doc.addPage([width * P, height * P])
  const artwork = await doc.embedPage(source.getPage(0), {
    left: x * P,
    right: (x + width) * P,
    top: (pattern.height - y) * P,
    bottom: (pattern.height - y - height) * P,
  })
  if (piece.outline) {
    page.pushOperators(pushGraphicsState())
    piece.outline.forEach((point, i) => {
      const operator = i === 0 ? moveTo : lineTo
      page.pushOperators(
        operator((point.x - x) * P, (y + height - point.y) * P),
      )
    })
    page.pushOperators(closePath(), clip(), endPath())
  }
  page.drawPage(artwork, { width: width * P, height: height * P })
  if (piece.outline) page.pushOperators(popGraphicsState())
  return {
    name: piece.name,
    width,
    height,
    bytes: await doc.save(),
    preview: '',
  }
}
