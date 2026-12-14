import { useState } from 'react'
import type { Assembly } from '../lib/grid'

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
            onChange={(e) => {
              setColumns(e.target.value)
              const n = Number(e.target.value)
              if (Number.isInteger(n) && n > 0 && n <= count)
                setRows(
                  String(Math.max(Number(rows) || 1, Math.ceil(count / n))),
                )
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
            onChange={(e) => {
              setRows(e.target.value)
              const n = Number(e.target.value)
              if (Number.isInteger(n) && n > 0 && n <= count)
                setColumns(
                  String(Math.max(Number(columns) || 1, Math.ceil(count / n))),
                )
            }}
          />
        </label>
        <button
          className="apply-grid"
          disabled={busy}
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
    </div>
  )
}
