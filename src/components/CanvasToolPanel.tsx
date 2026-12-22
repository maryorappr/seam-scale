import type { Settings } from '../lib/layout'
import {
  pointDistance,
  scaleToDistance,
  type CanvasPoint,
} from '../lib/measurement'
import { measurement, toMm, type Unit } from '../lib/units'
import type { Pattern } from '../lib/pattern'
import { scanProposal, scanSize, type ScanTransform } from '../lib/scan'

export type CanvasTool = {
  mode: 'measure' | 'trace' | 'join' | 'calibrate' | 'straighten'
  points: CanvasPoint[]
  target: string
  unit: Unit
  snapLines?: boolean
  editId?: string
  steps?: number[]
}

type Props = {
  tool: CanvasTool
  settings: Settings
  busy: boolean
  sourcePageAt: (point: CanvasPoint) => number | undefined
  onChange: (patch: Partial<CanvasTool>) => void
  onUndo: () => void
  onClose: () => void
  onMeasure: (a: CanvasPoint, b: CanvasPoint, mm: number) => boolean
  onTrace: (points: CanvasPoint[]) => boolean
  onJoin: (a: CanvasPoint, b: CanvasPoint) => Promise<boolean>
  pattern: Pattern
  onScan: (points: CanvasPoint[], target?: number) => Promise<boolean>
  vectorStatus: string
}

export function CanvasToolPanel({
  tool,
  settings,
  busy,
  sourcePageAt,
  onChange,
  onUndo,
  onClose,
  onMeasure,
  onTrace,
  onJoin,
  pattern,
  onScan,
  vectorStatus,
}: Props) {
  const { mode, points, target, unit } = tool
  const fixedPage =
    mode === 'join' && points[0] ? sourcePageAt(points[0]) : undefined
  const movingPage =
    mode === 'join' && points[1] ? sourcePageAt(points[1]) : undefined
  const canAlign =
    fixedPage !== undefined &&
    movingPage !== undefined &&
    fixedPage !== movingPage
  const distance =
    mode === 'measure' && points.length === 2
      ? pointDistance(points[0], points[1], settings.scale, settings.scaleY)
      : null
  const targetMm = toMm(Number(target), unit)
  let proposal = ''
  let invalid = ''
  const scan = pattern.scan
  let scanTransform: ScanTransform | undefined
  const scanMode = mode === 'calibrate' || mode === 'straighten'
  if (
    scan &&
    scanMode &&
    points.length === 2 &&
    (mode === 'straighten' || target !== '')
  ) {
    try {
      scanTransform = scanProposal(
        scan,
        points,
        mode === 'calibrate' ? targetMm : undefined,
      )
    } catch (error) {
      invalid =
        error instanceof Error ? error.message : 'Choose a valid reference.'
    }
  }
  const size = scan && scanTransform && scanSize(scan, scanTransform)
  const correction =
    scanTransform && scan
      ? ((scanTransform.angle - scan.angle + 540) % 360) - 180
      : 0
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
      <p
        id="canvas-point-keys"
        className={mode === 'trace' ? 'visually-hidden' : 'hint'}
      >
        Tab to the point picker. Use arrow keys to move and Enter to pick. Hold
        Shift for larger steps or Ctrl for finer steps.
      </p>
      {mode === 'trace' && (
        <>
          <span>
            Click along an edge or drag to trace. Drag a point to correct it or
            right-click to remove it.{' '}
            {tool.editId && 'Double-click an edge to insert a point.'}{' '}
            {points.length} points.
          </span>
          {vectorStatus && (
            <label>
              <input
                type="checkbox"
                checked={tool.snapLines !== false}
                onChange={(event) =>
                  onChange({ snapLines: event.target.checked })
                }
              />
              Snap to outline
              <span className="hint" role="status">
                {vectorStatus}
              </span>
            </label>
          )}
          <button
            disabled={busy || points.length < 3}
            onClick={() => {
              if (onTrace(points)) onClose()
            }}
          >
            {tool.editId ? 'Apply outline' : 'Close outline'}
          </button>
        </>
      )}
      {scanMode && (
        <form
          onSubmit={async (event) => {
            event.preventDefault()
            if (
              scanTransform &&
              (await onScan(
                points,
                mode === 'calibrate' ? targetMm : undefined,
              ))
            )
              onClose()
          }}
        >
          <span>
            {mode === 'calibrate'
              ? 'Pick the two ends of a known distance on the scan.'
              : 'Pick two points on a line that should be horizontal or vertical.'}
          </span>
          {mode === 'calibrate' && (
            <label>
              Reference distance ({unit})
              <input
                aria-label="Reference distance"
                type="number"
                step="any"
                value={target}
                onChange={(event) => onChange({ target: event.target.value })}
              />
            </label>
          )}
          {size && scan && scanTransform && mode === 'straighten' && (
            <svg
              role="img"
              aria-label="Straightened scan preview"
              width="100%"
              height="140"
              viewBox={`0 0 ${size.width} ${size.height}`}
            >
              <image
                href={pattern.scanPreview}
                width={scan.width * scan.factor}
                height={scan.height * scan.factor}
                transform={`translate(${-size.x} ${-size.y}) rotate(${scanTransform.angle})`}
              />
            </svg>
          )}
          <span role="status">
            {invalid ||
              (size &&
                `${mode === 'straighten' ? `Rotate by ${correction.toFixed(2)}° · ` : ''}${measurement(size.width, unit)} × ${measurement(size.height, unit)}`)}
          </span>
          <button disabled={busy || !scanTransform}>
            {mode === 'calibrate' ? 'Apply calibration' : 'Apply straightening'}
          </button>
        </form>
      )}
      {mode === 'join' && (
        <>
          <p className="hint">
            Use a mark printed on both pages, such as the same crosshair. The
            second page slides until the marks meet. Its size and angle stay the
            same.
          </p>
          <p role="status">
            {canAlign
              ? `Page ${movingPage} will move. Page ${fixedPage} will stay in place.`
              : points.length === 2
                ? 'Undo a point and choose matching marks on two different pages.'
                : fixedPage !== undefined
                  ? `Page ${fixedPage} is fixed. Click the matching mark on the page you want to move.`
                  : points.length
                    ? 'Undo the point and click a mark inside the page you want to keep fixed.'
                    : 'First, click the mark on the page you want to keep fixed.'}
          </p>
          <button
            disabled={busy || !canAlign}
            onClick={async () => {
              if (await onJoin(points[0], points[1])) onClose()
            }}
          >
            Move page {canAlign ? movingPage : ''}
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
      <button disabled={busy || !points.length} onClick={onUndo}>
        Undo point
      </button>
      <button disabled={busy} onClick={onClose}>
        Close tool
      </button>
    </div>
  )
}
