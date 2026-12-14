import * as pdfjs from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { PDFDocument } from 'pdf-lib'
import type { Pattern } from './pattern'
import { preparePages, validatePageSelection } from './pages'
import type { Assembly } from './pages'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

export type PdfSource = {
  name: string
  bytes: Uint8Array
  pageCount: number
  hasLayers: boolean
  needsFlattening: boolean
  flatten: (pages: number[]) => Promise<Uint8Array>
  thumbnail: (page: number) => Promise<string>
  close: () => Promise<void>
}

async function renderPage(
  doc: pdfjs.PDFDocumentProxy,
  number: number,
  maxPixels: number,
  dpi = 144,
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
    await page.render({ canvas, viewport }).promise
    return canvas.toDataURL('image/png')
  } finally {
    canvas.width = 0
    canvas.height = 0
    page.cleanup()
  }
}

async function flattenPages(
  doc: pdfjs.PDFDocumentProxy,
  numbers: number[],
): Promise<Uint8Array> {
  const output = await PDFDocument.create()
  for (const number of numbers) {
    const original = await doc.getPage(number)
    const physical = original.getViewport({ scale: 1 })
    const png = await renderPage(doc, number, 6000, 300)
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
    const cache = new Map<number, Promise<string>>()
    let queue: Promise<unknown> = Promise.resolve()
    return {
      name: file.name,
      bytes,
      pageCount: doc.numPages,
      hasLayers: [...layers].length > 0,
      needsFlattening,
      flatten(numbers) {
        const selected = validatePageSelection(numbers, doc.numPages)
        const result = queue.then(() => flattenPages(doc, selected))
        queue = result.catch(() => {})
        return result
      },
      thumbnail(number) {
        if (!cache.has(number)) {
          const result = queue.then(() => renderPage(doc, number, 180))
          cache.set(number, result)
          queue = result.catch(() => {})
        }
        return cache.get(number)!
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
): Promise<Pattern[]> {
  if (source.hasLayers && !source.needsFlattening)
    throw new Error(
      'Flatten PDF size layers before importing. Layer selection is not supported yet.',
    )
  const selected = validatePageSelection(numbers, source.pageCount)
  const bytes = source.needsFlattening
    ? await source.flatten(selected)
    : source.bytes
  const indices = source.needsFlattening
    ? selected.map((_n, i) => i + 1)
    : selected
  const localAssembly =
    source.needsFlattening && assembly.offsets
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
            page: source.needsFlattening ? selected[part.page - 1] : part.page,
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
        rasterized: source.needsFlattening,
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
        sourcePages: source.needsFlattening
          ? item.sourcePages.map((n) => selected[n - 1])
          : item.sourcePages,
        rasterized: source.needsFlattening,
        name: source.name,
        preview: await renderPage(doc, 1, 1200),
      })
    } finally {
      await task.destroy()
    }
  }
  return patterns
}
