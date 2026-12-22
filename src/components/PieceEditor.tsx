import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { useWorkspace } from '../hooks/useWorkspace'
import type { PatternPiece } from '../lib/document'
import { fromMm, toMm } from '../lib/units'
import { piecePlacement } from '../lib/piece-composition'
import { joinIndicators } from '../lib/piece-analysis'
import { pieceFragments } from '../lib/pieces'
import { pieceCutGeometry } from '../lib/piece-svg'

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
  onEditOutline,
}: {
  onEditOutline: () => void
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
  const draft = {
    ...piece,
    name: name.trim(),
    notes,
    region,
    scalePercent: Number(scale),
  }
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
  const cut = valid ? pieceCutGeometry(draft, workspace.project.document) : null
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
      {!piece.outline && (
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
      )}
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
      {cut ? (
        <p className="hint">
          Resized piece {Number(fromMm(cut.width, unit).toFixed(3))} ×{' '}
          {Number(fromMm(cut.height, unit).toFixed(3))} {unit}
        </p>
      ) : (
        valid &&
        !piece.outline && (
          <p className="hint">
            Size in full PDF{' '}
            {Number(
              fromMm(
                (region.width * Number(scale) * scaleX) / 100,
                unit,
              ).toFixed(3),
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
        )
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
      {!valid && (
        <p role="alert">
          Use a name, a region inside the pattern, and a scale between 5% and
          500%.
        </p>
      )}
      <div>
        <button
          className="apply-piece"
          disabled={busy || !valid}
          onClick={() =>
            workspace.updatePiece(piece, { ...draft, resizeInPattern: true })
          }
        >
          Apply piece changes
        </button>
        {piece.outline && (
          <button disabled={busy} onClick={onEditOutline}>
            Edit outline
          </button>
        )}
        <button
          className="delete-piece"
          disabled={busy}
          onClick={() =>
            workspace.updatePiece(piece, { ...piece, removed: true })
          }
        >
          Delete piece
        </button>
      </div>
      <details>
        <summary>Notes and more options</summary>
        <label>
          Notes
          <textarea
            maxLength={2000}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </label>
        <button
          className="save-piece"
          disabled={busy || !valid}
          onClick={() => void workspace.savePiecePdf(draft)}
        >
          Save piece PDF
        </button>
        {piece.outline ? (
          <button disabled={busy} onClick={() => workspace.updatePiece(piece)}>
            Forget outline
          </button>
        ) : (
          <button
            disabled={busy || !valid}
            onClick={() =>
              workspace.updatePiece(piece, {
                ...draft,
                outline: piecePlacement(draft).outline,
                resizeInPattern: true,
              })
            }
          >
            Use rectangle as cut outline
          </button>
        )}
      </details>
    </div>
  )
}
export function PieceIcon({
  cut,
}: {
  cut: ReturnType<typeof pieceCutGeometry>
}) {
  return (
    <span className="piece-icon">
      {cut && (
        <svg viewBox={`0 0 ${cut.width} ${cut.height}`} aria-hidden="true">
          <polygon
            points={cut.points.map((p) => p.x + ',' + p.y).join(' ')}
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      )}
    </span>
  )
}
function PieceRow({
  piece,
  cut,
  active,
  unit,
  joined,
  choose,
}: {
  piece: PatternPiece
  cut: ReturnType<typeof pieceCutGeometry>
  active: boolean
  unit: ReturnType<typeof useWorkspace>['unit']
  joined: boolean
  choose: () => void
}) {
  const ref = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (active) ref.current?.scrollIntoView({ block: 'nearest' })
  }, [active])
  const size = (n: number) =>
    Number(fromMm(n, unit).toFixed(unit === 'mm' ? 1 : 2))
  return (
    <button
      type="button"
      className="piece-row"
      ref={ref}
      onClick={choose}
      aria-pressed={active}
    >
      <PieceIcon cut={cut} />
      <span className="piece-info">
        <strong>{piece.name}</strong>
        {cut && (
          <small>
            {size(cut.width)} × {size(cut.height)} {unit}
          </small>
        )}
      </span>
      {joined && <span className="piece-joined">Joined</span>}
    </button>
  )
}
export function PieceEditor({
  workspace,
  traceControl,
  onEditOutline,
}: {
  workspace: ReturnType<typeof useWorkspace>
  traceControl: ReactNode
  onEditOutline: () => void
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
    (piece) => piece.patternIndex === activePattern && !piece.removed,
  )
  const selected = pieces.find((piece) => piece.id === selectedPieceId)
  const joins = workspace.pieceArt?.joins ?? []
  const rows = pieces.map((piece) => {
    const placement = piecePlacement(piece)
    const cut = pieceCutGeometry(
      { ...piece, outline: placement.outline },
      project.document,
    )
    const joined =
      piece.outline && joinIndicators(piece.outline, joins).length > 0
    return { piece, cut, joined }
  })
  const joined = rows.filter((row) => row.joined).length
  return (
    <div className="piece-editor">
      <div className="piece-heading">
        <strong>
          {pieces.length} {pieces.length === 1 ? 'piece' : 'pieces'}
        </strong>
        <button
          disabled={busy}
          onClick={() => void workspace.detectPieces(pattern.autoJoin ?? true)}
        >
          Find pieces
        </button>
      </div>
      {pattern.parts && pattern.parts.length > 1 && (
        <label className="check-label">
          <input
            type="checkbox"
            checked={pattern.autoJoin ?? true}
            onChange={(e) => void workspace.detectPieces(e.target.checked)}
          />
          Auto-join split pieces
        </label>
      )}
      {pattern.parts && pattern.parts.length > 1 && (
        <div className="page-join-actions">
          <button
            className="manual-join"
            disabled={busy}
            onClick={workspace.openPageJoin}
          >
            Join pages manually
          </button>
          {pattern.beforeJoin && (
            <button
              className="undo-joins"
              disabled={busy}
              onClick={() => void workspace.applyPageJoin('restore')}
            >
              Undo joins
            </button>
          )}
        </div>
      )}
      {joined ? (
        <p className="hint">
          {joined} {joined === 1 ? 'piece spans' : 'pieces span'} pages. Amber
          dots mark the joins.
        </p>
      ) : null}
      <div className="piece-tools">{traceControl}</div>
      <details>
        <summary>Rectangular region</summary>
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
      </details>
      {!busy && !pieces.length && (
        <p className="hint">
          No pieces yet. Trace an outline or check page alignment in Pattern.
        </p>
      )}
      {pieces.length > 0 && (
        <div
          className={'piece-list' + (selected ? ' has-selection' : '')}
          role="group"
          aria-label="Pattern pieces"
        >
          {rows.map(({ piece, cut, joined }) => (
            <PieceRow
              key={piece.id}
              piece={piece}
              cut={cut}
              active={selected === piece}
              unit={workspace.unit}
              joined={!!joined}
              choose={() => {
                workspace.setPieceScaleDraft(null)
                setSelectedPieceId(piece === selected ? null : piece.id)
              }}
            />
          ))}
        </div>
      )}
      {project.pieces.some(
        (p) => p.removed && p.patternIndex === activePattern,
      ) && (
        <details>
          <summary>Deleted pieces</summary>
          {project.pieces
            .filter((p) => p.removed && p.patternIndex === activePattern)
            .map((p) => (
              <button
                key={p.id}
                onClick={() =>
                  workspace.updatePiece(p, { ...p, removed: false })
                }
              >
                Restore {p.name}
              </button>
            ))}
        </details>
      )}
      {selected && (
        <PieceForm
          key={`${selected.id}:${selected.name}:${JSON.stringify(selected.region)}:${selected.notes}:${selected.scalePercent}:${selected.resizeInPattern}`}
          piece={selected}
          onEditOutline={onEditOutline}
          workspace={workspace}
        />
      )}
    </div>
  )
}
