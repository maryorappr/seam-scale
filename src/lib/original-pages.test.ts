import { expect, it } from 'vitest'
import { PDFArray, PDFDocument, PDFRawStream, type PDFPage } from 'pdf-lib'
import { emptyDocument } from './document'
import { preparePages, DEFAULT_ASSEMBLY } from './pages'
import { documentLayouts, encodeProject, decodeProject } from './project-file'
import { exportDocument } from './export'

async function fixture() {
  const pdf = await PDFDocument.create()
  for (let i = 0; i < 4; i++) {
    const page = pdf.addPage([594, 774])
    // Distinct marks right up to the page edges catch cropping or overlays.
    page.drawLine({ start: { x: 0, y: i }, end: { x: 594, y: 774 - i } })
  }
  const selectedPages = [2, 3, 4]
  const [pattern] = await preparePages(
    await pdf.save(),
    selectedPages,
    DEFAULT_ASSEMBLY,
  )
  const project = {
    ...emptyDocument(),
    selectedPages,
    patterns: [{ ...pattern, name: 'Pattern', preview: '' }],
  }
  return { pdf: await PDFDocument.load(await pdf.save()), project }
}

function artwork(page: PDFPage) {
  const streams = page.node.Contents()
  if (!(streams instanceof PDFArray)) throw Error('Missing content')
  return streams
    .asArray()
    .map((_, i) => streams.lookup(i, PDFRawStream).getContents())
}

it('preserves all three selected pages and their exact drawing commands at 100%', async () => {
  const { pdf, project } = await fixture()
  const layout = documentLayouts(project)[0]
  expect(layout.tiles.map((t) => t.label)).toEqual(['A1', 'A2', 'B1'])
  expect(layout.originalPages).toBe(true)
  expect(layout.settings.guideStyle).toBe('none')
  const output = await exportDocument(project.patterns, [layout])
  expect(output.pages.map((p) => p.key)).toEqual(['0:A1', '0:A2', '0:B1'])
  const saved = await PDFDocument.load(output.bytes)
  expect(saved.getPageCount()).toBe(3)
  saved.getPages().forEach((page, i) => {
    expect(page.getSize()).toEqual({ width: 594, height: 774 })
    expect(artwork(page)).toEqual(artwork(pdf.getPage(i + 1)))
  })
})

it('only re-tiles untouched pages on request or when either scale changes', async () => {
  const { project } = await fixture()
  for (const fields of [
    { retileAt100: true },
    { linked: false, heightScale: '110' },
    { scale: '95' },
  ]) {
    const [layout] = documentLayouts({ ...project, ...fields })
    expect(layout.originalPages).toBeFalsy()
    expect(layout.tiles.length).toBeGreaterThan(3)
  }
  expect(
    documentLayouts({
      ...project,
      scale: '100.0',
      paper: 'A4',
      margin: '16',
      overlap: '12',
    })[0].tiles,
  ).toHaveLength(3)
})

it('keeps original-page mode and manual exclusions after saving and reloading', async () => {
  const { project, pdf } = await fixture()
  const { document } = await decodeProject(
    await encodeProject({ ...project, excludedTiles: ['0:A2'] }),
  )
  const result = await exportDocument(
    document.patterns,
    documentLayouts(document),
    document.excludedTiles,
  )
  const saved = await PDFDocument.load(result.bytes)
  expect(saved.getPageCount()).toBe(2)
  expect(artwork(saved.getPage(1))).toEqual(artwork(pdf.getPage(3)))
})
