import {
  BlendMode,
  PDFDocument,
  clip,
  clipEvenOdd,
  closePath,
  degrees,
  endPath,
  lineTo,
  moveTo,
  popGraphicsState,
  pushGraphicsState,
  rectangle,
} from 'pdf-lib'
import type { PatternPiece } from './document'
import { MM_TO_PT as P } from './layout'
import type { CanvasPoint } from './measurement'
import type { Pattern } from './pattern'

export type PiecePlacement = {
  removed?: boolean
  id: string
  region: PatternPiece['region']
  position: CanvasPoint
  outline: CanvasPoint[]
  factor: number
  rotation: number
}

export function piecePlacement(piece: PatternPiece): PiecePlacement {
  const { x, y, width, height } = piece.region
  return {
    id: piece.id,
    removed: piece.removed,
    region: piece.region,
    position: piece.position ?? { x, y },
    outline: piece.outline ?? [
      { x, y },
      { x: x + width, y },
      { x: x + width, y: y + height },
      { x, y: y + height },
    ],
    factor: (piece.scalePercent ?? 100) / 100,
    rotation: piece.rotation ?? 0,
  }
}

export function pieceChangesArtwork(piece?: PatternPiece) {
  return (
    !!piece?.removed ||
    (!!piece?.resizeInPattern &&
      ((piece.scalePercent ?? 100) !== 100 ||
        !!piece.rotation ||
        (!!piece.position &&
          (piece.position.x !== piece.region.x ||
            piece.position.y !== piece.region.y))))
  )
}

export function pieceTransform({
  rotation,
  region,
  position,
  factor,
}: PiecePlacement) {
  const radians = (rotation * Math.PI) / 180
  const scaled = (value: number) =>
    Math.abs(value) < 1e-12 ? 0 : value * factor
  const a = scaled(Math.cos(radians))
  const b = scaled(Math.sin(radians))
  const width = Math.abs(a) * region.width + Math.abs(b) * region.height
  const height = Math.abs(b) * region.width + Math.abs(a) * region.height
  const cx = region.x + region.width / 2
  const cy = region.y + region.height / 2
  return {
    a,
    b,
    c: -b,
    d: a,
    width,
    height,
    x: position.x + width / 2 - a * cx + b * cy,
    y: position.y + height / 2 - b * cx - a * cy,
  }
}

export function piecePoint(
  { x, y }: CanvasPoint,
  matrix: ReturnType<typeof pieceTransform>,
): CanvasPoint {
  return {
    x: matrix.a * x + matrix.c * y + matrix.x,
    y: matrix.b * x + matrix.d * y + matrix.y,
  }
}

export function rotatePiecePlacement(edit: PiecePlacement, degrees: number) {
  const rotation =
    (Math.round((((degrees % 360) + 360) % 360) * 10) % 3600) / 10
  if (rotation === edit.rotation) return edit
  const before = pieceTransform(edit)
  const after = pieceTransform({ ...edit, rotation })
  return {
    ...edit,
    rotation,
    position: {
      x: Math.max(0, edit.position.x + (before.width - after.width) / 2),
      y: Math.max(0, edit.position.y + (before.height - after.height) / 2),
    },
  }
}

export function withResizedPieces(pattern: Pattern, pieces: PatternPiece[]) {
  const pieceEdits = pieces.filter(pieceChangesArtwork).map(piecePlacement)
  let { width, height } = pattern
  for (const edit of pieceEdits) {
    if (edit.removed) continue
    const bounds = pieceTransform(edit)
    width = Math.max(width, edit.position.x + bounds.width)
    height = Math.max(height, edit.position.y + bounds.height)
  }
  return pieceEdits.length ? { ...pattern, width, height, pieceEdits } : pattern
}

export async function composeResizedPieces(
  bytes: Uint8Array,
  pattern: Pattern,
) {
  const source = await PDFDocument.load(bytes)
  const doc = await PDFDocument.create()
  const [original] = await doc.embedPdf(source, [0])
  const page = doc.addPage([pattern.width * P, pattern.height * P])
  const edits = pattern.pieceEdits ?? []
  const polygon = (points: CanvasPoint[]) => [
    ...points.map(({ x, y }, i) =>
      (i === 0 ? moveTo : lineTo)(x * P, (pattern.height - y) * P),
    ),
    closePath(),
  ]

  page.pushOperators(pushGraphicsState())
  for (const edit of edits)
    page.pushOperators(
      rectangle(0, 0, page.getWidth(), page.getHeight()),
      ...polygon(edit.outline),
      clipEvenOdd(),
      endPath(),
    )
  page.drawPage(original, { y: page.getHeight() - original.height })
  page.pushOperators(popGraphicsState())

  for (const edit of edits) {
    if (edit.removed) continue
    const matrix = pieceTransform(edit)
    page.pushOperators(
      pushGraphicsState(),
      ...polygon(edit.outline.map((point) => piecePoint(point, matrix))),
      clip(),
      endPath(),
    )
    page.drawPage(original, {
      x: matrix.x * P + matrix.c * original.height,
      y: (pattern.height - matrix.y) * P - matrix.d * original.height,
      xScale: edit.factor,
      yScale: edit.factor,
      rotate: degrees(-edit.rotation),
      blendMode: BlendMode.Multiply,
    })
    page.pushOperators(popGraphicsState())
  }
  return doc.save()
}
