import { describe, expect, it } from 'vitest'
import { unzipSync, zipSync, strFromU8, strToU8 } from 'fflate'
import { PDFDocument } from 'pdf-lib'
import { emptyDocument } from './document'
import { demoPattern, materializePattern } from './pattern'
import { encodeProject, decodeProject, documentLayouts } from './project-file'
import { preparePages } from './pages'
import { gridGeometry } from './grid'
import { change, undo, redo, HISTORY_LIMIT } from './history'
import type { History } from './history'
import type { PdfSource } from './import'
import { scanProposal, transformScan } from './scan'

async function fixture() {
  const pattern = await demoPattern()
  const source = { name: 'original.pdf', bytes: pattern.bytes } as PdfSource
  const parts = (
    await preparePages(pattern.bytes, [1], {
      mode: 'grid',
      columns: 1,
      rows: 1,
      overlap: 0,
      trim: 0,
    })
  )[0]
  return {
    ...emptyDocument(),
    source,
    patterns: [{ ...pattern, ...parts }],
    selectedPages: [1],
    assembly: {
      mode: 'grid' as const,
      columns: 1,
      rows: 1,
      overlap: 0,
      trim: 0,
    },
    scale: '125',
    guideDarkness: 80,
    excludedTiles: ['0:A2'],
    includedTiles: ['0:B2'],
    layerVisibility: { '10R': false },
    pieces: [
      {
        id: 'belly',
        name: 'Belly',
        patternIndex: 0,
        region: { x: 10, y: 20, width: 100, height: 200 },
        notes: 'Cut on fold',
      },
    ],
  }
}
describe('portable versioned projects', () => {
  it('reopens calibrated, straightened artwork with the same dimensions and original scan', async () => {
    const { bytes: original, ...demo } = await demoPattern()
    const provisional = {
      ...demo,
      bytes: original,
      scan: {
        original,
        width: demo.width,
        height: demo.height,
        factor: 1,
        angle: 0,
        calibrated: false,
      },
    }
    const reference = [
      { x: 40, y: 40 },
      { x: 200, y: 80 },
    ]
    const calibrated = await transformScan(
      provisional,
      scanProposal(provisional.scan, reference, 100),
    )
    const factor = 100 / Math.hypot(160, 40)
    const straightened = await transformScan(
      calibrated,
      scanProposal(
        calibrated.scan,
        reference.map(({ x, y }) => ({ x: x * factor, y: y * factor })),
        undefined,
      ),
    )
    const originalDocument = { ...emptyDocument(), patterns: [straightened] }
    const { document, source } = await decodeProject(
      await encodeProject(originalDocument),
    )
    const reopened = document.patterns[0]
    expect(source).toBeNull()
    expect(reopened.scan).toEqual(straightened.scan)
    expect(reopened.scan?.factor).toBeCloseTo(factor)
    expect(reopened.scan?.angle).toBeCloseTo(-14.036243)
    expect(reopened.scan?.calibrated).toBe(true)
    expect(reopened.bytes).toEqual(straightened.bytes)
    expect(documentLayouts(document)).toEqual(documentLayouts(originalDocument))
    expect(reopened.width).toBeCloseTo(straightened.width)
    expect(reopened.height).toBeCloseTo(straightened.height)
  })

  it('round trips source bytes, placements, units/settings, layers, sheet overrides, and named pieces', async () => {
    const original = await fixture()
    const decoded = await decodeProject(await encodeProject(original))
    expect(decoded.source?.bytes).toEqual(original.source.bytes)
    expect(decoded.document.scale).toBe('125')
    expect(decoded.document.guideDarkness).toBe(80)
    expect(decoded.document.pieces).toEqual(original.pieces)
    expect(decoded.document.layerVisibility).toEqual(original.layerVisibility)
    expect(decoded.document.includedTiles).toEqual(original.includedTiles)
    expect(decoded.document.excludedTiles).toEqual(original.excludedTiles)
    expect(decoded.document.patterns[0].parts?.[0].bytes).toEqual(
      original.patterns[0].parts?.[0].bytes,
    )
    expect(decoded.document.patterns[0].preview).toBe('')
    const materialized = await materializePattern(decoded.document.patterns[0])
    expect(
      (await PDFDocument.load(materialized.bytes)).getPage(0).getWidth(),
    ).toBeCloseTo((280 * 72) / 25.4)
  })
  it('preserves dedicated sheets for old projects and inline squares for new ones', async () => {
    const original = await encodeProject(await fixture())
    expect((await decodeProject(original)).document.separateCalibration).toBe(
      false,
    )
    const files = unzipSync(original)
    const m = JSON.parse(strFromU8(files['project.json']))
    delete m.settings.retileAt100
    delete m.settings.separateCalibration
    files['project.json'] = strToU8(JSON.stringify(m))
    expect((await decodeProject(zipSync(files))).document.retileAt100).toBe(
      true,
    )
    expect(
      (await decodeProject(zipSync(files))).document.separateCalibration,
    ).toBe(true)
  })
  it('preserves the print layout flags of saved projects independently of defaults', async () => {
    const project = await fixture()
    for (const retileAt100 of [false, true])
      for (const keepSheets of [false, true]) {
        const bytes = await encodeProject({
          ...project,
          retileAt100,
          keepSheets,
        })
        const restored = await decodeProject(bytes)
        expect(restored.document).toMatchObject({ retileAt100, keepSheets })
        expect(documentLayouts(restored.document)[0].tiles).toEqual(
          documentLayouts({ ...project, retileAt100, keepSheets })[0].tiles,
        )
      }
  })
  it('deduplicates assets and stores no absolute paths, workers, preview images, or undo history', async () => {
    const doc = await fixture()
    doc.patterns.push(doc.patterns[0])
    const files = unzipSync(await encodeProject(doc))
    const manifest = JSON.parse(strFromU8(files['project.json']))
    expect(
      Object.keys(files).filter((k) => k.startsWith('assets/')),
    ).toHaveLength(2)
    expect(manifest.version).toBe(1)
    expect(manifest.patterns[0].bytes).toBeUndefined()
    expect(manifest.patterns[0].preview).toBeUndefined()
    expect(manifest.history).toBeUndefined()
    expect(Object.keys(manifest.source)).toEqual(['name', 'asset'])
  })
  it('opens pre-detection projects without changing the layout or manual pieces', async () => {
    const original = await fixture()
    const files = unzipSync(await encodeProject(original))
    const manifest = JSON.parse(strFromU8(files['project.json']))
    delete manifest.settings.printLayout
    files['project.json'] = strToU8(JSON.stringify(manifest))
    const { document } = await decodeProject(zipSync(files))
    expect(document.printLayout).toBe('standard')
    expect(documentLayouts(document)).toEqual(documentLayouts(original))
    expect(document.pieces).toEqual(original.pieces)
    expect(document.patterns[0].autoJoin).toBeUndefined()
  })
  it.each([
    'version',
    'checksum',
    'region',
    'settings',
    'path',
    'dimensions',
    'layout',
    'join',
    'removed',
    'detected',
  ])('rejects invalid %s without a usable document', async (kind) => {
    const files = unzipSync(await encodeProject(await fixture()))
    const m = JSON.parse(strFromU8(files['project.json']))
    if (kind === 'version') m.version = 99
    if (kind === 'layout') m.settings.printLayout = 'unsupported'
    if (kind === 'join') m.patterns[0].autoJoin = 'false'
    if (kind === 'removed') m.pieces[0].removed = 'false'
    if (kind === 'detected') m.pieces[0].detected = 1
    if (kind === 'region') m.pieces[0].region.width = -1
    if (kind === 'settings') m.settings.guideDarkness = 999
    if (kind === 'dimensions') m.patterns[0].parts[0].width = 999
    if (kind === 'path') files['../../outside.pdf'] = strToU8('bad')
    if (kind === 'checksum') files[m.patterns[0].parts[0].asset][10] ^= 1
    files['project.json'] = strToU8(JSON.stringify(m))
    await expect(decodeProject(zipSync(files))).rejects.toThrow()
  })
  it('rejects truncated archives and oversized expanded entries', async () => {
    const bytes = await encodeProject(await fixture())
    await expect(decodeProject(bytes.subarray(0, 30))).rejects.toThrow()
    const files = unzipSync(bytes)
    const archive = zipSync(files)
    for (let i = 0; i < archive.length - 28; i++)
      if (
        archive[i] === 0x50 &&
        archive[i + 1] === 0x4b &&
        archive[i + 2] === 1 &&
        archive[i + 3] === 2
      ) {
        new DataView(archive.buffer).setUint32(i + 24, 400 * 1024 * 1024, true)
        break
      }
    await expect(decodeProject(archive)).rejects.toThrow()
  })
})
describe('document undo/redo', () => {
  it('keeps asset identity, restores complete atomic edits, and clears redo after a new edit', async () => {
    const initial = await fixture()
    let h: History<typeof initial> = { past: [], present: initial, future: [] }
    const next = {
      ...initial,
      scale: '175',
      assembly: { ...initial.assembly, columns: 1 },
    }
    h = change(h, next)
    expect(h.present.patterns[0].parts![0].bytes).toBe(
      initial.patterns[0].parts![0].bytes,
    )
    expect(undo(h).present).toBe(initial)
    expect(redo(undo(h)).present).toBe(next)
    expect(change(undo(h), { ...initial, scale: '150' }).future).toEqual([])
  })
  it('coalesces a gesture, bounds memory, and handles empty undo/redo', () => {
    let h: History<number> = { past: [], present: 0, future: [] }
    expect(undo(h)).toBe(h)
    expect(redo(h)).toBe(h)
    h = change(h, 1)
    h = change(h, 2, true)
    expect(undo(h).present).toBe(0)
    for (let i = 3; i < 200; i++) h = change(h, i)
    expect(h.past).toHaveLength(HISTORY_LIMIT)
  })
})
describe('deferred PDF composition', () => {
  it('updates geometry without rebuilding assets, caches export composition, and uses the new bounds', async () => {
    const doc = await fixture()
    const pattern = doc.patterns[0]
    const options = { ...doc.assembly, offsets: { 1: { x: 20, y: 10 } } }
    const geometry = gridGeometry(pattern.parts!, options)
    const moved = {
      ...pattern,
      width: geometry.width,
      height: geometry.height,
      parts: geometry.parts,
      assembly: options,
    }
    expect(moved.bytes).toBe(pattern.bytes)
    expect(moved.parts[0].bytes).toBe(pattern.parts![0].bytes)
    const first = materializePattern(moved)
    expect(materializePattern(moved)).toBe(first)
    expect(
      (await PDFDocument.load((await first).bytes)).getPage(0).getWidth(),
    ).toBeCloseTo((300 * 72) / 25.4)
    expect(documentLayouts({ ...doc, patterns: [moved] })[0].width).toBe(375)
  })
})

it('reads an earlier archive and writes it with the current identifier', async () => {
  const files = unzipSync(await encodeProject(await fixture()))
  const old = JSON.parse(strFromU8(files['project.json']))
  expect(old.format).toBe('seam-and-scale')
  old.format = 'stitchscale'
  files['project.json'] = strToU8(JSON.stringify(old))
  const { document } = await decodeProject(zipSync(files))
  const saved = unzipSync(await encodeProject(document))
  expect(JSON.parse(strFromU8(saved['project.json'])).format).toBe(
    'seam-and-scale',
  )
})
