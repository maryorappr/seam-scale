import * as pdfjs from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { PDFDocument } from 'pdf-lib'
import { MM_TO_PT } from './layout'
import type { Pattern } from './pattern'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

export async function importPattern(file: File): Promise<Pattern> {
  if (file.size > 25 * 1024 * 1024)
    throw new Error('Choose a PDF smaller than 25 MB for this starter.')
  const bytes = new Uint8Array(await file.arrayBuffer())
  const task = pdfjs.getDocument({ data: bytes.slice() })
  task.onPassword = () => {
    void task.destroy()
  }
  try {
    const doc = await task.promise
    if (doc.numPages !== 1)
      throw new Error(
        'Choose a single-page PDF. Multi-page assembly is planned for Phase 2.',
      )
    const layers = await doc.getOptionalContentConfig()
    if ([...layers].length)
      throw new Error(
        'Flatten your PDF size layers before import. Layer selection is planned for Phase 2.',
      )
    const page = await doc.getPage(1)
    const [x, y] = page.view
    if (page.rotate !== 0 || x !== 0 || y !== 0 || page.userUnit !== 1)
      throw new Error(
        'This PDF uses rotation, a crop offset, or custom units. Normalize it before importing into this starter.',
      )
    // Compare crop/media boxes through pdf-lib as well: a zero-origin CropBox can still crop the MediaBox.
    const original = await PDFDocument.load(bytes)
    const originalPage = original.getPage(0)
    const media = originalPage.getMediaBox()
    const crop = originalPage.getCropBox()
    if (
      [media.x, media.y].some((v) => v !== 0) ||
      crop.x !== media.x ||
      crop.y !== media.y ||
      crop.width !== media.width ||
      crop.height !== media.height
    )
      throw new Error(
        'Cropped PDFs are not supported yet. Export a normalized single-page PDF first.',
      )
    const viewport = page.getViewport({ scale: 1 })
    const renderViewport = page.getViewport({
      scale: Math.min(2, 1500 / Math.max(viewport.width, viewport.height)),
    })
    const canvas = document.createElement('canvas')
    canvas.width = Math.ceil(renderViewport.width)
    canvas.height = Math.ceil(renderViewport.height)
    await page.render({ canvas, viewport: renderViewport }).promise
    return {
      name: file.name,
      width: viewport.width / MM_TO_PT,
      height: viewport.height / MM_TO_PT,
      bytes,
      preview: canvas.toDataURL('image/png'),
    }
  } catch (error) {
    if (error instanceof Error && /password|destroyed/i.test(error.message))
      throw new Error(
        'Password-protected PDFs are not supported. Use an unlocked copy.',
      )
    throw error
  } finally {
    await task.destroy()
  }
}
