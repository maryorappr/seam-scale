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
  } = workspace
  return (
    <section>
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
      {!source && !pattern?.scan && (
        <p className="hint">
          Select just the templates and skip instructions. Join tiled patterns
          in a grid, or keep independent templates separate.
        </p>
      )}
    </section>
  )
}
