import { useEffect, useRef, useState } from 'react'
import { makeLayout } from './lib/layout'
import type { Layout, Paper } from './lib/layout'
import { demoPattern } from './lib/pattern'
import type { Pattern } from './lib/pattern'
import { exportPattern } from './lib/export'
import './App.css'

function App() {
  const [pattern, setPattern] = useState<Pattern | null>(null)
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
    demoPattern()
      .then((p) => {
        if (active) setPattern(p)
      })
      .catch(() => {
        if (active) setError('Could not load the demo. Refresh to try again.')
      })
    return () => {
      active = false
    }
  }, [])

  let layout: Layout | null = null
  let layoutError = ''
  if (pattern) {
    try {
      layout = makeLayout(pattern.width, pattern.height, {
        scale: Number(scale) / 100,
        paper,
        landscape,
        margin: Number(margin),
        overlap: Number(overlap),
      })
    } catch (e) {
      layoutError =
        e instanceof Error ? e.message : 'Check your layout settings.'
    }
  }

  async function load(file: File) {
    setBusy(true)
    setError('')
    setMessage('Opening PDF…')
    try {
      const { importPattern } = await import('./lib/import')
      const next = await importPattern(file)
      setPattern(next)
      setScale('100')
      setMessage('PDF opened. Dimensions come from the original page size.')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not open this PDF.')
      setMessage('')
    } finally {
      setBusy(false)
    }
  }

  async function download() {
    if (!pattern || !layout) return
    setBusy(true)
    setError('')
    setMessage('Preparing printable PDF…')
    try {
      const bytes = await exportPattern(pattern, layout)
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
      if (busy) return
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
                ＋ Open a PDF <span>Single page · up to 25 MB</span>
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
              <p className="hint">
                Already tiled or layered? Assembly and size-layer tools are
                coming in the next phase.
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
                Proportions stay linked. Scaling also changes seam allowances;
                garment grading needs a different workflow.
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
                  ? `${layout.tiles.length} pattern sheets + map & calibration`
                  : 'Adjust settings to prepare your export'}
              </p>
            </section>
          </aside>
          <section className="preview" aria-label="Pattern preview">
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
    </div>
  )
}

export default App
