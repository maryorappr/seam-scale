import { useState } from 'react'
import type { Assembly } from '../lib/grid'
import { gridSizeError } from '../lib/grid'

type Props = {
  assembly: Assembly
  count: number
  busy: boolean
  editing: boolean
  snap: boolean
  onEditing: (value: boolean) => void
  onSnap: (value: boolean) => void
  onApply: (options: Assembly) => void
}

export function GridEditor({
  assembly,
  count,
  busy,
  editing,
  snap,
  onEditing,
  onSnap,
  onApply,
}: Props) {
  const [columns, setColumns] = useState(String(assembly.columns))
  const [rows, setRows] = useState(
    String(assembly.rows ?? Math.ceil(count / assembly.columns)),
  )
  const error = gridSizeError(Number(columns), Number(rows), count)
  return (
    <div className="grid-editor" aria-label="Arrange source pages">
      <div className="grid-editor-title">
        <strong>Arrange your pattern</strong>
        <span>Drag pages on the canvas. Snap swaps pages into grid cells.</span>
      </div>
      <div className="grid-editor-controls">
        <label>
          Columns
          <input
            id="grid-columns"
            type="number"
            min="1"
            max={count}
            value={columns}
            disabled={busy}
            aria-invalid={!!error}
            aria-describedby={error ? 'grid-size-error' : undefined}
            onChange={(e) => {
              setColumns(e.target.value)
            }}
          />
        </label>
        <label>
          Rows
          <input
            id="grid-rows"
            type="number"
            min="1"
            max={count}
            value={rows}
            disabled={busy}
            aria-invalid={!!error}
            aria-describedby={error ? 'grid-size-error' : undefined}
            onChange={(e) => {
              setRows(e.target.value)
            }}
          />
        </label>
        <button
          className="apply-grid"
          disabled={busy || !!error}
          onClick={() =>
            onApply({
              ...assembly,
              columns: Number(columns),
              rows: Number(rows),
              offsets: {},
            })
          }
        >
          Apply grid
        </button>
        <button
          className="reset-positions"
          disabled={busy}
          onClick={() => onApply({ ...assembly, offsets: {} })}
        >
          Reset positions
        </button>
        <label className="check-label">
          <input
            id="move-pages"
            type="checkbox"
            checked={editing}
            onChange={(e) => onEditing(e.target.checked)}
          />
          Move pages
        </label>
        <label className="check-label">
          <input
            id="snap-pages"
            type="checkbox"
            checked={snap}
            onChange={(e) => onSnap(e.target.checked)}
          />
          Snap to grid
        </label>
      </div>
      {error && (
        <p className="grid-size-error" id="grid-size-error" role="alert">
          {error} Your current arrangement has not changed.
        </p>
      )}
    </div>
  )
}
