import { expect, it } from 'vitest'
import { emptyDocument } from './document'
import { outlineBounds } from './piece-artwork'
import { referenceSvg, patternSvg } from './pattern-svg'
import type { PatternPiece, DocumentSettings } from './document'
const pattern = {
  name: 'Panel',
  width: 200,
  height: 300,
  bytes: new Uint8Array(),
  preview: '',
}
function exportPieceSvg(
  piece: PatternPiece,
  settings: Pick<DocumentSettings, 'scale' | 'heightScale' | 'linked'>,
) {
  return patternSvg(
    { ...emptyDocument(), ...settings, patterns: [pattern], pieces: [piece] },
    [],
    { outline: true, seam: false, markings: false },
  )
}

const outline = [
  { x: 30, y: 70 },
  { x: 131.6, y: 70 },
  { x: 131.6, y: 120.8 },
  { x: 30, y: 120.8 },
]
const piece = {
  id: 'cut',
  name: 'Pocket & flap',
  patternIndex: 0,
  notes: '',
  region: outlineBounds(outline),
  outline,
  scalePercent: 75,
}

it('writes one closed cut path with matching physical size and viewBox', () => {
  const { svg, filename } = exportPieceSvg(piece, emptyDocument())
  expect(svg).toBe(
    '<svg xmlns="http://www.w3.org/2000/svg" width="76.2mm" height="38.1mm" viewBox="0 0 76.2 38.1">\n' +
      '<g id="outline" fill="#151515" stroke="none">\n<path d="M 0 0 L 76.2 0 L 76.2 38.1 L 0 38.1 Z"/>\n</g>\n</svg>\n',
  )
  expect(filename).toBe('Pattern - 76.2 x 38.1 mm.svg')
})

it('exports a stroke-free two-inch reference with the exact linked and independent scales', () => {
  const settings = { scale: '150', heightScale: '125', linked: true }
  const result = referenceSvg(settings)!
  expect(result.svg).toContain(
    'width="76.2mm" height="76.2mm" viewBox="0 0 76.2 76.2"',
  )
  expect(result.svg).toContain('stroke="none"')
  expect(result.svg).not.toContain('stroke-width')
  expect(referenceSvg({ ...settings, linked: false })?.height).toBe(63.5)
})
it('bakes rotation before independent width and height resizing', () => {
  const settings = { scale: '120', heightScale: '80', linked: false }
  const turned = { ...piece, rotation: 90, position: { x: 630, y: 920 } }
  const { svg } = exportPieceSvg(turned, settings)
  expect(svg).toContain(
    'width="45.72mm" height="60.96mm" viewBox="0 0 45.72 60.96"',
  )
  expect(svg).toContain('d="M 45.72 0 L 45.72 60.96 L 0 60.96 L 0 0 Z"')
  expect(exportPieceSvg({ ...turned, position: undefined }, settings).svg).toBe(
    svg,
  )
  expect(exportPieceSvg(turned, { ...settings, linked: true }).svg).toContain(
    'width="45.72mm" height="91.44mm"',
  )
})

it('measures a rotated outline rather than the corners of its original crop', () => {
  const triangle = [
    { x: 20, y: 20 },
    { x: 120, y: 20 },
    { x: 20, y: 120 },
  ]
  const result = exportPieceSvg(
    {
      ...piece,
      outline: triangle,
      region: outlineBounds(triangle),
      rotation: 45,
    },
    { scale: '125', heightScale: '80', linked: false },
  )
  const match = result.svg.match(/width="([\d.]+)mm" height="([\d.]+)mm"/)!
  expect(Number(match[1])).toBeCloseTo(75 * Math.SQRT2 * 1.25, 8)
  expect(Number(match[2])).toBeCloseTo((75 / Math.SQRT2) * 0.8, 8)
})

it('keeps independent template origins apart and excludes deleted shapes', () => {
  const second = {
    ...piece,
    id: 'second',
    patternIndex: 1,
    position: { x: 600, y: 70 },
    scalePercent: 100,
  }
  const { svg, count, width } = patternSvg(
    {
      ...emptyDocument(),
      patterns: [pattern, pattern],
      pieces: [piece, second, { ...piece, id: 'removed', removed: true }],
    },
    [],
    { outline: true, seam: false, markings: false },
  )
  expect(count).toBe(2)
  expect(width).toBeCloseTo(76.2 + 10 + 101.6, 8)
  expect(svg.match(/<path /g)).toHaveLength(2)
  expect(svg).toContain('M 86.2 0 L 187.8 0')
})

it('requires a valid trace and scale', () => {
  expect(() =>
    exportPieceSvg({ ...piece, outline: undefined }, emptyDocument()),
  ).toThrow('No geometry')
  expect(() =>
    exportPieceSvg(
      { ...piece, outline: [outline[0], outline[2], outline[1], outline[3]] },
      emptyDocument(),
    ),
  ).toThrow('Correct the outline')
  expect(() =>
    exportPieceSvg(piece, { ...emptyDocument(), scale: '' }),
  ).toThrow('valid pattern scales')
})
