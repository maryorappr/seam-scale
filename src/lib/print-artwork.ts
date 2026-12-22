import {
  PDFDocument,
  clip,
  rectangle,
  endPath,
  pushGraphicsState,
  popGraphicsState,
  degrees,
} from 'pdf-lib'
import type { Pattern } from './pattern'
import { materializePattern } from './pattern'
import { MM_TO_PT as P, type Layout } from './layout'

// Packed coordinates are already scaled. Clip the original form before
// translating it, so a quarter turn never swaps the requested X and Y scales.
export async function printArtwork(input: Pattern, layout: Layout) {
  const pattern = await materializePattern(input)
  if (!layout.placements) return pattern
  const doc = await PDFDocument.create()
  const [original] = await doc.embedPdf(pattern.bytes, [0])
  const page = doc.addPage([layout.width * P, layout.height * P])
  const { scale, scaleY = scale } = layout.settings
  for (const {
    x,
    y,
    width,
    height,
    dx,
    dy,
    rotated,
    mask,
  } of layout.placements) {
    const top = layout.height - dy
    const below = pattern.height * scaleY - y
    page.pushOperators(
      pushGraphicsState(),
      rectangle(
        dx * P,
        (top - (rotated ? width : height)) * P,
        (rotated ? height : width) * P,
        (rotated ? width : height) * P,
      ),
      clip(),
      endPath(),
    )
    if (mask) {
      for (const b of mask) {
        const u = b.x - x,
          v = b.y - y
        page.pushOperators(
          rotated
            ? rectangle(
                (dx + height - v - b.height) * P,
                (top - u - b.width) * P,
                b.height * P,
                b.width * P,
              )
            : rectangle(
                (dx + u) * P,
                (top - v - b.height) * P,
                b.width * P,
                b.height * P,
              ),
        )
      }
      page.pushOperators(clip(), endPath())
    }
    page.drawPage(original, {
      x: (rotated ? dx + height - below : dx - x) * P,
      y: (rotated ? top + x : top - below) * P,
      xScale: scale,
      yScale: scaleY,
      rotate: degrees(rotated ? -90 : 0),
    })
    page.pushOperators(popGraphicsState())
  }
  return {
    ...pattern,
    width: layout.width,
    height: layout.height,
    bytes: await doc.save(),
  }
}
