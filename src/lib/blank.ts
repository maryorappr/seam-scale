export function isBlankArtwork(pixels: Uint8ClampedArray): boolean {
  // Keep even one visible dark pixel. Prefer an extra sheet over losing detail.
  for (let p = 0; p < pixels.length; p += 4) {
    if (
      pixels[p + 3] > 0 &&
      Math.min(pixels[p], pixels[p + 1], pixels[p + 2]) < 252
    )
      return false
  }
  return true
}
