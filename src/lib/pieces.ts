import type { PatternPiece } from './document'
import type { Pattern } from './pattern'

// Source fragments are derived, never duplicated into the saved document. This
// keeps piece metadata valid across save/load and avoids competing geometry.
export function pieceFragments(piece: PatternPiece, pattern: Pattern) {
  const r = piece.region
  const pages = pattern.parts ?? [
    {
      page: pattern.sourcePages?.[0] ?? 1,
      x: 0,
      y: 0,
      width: pattern.width,
      height: pattern.height,
    },
  ]
  return pages.flatMap((page) => {
    const left = Math.max(r.x, page.x)
    const top = Math.max(r.y, page.y)
    const right = Math.min(r.x + r.width, page.x + page.width)
    const bottom = Math.min(r.y + r.height, page.y + page.height)
    if (right <= left || bottom <= top) return []
    return [
      {
        sourcePage: page.page,
        sourceRegion: {
          x: left - page.x,
          y: top - page.y,
          width: right - left,
          height: bottom - top,
        },
        piecePosition: { x: left - r.x, y: top - r.y },
      },
    ]
  })
}
