import * as pdfjs from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { PDFDocument, PDFName, PDFNumber } from 'pdf-lib'
import type { Pattern } from './pattern'
import { clipSegment, pathSegments, type Segment } from './vector-lines'
import { seamCuts } from './grid'
import { preparePages, validatePageSelection } from './pages'
import type { Assembly } from './pages'
import {
  analyze,
  ALIGNMENT_LIMIT,
  type Alignment,
  type Scan,
} from './alignment'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

const vectorPages = new WeakMap<Uint8Array, Promise<Segment[]>>()
const vectorPaint = new Set<number>([
  pdfjs.OPS.stroke,
  pdfjs.OPS.closeStroke,
  pdfjs.OPS.fillStroke,
  pdfjs.OPS.eoFillStroke,
  pdfjs.OPS.closeFillStroke,
  pdfjs.OPS.closeEOFillStroke,
  pdfjs.OPS.fill,
  pdfjs.OPS.eoFill,
])

function vectorPage(bytes: Uint8Array) {
  let promise = vectorPages.get(bytes)
  if (promise) return promise
  promise = (async () => {
    const task = pdfjs.getDocument({ data: bytes.slice() })
    try {
      const page = await (await task.promise).getPage(1)
      const viewport = page.getViewport({ scale: 1 })
      const { fnArray, argsArray } = await page.getOperatorList()
      let matrix = new DOMMatrix(viewport.transform)
      const saved: DOMMatrix[] = []
      const lines: Segment[] = []
      const limit = 24_000
      for (let i = 0; i < fnArray.length && lines.length < limit; i++) {
        const op = fnArray[i]
        const args = argsArray[i]
        if (
          op === pdfjs.OPS.save ||
          op === pdfjs.OPS.paintFormXObjectBegin ||
          op === pdfjs.OPS.beginGroup
        ) {
          saved.push(matrix)
          const transform =
            op === pdfjs.OPS.beginGroup
              ? args?.[0]?.matrix
              : op === pdfjs.OPS.paintFormXObjectBegin
                ? args?.[0]
                : undefined
          if (transform) matrix = matrix.multiply(new DOMMatrix(transform))
        } else if (
          op === pdfjs.OPS.restore ||
          op === pdfjs.OPS.paintFormXObjectEnd ||
          op === pdfjs.OPS.endGroup
        ) {
          matrix = saved.pop() ?? matrix
        } else if (op === pdfjs.OPS.transform) {
          matrix = matrix.multiply(new DOMMatrix(args))
        } else if (
          op === pdfjs.OPS.constructPath &&
          vectorPaint.has(args?.[0])
        ) {
          const data = args[1]?.[0]
          if (data instanceof Float32Array)
            pathSegments(
              data,
              (x, y) => {
                const p = matrix.transformPoint(new DOMPoint(x, y))
                return { x: p.x / viewport.width, y: p.y / viewport.height }
              },
              lines,
              limit,
            )
        }
      }
      return lines
    } finally {
      await task.destroy()
    }
  })()
  vectorPages.set(bytes, promise)
  promise.catch(() => vectorPages.delete(bytes))
  return promise
}

export async function patternVectorLines(pattern: Pattern) {
  const result: Segment[] = []
  if (pattern.rasterized) return result
  const parts = pattern.parts ?? [{ ...pattern, x: 0, y: 0, page: 1 }]
  const cuts = seamCuts(parts, pattern.assembly?.seams)
  for (const part of parts) {
    for (const [a, b] of await vectorPage(part.bytes)) {
      if (result.length >= 48_000) return result
      const map = (p: { x: number; y: number }) => ({
        x: part.x + p.x * part.width,
        y: part.y + p.y * part.height,
      })
      let visible = clipSegment([map(a), map(b)], part)
      for (const cut of cuts.get(part.page) ?? [])
        visible = visible.flatMap((line) => clipSegment(line, cut, true))
      result.push(...visible)
    }
  }
  return result
}

export type PdfSource = {
  name: string
  bytes: Uint8Array
  pageCount: number
  hasLayers: boolean
  layers: { id: string; name: string; visible: boolean }[]
  needsFlattening: boolean
  analyzeJoins: (
    pages: number[],
    visibility: Record<string, boolean>,
  ) => Promise<Alignment>
  flatten: (
    pages: number[],
    visibility?: Record<string, boolean>,
  ) => Promise<Uint8Array>
  needsNormalization: (pages: number[]) => Promise<boolean>
  thumbnail: (
    page: number,
    visibility?: Record<string, boolean>,
  ) => Promise<string>
  close: () => Promise<void>
}

async function renderPage(
  doc: pdfjs.PDFDocumentProxy,
  number: number,
  maxPixels: number,
  dpi = 144,
  visibility?: Record<string, boolean>,
): Promise<string> {
  const page = await doc.getPage(number)
  const original = page.getViewport({ scale: 1 })
  const viewport = page.getViewport({
    scale: Math.min(
      dpi / 72,
      maxPixels / Math.max(original.width, original.height),
      Math.sqrt(24_000_000 / (original.width * original.height)),
    ),
  })
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(viewport.width)
  canvas.height = Math.ceil(viewport.height)
  try {
    const config = await doc.getOptionalContentConfig()
    for (const [id, visible] of Object.entries(visibility ?? {}))
      if (config.getGroup(id)) config.setVisibility(id, visible, false)
    await page.render({
      canvas,
      viewport,
      optionalContentConfigPromise: Promise.resolve(config),
    }).promise
    return canvas.toDataURL('image/png')
  } finally {
    canvas.width = 0
    canvas.height = 0
    page.cleanup()
  }
}

export async function hydratePatternPreviews(
  patterns: Pattern[],
): Promise<Pattern[]> {
  const result: Pattern[] = []
  for (const pattern of patterns) {
    const preview = async (bytes: Uint8Array) => {
      const task = pdfjs.getDocument({ data: bytes.slice() })
      try {
        return await renderPage(await task.promise, 1, 1200)
      } finally {
        await task.destroy()
      }
    }
    if (pattern.parts) {
      const parts = []
      for (const part of pattern.parts)
        parts.push({ ...part, preview: await preview(part.bytes) })
      result.push({ ...pattern, parts })
    } else {
      const image = await preview(pattern.bytes)
      const scanPreview =
        pattern.scan &&
        (pattern.scanPreview ??
          (pattern.scan.factor === 1 && pattern.scan.angle === 0
            ? image
            : await preview(pattern.scan.original)))
      result.push({ ...pattern, preview: image, scanPreview })
    }
  }
  return result
}

async function flattenPages(
  doc: pdfjs.PDFDocumentProxy,
  numbers: number[],
  visibility?: Record<string, boolean>,
): Promise<Uint8Array> {
  const output = await PDFDocument.create()
  for (const number of numbers) {
    const original = await doc.getPage(number)
    const physical = original.getViewport({ scale: 1 })
    const png = await renderPage(doc, number, 6000, 300, visibility)
    const image = await output.embedPng(png)
    const page = output.addPage([physical.width, physical.height])
    page.drawImage(image, {
      x: 0,
      y: 0,
      width: physical.width,
      height: physical.height,
    })
  }
  return output.save()
}

export async function openPdfSource(file: File): Promise<PdfSource> {
  if (file.size > 25 * 1024 * 1024)
    throw new Error('Choose a PDF smaller than 25 MB.')
  const bytes = new Uint8Array(await file.arrayBuffer())
  const task = pdfjs.getDocument({ data: bytes.slice() })
  let passwordRequired: (error: Error) => void = () => {}
  const passwordFailure = new Promise<never>((_resolve, reject) => {
    passwordRequired = reject
  })
  task.onPassword = () =>
    passwordRequired(
      new Error(
        'This PDF requires an opening password. Use a copy that opens without a password.',
      ),
    )
  try {
    const doc = await Promise.race([task.promise, passwordFailure])
    if (doc.numPages > 1000)
      throw new Error('Choose a PDF with no more than 1,000 pages.')
    const layers = await doc.getOptionalContentConfig()
    const needsFlattening = (await doc.getPermissions()) !== null
    const cache = new Map<string, Promise<string>>()
    let vector: Promise<PDFDocument> | undefined
    let queue: Promise<unknown> = Promise.resolve()
    return {
      name: file.name,
      bytes,
      pageCount: doc.numPages,
      hasLayers: [...layers].length > 0,
      layers: [...layers].map(([id, group]) => ({
        id: String(id),
        name: group.name || `Layer ${id}`,
        visible: group.visible,
      })),
      needsFlattening,
      analyzeJoins(numbers, visibility) {
        const selected = validatePageSelection(numbers, doc.numPages)
        const result = queue.then(async () => {
          if (selected.length < 2 || selected.length > ALIGNMENT_LIMIT)
            throw Error('Select 2–24 pages to analyze joins.')
          const config = await doc.getOptionalContentConfig()
          for (const [id, visible] of Object.entries(visibility))
            if (config.getGroup(id)) config.setVisibility(id, visible, false)
          const scans: Scan[] = []
          let width = 0,
            height = 0
          for (const number of selected) {
            const page = await doc.getPage(number)
            const physical = page.getViewport({ scale: 1 })
            const scale = Math.min(
              2,
              1600 / Math.max(physical.width, physical.height),
            )
            const viewport = page.getViewport({ scale })
            const canvas = document.createElement('canvas')
            try {
              const pxPerMm = (scale * 72) / 25.4
              width = viewport.width / pxPerMm
              height = viewport.height / pxPerMm
              canvas.width = Math.round(viewport.width)
              canvas.height = Math.round(viewport.height)
              const ctx = canvas.getContext('2d', { willReadFrequently: true })!
              await page.render({
                canvas,
                viewport,
                optionalContentConfigPromise: Promise.resolve(config),
              }).promise
              const pixels = ctx.getImageData(
                0,
                0,
                canvas.width,
                canvas.height,
              ).data
              const ink = new Uint8Array(canvas.width * canvas.height)
              for (let i = 0; i < ink.length; i++)
                ink[i] =
                  255 -
                  Math.min(pixels[i * 4], pixels[i * 4 + 1], pixels[i * 4 + 2])
              scans.push({
                page: number,
                width: canvas.width,
                height: canvas.height,
                pxPerMm,
                ink,
              })
            } finally {
              canvas.width = canvas.height = 0
              page.cleanup()
            }
          }
          return analyze(scans, width, height)
        })
        queue = result.catch(() => {})
        return result
      },
      flatten(numbers, visibility) {
        const selected = validatePageSelection(numbers, doc.numPages)
        const result = queue.then(() => flattenPages(doc, selected, visibility))
        queue = result.catch(() => {})
        return result
      },
      async needsNormalization(numbers) {
        if (needsFlattening) return true
        vector ??= PDFDocument.load(bytes)
        const pdf = await vector
        return numbers.some((number) => {
          const page = pdf.getPage(number - 1)
          const media = page.getMediaBox()
          const crop = page.getCropBox()
          return (
            page.getRotation().angle !== 0 ||
            media.x !== 0 ||
            media.y !== 0 ||
            crop.x !== media.x ||
            crop.y !== media.y ||
            crop.width !== media.width ||
            crop.height !== media.height ||
            (page.node
              .lookupMaybe(PDFName.of('UserUnit'), PDFNumber)
              ?.asNumber() ?? 1) !== 1
          )
        })
      },
      thumbnail(number, visibility) {
        const key = `${number}:${JSON.stringify(visibility ?? {})}`
        if (!cache.has(key)) {
          if (cache.size > 300) cache.clear()
          const result = queue.then(() =>
            renderPage(doc, number, 180, 144, visibility),
          )
          cache.set(key, result)
          queue = result.catch(() => {})
        }
        return cache.get(key)!
      },
      close: () => task.destroy(),
    }
  } catch (error) {
    await task.destroy()
    if (error instanceof Error && /password|destroyed/i.test(error.message))
      throw new Error(
        'This PDF requires an opening password. Use a copy that opens without a password.',
      )
    throw error
  }
}

export async function importSelectedPages(
  source: PdfSource,
  numbers: number[],
  assembly: Assembly,
  visibility: Record<string, boolean> = {},
): Promise<Pattern[]> {
  const selected = validatePageSelection(numbers, source.pageCount)
  const rasterized =
    source.needsFlattening ||
    source.hasLayers ||
    (await source.needsNormalization(selected))
  const bytes = rasterized
    ? await source.flatten(selected, visibility)
    : source.bytes
  const indices = rasterized ? selected.map((_n, i) => i + 1) : selected
  const localAssembly =
    rasterized && assembly.offsets
      ? {
          ...assembly,
          offsets: Object.fromEntries(
            selected.map((n, i) => [
              i + 1,
              assembly.offsets?.[n] ?? { x: 0, y: 0 },
            ]),
          ),
        }
      : assembly
  const prepared = await preparePages(bytes, indices, localAssembly)
  const patterns: Pattern[] = []
  for (const item of prepared) {
    if (item.parts) {
      const parts = []
      for (const part of item.parts) {
        const task = pdfjs.getDocument({ data: part.bytes.slice() })
        try {
          const doc = await task.promise
          parts.push({
            ...part,
            page: rasterized ? selected[part.page - 1] : part.page,
            preview: await renderPage(doc, 1, 1200),
          })
        } finally {
          await task.destroy()
        }
      }
      patterns.push({
        ...item,
        parts,
        sourcePages: parts.map((p) => p.page),
        rasterized,
        name: source.name,
        preview: '',
      })
      continue
    }
    const task = pdfjs.getDocument({ data: item.bytes.slice() })
    try {
      const doc = await task.promise
      patterns.push({
        ...item,
        sourcePages: rasterized
          ? item.sourcePages.map((n) => selected[n - 1])
          : item.sourcePages,
        rasterized,
        name: source.name,
        preview: await renderPage(doc, 1, 1200),
      })
    } finally {
      await task.destroy()
    }
  }
  return patterns
}
