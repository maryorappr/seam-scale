import * as pdfjs from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import type { Pattern } from './pattern'
import { preparePages } from './pages'
import type { Assembly } from './pages'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

export type PdfSource = {
  name: string
  bytes: Uint8Array
  pageCount: number
  hasLayers: boolean
  thumbnail: (page: number) => Promise<string>
  close: () => Promise<void>
}

async function renderPage(
  doc: pdfjs.PDFDocumentProxy,
  number: number,
  maxPixels: number,
): Promise<string> {
  const page = await doc.getPage(number)
  const original = page.getViewport({ scale: 1 })
  const viewport = page.getViewport({
    scale: Math.min(2, maxPixels / Math.max(original.width, original.height)),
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

export async function openPdfSource(file: File): Promise<PdfSource> {
  if (file.size > 25 * 1024 * 1024)
    throw new Error('Choose a PDF smaller than 25 MB.')
  const bytes = new Uint8Array(await file.arrayBuffer())
  const task = pdfjs.getDocument({ data: bytes.slice() })
  task.onPassword = () => {
    void task.destroy()
  }
  try {
    const doc = await task.promise
    if (doc.numPages > 1000)
      throw new Error('Choose a PDF with no more than 1,000 pages.')
    const layers = await doc.getOptionalContentConfig()
    const cache = new Map<number, Promise<string>>()
    let queue: Promise<unknown> = Promise.resolve()
    return {
      name: file.name,
      bytes,
      pageCount: doc.numPages,
      hasLayers: [...layers].length > 0,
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
        'Password-protected PDFs are not supported. Use an unlocked copy.',
      )
    throw error
  }
}

export async function importSelectedPages(
  source: PdfSource,
  numbers: number[],
  assembly: Assembly,
): Promise<Pattern[]> {
  if (source.hasLayers)
    throw new Error(
      'Flatten PDF size layers before importing. Layer selection is not supported yet.',
    )
  const prepared = await preparePages(source.bytes, numbers, assembly)
  const patterns: Pattern[] = []
  for (const item of prepared) {
    const task = pdfjs.getDocument({ data: item.bytes.slice() })
    try {
      const doc = await task.promise
      patterns.push({
        ...item,
        name: source.name,
        preview: await renderPage(doc, 1, 1200),
      })
    } finally {
      await task.destroy()
    }
  }
  return patterns
}
