import type { ReactNode } from 'react'
import type { useWorkspace } from '../hooks/useWorkspace'
import { atOriginalSize } from '../lib/document'
import type { Paper } from '../lib/layout'
import { hasOriginalPages } from '../lib/source-sheets'
import { SourceControls } from './SourceControls'
import { SizingControls } from './SizingControls'
import { AlignmentTools } from './AlignmentTools'
import { GridEditor } from './GridEditor'
import { PrintFields, ExportActions } from './PrintControls'
import { PieceEditor } from './PieceEditor'
import { OverlapJoins } from './OverlapJoins'

const tabs = ['Pattern', 'Size', 'Pieces', 'Print'] as const
const panelId = { Pattern: 0, Size: 1, Print: 2, Pieces: 3 }
export function WorkspaceSidebar({
  workspace: w,
  tracing,
  onTabChange,
  alignmentControl,
  scanControl,
  distanceControl,
  pieceControl,
  onEditOutline,
}: {
  workspace: ReturnType<typeof useWorkspace>
  tracing: boolean
  onTabChange: (tab: (typeof tabs)[number]) => void
  alignmentControl: ReactNode
  scanControl: ReactNode
  distanceControl: ReactNode
  pieceControl: ReactNode
  onEditOutline: () => void
}) {
  const { pattern, assembly, busy, project } = w
  const piecesOpen = w.activeTab === 'Pieces'
  const allowOriginal =
    !!pattern &&
    hasOriginalPages(w.sheets.patterns[w.activePattern] ?? pattern, assembly) &&
    atOriginalSize(project.document) &&
    !w.layout?.sheetWarning
  function choosePaper(value: Paper | 'original') {
    project.update(
      value === 'original'
        ? { retileAt100: false, keepSheets: false, printLayout: 'standard' }
        : { paper: value, retileAt100: true, keepSheets: false },
    )
  }
  return (
    <aside className="controls" aria-label="Pattern and print settings">
      <div
        className="workspace-tabs"
        role="tablist"
        aria-label="Pattern settings"
      >
        {tabs.map((label, i) => (
          <button
            key={label}
            role="tab"
            disabled={busy}
            id={'tab-' + label.toLowerCase()}
            aria-selected={w.activeTab === label}
            aria-controls={'panel-' + panelId[label]}
            tabIndex={w.activeTab === label ? 0 : -1}
            onClick={() => onTabChange(label)}
            onKeyDown={(e) => {
              const next = {
                ArrowLeft: (i + tabs.length - 1) % tabs.length,
                ArrowRight: (i + 1) % tabs.length,
                Home: 0,
                End: tabs.length - 1,
              }[e.key]
              if (next === undefined) return
              e.preventDefault()
              onTabChange(tabs[next])
              document
                .getElementById('tab-' + tabs[next].toLowerCase())
                ?.focus()
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {tabs.map((label) => (
        <div
          key={label}
          role="tabpanel"
          id={'panel-' + panelId[label]}
          aria-labelledby={'tab-' + label.toLowerCase()}
          hidden={w.activeTab !== label}
          className="settings-panel"
        >
          <fieldset disabled={busy} className="controls-lock">
            {label === 'Pattern' && (
              <>
                <SourceControls workspace={w} />
                {pattern?.scan && (
                  <section aria-label="Scan tools">{scanControl}</section>
                )}
                {pattern?.parts &&
                  assembly.mode === 'grid' &&
                  pattern.parts.length > 1 && (
                    <>
                      {!pattern.beforeJoin && <AlignmentTools workspace={w} />}
                      <section className="page-join-actions">
                        <button onClick={w.openPageJoin}>
                          Join pages manually
                        </button>
                        {pattern.beforeJoin && (
                          <button
                            onClick={() => void w.applyPageJoin('restore')}
                          >
                            Undo joins
                          </button>
                        )}
                      </section>
                      <section aria-label="Manual page alignment">
                        {alignmentControl}
                      </section>
                      <OverlapJoins
                        parts={pattern.parts}
                        assembly={assembly}
                        onChange={(options) => void w.reflow(options)}
                      />
                      <GridEditor
                        key={[
                          pattern.name,
                          pattern.sourcePages?.join(','),
                          assembly.columns,
                          assembly.rows,
                        ].join(':')}
                        assembly={assembly}
                        count={pattern.parts.length}
                        busy={busy}
                        editing={w.editingPages}
                        snap={w.snapPages}
                        onEditing={w.setEditingPages}
                        onSnap={w.setSnapPages}
                        onApply={(options) => void w.reflow(options)}
                      />
                    </>
                  )}
              </>
            )}
            {label === 'Size' && (
              <>
                <SizingControls workspace={w} />
                <section aria-label="Resize by distance">
                  {distanceControl}
                </section>
                <section>
                  <button
                    className="toggle-piece-editor"
                    disabled={busy || !pattern}
                    onClick={() => onTabChange('Pieces')}
                  >
                    Resize individual piece →
                  </button>
                </section>
              </>
            )}
            {label === 'Pieces' && piecesOpen && (
              <section>
                <PieceEditor
                  workspace={w}
                  traceControl={pieceControl}
                  onEditOutline={onEditOutline}
                />
              </section>
            )}
            {label === 'Print' && (
              <section>
                <h2>Paper and guides</h2>
                {window.seamAndScale?.printPdf && (
                  <button
                    className="print-pattern"
                    disabled={busy || !w.layout}
                    onClick={() => void w.printPattern()}
                  >
                    Print…
                  </button>
                )}
                <div className="field">
                  <label htmlFor="print-layout">Print layout</label>
                  <select
                    id="print-layout"
                    value={project.printLayout}
                    onChange={(e) =>
                      project.update({
                        printLayout: e.target
                          .value as typeof project.printLayout,
                      })
                    }
                  >
                    <option value="standard">Standard</option>
                    <option value="whole">Reduce whitespace</option>
                    <option value="pages">Optimize for fewer pages</option>
                  </select>
                </div>
                {project.printLayout !== 'standard' && (
                  <p className="hint">
                    {project.printLayout === 'whole'
                      ? 'Keep pieces whole on one sheet whenever they fit. Pieces can turn 90° to save space.'
                      : 'Tries both paper orientations and different arrangements. Only oversized pieces are tiled.'}{' '}
                    Check the PDF preview for touching pieces and loose
                    markings.
                  </p>
                )}
                <PrintFields
                  automatic={project.printLayout === 'pages'}
                  layout={w.layout}
                  choosePaper={allowOriginal ? choosePaper : undefined}
                  settings={project.document}
                  update={project.update}
                />
              </section>
            )}
          </fieldset>
        </div>
      ))}
      <ExportActions workspace={w} tracing={tracing} />
    </aside>
  )
}
