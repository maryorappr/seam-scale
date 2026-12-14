import type { Settings } from '../lib/layout'
import {
  pointDistance,
  scaleToDistance,
  type CanvasPoint,
} from '../lib/measurement'
import { measurement, toMm, type Unit } from '../lib/units'

export type CanvasTool = {
  mode: 'measure' | 'trace' | 'join'
  points: CanvasPoint[]
  target: string
  unit: Unit
}

type Props = {
  tool: CanvasTool
  settings: Settings
  busy: boolean
  onChange: (patch: Partial<CanvasTool>) => void
  onClose: () => void
  onMeasure: (a: CanvasPoint, b: CanvasPoint, mm: number) => boolean
  onTrace: (points: CanvasPoint[]) => boolean
  onJoin: (a: CanvasPoint, b: CanvasPoint) => Promise<boolean>
}

export function CanvasToolPanel({
  tool,
  settings,
  busy,
  onChange,
  onClose,
  onMeasure,
  onTrace,
  onJoin,
}: Props) {
  const { mode, points, target, unit } = tool
  const distance =
    mode === 'measure' && points.length === 2
      ? pointDistance(points[0], points[1], settings.scale, settings.scaleY)
      : null
  const targetMm = toMm(Number(target), unit)
  let proposal = ''
  let invalid = ''
  if (distance !== null && target !== '') {
    try {
      const result = scaleToDistance(points[0], points[1], settings, targetMm)
      const x = Number(result.scale).toFixed(2)
      const y = Number(result.heightScale).toFixed(2)
      proposal =
        x === y
          ? 'New scale ' + x + '%'
          : 'New scale ' + x + '% wide × ' + y + '% high'
    } catch (error) {
      invalid =
        error instanceof Error ? error.message : 'Choose a valid distance.'
    }
  }
  return (
    <div
      className="canvas-tool"
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose()
      }}
    >
      {mode === 'trace' && (
        <>
          <span>
            Click around the piece, then close the outline. {points.length}{' '}
            points.
          </span>
          <button
            disabled={busy || points.length < 3}
            onClick={() => {
              if (onTrace(points)) onClose()
            }}
          >
            Close outline
          </button>
        </>
      )}
      {mode === 'join' && (
        <>
          <span>
            {points.length
              ? 'Pick the matching mark on the page to move.'
              : 'Pick a registration mark on the page to keep fixed.'}
          </span>
          <button
            disabled={busy || points.length !== 2}
            onClick={async () => {
              if (await onJoin(points[0], points[1])) onClose()
            }}
          >
            Align pages
          </button>
        </>
      )}
      {mode === 'measure' && (
        <form
          onSubmit={(event) => {
            event.preventDefault()
            if (proposal && onMeasure(points[0], points[1], targetMm)) onClose()
          }}
        >
          <span>
            {distance === null
              ? points.length
                ? 'Pick the second point.'
                : 'Pick two points on the pattern.'
              : 'Current distance ' + measurement(distance, unit)}
          </span>
          <label>
            Target distance ({unit}){' '}
            <input
              aria-label="Target distance"
              type="number"
              step="any"
              value={target}
              onChange={(event) => onChange({ target: event.target.value })}
            />
          </label>
          <span role="status">{invalid || proposal}</span>
          <button disabled={busy || !proposal}>Resize pattern</button>
        </form>
      )}
      <button
        disabled={busy || !points.length}
        onClick={() => onChange({ points: points.slice(0, -1) })}
      >
        Undo point
      </button>
      <button disabled={busy} onClick={onClose}>
        Close tool
      </button>
    </div>
  )
}
