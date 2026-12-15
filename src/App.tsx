import { useWorkspace } from './hooks/useWorkspace'
import { ProjectLibraryPage } from './components/ProjectLibraryPage'
import { ProjectToolbar } from './components/ProjectToolbar'
import { WorkspaceSidebar } from './components/WorkspaceSidebar'
import { PreferencesDialog } from './components/PreferencesDialog'
import { sheetSummary } from './lib/layout'
import { measurement } from './lib/units'
import { useEffect, useState } from 'react'
import { useCanvasPan } from './hooks/useCanvasPan'
import type { Segment } from './lib/vector-lines'
import { CanvasToolPanel, type CanvasTool } from './components/CanvasToolPanel'
import { MAX_OUTLINE_POINTS } from './lib/piece-artwork'
import type { Pattern } from './lib/pattern'
import { documentPrintPlan } from './lib/project-file'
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
    (['join', 'calibrate', 'straighten'].includes(selectionTool.mode)
      ? workspace.activeTab === 'Pattern'
      : workspace.activeTab === 'Size') &&
    (selectionTool.mode !== 'trace' || workspace.showPieces)
      ? selectionTool
      : null
  const points = tool?.points ?? []
  const tracingPattern =
    tool?.mode === 'trace' && !pattern?.rasterized ? pattern : null
  const [vectorLines, setVectorLines] = useState<{
    pattern: Pattern
    lines: Segment[]
  }>()
  useEffect(() => {
    if (!tracingPattern) return
    let active = true
    void import('./lib/import')
      .then(({ patternVectorLines }) => patternVectorLines(tracingPattern))
      .then((lines) => {
        if (active) setVectorLines({ pattern: tracingPattern, lines })
      })
      .catch(() => {
        if (active) setVectorLines({ pattern: tracingPattern, lines: [] })
      })
    return () => {
      active = false
    }
  }, [tracingPattern])
  const traceLines =
    tracingPattern && vectorLines?.pattern === tracingPattern
      ? vectorLines.lines
      : undefined
  const selectedPiece =
    workspace.activeTab === 'Size' && workspace.showPieces
      ? workspace.project.pieces.find(
          (piece) =>
            piece.id === workspace.selectedPieceId &&
            piece.patternIndex === activePattern,
        )
      : undefined
  const scaleDraft = workspace.pieceScaleDraft
  const canPlacePiece =
    selectedPiece?.resizeInPattern &&
    !tool &&
    (scaleDraft?.piece !== selectedPiece ||
      scaleDraft.scalePercent === (selectedPiece.scalePercent ?? 100))
  let canvasLayout = layout
  let canvasPattern = workspace.sheets.patterns[activePattern]
  if (selectedPiece && scaleDraft?.piece === selectedPiece && !tool) {
    try {
      const draft = documentPrintPlan({
        ...workspace.project.document,
        pieces: workspace.project.pieces.map((piece) =>
          piece === selectedPiece
            ? {
                ...piece,
                scalePercent: scaleDraft.scalePercent,
                resizeInPattern: true,
              }
            : piece,
        ),
      })
      canvasLayout = draft.layouts[activePattern]
      canvasPattern = draft.patterns[activePattern]
    } catch {
      // Keep the last valid layout visible while the scale field is edited.
    }
  }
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

  const toolPanel = tool && layout && pattern && (
    <CanvasToolPanel
      tool={tool}
      settings={layout.settings}
      busy={busy}
      sourcePageAt={(point) => workspace.sourcePageAt(point)?.page}
      onChange={(fields) => setSelectionTool({ ...tool, ...fields })}
      onClose={() => setSelectionTool(null)}
      onMeasure={workspace.applyMeasuredDistance}
      onTrace={workspace.addTracedPiece}
      onJoin={workspace.matchPagePoints}
      pattern={pattern}
      onScan={workspace.applyScanTransform}
      vectorStatus={
        !tracingPattern
          ? ''
          : !traceLines
            ? 'Finding vector lines…'
            : traceLines.length
              ? 'Hold Alt to place a point freely.'
              : 'No vector lines found.'
      }
    />
  )
  function toolControl(mode: CanvasTool['mode'], label: string) {
    return (
      <>
        <button
          className="canvas-command"
          aria-expanded={tool?.mode === mode}
          disabled={!layout || busy}
          onClick={() => openTool(mode)}
        >
          {label}
        </button>
        {tool?.mode === mode && toolPanel}
      </>
    )
  }

  return (
    <div className="app" onBlurCapture={workspace.project.endGroup}>
      <header className="topbar">
        <div className="brand" aria-label="Seam & Scale">
          <span className="brand-mark" aria-hidden="true">
            s
          </span>
          Seam &amp; Scale
        </div>
        {window.seamAndScale && (
          <nav className="workspace-navigation" aria-label="Main navigation">
            <button
              className="show-workspace"
              aria-current={
                !workspace.projectFiles.libraryOpen ? 'page' : undefined
              }
              disabled={
                busy || !!selection || !!pdfPreview || workspace.preferencesOpen
              }
              onClick={() => workspace.projectFiles.showLibrary(false)}
            >
              Workspace
            </button>
            <button
              className="toggle-project-library"
              aria-current={
                workspace.projectFiles.libraryOpen ? 'page' : undefined
              }
              disabled={
                busy || !!selection || !!pdfPreview || workspace.preferencesOpen
              }
              onClick={() => workspace.projectFiles.showLibrary(true)}
            >
              Projects
            </button>
          </nav>
        )}
        <ProjectToolbar workspace={workspace} />
      </header>
      {workspace.projectFiles.libraryOpen && (
        <ProjectLibraryPage workspace={workspace} />
      )}
      <main className="workspace" hidden={workspace.projectFiles.libraryOpen}>
        <WorkspaceSidebar
          workspace={workspace}
          onTabChange={(tab) => {
            if (tab !== workspace.activeTab) setSelectionTool(null)
            workspace.setActiveTab(tab)
          }}
          alignmentControl={toolControl('join', 'Align pages by marks')}
          scanControl={
            <>
              <p className="hint">
                {pattern?.scan?.calibrated
                  ? 'Scan calibrated'
                  : 'Scan size is provisional until calibrated.'}
              </p>
              {toolControl('calibrate', 'Calibrate scan')}
              {toolControl('straighten', 'Straighten scan')}
            </>
          }
          distanceControl={toolControl('measure', 'Resize by distance')}
          pieceControl={toolControl('trace', 'Trace piece')}
          onClosePiece={() => {
            if (tool?.mode === 'trace') setSelectionTool(null)
            workspace.setPieceScaleDraft(null)
          }}
        />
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
                {pattern?.scan
                  ? 'Scan'
                  : source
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
            <div className="canvas-zoom">
              <label htmlFor="zoom">Zoom</label>
              <input
                id="zoom"
                type="range"
                min="50"
                max="300"
                step="5"
                value={zoom}
                aria-valuetext={zoom === 100 ? 'Fit' : `${zoom}% of fit`}
                disabled={!layout}
                onChange={(e) => setZoom(Number(e.target.value))}
              />
              <output htmlFor="zoom">{zoom}%</output>
              <button
                className="fit-canvas"
                disabled={!layout || zoom === 100}
                onClick={() => setZoom(100)}
              >
                Fit
              </button>
            </div>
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
          <div
            className={`preview-stage${pan ? ' panning' : ''}`}
            tabIndex={0}
            aria-label={pan ? 'Pan canvas with arrow keys' : 'Pattern canvas'}
            {...panHandlers}
          >
            {canvasLayout && pattern ? (
              <PatternCanvas
                pattern={pattern}
                layout={canvasLayout}
                pieceEdits={
                  tool?.mode === 'trace' ? undefined : canvasPattern?.pieceEdits
                }
                zoom={zoom}
                highlightPages={highlightPages}
                colors={workspace.preferences.value.colors}
                selectedPiece={selectedPiece}
                onMovePiece={
                  canPlacePiece && !pan
                    ? (position) => workspace.movePiece(selectedPiece, position)
                    : undefined
                }
                onRotatePiece={
                  canPlacePiece && !pan
                    ? (angle) => workspace.rotatePiece(selectedPiece, angle)
                    : undefined
                }
                editing={
                  editingPages &&
                  !!pattern.parts &&
                  pattern.parts.length > 1 &&
                  !(workspace.activeTab === 'Size' && workspace.showPieces) &&
                  !tool &&
                  !pan
                }
                picker={
                  tool
                    ? {
                        points,
                        lines:
                          tool.mode === 'trace' &&
                          tool.snapLines !== false &&
                          traceLines?.length
                            ? traceLines
                            : undefined,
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
            window.seamAndScale?.printPdf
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
