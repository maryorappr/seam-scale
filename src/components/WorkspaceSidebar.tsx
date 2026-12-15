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

const tabs = ['Pattern', 'Size', 'Print'] as const
export function WorkspaceSidebar({
  workspace: w,
  onTabChange,
  alignmentControl,
  scanControl,
  distanceControl,
  pieceControl,
  onClosePiece,
}: {
  workspace: ReturnType<typeof useWorkspace>
  onTabChange: (tab: (typeof tabs)[number]) => void
  alignmentControl: ReactNode
  scanControl: ReactNode
  distanceControl: ReactNode
  pieceControl: ReactNode
  onClosePiece: () => void
}) {
  const { pattern, assembly, busy, project } = w
  const allowOriginal =
    !!pattern &&
    hasOriginalPages(w.sheets.patterns[w.activePattern] ?? pattern, assembly) &&
    atOriginalSize(project.document) &&
    !w.layout?.sheetWarning
  function choosePaper(value: Paper | 'original') {
    project.update(
      value === 'original'
        ? { retileAt100: false, keepSheets: false }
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
            id={'tab-' + label.toLowerCase()}
            aria-selected={w.activeTab === label}
            aria-controls={'panel-' + i}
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
      {tabs.map((label, i) => (
        <div
          key={label}
          role="tabpanel"
          id={'panel-' + i}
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
                      <AlignmentTools workspace={w} />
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
                    aria-expanded={w.showPieces}
                    disabled={!pattern}
                    onClick={() => {
                      if (w.showPieces) onClosePiece()
                      w.setShowPieces(!w.showPieces)
                    }}
                  >
                    Resize individual piece
                  </button>
                  {w.showPieces && (
                    <PieceEditor workspace={w} traceControl={pieceControl} />
                  )}
                </section>
              </>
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
                <PrintFields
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
      <ExportActions workspace={w} />
    </aside>
  )
}
