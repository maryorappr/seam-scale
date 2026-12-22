import type { DocumentSettings, PatternPiece } from './document'
import { outlineBounds } from './piece-artwork'
import { piecePlacement, piecePoint, pieceTransform } from './piece-composition'

type PatternScale = Pick<DocumentSettings, 'scale' | 'heightScale' | 'linked'>

export function pieceCutGeometry(piece: PatternPiece, settings: PatternScale) {
  if (!piece.outline) return null
  const scaleX = Number(settings.scale) / 100
  const scaleY =
    Number(settings.linked ? settings.scale : settings.heightScale) / 100
  const placement = piecePlacement(piece)
  const supported = (factor: number) => factor >= 0.05 && factor <= 5
  if (![scaleX, scaleY, placement.factor].every(supported)) return null

  // Apply transforms in canvas order, then crop to the contour itself.
  const matrix = pieceTransform({ ...placement, position: { x: 0, y: 0 } })
  const points = piece.outline.map((point) => {
    const rotated = piecePoint(point, matrix)
    return { x: rotated.x * scaleX, y: rotated.y * scaleY }
  })
  const { x, y, width, height } = outlineBounds(points)
  return {
    width,
    height,
    points: points.map((point) => ({ x: point.x - x, y: point.y - y })),
  }
}
