import type { useWorkspace } from '../hooks/useWorkspace'
import { formatPageRange } from '../lib/pages'
import { measurement } from '../lib/units'
export function SourceControls({
  workspace,
}: {
  workspace: ReturnType<typeof useWorkspace>
}) {
  const {
    pattern,
    source,
    selectedPages,
    assembly,
    setSelection,
    unit,
    busy,
    setError,
    input,
    load,
    open,
  } = workspace
  return (
    <section>
      <p className="step">01 / YOUR PATTERN</p>
      <h2>Start with a shape</h2>
      <button className="import" disabled={busy} onClick={() => void open()}>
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
        Select just the templates and skip instructions. Join tiled patterns in
        a grid, or keep independent templates separate.
      </p>
    </section>
  )
}
