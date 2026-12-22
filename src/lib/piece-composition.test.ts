import { expect, it } from 'vitest'
import { PDFDocument, rgb } from 'pdf-lib'
import { emptyDocument, type PatternPiece } from './document'
import { change, redo, undo, type History } from './history'
import { MM_TO_PT as P } from './layout'
import { extractPiece } from './piece-artwork'
import {
  piecePlacement,
  piecePoint,
  pieceTransform,
  rotatePiecePlacement,
  withResizedPieces,
} from './piece-composition'
import { materializePattern } from './pattern'
import { decodeProject, documentPrintPlan, encodeProject } from './project-file'

const piece: PatternPiece = {
  id: 'selected',
  name: 'Selected',
  patternIndex: 0,
  notes: '',
  region: { x: 10, y: 20, width: 40, height: 20 },
  scalePercent: 150,
  resizeInPattern: true,
  position: { x: 100, y: 100 },
}

it.each([
  [0, 60, 30],
  [90, 30, 60],
  [180, 60, 30],
  [270, 30, 60],
  [45, 90 / Math.sqrt(2), 90 / Math.sqrt(2)],
])(
  'places every scaled corner inside the %s degree bounds',
  (rotation, width, height) => {
    const placement = piecePlacement({ ...piece, rotation })
    const matrix = pieceTransform(placement)
    expect(matrix.width).toBeCloseTo(width, 9)
    expect(matrix.height).toBeCloseTo(height, 9)
    const corners = [
      { x: 10, y: 20 },
      { x: 50, y: 20 },
      { x: 50, y: 40 },
      { x: 10, y: 40 },
    ].map((p) => piecePoint(p, matrix))
    expect(Math.min(...corners.map((p) => p.x))).toBeCloseTo(100, 9)
    expect(Math.min(...corners.map((p) => p.y))).toBeCloseTo(100, 9)
    expect(Math.max(...corners.map((p) => p.x))).toBeCloseTo(100 + width, 9)
    expect(Math.max(...corners.map((p) => p.y))).toBeCloseTo(100 + height, 9)
  },
)

it('keeps the rotation center, normalizes angles and rounds to tenths without mutating the source', () => {
  const placement = piecePlacement(piece)
  const rotated = rotatePiecePlacement(placement, 450.04)
  expect(rotated.rotation).toBe(90)
  expect(rotated.position).toEqual({ x: 115, y: 85 })
  expect(rotatePiecePlacement(rotated, -270)).toBe(rotated)
  expect(rotatePiecePlacement(rotated, 0).position).toEqual(placement.position)
  expect(placement.position).toEqual({ x: 100, y: 100 })
  const atEdge = rotatePiecePlacement(
    { ...placement, position: { x: 0, y: 0 } },
    90,
  )
  expect(atEdge.position).toEqual({ x: 15, y: 0 })
})

it('restores one complete piece transform with undo/redo and reopen while preserving original assets and other pieces', async () => {
  const pdf = await PDFDocument.create()
  const page = pdf.addPage([120 * P, 100 * P])
  page.drawRectangle({
    x: 20 * P,
    y: 65 * P,
    width: 5 * P,
    height: 5 * P,
    color: rgb(1, 0, 0),
  })
  page.drawRectangle({
    x: 80 * P,
    y: 65 * P,
    width: 5 * P,
    height: 5 * P,
    color: rgb(0, 1, 0),
  })
  const bytes = await pdf.save()
  const originalBytes = bytes.slice()
  const pattern = { name: 'Marks', width: 120, height: 100, bytes, preview: '' }
  const unselected: PatternPiece = {
    id: 'other',
    name: 'Unselected',
    patternIndex: 0,
    notes: 'Keep',
    region: { x: 70, y: 20, width: 30, height: 30 },
  }
  const originalUnselected = structuredClone(unselected)
  const initial = {
    ...emptyDocument(),
    patterns: [pattern],
    pieces: [{ ...piece, scalePercent: 100, position: undefined }, unselected],
  }
  const edited = {
    ...initial,
    pieces: [{ ...piece, rotation: 90 }, unselected],
  }
  const history: History<typeof initial> = change(
    { past: [], present: initial, future: [] },
    edited,
  )
  expect(undo(history).present).toBe(initial)
  expect(redo(undo(history)).present).toBe(edited)
  expect(edited.pieces[1]).toBe(unselected)
  expect(pattern.bytes).toBe(bytes)
  const { document } = await decodeProject(await encodeProject(edited))
  expect(document.pieces).toEqual(edited.pieces)
  expect(document.patterns[0].bytes).toEqual(bytes)
  expect(documentPrintPlan(document).layouts).toEqual(
    documentPrintPlan(edited).layouts,
  )
  const placed = withResizedPieces(pattern, edited.pieces)
  expect(placed.pieceEdits).toHaveLength(1)
  expect(placed.pieceEdits![0].id).toBe('selected')
  expect(placed.width).toBeCloseTo(130)
  expect(placed.height).toBeCloseTo(160)
  const output = await materializePattern(placed)
  const outputPage = (await PDFDocument.load(output.bytes)).getPage(0)
  expect(outputPage.getWidth() / P).toBeCloseTo(130, 9)
  expect(outputPage.getHeight() / P).toBeCloseTo(160, 9)
  // A separate-piece PDF keeps the crop's local axes, regardless of workspace rotation.
  const separate = await extractPiece(pattern, edited.pieces[0])
  expect(separate.width).toBe(40)
  expect(separate.height).toBe(20)
  expect(pattern.width).toBe(120)
  expect(pattern.height).toBe(100)
  expect(pattern.bytes).toBe(bytes)
  expect(unselected).toEqual(originalUnselected)
  expect(bytes).toEqual(originalBytes)
})
