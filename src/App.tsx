import { useWorkspace } from './hooks/useWorkspace'
import { ProjectToolbar } from './components/ProjectToolbar'
import { PieceEditor } from './components/PieceEditor'
import { SourceControls } from './components/SourceControls'
import { SizingControls } from './components/SizingControls'
import { PrintControls } from './components/PrintControls'
import { PageSelector } from './components/PageSelector'
import { PatternCanvas } from './components/PatternCanvas'
import { GridEditor } from './components/GridEditor'
import { PdfPreview } from './components/PdfPreview'
import { formatPageRange } from './lib/pages'
import './App.css'
function App() {
  const workspace = useWorkspace()
  const {
    patterns,
    activePattern,
    setActivePattern,
    pattern,
    source,
    assembly,
    selection,
    unit,
    guideStyle,
    highlightPages,
    setHighlightPages,
    editingPages,
    setEditingPages,
    snapPages,
    setSnapPages,
    pdfPreview,
    setPdfPreview,
    zoom,
    setZoom,
    busy,
    message,
    error,
    setError,
    layout,
    layoutError,
    applySelection,
    cancelSelection,
    reflow,
    movePage,
    excludePreviewSheet,
    savePdfPreview,
  } = workspace
  return (
    <div className="app" onBlurCapture={workspace.project.endGroup}>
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
        <ProjectToolbar workspace={workspace} />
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
            <fieldset disabled={busy} className="controls-lock">
              <SourceControls workspace={workspace} />
              <SizingControls workspace={workspace} />
              <PieceEditor workspace={workspace} />
              <PrintControls workspace={workspace} />
            </fieldset>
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
                  selectedPiece={workspace.project.pieces.find(
                    (piece) =>
                      piece.id === workspace.selectedPieceId &&
                      piece.patternIndex === activePattern,
                  )}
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
          initialVisibility={workspace.project.layerVisibility}
          busy={busy}
          error={error}
          onApply={(pages, options, visibility) =>
            void applySelection(pages, options, visibility)
          }
          onCancel={cancelSelection}
        />
      )}
    </div>
  )
}

export default App
