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

import { inkContours, simplify } from './contours'
import { outlineBounds } from './piece-artwork'
import { isPageFurniture } from './page-furniture'
import type { CanvasPoint } from './measurement'
type PageLines = {
  width: number
  height: number
  solid: Segment[]
  references: Segment[]
  dashed: Segment[]
  captions: { point: CanvasPoint; label: string }[]
  text: CanvasPoint[][]
  hasImage: boolean
}
const vectorPages = new WeakMap<Uint8Array, Promise<PageLines>>()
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
      return await readLinework(page)
    } finally {
      await task.destroy()
    }
  })()
  vectorPages.set(bytes, promise)
  promise.catch(() => vectorPages.delete(bytes))
  return promise
}

// Read drawing operators from the original page, independently of the bitmap
// used for printing a normalized PDF. Work in the rotated crop-box viewport.
type LayerConfig = Awaited<
  ReturnType<pdfjs.PDFDocumentProxy['getOptionalContentConfig']>
>
async function readLinework(
  page: pdfjs.PDFPageProxy,
  layers?: LayerConfig,
): Promise<PageLines> {
  const viewport = page.getViewport({ scale: 1 })
  const width = (viewport.width * 25.4) / 72,
    height = (viewport.height * 25.4) / 72
  const { fnArray, argsArray } = await page.getOperatorList()
  let matrix = new DOMMatrix(viewport.transform)
  const tests: CanvasPoint[] = []
  const captions: PageLines['captions'] = []
  if (!layers && fnArray.includes(pdfjs.OPS.showText)) {
    for (const item of (await page.getTextContent()).items) {
      if (!('str' in item)) continue
      const p = matrix.transformPoint(
        new DOMPoint(item.transform[4], item.transform[5]),
      )
      const point = { x: p.x / viewport.width, y: p.y / viewport.height }
      if (
        /(test|calibration|measure|check|scale)\s*(square|box|this)/i.test(
          item.str,
        )
      )
        tests.push(point)
      const label = item.str
        .trim()
        .replace(/\s+[\p{Cc}(][A-Z0-9]+[\p{Cc})]$/u, '')
      if (
        /^[A-Z]{3,}(?: [A-Z]{2,}){0,4}$/.test(label) &&
        !/^(?:NAP|STRETCH|GRAIN|GRAINLINE|FOLD|PLACE|CUT|SEAM|PATTERN|TEST|PRINT|SCALE|PAGE|GLUE)\b/.test(
          label,
        )
      )
        captions.push({
          point,
          label: label
            .toLowerCase()
            .replace(/\b[a-z]/g, (c) => c.toUpperCase()),
        })
    }
  }
  const saved: { matrix: DOMMatrix; dash: boolean; pale: boolean }[] = []
  let pale = false
  const guides: Segment[] = []
  const fills: Segment[][] = []
  const squares: Segment[][] = []
  let fillSize = 0
  let smallFills = 0
  let dash = false
  const lines: Segment[] = []
  const dashed: Segment[] = []
  const references: Segment[] = []
  let visible = true,
    hasImage = false
  const groups: boolean[] = []
  const limit = 100_000
  for (let i = 0; i < fnArray.length; i++) {
    const op = fnArray[i]
    const args = argsArray[i]
    if (
      op === pdfjs.OPS.beginMarkedContentProps ||
      op === pdfjs.OPS.beginMarkedContent
    ) {
      groups.push(visible)
      if (layers && args?.[0] === 'OC' && args[1])
        visible = visible && layers.isVisible(args[1])
    } else if (op === pdfjs.OPS.endMarkedContent) visible = groups.pop() ?? true
    if (
      visible &&
      (op === pdfjs.OPS.paintImageXObject ||
        op === pdfjs.OPS.paintInlineImageXObject)
    )
      hasImage = true
    if (
      op === pdfjs.OPS.save ||
      op === pdfjs.OPS.paintFormXObjectBegin ||
      op === pdfjs.OPS.beginGroup
    ) {
      saved.push({ matrix, dash, pale })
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
      const restored = saved.pop()
      if (restored) {
        matrix = restored.matrix
        dash = restored.dash
        pale = restored.pale
      }
    } else if (op === pdfjs.OPS.setStrokeRGBColor) {
      const color = Number.parseInt(args[0].slice(1), 16)
      const rgb = [color >> 16, (color >> 8) & 255, color & 255]
      pale =
        Math.min(...rgb) >= 170 && Math.max(...rgb) - Math.min(...rgb) <= 10
    } else if (op === pdfjs.OPS.setDash) {
      dash = !!args[0]?.length
    } else if (op === pdfjs.OPS.setGState && Array.isArray(args?.[0])) {
      for (const [key, value] of args[0])
        if (key === 'D') dash = !!value[0]?.length
    } else if (op === pdfjs.OPS.transform) {
      matrix = matrix.multiply(new DOMMatrix(args))
    } else if (
      visible &&
      op === pdfjs.OPS.constructPath &&
      vectorPaint.has(args?.[0])
    ) {
      const data = args[1]?.[0]
      if (data instanceof Float32Array) {
        const path: Segment[] = []
        pathSegments(
          data,
          (x, y) => {
            const p = matrix.transformPoint(new DOMPoint(x, y))
            return { x: p.x / viewport.width, y: p.y / viewport.height }
          },
          path,
          limit,
        )
        if (!isPageFurniture(path, width, height, tests)) {
          const fill =
            args[0] === pdfjs.OPS.fill || args[0] === pdfjs.OPS.eoFill
          if (path.length && (fill || path.length <= 8)) {
            const box = outlineBounds(path.flat())
            const w = box.width * width,
              h = box.height * height
            if (fill && Math.max(w, h) <= 10) {
              if (Math.max(w, h) <= 4) smallFills++
              fills.push(path)
              fillSize += path.length
              if (fillSize > 700000)
                throw Error(
                  'Too much filled artwork. Select a simpler pattern page.',
                )
              continue
            }
            // A print check may be a few percent off its nominal size.
            if (
              !dash &&
              path.length <= 8 &&
              Math.abs(w - h) < 0.5 &&
              [25.4, 50.8, 100].some(
                (size) => Math.abs(size - w) < size * 0.03,
              ) &&
              path.every(
                ([a, b]) =>
                  Math.abs(a.x - b.x) < 0.0005 || Math.abs(a.y - b.y) < 0.0005,
              )
            ) {
              squares.push(path)
              if (squares.length > 500)
                throw Error('Too many square outlines on this page.')
              continue
            }
          }
          const target = dash ? dashed : pale && !fill ? guides : lines
          for (const line of path) target.push(line)
        } else if (tests.length && !isPageFurniture(path, width, height, [])) {
          // Keep labelled test squares available to Trace, but never auto-cut them.
          references.push(...path)
        }
      }
      if (
        lines.length >= limit ||
        guides.length >= limit ||
        dashed.length >= limit ||
        references.length >= limit
      )
        throw Error('Too many vector segments. Select fewer pattern pages.')
    }
  }
  let text: CanvasPoint[][] = []
  if (fnArray.includes(pdfjs.OPS.showText)) {
    const canvas = document.createElement('canvas')
    const view = page.getViewport({
      scale: Math.min(3, 3000 / Math.max(viewport.width, viewport.height)),
    })
    canvas.width = Math.ceil(view.width)
    canvas.height = Math.ceil(view.height)
    try {
      await page.render({
        canvas,
        viewport: view,
        optionalContentConfigPromise: layers
          ? Promise.resolve(layers)
          : undefined,
        // The renderer can omit cached font dependencies, shifting indices
        // relative to the earlier getOperatorList() result.
        operationsFilter: (i, rendered) =>
          ![
            pdfjs.OPS.constructPath,
            pdfjs.OPS.paintImageXObject,
            pdfjs.OPS.paintInlineImageXObject,
          ].includes(rendered.fnArray[i]),
      }).promise
      text = inkContours(
        canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
          .data,
        canvas.width,
        canvas.height,
        1 / view.width,
        1 / view.height,
      )
    } finally {
      canvas.width = 0
    }
  }
  // Some pattern PDFs convert every letter to a filled compound path.
  // Keep glyphs out of the cutting graph, including their counters.
  const outlinedText = smallFills >= 30 && lines.length > 0
  if (outlinedText) {
    for (const path of fills) {
      let start = 0
      for (let i = 0; i < path.length; i++) {
        if (path[i + 1]?.[0] === path[i][1]) continue
        const ring = simplify(
          path
            .slice(start, i + 1)
            .map(([a]) => a)
            .concat(path[i][1]),
          0.025 / Math.max(width, height),
        )
        if (ring.length >= 3) text.push(ring)
        start = i + 1
      }
    }
  } else {
    if (lines.length + fillSize + guides.length >= limit)
      throw Error('Too many vector segments. Select fewer pattern pages.')
    for (const path of fills) for (const line of path) lines.push(line)
  }
  for (const path of squares) {
    const box = outlineBounds(path.flat())
    const labelled =
      outlinedText &&
      fills.filter(
        ([[p]]) =>
          p.x > box.x &&
          p.x < box.x + box.width &&
          p.y > box.y &&
          p.y < box.y + box.height,
      ).length >= 12
    const target = labelled ? references : lines
    target.push(...path)
  }
  // Pale placement guides often touch a dark applique at its vertices.
  // Leave them available for tracing without merging the two contours.
  const guideTarget = outlinedText ? references : lines
  for (const line of guides) guideTarget.push(line)
  return {
    width,
    height,
    solid: lines,
    references,
    dashed,
    text,
    hasImage,
    captions,
  }
}

export async function patternVectors(
  pattern: Pattern,
  pdf?: PdfSource | null,
  visibility: Record<string, boolean> = {},
) {
  const parts = pattern.parts ?? [
    { ...pattern, x: 0, y: 0, page: pattern.sourcePages?.[0] ?? 1 },
  ]
  const cuts = seamCuts(parts, pattern.assembly?.seams)
  const result = []
  for (const part of parts) {
    // The embedded single-page PDF can be a flattened copy. Recover the
    // original paths using the same layer visibility as the page preview.
    const original =
      pattern.rasterized &&
      !pattern.scan &&
      pattern.sourcePages?.includes(part.page)
        ? await pdf?.linework?.(part.page, visibility)
        : undefined
    const source = original ?? (await vectorPage(part.bytes))
    const trimX = original ? (source.width - part.width) / 2 : 0
    const trimY = original ? (source.height - part.height) / 2 : 0
    const map = (p: CanvasPoint) => ({
      x: part.x + p.x * (part.width + 2 * trimX) - trimX,
      y: part.y + p.y * (part.height + 2 * trimY) - trimY,
    })
    const hidden = cuts.get(part.page) ?? []
    function project([a, b]: Segment) {
      let visible = clipSegment([map(a), map(b)], part)
      for (const cut of hidden)
        visible = visible.flatMap((line) => clipSegment(line, cut, true))
      return visible
    }
    const text = source.text
      .map((r) => r.map(map))
      .filter((ring) => {
        const p = ring[0]
        return (
          p.x >= part.x &&
          p.x <= part.x + part.width &&
          p.y >= part.y &&
          p.y <= part.y + part.height &&
          !hidden.some(
            (c) =>
              p.x >= c.x &&
              p.x < c.x + c.width &&
              p.y >= c.y &&
              p.y < c.y + c.height,
          )
        )
      })
    result.push({
      part,
      captions: source.captions
        .map(({ point, label }) => ({ point: map(point), label }))
        .filter(
          ({ point: p }) =>
            p.x >= part.x &&
            p.y >= part.y &&
            p.x <= part.x + part.width &&
            p.y <= part.y + part.height,
        ),
      solid: source.solid.flatMap(project),
      references: source.references.flatMap(project),
      dashed: source.dashed.flatMap(project),
      text,
      raw: source.solid.map(([a, b]): Segment => [map(a), map(b)]),
      hasImage: source.hasImage,
    })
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
  linework?: (
    number: number,
    visibility: Record<string, boolean>,
  ) => Promise<PageLines>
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
    const linework = new Map<string, Promise<PageLines>>()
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
      linework(number, visibility) {
        const key = number + ':' + JSON.stringify(visibility)
        const cached = linework.get(key)
        if (cached) return cached
        const result = queue.then(async () => {
          const page = await doc.getPage(number)
          try {
            const config = [...layers].length
              ? await doc.getOptionalContentConfig()
              : undefined
            if (config)
              for (const [id, visible] of Object.entries(visibility)) {
                if (config.getGroup(id))
                  config.setVisibility(id, visible, false)
              }
            return await readLinework(page, config)
          } finally {
            page.cleanup()
          }
        })
        if (linework.size >= 32) linework.delete(linework.keys().next().value!)
        linework.set(key, result)
        result.catch(() => linework.delete(key))
        queue = result.catch(() => {})
        return result
      },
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
