import { useState, type ReactNode } from 'react'
import type { useWorkspace } from '../hooks/useWorkspace'
import type { PatternPiece } from '../lib/document'
import { fromMm, toMm } from '../lib/units'
import { pieceFragments } from '../lib/pieces'

function RotationField({
  rotation,
  onRotate,
}: {
  rotation: number
  onRotate: (angle: number) => void
}) {
  const [angle, setAngle] = useState(String(rotation))
  function commit() {
    if (angle.trim()) onRotate(Number(angle))
    setAngle(String(rotation))
  }
  return (
    <label>
      Rotation (°)
      <input
        aria-label="Piece rotation"
        type="number"
        step="0.1"
        value={angle}
        onChange={(event) => setAngle(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault()
            commit()
          }
          if (event.key === 'Escape') setAngle(String(rotation))
        }}
      />
    </label>
  )
}

function PieceForm({
  piece,
  workspace,
}: {
  piece: PatternPiece
  workspace: ReturnType<typeof useWorkspace>
}) {
  const [name, setName] = useState(piece.name)
  const [notes, setNotes] = useState(piece.notes)
  const [region, setRegion] = useState(piece.region)
  const [scale, setScale] = useState(String(piece.scalePercent ?? 100))
  const { pattern, unit, busy, layout } = workspace
  const scaleX = layout?.settings.scale ?? 1
  const scaleY = layout?.settings.scaleY ?? scaleX
  const valid =
    name.trim().length > 0 &&
    Number(scale) >= 5 &&
    Number(scale) <= 500 &&
    Object.values(region).every(Number.isFinite) &&
    region.x >= 0 &&
    region.y >= 0 &&
    region.width > 0 &&
    region.height > 0 &&
    region.x + region.width <= (pattern?.width ?? 0) + 0.001 &&
    region.y + region.height <= (pattern?.height ?? 0) + 0.001
  return (
    <div className="piece-form">
      <p className="hint">
        Artwork from PDF pages{' '}
        {pattern
          ? pieceFragments(piece, pattern)
              .map((fragment) => fragment.sourcePage)
              .join(', ') || 'none (empty region)'
          : '—'}
        .
      </p>
      <label>
        Name
        <input
          id="piece-name"
          maxLength={200}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <div className="piece-region">
        {(['x', 'y', 'width', 'height'] as const).map((key) => (
          <label key={key}>
            {key} ({unit})
            <input
              aria-label={`Piece ${key}`}
              type="number"
              step="any"
              readOnly={!!piece.outline}
              value={Number(fromMm(region[key], unit).toFixed(4))}
              onChange={(e) =>
                setRegion((current) => ({
                  ...current,
                  [key]: toMm(Number(e.target.value), unit),
                }))
              }
            />
          </label>
        ))}
      </div>
      <label>
        Piece scale (%)
        <input
          aria-label="Piece scale"
          type="number"
          min="5"
          max="500"
          step="any"
          value={scale}
          onChange={(event) => {
            const value = event.target.value
            const scalePercent = Number(value)
            setScale(value)
            workspace.setPieceScaleDraft(
              scalePercent >= 5 && scalePercent <= 500
                ? { piece, scalePercent }
                : null,
            )
          }}
        />
      </label>
      {valid && (
        <p className="hint">
          Size in full PDF{' '}
          {Number(
            fromMm((region.width * Number(scale) * scaleX) / 100, unit).toFixed(
              3,
            ),
          )}{' '}
          ×{' '}
          {Number(
            fromMm(
              (region.height * Number(scale) * scaleY) / 100,
              unit,
            ).toFixed(3),
          )}{' '}
          {unit}
        </p>
      )}
      {piece.resizeInPattern &&
        Number(scale) === (piece.scalePercent ?? 100) && (
          <>
            <RotationField
              key={piece.rotation ?? 0}
              rotation={piece.rotation ?? 0}
              onRotate={(angle) => workspace.rotatePiece(piece, angle)}
            />
            <p className="hint">
              Drag the piece to move it, or drag the circular arrow to rotate
              it.
            </p>
          </>
        )}
      <label>
        Notes
        <textarea
          maxLength={2000}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </label>
      {!valid && (
        <p role="alert">
          Use a name, a region inside the pattern, and a scale between 5% and
          500%.
        </p>
      )}
      <button
        className="apply-piece"
        disabled={busy || !valid}
        onClick={() =>
          workspace.updatePiece(piece, {
            ...piece,
            name: name.trim(),
            notes,
            region,
            scalePercent: Number(scale),
            resizeInPattern: true,
          })
        }
      >
        Apply piece changes
      </button>
      <button
        className="save-piece"
        disabled={busy || !valid}
        onClick={() =>
          void workspace.savePiecePdf({
            ...piece,
            region,
            name: name.trim(),
            scalePercent: Number(scale),
          })
        }
      >
        Save piece PDF
      </button>
      <button
        className="delete-piece"
        disabled={busy}
        onClick={() => workspace.updatePiece(piece)}
      >
        Delete piece
      </button>
    </div>
  )
}
export function PieceEditor({
  workspace,
  traceControl,
}: {
  workspace: ReturnType<typeof useWorkspace>
  traceControl: ReactNode
}) {
  const {
    project,
    pattern,
    activePattern,
    selectedPieceId,
    setSelectedPieceId,
    busy,
  } = workspace
  if (!pattern) return null
  const pieces = project.pieces.filter(
    (piece) => piece.patternIndex === activePattern,
  )
  const selected = pieces.find((piece) => piece.id === selectedPieceId)
  return (
    <div className="piece-editor">
      <p className="hint">
        Trace a piece or add a rectangular region. Apply its scale to include it
        in the full pattern PDF.
      </p>
      {traceControl}
      <button
        className="add-piece"
        disabled={busy || project.pieces.length >= 1000}
        onClick={() => {
          const piece: PatternPiece = {
            id: crypto.randomUUID(),
            name: `Piece ${pieces.length + 1}`,
            patternIndex: activePattern,
            notes: '',
            region: {
              x: 0,
              y: 0,
              width: pattern.width,
              height: pattern.height,
            },
          }
          project.setPieces([...project.pieces, piece])
          setSelectedPieceId(piece.id)
        }}
      >
        Add named piece
      </button>
      <select
        aria-label="Pattern piece"
        value={selected?.id ?? ''}
        onChange={(e) => {
          workspace.setPieceScaleDraft(null)
          setSelectedPieceId(e.target.value || null)
        }}
      >
        <option value="">Select a piece</option>
        {pieces.map((piece) => (
          <option key={piece.id} value={piece.id}>
            {piece.name}
          </option>
        ))}
      </select>
      {selected && (
        <PieceForm
          key={`${selected.id}:${selected.name}:${JSON.stringify(selected.region)}:${selected.notes}:${selected.scalePercent}:${selected.resizeInPattern}`}
          piece={selected}
          workspace={workspace}
        />
      )}
    </div>
  )
}
