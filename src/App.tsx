import { useEffect, useRef, useState } from 'react'
import { makeLayout } from './lib/layout'
import type { Layout, Paper, Settings } from './lib/layout'
import { demoPattern } from './lib/pattern'
import type { Pattern } from './lib/pattern'
import { exportPatterns, exportDocument } from './lib/export'
import type { ExportDocument } from './lib/export'
import { DEFAULT_ASSEMBLY, formatPageRange } from './lib/pages'
import type { Assembly } from './lib/pages'
import type { PdfSource } from './lib/import'
import { PageSelector } from './components/PageSelector'
import { PatternCanvas } from './components/PatternCanvas'
import { GridEditor } from './components/GridEditor'
import { PdfPreview } from './components/PdfPreview'
import { composeGrid, moveGridCell } from './lib/grid'
import { UNITS, fromMm, toMm, measurement } from './lib/units'
import type { Unit } from './lib/units'
import { CALIBRATION_PRESETS, DEFAULT_CALIBRATION_MM } from './lib/calibration'
import './App.css'

function App() {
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
        await import('./lib/import')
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
      const { importSelectedPages } = await import('./lib/import')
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
            await import('./lib/pdf-preview')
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
            await import('./lib/pdf-preview')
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

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand" aria-label="StitchScale">
          <span className="brand-mark" aria-hidden="true">
            s
          </span>
          stitchscale
          <span className="alpha">
            {window.stitchscale ? 'DESKTOP · EARLY BUILD' : 'EARLY BUILD'}
          </span>
        </div>
        <span className="privacy">
          <span />
          Files stay on your device
        </span>
      </header>
      <main>
        <div className="intro">
          <div>
            <p className="eyebrow">FROM SCREEN TO SEWING TABLE</p>
            <h1>
              A little bigger.
              <br />
              <em>A perfect fit.</em>
            </h1>
            <p>Set the size. See the pages. Make something yours.</p>
          </div>
          <div className="mode-tag">
            01 <span>Pattern workspace</span>
          </div>
        </div>
        <div className="workspace">
          <aside className="controls" aria-label="Pattern and print settings">
            <section>
              <p className="step">01 / YOUR PATTERN</p>
              <h2>Start with a shape</h2>
              <button
                className="import"
                disabled={busy}
                onClick={() => void open()}
              >
                ＋ Open a PDF <span>Choose template pages · up to 25 MB</span>
              </button>
              <input
                ref={input}
                type="file"
                accept="application/pdf,.pdf"
                hidden
                onChange={(e) => {
                  const file = e.currentTarget.files?.[0]
                  e.currentTarget.value = ''
                  if (file) void load(file)
                }}
              />
              <div className="source">
                <span className="file-icon" aria-hidden="true">
                  ↳
                </span>
                <div>
                  <strong>{pattern?.name ?? 'Loading demo…'}</strong>
                  <small>
                    {pattern
                      ? `${measurement(pattern.width, unit)} × ${measurement(pattern.height, unit)} original`
                      : 'Preparing your workspace'}
                  </small>
                </div>
              </div>
              {source && (
                <>
                  <button
                    className="choose-pages"
                    disabled={busy}
                    onClick={() => {
                      setError('')
                      setSelection({ source, pages: selectedPages, assembly })
                    }}
                  >
                    Choose pages / assembly
                  </button>
                  <p className="page-selection-summary">
                    Using PDF pages {formatPageRange(selectedPages)} of{' '}
                    {source.pageCount} ·{' '}
                    {assembly.mode === 'grid'
                      ? 'Joined in a grid'
                      : 'Separate templates'}
                  </p>
                </>
              )}
              <p className="hint">
                Select just the templates and skip instructions. Join tiled
                patterns in a grid, or keep independent templates separate.
              </p>
            </section>
            <section>
              <p className="step">02 / MAKE IT YOUR SIZE</p>
              <h2>Room to grow</h2>
              <div className="field">
                <label htmlFor="measurement-unit">Measurements</label>
                <select
                  id="measurement-unit"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value as Unit)}
                >
                  {Object.entries(UNITS).map(([value, item]) => (
                    <option key={value} value={value}>
                      {item.label} ({value})
                    </option>
                  ))}
                </select>
              </div>
              <button
                id="link-dimensions"
                className={`link-dimensions ${linked ? 'linked' : ''}`}
                aria-pressed={linked}
                onClick={() => {
                  if (linked) setHeightScale(scale)
                  setLinked(!linked)
                }}
              >
                {linked
                  ? '↔ Width & height linked'
                  : '↔ Width & height independent'}
              </button>
              <div className="field">
                <label htmlFor="scale">
                  {linked ? 'Scale' : 'Width scale'}
                </label>
                <div className="input-unit">
                  <input
                    id="scale"
                    type="number"
                    min="5"
                    max="500"
                    step="1"
                    value={scale}
                    onChange={(e) => setScale(e.target.value)}
                  />
                  <span>%</span>
                </div>
              </div>
              <div className="dimensions">
                <div className="field">
                  <label htmlFor="width">Target width</label>
                  <div className="input-unit">
                    <input
                      id="width"
                      type="number"
                      min="1"
                      step="any"
                      value={
                        pattern && scale !== ''
                          ? displayNumber((pattern.width * Number(scale)) / 100)
                          : ''
                      }
                      onChange={(e) =>
                        setScale(
                          e.target.value === ''
                            ? ''
                            : String(
                                (toMm(Number(e.target.value), unit) /
                                  (pattern?.width ?? 1)) *
                                  100,
                              ),
                        )
                      }
                    />
                    <span>{unit}</span>
                  </div>
                </div>
                <div className="field">
                  <label htmlFor="height">
                    Target height{linked ? ' · linked' : ''}
                  </label>
                  <div className="input-unit">
                    <input
                      id="height"
                      type="number"
                      min="0"
                      step="any"
                      value={
                        pattern && (linked ? scale : heightScale) !== ''
                          ? displayNumber(
                              (pattern.height *
                                Number(linked ? scale : heightScale)) /
                                100,
                            )
                          : ''
                      }
                      onChange={(e) => {
                        const value =
                          e.target.value === ''
                            ? ''
                            : String(
                                (toMm(Number(e.target.value), unit) /
                                  (pattern?.height ?? 1)) *
                                  100,
                              )
                        if (linked) setScale(value)
                        else setHeightScale(value)
                      }}
                    />
                    <span>{unit}</span>
                  </div>
                </div>
              </div>
              <p className="hint">
                {linked
                  ? 'Width and height keep their proportions.'
                  : 'Width and height can change independently; this stretches the pattern.'}{' '}
                All selected templates use the same settings. Scaling also
                changes seam allowances; garment grading needs a different
                workflow.
              </p>
            </section>
            <section>
              <p className="step">03 / PAPER & PRINT</p>
              <h2>Piece it together</h2>
              <div className="dimensions">
                <div className="field">
                  <label htmlFor="paper">Paper</label>
                  <select
                    id="paper"
                    value={paper}
                    onChange={(e) => setPaper(e.target.value as Paper)}
                  >
                    <option>Letter</option>
                    <option>A4</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="orientation">Orientation</label>
                  <select
                    id="orientation"
                    value={landscape ? 'landscape' : 'portrait'}
                    onChange={(e) =>
                      setLandscape(e.target.value === 'landscape')
                    }
                  >
                    <option value="portrait">Portrait</option>
                    <option value="landscape">Landscape</option>
                  </select>
                </div>
              </div>
              <div className="dimensions">
                <div className="field">
                  <label htmlFor="margin">Margins</label>
                  <div className="input-unit">
                    <input
                      id="margin"
                      type="number"
                      min={fromMm(5, unit)}
                      step="any"
                      value={margin === '' ? '' : displayNumber(Number(margin))}
                      onChange={(e) =>
                        setMargin(
                          e.target.value === ''
                            ? ''
                            : String(toMm(Number(e.target.value), unit)),
                        )
                      }
                    />
                    <span>{unit}</span>
                  </div>
                </div>
                <div className="field">
                  <label htmlFor="overlap">Overlap</label>
                  <div className="input-unit">
                    <input
                      id="overlap"
                      type="number"
                      min="0"
                      step="any"
                      value={
                        overlap === '' ? '' : displayNumber(Number(overlap))
                      }
                      onChange={(e) =>
                        setOverlap(
                          e.target.value === ''
                            ? ''
                            : String(toMm(Number(e.target.value), unit)),
                        )
                      }
                    />
                    <span>{unit}</span>
                  </div>
                </div>
              </div>
              <div className="dimensions">
                <div className="field">
                  <label htmlFor="guide-style">Alignment guides</label>
                  <select
                    id="guide-style"
                    value={guideStyle}
                    onChange={(e) =>
                      setGuideStyle(e.target.value as Settings['guideStyle'])
                    }
                  >
                    <option value="corners">Small corners</option>
                    <option value="crosses">Small crosses</option>
                    <option value="dashed">Dashed edges</option>
                    <option value="none">Off</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="guide-size">Mark size</label>
                  <select
                    id="guide-size"
                    value={guideSize}
                    disabled={guideStyle === 'none' || guideStyle === 'dashed'}
                    onChange={(e) => setGuideSize(Number(e.target.value))}
                  >
                    {[1, 2, 4].map((value) => (
                      <option key={value} value={value}>
                        {measurement(value, unit)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="field guide-darkness">
                <label htmlFor="guide-darkness">
                  Guide darkness{' '}
                  <output htmlFor="guide-darkness">{guideDarkness}%</output>
                </label>
                <input
                  id="guide-darkness"
                  type="range"
                  min="10"
                  max="100"
                  step="5"
                  value={guideDarkness}
                  disabled={guideStyle === 'none'}
                  onChange={(e) => setGuideDarkness(Number(e.target.value))}
                />
                <small>
                  Light to dark · Applies to preview and printed alignment
                  guides.
                </small>
              </div>
              <label className="check-label sheet-labels">
                <input
                  id="sheet-labels"
                  type="checkbox"
                  checked={showLabels}
                  onChange={(e) => setShowLabels(e.target.checked)}
                />
                Show small sheet labels
              </label>
              <div className="print-note">
                <strong>Measure once. Print with confidence.</strong>
                <label className="check-label">
                  <input
                    id="include-calibration"
                    type="checkbox"
                    checked={includeCalibration}
                    onChange={(e) => setIncludeCalibration(e.target.checked)}
                  />
                  Include calibration page
                </label>
                <div className="field">
                  <label htmlFor="calibration-size">Calibration square</label>
                  <select
                    id="calibration-size"
                    value={calibrationPreset}
                    disabled={!includeCalibration}
                    onChange={(e) => {
                      setCalibrationPreset(e.target.value)
                      const preset = CALIBRATION_PRESETS.find(
                        (item) => item.value === e.target.value,
                      )
                      if (preset) setCalibrationSize(String(preset.mm))
                    }}
                  >
                    {CALIBRATION_PRESETS.map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.label}
                      </option>
                    ))}
                    <option value="custom">Custom size</option>
                  </select>
                </div>
                {calibrationPreset === 'custom' && (
                  <div className="field">
                    <label htmlFor="custom-calibration">
                      Side length ({unit})
                    </label>
                    <input
                      id="custom-calibration"
                      type="number"
                      min={fromMm(5, unit)}
                      step="any"
                      disabled={!includeCalibration}
                      value={
                        calibrationSize === ''
                          ? ''
                          : displayNumber(Number(calibrationSize))
                      }
                      onChange={(e) =>
                        setCalibrationSize(
                          e.target.value === ''
                            ? ''
                            : String(toMm(Number(e.target.value), unit)),
                        )
                      }
                    />
                  </div>
                )}
                <p>
                  Print at 100% / Actual Size and measure the square in both
                  directions. Calibration is independent of pattern scaling.
                </p>
              </div>
              <label className="check-label">
                <input
                  id="skip-blank"
                  type="checkbox"
                  checked={skipBlank}
                  onChange={(e) => setSkipBlank(e.target.checked)}
                />
                Skip blank pattern sheets
              </label>
              <p className="hint">
                Checks the pattern artwork before adding guides. Preview lets
                you remove or restore individual sheets.
              </p>
              <button
                className="preview-export"
                disabled={busy || !layout}
                onClick={() => void openPdfPreview()}
              >
                Preview PDF before saving
              </button>
              <button
                className="export"
                onClick={() => void download()}
                disabled={busy || !layout}
              >
                {busy
                  ? 'Working…'
                  : window.stitchscale
                    ? 'Save printable PDF'
                    : 'Export printable PDF'}{' '}
                <span aria-hidden="true">↗</span>
              </button>
              <p className="export-meta">
                {layout
                  ? `${tileCount} pattern sheets + ${patterns.length} assembly map${patterns.length === 1 ? '' : 's'}${includeCalibration ? ' & calibration' : ''}`
                  : 'Adjust settings to prepare your export'}
              </p>
            </section>
          </aside>
          <section className="preview" aria-label="Pattern preview">
            {source && (
              <div className="template-navigation">
                <button
                  aria-label="Previous template"
                  disabled={activePattern === 0 || busy}
                  onClick={() => setActivePattern(activePattern - 1)}
                >
                  ←
                </button>
                <label htmlFor="active-template">Preview</label>
                <select
                  id="active-template"
                  value={activePattern}
                  disabled={busy}
                  onChange={(e) => setActivePattern(Number(e.target.value))}
                >
                  {patterns.map((item, i) => (
                    <option key={i} value={i}>
                      PDF {item.sourcePages?.length === 1 ? 'page' : 'pages'}{' '}
                      {formatPageRange(item.sourcePages ?? [])}
                    </option>
                  ))}
                </select>
                <span>
                  {activePattern + 1} / {patterns.length}
                </span>
                <button
                  aria-label="Next template"
                  disabled={activePattern === patterns.length - 1 || busy}
                  onClick={() => setActivePattern(activePattern + 1)}
                >
                  →
                </button>
              </div>
            )}
            {pattern?.parts && assembly.mode === 'grid' && (
              <GridEditor
                key={`${pattern.name}:${pattern.sourcePages?.join(',')}:${assembly.columns}:${assembly.rows}`}
                assembly={assembly}
                count={pattern.parts.length}
                busy={busy}
                editing={editingPages}
                snap={snapPages}
                onEditing={setEditingPages}
                onSnap={setSnapPages}
                onApply={(options) => void reflow(options)}
              />
            )}
            <div className="preview-toolbar">
              <div>
                <span className="live-dot" />
                LIVE PAPER PREVIEW
              </div>
              <button
                className="highlight-pages"
                aria-pressed={highlightPages}
                onClick={() => setHighlightPages((value) => !value)}
              >
                Highlight page boundaries
              </button>
              <label htmlFor="zoom">
                View{' '}
                <select
                  id="zoom"
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                >
                  <option value="75">75%</option>
                  <option value="100">Fit</option>
                  <option value="150">150%</option>
                  <option value="200">200%</option>
                </select>
              </label>
            </div>
            <div className="preview-stage">
              {layout && pattern ? (
                <PatternCanvas
                  pattern={pattern}
                  layout={layout}
                  zoom={zoom}
                  highlightPages={highlightPages}
                  editing={editingPages && !!pattern.parts}
                  busy={busy}
                  snap={snapPages}
                  sourceOverlap={assembly.overlap}
                  onMove={movePage}
                />
              ) : (
                <div className="preview-empty">
                  {layoutError || 'Preparing the pattern…'}
                </div>
              )}
            </div>
            {highlightPages && (
              <p className="page-boundary-legend">
                Orange: printed sheets
                {pattern?.parts ? ' · Dashed blue: original PDF pages' : ''} ·
                Highlights appear on screen only.
              </p>
            )}
            <div className="preview-footer">
              <span>
                <i /> Paper boundaries ·{' '}
                {guideStyle === 'none'
                  ? 'Alignment guides off'
                  : `${guideStyle} guides`}
              </span>
              <strong>
                {layout ? `${layout.cols} across × ${layout.rows} down` : '—'}
              </strong>
            </div>
            <div className="status" aria-live="polite">
              {message ||
                'Preview zoom changes the view only. Export keeps your exact dimensions.'}
            </div>
            {(error || layoutError) && (
              <p className="error" role="alert">
                {error || layoutError}
              </p>
            )}
          </section>
        </div>
        <footer>
          <span>Made for the things you make.</span>
          <span>
            Pattern printing first. Embroidery planning is on the roadmap.
          </span>
        </footer>
      </main>
      {pdfPreview && (
        <PdfPreview
          document={pdfPreview.document}
          excluded={pdfPreview.excluded}
          skippedBlank={
            pdfPreview.excluded.filter((key) =>
              pdfPreview.blankKeys.includes(key),
            ).length
          }
          busy={busy}
          error={error}
          onExclude={(key, exclude) => void excludePreviewSheet(key, exclude)}
          onSave={() => void savePdfPreview()}
          onClose={() => {
            setPdfPreview(null)
            setError('')
          }}
        />
      )}
      {selection && (
        <PageSelector
          source={selection.source}
          unit={unit}
          initialPages={selection.pages}
          initialAssembly={selection.assembly}
          busy={busy}
          error={error}
          onApply={(pages, options) => void applySelection(pages, options)}
          onCancel={cancelSelection}
        />
      )}
    </div>
  )
}

export default App
