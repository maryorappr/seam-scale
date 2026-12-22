import { useWorkspace } from './hooks/useWorkspace'
import { PageJoinDialog } from './components/PageJoinDialog'
import { SvgReview } from './components/SvgReview'
import { ProjectLibraryPage } from './components/ProjectLibraryPage'
import { ProjectToolbar } from './components/ProjectToolbar'
import { WorkspaceSidebar } from './components/WorkspaceSidebar'
import { PreferencesDialog } from './components/PreferencesDialog'
import { sheetSummary } from './lib/layout'
import { measurement } from './lib/units'
import { traceGuide } from './lib/trace-guide'
import { useMemo, useRef, useState } from 'react'
import { useCanvasPan } from './hooks/useCanvasPan'
import { CanvasToolPanel, type CanvasTool } from './components/CanvasToolPanel'
import { simplify, appendStroke } from './lib/contours'
import {
  outlineBounds,
  validOutline,
  MAX_OUTLINE_POINTS,
} from './lib/piece-artwork'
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
  const toolButton = useRef<HTMLButtonElement>(null)
  const tool =
    selectionTool?.pattern === pattern &&
    selectionTool.unit === unit &&
    (['join', 'calibrate', 'straighten'].includes(selectionTool.mode)
      ? workspace.activeTab === 'Pattern'
      : selectionTool.mode === 'trace'
        ? workspace.activeTab === 'Pieces'
        : workspace.activeTab === 'Size')
      ? selectionTool
      : null
  const points = tool?.points ?? []
  const [snapOutline, setSnapOutline] = useState(true)
  const tracing = tool?.mode === 'trace'
  const art = tracing ? workspace.pieceArt : undefined
  const traceLines = art?.lines
  const guides = useMemo(
    () => (art ? traceGuide(art.outlines, art.lines) : undefined),
    [art],
  )
  const guide = tool?.snapLines === false ? undefined : guides
  const closing =
    guide && !tool?.editId && points.length >= 3 ? guide.close(points) : []
  function undoPoint() {
    if (!tool) return
    setError('')
    setSelectionTool({
      ...tool,
      points: points.slice(0, tool.steps?.at(-1) ?? -1),
      steps: tool.steps?.slice(0, -1),
    })
  }
  function addTrace(path: typeof points, radius?: number) {
    if (!tool) return
    const traced = guide?.follow(points.at(-1), path) ?? path
    const drawn = radius
      ? appendStroke(points, traced, radius)
      : [...points, ...traced]
    if (drawn.length === points.length) return
    if (drawn.length > MAX_OUTLINE_POINTS) {
      setError('Too many points. Undo a point or use a shorter stroke.')
      return
    }
    setError('')
    setSelectionTool({
      ...tool,
      points: drawn,
      steps: [...(tool.steps ?? []), points.length],
    })
  }
  const selectedPiece =
    workspace.activeTab === 'Pieces'
      ? workspace.project.pieces.find(
          (piece) =>
            !piece.removed &&
            piece.id === workspace.selectedPieceId &&
            piece.patternIndex === activePattern,
        )
      : undefined
  const showPaper = workspace.activeTab !== 'Pieces' || highlightPages
  const scaleDraft = workspace.pieceScaleDraft
  const canPlacePiece =
    selectedPiece?.resizeInPattern &&
    !tool &&
    (scaleDraft?.piece !== selectedPiece ||
      scaleDraft.scalePercent === (selectedPiece.scalePercent ?? 100))
  let canvasLayout = layout
  let canvasPattern = workspace.sheets.patterns[activePattern]
  if (
    layout?.placements &&
    pattern &&
    (workspace.activeTab !== 'Print' || tool)
  ) {
    canvasLayout = {
      ...layout,
      placements: undefined,
      tiles: [],
      width: (canvasPattern ?? pattern).width * layout.settings.scale,
      height:
        (canvasPattern ?? pattern).height *
        (layout.settings.scaleY ?? layout.settings.scale),
    }
  }
  if (selectedPiece && scaleDraft?.piece === selectedPiece && !tool) {
    try {
      const draft = documentPrintPlan({
        ...workspace.project.document,
        printLayout: 'standard',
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
      tool?.mode === mode && !tool.editId
        ? null
        : {
            pattern,
            mode,
            points: [],
            target: '',
            unit,
            snapLines: snapOutline,
          },
    )
  }

  function cancelTool() {
    setSelectionTool(null)
    toolButton.current?.focus()
  }

  const toolPanel = tool && layout && pattern && (
    <CanvasToolPanel
      tool={tool}
      onUndo={undoPoint}
      settings={layout.settings}
      busy={busy}
      sourcePageAt={(point) => workspace.sourcePageAt(point)?.page}
      onChange={(fields) => {
        if (fields.snapLines !== undefined) setSnapOutline(fields.snapLines)
        setSelectionTool({ ...tool, ...fields })
      }}
      onClose={() => setSelectionTool(null)}
      onMeasure={workspace.applyMeasuredDistance}
      onTrace={(points) => {
        if (!tool.editId) {
          const outline = [...points, ...closing]
          return workspace.addTracedPiece(
            outline.length > MAX_OUTLINE_POINTS
              ? simplify([...outline, outline[0]], 0.005)
              : outline,
          )
        }
        const original = workspace.project.pieces.find(
          (p) => p.id === tool.editId,
        )
        const region = outlineBounds(points)
        if (!original || !validOutline(points, region)) {
          setError('Check for crossing edges or duplicate points.')
          return false
        }
        return workspace.updatePiece(original, {
          ...original,
          outline: points,
          region,
        })
      }}
      onJoin={workspace.matchPagePoints}
      pattern={pattern}
      onScan={workspace.applyScanTransform}
      vectorStatus={
        !tracing
          ? ''
          : !traceLines
            ? 'Finding outlines…'
            : traceLines.length || art?.outlines.length
              ? tool.snapLines === false
                ? 'Place points freely.'
                : 'Snapped points follow the edge. Hold Alt to place a point freely.'
              : 'No outlines found. Trace freely.'
      }
    />
  )
  function toolControl(mode: CanvasTool['mode'], label: string) {
    return (
      <>
        <button
          className="canvas-command"
          ref={tool?.mode === mode ? toolButton : undefined}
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
                !patterns.length ||
                busy ||
                !!selection ||
                !!pdfPreview ||
                workspace.preferencesOpen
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
        <ProjectToolbar workspace={workspace} selectedPiece={selectedPiece} />
      </header>
      {workspace.projectFiles.libraryOpen && (
        <ProjectLibraryPage workspace={workspace} />
      )}
      <main className="workspace" hidden={workspace.projectFiles.libraryOpen}>
        <WorkspaceSidebar
          tracing={tracing}
          workspace={workspace}
          onTabChange={(tab) => {
            if (tab !== workspace.activeTab) {
              setSelectionTool(null)
              workspace.setPieceScaleDraft(null)
            }
            if (tab === 'Pieces') void workspace.openPieces()
            else workspace.setActiveTab(tab)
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
          pieceControl={
            <>
              <button
                disabled={busy || !layout}
                aria-pressed={tracing}
                onClick={() => openTool('trace')}
              >
                Trace piece
              </button>
              {tool?.mode === 'trace' && toolPanel}
            </>
          }
          onEditOutline={() => {
            if (!selectedPiece?.outline || !pattern) return
            setPan(false)
            setSelectionTool({
              mode: 'trace',
              pattern,
              unit,
              points: selectedPiece.outline,
              target: '',
              editId: selectedPiece.id,
              snapLines: snapOutline,
            })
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
                  {measurement(
                    (canvasPattern?.width ?? 0) * layout.settings.scale,
                    unit,
                  )}{' '}
                  ×{' '}
                  {measurement(
                    (canvasPattern?.height ?? 0) *
                      (layout.settings.scaleY ?? layout.settings.scale),
                    unit,
                  )}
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
            showPaper &&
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
                selectedPiece={
                  tool?.mode === 'trace' ? undefined : selectedPiece
                }
                pieces={
                  workspace.activeTab === 'Pieces' && !tool
                    ? workspace.project.pieces.filter(
                        (p) => p.patternIndex === activePattern && !p.removed,
                      )
                    : undefined
                }
                joins={workspace.pieceArt?.joins}
                onSelectPiece={(id) => {
                  workspace.setSelectedPieceId(id)
                  workspace.setPieceScaleDraft(null)
                }}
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
                  !canvasLayout.placements &&
                  editingPages &&
                  !!pattern.parts &&
                  pattern.parts.length > 1 &&
                  workspace.activeTab !== 'Pieces' &&
                  !tool &&
                  !pan
                }
                picker={
                  tool
                    ? {
                        points,
                        onUndo: undoPoint,
                        onCancel: cancelTool,
                        guide,
                        closing,
                        editingOutline: !!tool.editId,
                        onEdit: tracing
                          ? (points) =>
                              setSelectionTool({ ...tool, points, steps: [] })
                          : undefined,
                        onStroke: tracing ? addTrace : undefined,
                        onPick: (point) => {
                          if (
                            tool.mode === 'trace' &&
                            points.some(
                              (p) =>
                                Math.hypot(point.x - p.x, point.y - p.y) <
                                0.001,
                            )
                          )
                            return
                          if (tracing) return addTrace([point])
                          if (points.length >= 2) return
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
          {showPaper && (
            <div className="preview-footer">
              {layout?.placements && !canvasLayout?.placements ? (
                <span>Open Print to see sheet placement</span>
              ) : layout?.reducedSheets ? (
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
                    ? `${layout.tiles.length} ${layout.tiles.length === 1 ? 'sheet' : 'sheets'} · ${layout.placements ? (layout.settings.landscape ? 'Landscape' : 'Portrait') : layout.sourceSheets ? 'Source grid' : layout.cols + ' across × ' + layout.rows + ' down'}`
                    : 'Checking sheets…'
                  : '—'}
              </strong>
            </div>
          )}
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
      {workspace.joiningPages && pattern?.parts && (
        <PageJoinDialog workspace={workspace} parts={pattern.parts} />
      )}
      {workspace.reviewingSvg && <SvgReview workspace={workspace} />}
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
