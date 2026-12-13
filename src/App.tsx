import { useEffect, useRef, useState } from 'react'
import { makeLayout } from './lib/layout'
import type { Layout, Paper } from './lib/layout'
import { demoPattern } from './lib/pattern'
import type { Pattern } from './lib/pattern'
import { exportPatterns } from './lib/export'
import { DEFAULT_ASSEMBLY, formatPageRange } from './lib/pages'
import type { Assembly } from './lib/pages'
import type { PdfSource } from './lib/import'
import { PageSelector } from './components/PageSelector'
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
    }
    setSource(doc)
    setSelectedPages(pages)
    setAssembly(options)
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
        const next = await importSelectedPages(opened, [1], DEFAULT_ASSEMBLY)
        commitSelection(opened, [1], DEFAULT_ASSEMBLY, next)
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

  async function download() {
    if (!pattern || !layout || selection) return
    setBusy(true)
    setError('')
    setMessage('Preparing printable PDF…')
    try {
      const bytes = await exportPatterns(patterns, layouts)
      if (window.stitchscale) {
        const saved = await window.stitchscale.savePdf(bytes)
        setMessage(
          saved
            ? `Saved ${saved.name}. Print the calibration page first at 100% / Actual Size.`
            : 'Save canceled. Your pattern is still open.',
        )
        return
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
      setMessage(
        'PDF exported. Print the calibration page first at 100% / Actual Size.',
      )
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Export failed.')
      setMessage('')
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
      if (busy || selection) return
      if (command === 'open') void open()
      if (command === 'export') void download()
    }),
  )

  const viewWidth = layout
    ? Math.max(
        layout.width,
        layout.cols * (layout.printableWidth - Number(overlap)) +
          Number(overlap),
      ) + 20
    : 300
  const viewHeight = layout
    ? Math.max(
        layout.height,
        layout.rows * (layout.printableHeight - Number(overlap)) +
          Number(overlap),
      ) + 20
    : 380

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
                      ? `${pattern.width.toFixed(1)} × ${pattern.height.toFixed(1)} mm original`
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
                <label htmlFor="scale">Scale</label>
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
                      step="0.1"
                      value={
                        pattern && scale !== ''
                          ? Number(
                              ((pattern.width * Number(scale)) / 100).toFixed(
                                1,
                              ),
                            )
                          : ''
                      }
                      onChange={(e) =>
                        setScale(
                          e.target.value === ''
                            ? ''
                            : String(
                                (Number(e.target.value) /
                                  (pattern?.width ?? 1)) *
                                  100,
                              ),
                        )
                      }
                    />
                    <span>mm</span>
                  </div>
                </div>
                <div className="field">
                  <label htmlFor="height">Height · linked</label>
                  <output id="height">
                    {pattern && scale !== ''
                      ? ((pattern.height * Number(scale)) / 100).toFixed(1)
                      : '—'}{' '}
                    <span>mm</span>
                  </output>
                </div>
              </div>
              <p className="hint">
                All selected templates use the same scale. Proportions stay
                linked. Scaling also changes seam allowances; garment grading
                needs a different workflow.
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
                      min="5"
                      step="1"
                      value={margin}
                      onChange={(e) => setMargin(e.target.value)}
                    />
                    <span>mm</span>
                  </div>
                </div>
                <div className="field">
                  <label htmlFor="overlap">Overlap</label>
                  <div className="input-unit">
                    <input
                      id="overlap"
                      type="number"
                      min="0"
                      step="1"
                      value={overlap}
                      onChange={(e) => setOverlap(e.target.value)}
                    />
                    <span>mm</span>
                  </div>
                </div>
              </div>
              <div className="print-note">
                <strong>Measure once. Print with confidence.</strong>
                <p>
                  Your export includes a 50 mm test square. Print at 100% /
                  Actual Size and check it first.
                </p>
              </div>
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
                  ? `${tileCount} pattern sheets + ${patterns.length} assembly map${patterns.length === 1 ? '' : 's'} & calibration`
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
            <div className="preview-toolbar">
              <div>
                <span className="live-dot" />
                LIVE PAPER PREVIEW
              </div>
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
                <svg
                  className="pattern-canvas"
                  role="img"
                  aria-label={`Pattern ${layout.width.toFixed(1)} by ${layout.height.toFixed(1)} millimeters, ${layout.rows} rows by ${layout.cols} columns`}
                  viewBox={`0 0 ${viewWidth} ${viewHeight}`}
                  style={{ width: `${zoom}%` }}
                >
                  <defs>
                    <pattern
                      id="dots"
                      width="5"
                      height="5"
                      patternUnits="userSpaceOnUse"
                    >
                      <circle cx="1" cy="1" r="0.18" fill="#c5c9bc" />
                    </pattern>
                  </defs>
                  <rect
                    width={viewWidth}
                    height={viewHeight}
                    fill="url(#dots)"
                  />
                  <g transform="translate(10 10)">
                    <rect
                      width={layout.width}
                      height={layout.height}
                      fill="white"
                    />
                    <image
                      href={pattern.preview}
                      width={layout.width}
                      height={layout.height}
                      preserveAspectRatio="none"
                    />
                    {layout.tiles.map((tile) => (
                      <g key={tile.label}>
                        <rect
                          x={tile.x}
                          y={tile.y}
                          width={layout.printableWidth}
                          height={layout.printableHeight}
                          fill="none"
                          stroke="#507f73"
                          strokeWidth="0.5"
                        />
                        {Number(overlap) > 0 && (
                          <rect
                            x={tile.x + Number(overlap)}
                            y={tile.y + Number(overlap)}
                            width={layout.printableWidth - Number(overlap) * 2}
                            height={
                              layout.printableHeight - Number(overlap) * 2
                            }
                            fill="none"
                            stroke="#709a8a"
                            strokeWidth="0.25"
                            strokeDasharray="2 2"
                          />
                        )}
                        <rect
                          x={tile.x + 2}
                          y={tile.y + 2}
                          width="13"
                          height="8"
                          rx="2"
                          fill="#245d50"
                        />
                        <text
                          x={tile.x + 8.5}
                          y={tile.y + 7.7}
                          fontSize="4.5"
                          textAnchor="middle"
                          fill="white"
                          fontFamily="sans-serif"
                        >
                          {tile.label}
                        </text>
                      </g>
                    ))}
                  </g>
                </svg>
              ) : (
                <div className="preview-empty">
                  {layoutError || 'Preparing the pattern…'}
                </div>
              )}
            </div>
            <div className="preview-footer">
              <span>
                <i /> Printable footprints <span className="dash">┄</span>{' '}
                Overlap guides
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
      {selection && (
        <PageSelector
          source={selection.source}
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
