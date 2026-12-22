import { degrees, PDFDocument, type PDFImage } from 'pdf-lib'
import { MM_TO_PT as P } from './layout'
import type { CanvasPoint } from './measurement'
import type { Pattern } from './pattern'

export type ScanTransform = {
  factor: number
  angle: number
  calibrated: boolean
}
export type Scan = ScanTransform & {
  original: Uint8Array
  width: number
  height: number
}

export function rotatedScanBounds(
  width: number,
  height: number,
  angle: number,
) {
  const radians = (angle * Math.PI) / 180
  const cos = Math.cos(radians)
  const sin = Math.sin(radians)
  return {
    width: Math.abs(width * cos) + Math.abs(height * sin),
    height: Math.abs(width * sin) + Math.abs(height * cos),
    x: Math.min(0, width * cos) - Math.max(0, height * sin),
    y: Math.min(0, width * sin) + Math.min(0, height * cos),
  }
}

export function scanProposal(
  scan: Scan,
  points: CanvasPoint[],
  target: number | undefined,
): ScanTransform {
  if (
    points.length !== 2 ||
    points.some((p) => !p || !Number.isFinite(p.x) || !Number.isFinite(p.y))
  )
    throw new Error('Choose two different points on the scan.')
  const [a, b] = points
  const dx = b.x - a.x
  const dy = b.y - a.y
  const distance = Math.hypot(dx, dy)
  if (!Number.isFinite(distance) || distance < 0.01)
    throw new Error('Choose two different points on the scan.')
  scanSize(scan, scan)
  let transform: ScanTransform
  if (target !== undefined) {
    if (!Number.isFinite(target) || target <= 0)
      throw new Error('Enter a positive reference distance.')
    transform = {
      angle: scan.angle,
      factor: (scan.factor * target) / distance,
      calibrated: true,
    }
  } else {
    // Normalize the line direction so picking the same ends in reverse gives
    // the same result, including a line exactly between the two axes.
    const tilt = (((Math.atan2(dy, dx) * 180) / Math.PI + 270) % 180) - 90
    const correction = tilt - 90 * Math.round(tilt / 90)
    transform = {
      factor: scan.factor,
      calibrated: scan.calibrated,
      angle: ((scan.angle - correction + 540) % 360) - 180,
    }
  }
  scanSize(scan, transform)
  return transform
}

export function scanSize(scan: Scan, transform: ScanTransform) {
  if (
    !Number.isFinite(scan.width) ||
    !Number.isFinite(scan.height) ||
    scan.width <= 0 ||
    scan.height <= 0 ||
    !Number.isFinite(transform.factor) ||
    transform.factor <= 0 ||
    !Number.isFinite(transform.angle) ||
    Math.abs(transform.angle) > 180
  )
    throw new Error('The scan dimensions are outside the supported range.')
  const bounds = rotatedScanBounds(
    scan.width * transform.factor,
    scan.height * transform.factor,
    transform.angle,
  )
  if (
    !Number.isFinite(bounds.width) ||
    !Number.isFinite(bounds.height) ||
    Math.min(bounds.width, bounds.height) < 0.01 ||
    Math.max(bounds.width, bounds.height) > 100_000
  )
    throw new Error('The scan dimensions are outside the supported range.')
  return bounds
}

export async function transformScan(
  pattern: Pattern,
  transform: ScanTransform,
) {
  const scan = pattern.scan!
  const { width, height, x, y } = scanSize(scan, transform)
  const doc = await PDFDocument.create()
  const [image] = await doc.embedPdf(scan.original, [0])
  const page = doc.addPage([width * P, height * P])
  const angle = (transform.angle * Math.PI) / 180
  const imageHeight = scan.height * transform.factor
  page.drawPage(image, {
    x: (-x - imageHeight * Math.sin(angle)) * P,
    y: (height + y - imageHeight * Math.cos(angle)) * P,
    xScale: transform.factor,
    yScale: transform.factor,
    rotate: degrees(-transform.angle),
  })
  return {
    ...pattern,
    width,
    height,
    bytes: await doc.save(),
    scan: { ...scan, ...transform },
  }
}

export async function importScan(file: File): Promise<Pattern> {
  if (file.size > 25 * 1024 * 1024)
    throw new Error('Choose a PNG or JPEG smaller than 25 MB.')
  const bytes = new Uint8Array(await file.arrayBuffer())
  const png = /\.png$/i.test(file.name)
  if (
    png
      ? ![137, 80, 78, 71, 13, 10, 26, 10].every((byte, i) => bytes[i] === byte)
      : ![255, 216, 255].every((byte, i) => bytes[i] === byte)
  )
    throw new Error('Choose a valid PNG or JPEG scan.')
  const bitmap = await createImageBitmap(
    new Blob([bytes], {
      type: png ? 'image/png' : 'image/jpeg',
    }),
  ).catch(() => {
    throw new Error(
      'Could not decode this PNG or JPEG scan. Open a complete image file.',
    )
  })
  try {
    if (bitmap.width * bitmap.height > 40_000_000)
      throw new Error('Choose a scan with at most 40 megapixels.')
    const doc = await PDFDocument.create()
    let image: PDFImage
    // Browser decoding honors EXIF rotation and mirroring.
    if (!png && hasExif(bytes)) {
      const canvas = document.createElement('canvas')
      canvas.width = bitmap.width
      canvas.height = bitmap.height
      const context = canvas.getContext('2d')!
      context.drawImage(bitmap, 0, 0)
      try {
        const oriented = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, 'image/png'),
        )
        if (!oriented) throw new Error('Could not orient this JPEG scan.')
        image = await doc.embedPng(await oriented.arrayBuffer())
      } finally {
        canvas.width = 0
      }
    } else image = png ? await doc.embedPng(bytes) : await doc.embedJpg(bytes)
    // Provisional dimensions use 96 pixels per inch until calibrated.
    const width = (image.width * 25.4) / 96
    const height = (image.height * 25.4) / 96
    const page = doc.addPage([width * P, height * P])
    page.drawImage(image, { width: width * P, height: height * P })
    const original = await doc.save()
    return {
      name: file.name,
      width,
      height,
      bytes: original,
      preview: '',
      rasterized: true,
      scan: { original, width, height, factor: 1, angle: 0, calibrated: false },
    }
  } finally {
    bitmap.close()
  }
}

function hasExif(bytes: Uint8Array) {
  for (let i = 2; i + 9 < bytes.length && bytes[i] === 255;) {
    const marker = bytes[i + 1]
    if (marker === 0xda || marker === 0xd9) break
    if (marker === 255) {
      i++
      continue
    }
    const length = bytes[i + 2] * 256 + bytes[i + 3]
    if (length < 2) break
    if (
      marker === 0xe1 &&
      length >= 8 &&
      [69, 120, 105, 102, 0, 0].every((byte, n) => bytes[i + 4 + n] === byte)
    )
      return true
    i += 2 + length
  }
  return false
}
