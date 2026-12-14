import { useWorkspace } from './hooks/useWorkspace'
import { ProjectToolbar } from './components/ProjectToolbar'
import { WorkspaceSidebar } from './components/WorkspaceSidebar'
import { PreferencesDialog } from './components/PreferencesDialog'
import { sheetSummary } from './lib/layout'
import { measurement } from './lib/units'
import { useState } from 'react'
import { useCanvasPan } from './hooks/useCanvasPan'
import { CanvasToolPanel, type CanvasTool } from './components/CanvasToolPanel'
import { MAX_OUTLINE_POINTS } from './lib/piece-artwork'
import type { Pattern } from './lib/pattern'
import { PageSelector } from './components/PageSelector'
import { PatternCanvas } from './components/PatternCanvas'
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
    snapPages,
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
    movePage,
    excludePreviewSheet,
    savePdfPreview,
  } = workspace
  const [pan, setPan] = useState(false)
  const panHandlers = useCanvasPan(pan)
  const [selectionTool, setSelectionTool] = useState<
    (CanvasTool & { pattern: Pattern }) | null
  >(null)
  const tool =
    selectionTool?.pattern === pattern &&
    selectionTool.unit === unit &&
    (selectionTool.mode !== 'trace' || workspace.showPieces)
      ? selectionTool
      : null
  const points = tool?.points ?? []
  function openTool(mode: CanvasTool['mode']) {
    if (!pattern) return
    setPan(false)
    setError('')
    setSelectionTool(
      tool?.mode === mode
        ? null
        : { pattern, mode, points: [], target: '', unit },
    )
  }

  return (
    <div className="app" onBlurCapture={workspace.project.endGroup}>
      <header className="topbar">
        <div className="brand" aria-label="StitchScale">
          <span className="brand-mark" aria-hidden="true">
            s
          </span>
          stitchscale
        </div>
        <ProjectToolbar workspace={workspace} />
      </header>
      <main className="workspace">
        <WorkspaceSidebar workspace={workspace} />
        <section className="preview" aria-label="Pattern preview">
          {patterns.length > 1 && (
            <div className="template-navigation">
              <button
                aria-label="Previous template"
                title="Previous separate template"
                disabled={activePattern === 0 || busy}
                onClick={() => setActivePattern(activePattern - 1)}
              >
                ←
              </button>
              <label htmlFor="active-template">Template</label>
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
                title="Next separate template"
                disabled={activePattern === patterns.length - 1 || busy}
                onClick={() => setActivePattern(activePattern + 1)}
              >
                →
              </button>
            </div>
          )}
          <div className="preview-toolbar">
            <div className="pattern-readout">
              <strong>
                {source
                  ? (pattern?.sourcePages?.length === 1
                      ? 'PDF page '
                      : 'PDF pages ') +
                    formatPageRange(pattern?.sourcePages ?? [])
                  : 'Sample pattern'}
              </strong>
              {layout && (
                <span>
                  {measurement(layout.width, unit)} ×{' '}
                  {measurement(layout.height, unit)}
                </span>
              )}
            </div>
            <button
              className="highlight-pages"
              title="Highlight page boundaries on screen"
              aria-pressed={highlightPages}
              onClick={() => setHighlightPages(!highlightPages)}
            >
              Highlight pages
            </button>
            <button
              className="canvas-command"
              aria-pressed={pan}
              disabled={!layout || busy}
              onClick={() => {
                setSelectionTool(null)
                setPan(!pan)
                if (!pan && zoom <= 100) setZoom(150)
              }}
            >
              Pan
            </button>
            <button
              className="canvas-command"
              aria-pressed={tool?.mode === 'measure'}
              disabled={!layout || busy}
              onClick={() => openTool('measure')}
            >
              Resize by distance
            </button>
            {!workspace.showPieces && (pattern?.parts?.length ?? 0) > 1 && (
              <button
                className="canvas-command"
                aria-pressed={tool?.mode === 'join'}
                disabled={!layout || busy}
                onClick={() => openTool('join')}
              >
                Match page marks
              </button>
            )}
            {workspace.showPieces && (
              <button
                className="canvas-command"
                aria-pressed={tool?.mode === 'trace'}
                disabled={!layout || busy}
                onClick={() => openTool('trace')}
              >
                Trace piece
              </button>
            )}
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
          {layout?.sheetWarning ? (
            <p className="sheet-warning">{layout.sheetWarning}</p>
          ) : (
            layout &&
            !layout.sourceSheets &&
            !workspace.sheets.error && (
              <p className="sheet-summary" role="status">
                {workspace.sheets.ready
                  ? sheetSummary(layout)
                  : 'Checking for blank sheets…'}
              </p>
            )
          )}
          {tool && layout && (
            <CanvasToolPanel
              tool={tool}
              settings={layout.settings}
              busy={busy}
              onChange={(fields) => setSelectionTool({ ...tool, ...fields })}
              onClose={() => setSelectionTool(null)}
              onMeasure={workspace.applyMeasuredDistance}
              onTrace={workspace.addTracedPiece}
              onJoin={workspace.matchPagePoints}
            />
          )}
          <div
            className={`preview-stage${pan ? ' panning' : ''}`}
            tabIndex={pan ? 0 : undefined}
            aria-label={pan ? 'Pan canvas with arrow keys' : undefined}
            {...panHandlers}
          >
            {layout && pattern ? (
              <PatternCanvas
                pattern={pattern}
                layout={layout}
                zoom={zoom}
                highlightPages={highlightPages}
                colors={workspace.preferences.value.colors}
                selectedPiece={
                  workspace.showPieces
                    ? workspace.project.pieces.find(
                        (piece) =>
                          piece.id === workspace.selectedPieceId &&
                          piece.patternIndex === activePattern,
                      )
                    : undefined
                }
                editing={
                  editingPages &&
                  !!pattern.parts &&
                  pattern.parts.length > 1 &&
                  !workspace.showPieces &&
                  !pan &&
                  !tool
                }
                picker={
                  tool
                    ? {
                        points,
                        onPick: (point) => {
                          if (
                            points.length >=
                            (tool.mode === 'trace' ? MAX_OUTLINE_POINTS : 2)
                          )
                            return
                          setSelectionTool({
                            ...tool,
                            points: [
                              ...points,
                              {
                                x: Math.min(
                                  pattern.width,
                                  Math.max(0, point.x),
                                ),
                                y: Math.min(
                                  pattern.height,
                                  Math.max(0, point.y),
                                ),
                              },
                            ],
                          })
                        },
                      }
                    : undefined
                }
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
              <i
                style={{
                  borderColor: workspace.preferences.value.colors.printedSheets,
                }}
              />
              Printed sheets
              {pattern?.parts && (
                <>
                  <i
                    style={{
                      borderColor:
                        workspace.preferences.value.colors.sourcePages,
                    }}
                  />
                  Original PDF pages
                </>
              )}
              <span>Screen only</span>
            </p>
          )}
          <div className="preview-footer">
            {layout?.reducedSheets ? (
              <span>
                {layout.settings.guideStyle === 'none'
                  ? 'Cut lines off'
                  : 'Dashed lines mark cuts'}{' '}
                · Whole pages
                {!workspace.assembly.trim &&
                  ' · Repeated edges? Check alignment in Pattern.'}
              </span>
            ) : layout?.originalPages ? (
              <span>Original pages · Print at Actual Size</span>
            ) : (
              <span>
                <i /> Paper boundaries ·{' '}
                {guideStyle === 'none'
                  ? 'Alignment guides off'
                  : {
                      corners: 'Corner guides',
                      crosses: 'Cross guides',
                      dashed: 'Dashed guides',
                    }[guideStyle]}
              </span>
            )}
            <strong>
              {layout
                ? workspace.sheets.ready
                  ? `${layout.tiles.length} ${layout.tiles.length === 1 ? 'sheet' : 'sheets'} · ${layout.sourceSheets ? 'Source grid' : layout.cols + ' across × ' + layout.rows + ' down'}`
                  : 'Checking sheets…'
                : '—'}
            </strong>
          </div>
          <div className="status" aria-live="polite">
            {message ||
              'Preview zoom changes the view only. Export keeps your exact dimensions.'}
          </div>
          {(error ||
            layoutError ||
            workspace.sheets.error ||
            workspace.preferences.error) && (
            <p className="error" role="alert">
              {error ||
                layoutError ||
                workspace.sheets.error ||
                workspace.preferences.error}
            </p>
          )}
        </section>
      </main>
      {workspace.preferencesOpen && <PreferencesDialog workspace={workspace} />}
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
          onSave={savePdfPreview}
          onPrint={
            window.stitchscale?.printPdf
              ? () => void workspace.printPattern()
              : undefined
          }
          onClose={() => {
            setPdfPreview(null)
            setError('')
          }}
        />
      )}
      {selection && (
        <PageSelector
          source={selection.source}
          unit={
            selection.source === source
              ? unit
              : workspace.preferences.value.defaults.unit
          }
          initialPages={selection.pages}
          initialAssembly={selection.assembly}
          initialVisibility={
            selection.source === source
              ? workspace.project.layerVisibility
              : undefined
          }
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
