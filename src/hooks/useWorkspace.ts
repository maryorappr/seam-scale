import { useEffect, useRef, useState } from 'react'
import { makeLayout } from '../lib/layout'
import type { Layout, Paper, Settings } from '../lib/layout'
import { demoPattern } from '../lib/pattern'
import type { Pattern } from '../lib/pattern'
import { exportPatterns, exportDocument } from '../lib/export'
import type { ExportDocument } from '../lib/export'
import { DEFAULT_ASSEMBLY } from '../lib/pages'
import type { Assembly } from '../lib/pages'
import type { PdfSource } from '../lib/import'
import { composeGrid, moveGridCell } from '../lib/grid'

import { fromMm } from '../lib/units'
import type { Unit } from '../lib/units'
import { DEFAULT_CALIBRATION_MM } from '../lib/calibration'
export function useWorkspace() {
  const [patterns, setPatterns] = useState<Pattern[]>([])
  const [activePattern, setActivePattern] = useState(0)
  const pattern = patterns[activePattern] ?? null
  const [source, setSource] = useState<PdfSource | null>(null)
  const [selectedPages, setSelectedPages] = useState<number[]>([])
  const [assembly, setAssembly] = useState<Assembly>(DEFAULT_ASSEMBLY)
  const [selection, setSelection] = useState<{
    source: PdfSource
    pages: number[]
    assembly: Assembly
  } | null>(null)
  const sources = useRef(new Set<PdfSource>())
  const [scale, setScale] = useState('100')
  const [heightScale, setHeightScale] = useState('100')
  const [linked, setLinked] = useState(true)
  const [unit, setUnit] = useState<Unit>('mm')
  const [guideStyle, setGuideStyle] =
    useState<Settings['guideStyle']>('corners')
  const [guideSize, setGuideSize] = useState(2)
  const [guideDarkness, setGuideDarkness] = useState(50)
  const [highlightPages, setHighlightPages] = useState(false)
  const [showLabels, setShowLabels] = useState(true)
  const [calibrationPreset, setCalibrationPreset] = useState('2in')
  const [calibrationSize, setCalibrationSize] = useState(
    String(DEFAULT_CALIBRATION_MM),
  )
  const [includeCalibration, setIncludeCalibration] = useState(true)
  const [editingPages, setEditingPages] = useState(true)
  const [snapPages, setSnapPages] = useState(true)
  const [skipBlank, setSkipBlank] = useState(false)
  const [pdfPreview, setPdfPreview] = useState<{
    document: ExportDocument
    patterns: Pattern[]
    layouts: Layout[]
    excluded: string[]
    blankKeys: string[]
  } | null>(null)
  const [paper, setPaper] = useState<Paper>('Letter')
  const [landscape, setLandscape] = useState(false)
  const [margin, setMargin] = useState('10')
  const [overlap, setOverlap] = useState('10')
  const [zoom, setZoom] = useState(100)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    let active = true
    const openedSources = sources.current
    demoPattern()
      .then((p) => {
        if (active) setPatterns([p])
      })
      .catch(() => {
        if (active) setError('Could not load the demo. Refresh to try again.')
      })
    return () => {
      active = false
      for (const doc of openedSources) void doc.close()
      openedSources.clear()
    }
  }, [])

  let layouts: Layout[] = []
  let layoutError = ''
  if (pattern) {
    try {
      layouts = patterns.map((item) =>
        makeLayout(item.width, item.height, {
          scale: Number(scale) / 100,
          scaleY: Number(linked ? scale : heightScale) / 100,
          unit,
          guideStyle,
          guideSize,
          guideDarkness,
          showLabels,
          calibrationSize: Number(calibrationSize),
          includeCalibration,
          paper,
          landscape,
          margin: Number(margin),
          overlap: Number(overlap),
        }),
      )
      if (layouts.reduce((sum, item) => sum + item.tiles.length, 0) > 200)
        throw new Error(
          'The selected templates exceed 200 printed tiles in total. Reduce the scale or select fewer pages.',
        )
    } catch (e) {
      layoutError =
        e instanceof Error ? e.message : 'Check your layout settings.'
      layouts = []
    }
  }
  const layout = layouts[activePattern] ?? null
  const tileCount = layouts.reduce((sum, item) => sum + item.tiles.length, 0)

  function closeSource(doc: PdfSource) {
    sources.current.delete(doc)
    void doc.close()
  }

  function commitSelection(
    doc: PdfSource,
    pages: number[],
    options: Assembly,
    next: Pattern[],
  ) {
    if (source !== doc) {
      if (source) closeSource(source)
      setScale('100')
      setHeightScale('100')
    }
    setSource(doc)
    setSelectedPages(pages)
    setAssembly({
      ...options,
      rows: options.rows ?? Math.ceil(pages.length / options.columns),
    })
    setPatterns(next)
    setActivePattern(0)
    setSelection(null)
    setMessage(
      `${pages.length} template page${pages.length === 1 ? '' : 's'} ready. Unselected PDF pages will not be printed.${next.some((p) => p.rasterized) ? ' This PDF was imported as high-resolution images; physical dimensions are preserved.' : ''}`,
    )
  }

  async function load(file: File) {
    setBusy(true)
    setError('')
    setMessage('Opening PDF…')
    let opened: PdfSource | undefined
    try {
      const { openPdfSource, importSelectedPages } =
        await import('../lib/import')
      opened = await openPdfSource(file)
      sources.current.add(opened)
      if (opened.pageCount === 1) {
        const options = { ...DEFAULT_ASSEMBLY, columns: 1, rows: 1 }
        const next = await importSelectedPages(opened, [1], options)
        commitSelection(opened, [1], options, next)
      } else {
        setSelection({ source: opened, pages: [], assembly: DEFAULT_ASSEMBLY })
        setMessage('Choose the template pages you want to use.')
      }
    } catch (e) {
      if (opened) closeSource(opened)
      setError(e instanceof Error ? e.message : 'Could not open this PDF.')
      setMessage('')
    } finally {
      setBusy(false)
    }
  }

  async function applySelection(pages: number[], options: Assembly) {
    if (!selection) return
    setBusy(true)
    setError('')
    try {
      const { importSelectedPages } = await import('../lib/import')
      const next = await importSelectedPages(selection.source, pages, options)
      commitSelection(selection.source, pages, options, next)
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'Could not prepare the selected pages.',
      )
    } finally {
      setBusy(false)
    }
  }

  function cancelSelection() {
    if (selection && selection.source !== source) closeSource(selection.source)
    setSelection(null)
    setError('')
    setMessage('Page selection canceled. Your previous pattern is still open.')
  }

  async function reflow(options: Assembly) {
    if (!pattern?.parts || busy) return
    setBusy(true)
    setError('')
    try {
      const next = await composeGrid(pattern.parts, options)
      if (!layout)
        throw new Error(
          'Correct the paper and sizing settings before changing the grid.',
        )
      const proposed = makeLayout(next.width, next.height, layout.settings)
      if (
        layouts.reduce(
          (sum, item, i) =>
            sum +
            (i === activePattern ? proposed.tiles.length : item.tiles.length),
          0,
        ) > 200
      )
        throw new Error(
          'That grid would exceed 200 printed sheets. Reduce the grid, scale, or margins. Your arrangement has not changed.',
        )
      setPatterns((current) =>
        current.map((item, i) =>
          i === activePattern ? { ...item, ...next } : item,
        ),
      )
      setAssembly(options)
      setMessage(
        'Pattern arrangement updated. The printable PDF uses these page positions.',
      )
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update the grid.')
    } finally {
      setBusy(false)
    }
  }

  function movePage(page: number, dx: number, dy: number) {
    if (!pattern?.parts || busy) return
    try {
      void reflow(
        moveGridCell(pattern.parts, assembly, page, dx, dy, snapPages),
      )
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not move that page.')
    }
  }

  const displayNumber = (mm: number) =>
    Number(fromMm(mm, unit).toFixed(unit === 'in' || unit === 'ft' ? 4 : 2))

  async function download() {
    if (!pattern || !layout || selection || pdfPreview) return
    setBusy(true)
    setError('')
    setMessage('Preparing printable PDF…')
    try {
      const excluded = skipBlank
        ? await (
            await import('../lib/pdf-preview')
          ).findBlankTiles(patterns, layouts)
        : []
      await saveGenerated(await exportPatterns(patterns, layouts, excluded))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Export failed.')
      setMessage('')
    } finally {
      setBusy(false)
    }
  }

  async function saveGenerated(bytes: Uint8Array): Promise<boolean> {
    if (window.stitchscale) {
      const saved = await window.stitchscale.savePdf(bytes)
      setMessage(
        saved
          ? `Saved ${saved.name}. Print at 100% / Actual Size.`
          : 'Save canceled. Your pattern is still open.',
      )
      return !!saved
    }
    const url = URL.createObjectURL(
      new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }),
    )
    const link = document.createElement('a')
    link.href = url
    link.download = 'stitchscale-pattern.pdf'
    document.body.append(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
    setMessage('PDF exported. Print at 100% / Actual Size.')
    return true
  }

  async function openPdfPreview() {
    if (!layout || busy) return
    setBusy(true)
    setError('')
    setMessage(
      skipBlank
        ? 'Checking artwork for blank sheets…'
        : 'Preparing PDF preview…',
    )
    try {
      const excluded = skipBlank
        ? await (
            await import('../lib/pdf-preview')
          ).findBlankTiles(patterns, layouts)
        : []
      const document = await exportDocument(patterns, layouts, excluded)
      setPdfPreview({
        document,
        patterns: [...patterns],
        layouts: [...layouts],
        excluded,
        blankKeys: excluded,
      })
      setMessage('PDF preview ready. Save uses exactly the PDF shown here.')
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Could not prepare the PDF preview.',
      )
      setMessage('')
    } finally {
      setBusy(false)
    }
  }

  async function excludePreviewSheet(key: string, exclude: boolean) {
    if (!pdfPreview || busy) return
    setBusy(true)
    setError('')
    try {
      const excluded = exclude
        ? [...new Set([...pdfPreview.excluded, key])]
        : pdfPreview.excluded.filter((item) => item !== key)
      const document = await exportDocument(
        pdfPreview.patterns,
        pdfPreview.layouts,
        excluded,
      )
      setPdfPreview({ ...pdfPreview, document, excluded })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update the PDF.')
    } finally {
      setBusy(false)
    }
  }

  async function savePdfPreview() {
    if (!pdfPreview || busy) return
    setBusy(true)
    setError('')
    try {
      if (await saveGenerated(pdfPreview.document.bytes)) setPdfPreview(null)
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Could not save the preview PDF.',
      )
    } finally {
      setBusy(false)
    }
  }

  async function open() {
    if (!window.stitchscale) {
      input.current?.click()
      return
    }
    setBusy(true)
    setError('')
    setMessage('Choose a pattern PDF…')
    try {
      const selected = await window.stitchscale.openPdf()
      if (selected) {
        await load(
          new File([new Uint8Array(selected.bytes)], selected.name, {
            type: 'application/pdf',
          }),
        )
      } else {
        setMessage('Open canceled. Your pattern is still open.')
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not open this PDF.')
      setMessage('')
    } finally {
      setBusy(false)
    }
  }

  useEffect(() =>
    window.stitchscale?.onCommand((command) => {
      if (busy || selection || pdfPreview) return
      if (command === 'open') void open()
      if (command === 'export') void download()
    }),
  )

  return {
    patterns,
    activePattern,
    setActivePattern,
    pattern,
    source,
    selectedPages,
    assembly,
    selection,
    setSelection,
    scale,
    setScale,
    heightScale,
    setHeightScale,
    linked,
    setLinked,
    unit,
    setUnit,
    guideStyle,
    setGuideStyle,
    guideSize,
    setGuideSize,
    guideDarkness,
    setGuideDarkness,
    highlightPages,
    setHighlightPages,
    showLabels,
    setShowLabels,
    calibrationPreset,
    setCalibrationPreset,
    calibrationSize,
    setCalibrationSize,
    includeCalibration,
    setIncludeCalibration,
    editingPages,
    setEditingPages,
    snapPages,
    setSnapPages,
    skipBlank,
    setSkipBlank,
    pdfPreview,
    setPdfPreview,
    paper,
    setPaper,
    landscape,
    setLandscape,
    margin,
    setMargin,
    overlap,
    setOverlap,
    zoom,
    setZoom,
    busy,
    message,
    error,
    setError,
    input,
    layouts,
    layout,
    layoutError,
    tileCount,
    load,
    open,
    applySelection,
    cancelSelection,
    reflow,
    movePage,
    displayNumber,
    download,
    openPdfPreview,
    excludePreviewSheet,
    savePdfPreview,
  }
}
