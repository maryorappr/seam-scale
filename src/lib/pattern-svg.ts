import { emptyDocument, type WorkspaceDocument } from './document'
import { piecePlacement, piecePoint, pieceTransform } from './piece-composition'
import { pieceDetails, type PieceArt } from './piece-analysis'
import { outlineBounds, validOutline } from './piece-artwork'
import { pointDistance, type CanvasPoint as Point } from './measurement'
import { stitch } from './contours'
import type { Segment } from './vector-lines'

export type Layers = { outline: boolean; seam: boolean; markings: boolean }
type Layer = keyof Layers
type Stroke = { layer: Layer; points: Point[]; closed: boolean }
const colors = { outline: '#151515', seam: '#2463aa', markings: '#aa4933' }

function dashSegments(lines: Segment[]) {
  const strokes: Segment[] = []
  for (const path of stitch(lines, 0.01)) {
    const points = path.closed ? [...path.points, path.points[0]] : path.points
    let phase = 0
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1],
        b = points[i]
      const length = pointDistance(a, b)
      const at = (d: number) => ({
        x: a.x + ((b.x - a.x) * d) / length,
        y: a.y + ((b.y - a.y) * d) / length,
      })
      let d = 0
      while (d < length - 1e-8) {
        const ink = phase < 2
        const step = Math.min(length - d, (ink ? 2 : 3.5) - phase)
        if (ink) strokes.push([at(d), at(d + step)])
        phase += step
        if (phase >= 3.5 - 1e-8) phase = 0
        d += step
        if (strokes.length > 100000)
          throw Error(
            'Too many seam dashes. Export fewer pieces or turn off seams.',
          )
      }
    }
  }
  return strokes
}

const number = (n: number) => n.toFixed(9).replace(/\.?0+$/, '')
export function patternExtent(doc: WorkspaceDocument) {
  const sx = Number(doc.scale) / 100,
    sy = Number(doc.linked ? doc.scale : doc.heightScale) / 100
  let width = 0,
    top = Infinity,
    bottom = -Infinity,
    count = 0
  for (const [i] of doc.patterns.entries()) {
    let left = Infinity,
      right = -Infinity
    for (const p of doc.pieces) {
      if (p.removed || p.patternIndex !== i || !p.outline) continue
      const matrix = pieceTransform(piecePlacement(p))
      for (const point of p.outline) {
        const { x, y } = piecePoint(point, matrix)
        left = Math.min(left, x * sx)
        right = Math.max(right, x * sx)
        top = Math.min(top, y * sy)
        bottom = Math.max(bottom, y * sy)
      }
      count++
    }
    if (right > left) width += (width ? 10 : 0) + right - left
  }
  return { width, height: bottom - top, top, count }
}
export const mmLabel = (value: number) => Number(value.toFixed(3))
// This independent reference goes through the same transforms and writer as a cut.
export function referenceSvg(
  settings: Pick<WorkspaceDocument, 'scale' | 'heightScale' | 'linked'>,
) {
  const side = 50.8
  const outline = [
    { x: 0, y: 0 },
    { x: side, y: 0 },
    { x: side, y: side },
    { x: 0, y: side },
  ]
  const doc = {
    ...emptyDocument(),
    scale: settings.scale,
    heightScale: settings.heightScale,
    linked: settings.linked,
    patterns: [
      {
        name: 'Reference',
        width: side,
        height: side,
        bytes: new Uint8Array(),
        preview: '',
      },
    ],
    pieces: [
      {
        id: 'square',
        patternIndex: 0,
        name: '2 in square',
        outline,
        region: outlineBounds(outline),
        notes: '',
      },
    ],
  }
  if (
    ![
      Number(doc.scale),
      Number(doc.linked ? doc.scale : doc.heightScale),
    ].every((n) => n >= 5 && n <= 500)
  )
    return
  const result = patternSvg(doc, [], {
    outline: true,
    seam: false,
    markings: false,
  })
  return {
    ...result,
    filename: result.filename.replace('Pattern', '2 in reference'),
  }
}

export function patternSvg(
  doc: WorkspaceDocument,
  artwork: PieceArt[],
  layers: Layers,
) {
  const sx = Number(doc.scale) / 100,
    sy = Number(doc.linked ? doc.scale : doc.heightScale) / 100
  if (![sx, sy].every((n) => n >= 0.05 && n <= 5))
    throw Error('Choose valid pattern scales.')
  const strokes: Stroke[] = []
  let offset = 0
  let count = 0
  let vertices = 0
  for (const [index, pattern] of doc.patterns.entries()) {
    const pieces = doc.pieces.filter(
      (p) => p.patternIndex === index && !p.removed && p.outline,
    )
    if (!pieces.length) continue
    if (pattern.scan && !pattern.scan.calibrated)
      throw Error('Calibrate the scan before exporting a physical cut size.')
    const start = strokes.length
    let left = Infinity,
      right = -Infinity
    for (const piece of pieces) {
      const ring = piece.outline!
      if (!validOutline(ring, piece.region))
        throw Error(
          'Correct the outline of ' + piece.name + ' before exporting.',
        )
      const matrix = pieceTransform(piecePlacement(piece))
      const transform = (point: Point) => {
        const p = piecePoint(point, matrix)
        return { x: p.x * sx, y: p.y * sy }
      }
      const add = (layer: Layer, points: readonly Point[], closed = false) => {
        vertices += points.length
        if (vertices > 300000)
          throw Error(
            'Too much path detail for one SVG. Turn off markings or select fewer pages.',
          )
        strokes.push({ layer, points: points.map(transform), closed })
      }
      count++
      const bounds = outlineBounds(ring.map(transform))
      left = Math.min(left, bounds.x)
      right = Math.max(right, bounds.x + bounds.width)
      if (layers.outline) add('outline', ring, true)
      if (!layers.markings && !layers.seam) continue
      const details = pieceDetails(ring, artwork[index])
      if (layers.seam) {
        for (const line of dashSegments(details.seams)) add('seam', line)
        for (const line of details.dashes) add('seam', line)
      }
      if (layers.markings) {
        for (const { points, closed } of stitch(details.marks, 0.005))
          add('markings', points, closed)
        for (const glyph of details.lettering) add('markings', glyph, true)
      }
    }
    // Separate templates have independent origins. Keep their internal spacing and lay them side by side.
    for (const stroke of strokes.slice(start))
      for (const p of stroke.points) p.x += offset - left
    offset += right - left + 10
  }
  if (!strokes.length)
    throw Error(
      'No geometry found in the selected layers. Include outlines or review the pieces.',
    )
  // Keep a common canvas origin and physical size even for pen-only exports.
  const extent = patternExtent(doc)
  const w = number(extent.width),
    h = number(extent.height)
  if (!(Number(w) > 0 && Number(h) > 0))
    throw Error('The pattern must have a positive size.')
  let paths = 0
  const content = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}">`,
  ]
  for (const layer of ['outline', 'seam', 'markings'] as const) {
    const group = strokes.filter((s) => s.layer === layer)
    if (!group.length) continue
    content.push(
      layer === 'outline'
        ? `<g id="outline" fill="${colors.outline}" stroke="none">`
        : `<g id="${layer}" fill="none" stroke="${colors[layer]}" stroke-width="0.1">`,
    )
    const batch: string[] = []
    function flush() {
      if (!batch.length) return
      content.push('<path d="' + batch.join(' ') + '"/>')
      paths++
      batch.length = 0
    }
    for (const s of group) {
      const data = s.points
        .map(
          (p, i) =>
            (i ? 'L' : 'M') +
            ' ' +
            number(Math.max(0, p.x)) +
            ' ' +
            number(Math.max(0, p.y - extent.top)),
        )
        .join(' ')
      batch.push(data + (s.closed ? ' Z' : ''))
      if (layer === 'outline' || batch.length >= 64) flush()
    }
    flush()
    content.push('</g>')
  }
  content.push('</svg>')
  if (paths > 5000)
    throw Error(
      'This SVG exceeds 5,000 paths. Turn off markings or select fewer pages.',
    )
  return {
    svg: content.join('\n') + '\n',
    filename: `Pattern - ${mmLabel(extent.width)} x ${mmLabel(extent.height)} mm.svg`,
    width: Number(w),
    height: Number(h),
    count,
  }
}
