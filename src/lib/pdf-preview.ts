import * as pdfjs from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import {
  pieceChangesArtwork,
  pieceTransform,
  piecePlacement,
  piecePoint,
} from './piece-composition'
import type { PatternPiece } from './document'
import { artworkBoxes } from './artwork-boxes'
import { printArtwork } from './print-artwork'
import type { Pattern } from './pattern'
import { materializePattern } from './pattern'
import type { Layout } from './layout'
import { MM_TO_PT as P } from './layout'
import { isBlankArtwork } from './blank'
pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

// Analyze only original pattern artwork. Guides, labels, maps and calibration
// are not present in this render, so they cannot make a blank tile look occupied.
export async function findBlankTiles(
  patterns: Pattern[],
  layouts: Layout[],
): Promise<string[]> {
  const blank: string[] = []
  const pixelsPerMm = 150 / 25.4
  for (let i = 0; i < patterns.length; i++) {
    const pattern = await printArtwork(patterns[i], layouts[i])
    const task = pdfjs.getDocument({ data: pattern.bytes.slice() })
    try {
      const doc = await task.promise
      const page = await doc.getPage(1)
      const layout = layouts[i]
      const viewport = page.getViewport({ scale: pixelsPerMm / P })
      for (const tile of layout.tiles) {
        const canvas = document.createElement('canvas')
        canvas.width = Math.max(1, Math.ceil(tile.width * pixelsPerMm))
        canvas.height = Math.max(1, Math.ceil(tile.height * pixelsPerMm))
        const context = canvas.getContext('2d', { willReadFrequently: true })!
        try {
          await page.render({
            canvas,
            viewport,
            transform: [
              layout.placements ? 1 : layout.settings.scale,
              0,
              0,
              layout.placements
                ? 1
                : (layout.settings.scaleY ?? layout.settings.scale),
              -tile.x * pixelsPerMm,
              -tile.y * pixelsPerMm,
            ],
          }).promise
          const pixels = context.getImageData(
            0,
            0,
            canvas.width,
            canvas.height,
          ).data
          if (isBlankArtwork(pixels)) blank.push(`${i}:${tile.label}`)
        } finally {
          canvas.width = 0
          canvas.height = 0
        }
      }
    } finally {
      await task.destroy()
    }
  }
  return blank
}

export async function renderExportPage(
  bytes: Uint8Array,
  number: number,
  canvas: HTMLCanvasElement,
  maxWidth: number,
  maxHeight: number,
): Promise<() => Promise<void>> {
  const task = pdfjs.getDocument({ data: bytes.slice() })
  try {
    const doc = await task.promise
    const page = await doc.getPage(number)
    const original = page.getViewport({ scale: 1 })
    const scale = Math.min(
      maxWidth / original.width,
      maxHeight / original.height,
      8,
    )
    // Supersample fine lines at fit width, bounded for long pages and high DPI.
    const ratio = Math.min(
      Math.max(window.devicePixelRatio || 1, 2),
      Math.sqrt(12_000_000 / (original.width * original.height)) / scale,
      8192 / (Math.max(original.width, original.height) * scale),
    )
    const viewport = page.getViewport({ scale: scale * ratio })
    canvas.width = Math.ceil(viewport.width)
    canvas.height = Math.ceil(viewport.height)
    canvas.style.width = `${viewport.width / ratio}px`
    canvas.style.height = `${viewport.height / ratio}px`
    await page.render({ canvas, viewport }).promise
    return () => task.destroy()
  } catch (error) {
    await task.destroy()
    throw error
  }
}

export async function findArtwork(pattern: Pattern, pieces: PatternPiece[]) {
  const source = await materializePattern(pattern)
  const task = pdfjs.getDocument({ data: source.bytes.slice() })
  const canvas = document.createElement('canvas')
  try {
    const doc = await task.promise
    const page = await doc.getPage(1)
    const ppm = Math.min(
      6,
      8192 / Math.max(pattern.width, pattern.height),
      Math.sqrt(16000000 / (pattern.width * pattern.height)),
    )
    const viewport = page.getViewport({ scale: ppm / P })
    canvas.width = Math.ceil(viewport.width)
    canvas.height = Math.ceil(viewport.height)
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!
    await page.render({ canvas, viewport }).promise
    const known = []
    for (const piece of pieces) {
      if (piece.removed) continue
      if (!piece.outline && !pieceChangesArtwork(piece)) {
        known.push(piece.region)
        continue
      }
      // Fill the traced shape only in the detection image. An enclosing
      // rectangle would fuse neighboring pieces nested in its concavities.
      const placement = piecePlacement(piece)
      const transform = pieceChangesArtwork(piece)
        ? pieceTransform(placement)
        : null
      ctx.beginPath()
      for (const point of placement.outline) {
        const { x, y } = transform ? piecePoint(point, transform) : point
        ctx.lineTo(x * ppm, y * ppm)
      }
      ctx.fillStyle = 'black'
      ctx.fill()
    }
    return artworkBoxes(
      ctx.getImageData(0, 0, canvas.width, canvas.height).data,
      canvas.width,
      canvas.height,
      ppm,
      known,
    )
  } finally {
    canvas.width = canvas.height = 0
    await task.destroy()
  }
}
