import { useRef, type PointerEvent } from 'react'
import type { CanvasPoint } from '../lib/measurement'
import {
  piecePoint,
  pieceTransform,
  rotatePiecePlacement,
  type PiecePlacement,
} from '../lib/piece-composition'

type Props = {
  edit: PiecePlacement
  name: string
  color: string
  sx: number
  sy: number
  viewWidth: number
  viewHeight: number
  point: (event: PointerEvent<SVGGElement>) => CanvasPoint
  onPreview: (edit: PiecePlacement | null) => void
  onRotate: (angle: number) => void
}

export function PieceRotationHandle({
  edit,
  name,
  color,
  sx,
  sy,
  viewWidth,
  viewHeight,
  point,
  onPreview,
  onRotate,
}: Props) {
  const gesture = useRef<{
    pointerId: number
    edit: PiecePlacement
    center: CanvasPoint
    startAngle: number
  } | null>(null)
  const matrix = pieceTransform(edit)
  const center = {
    x: edit.position.x + matrix.width / 2,
    y: edit.position.y + matrix.height / 2,
  }
  const edge = piecePoint(
    { x: edit.region.x + edit.region.width / 2, y: edit.region.y },
    matrix,
  )
  const dx = (edge.x - center.x) * sx
  const dy = (edge.y - center.y) * sy
  const length = Math.hypot(dx, dy)
  const x = Math.min(
    viewWidth - 16,
    Math.max(-4, edge.x * sx + (8 * dx) / length),
  )
  const y = Math.min(
    viewHeight - 16,
    Math.max(-4, edge.y * sy + (8 * dy) / length),
  )
  const pointerAngle = (
    event: PointerEvent<SVGGElement>,
    pivot: CanvasPoint,
  ) => {
    const p = point(event)
    return (Math.atan2(p.y - pivot.y, p.x - pivot.x) * 180) / Math.PI
  }
  function rotated(
    event: PointerEvent<SVGGElement>,
    start: NonNullable<typeof gesture.current>,
  ) {
    const angle =
      start.edit.rotation + pointerAngle(event, start.center) - start.startAngle
    return rotatePiecePlacement(
      start.edit,
      event.shiftKey ? Math.round(angle / 15) * 15 : angle,
    )
  }
  function cancel(event: PointerEvent<SVGGElement>) {
    if (gesture.current?.pointerId !== event.pointerId) return
    gesture.current = null
    onPreview(null)
  }
  return (
    <g
      className="piece-rotation-handle"
      role="slider"
      tabIndex={0}
      aria-label={`Rotate ${name}`}
      aria-valuemin={0}
      aria-valuemax={359.9}
      aria-valuenow={edit.rotation}
      aria-valuetext={`${edit.rotation} degrees clockwise`}
      onPointerDown={(event) => {
        if (event.button !== 0 || gesture.current) return
        event.preventDefault()
        event.currentTarget.focus({ preventScroll: true })
        event.currentTarget.setPointerCapture(event.pointerId)
        gesture.current = {
          pointerId: event.pointerId,
          edit,
          center,
          startAngle: pointerAngle(event, center),
        }
      }}
      onPointerMove={(event) => {
        const start = gesture.current
        if (start?.pointerId === event.pointerId)
          onPreview(rotated(event, start))
      }}
      onPointerUp={(event) => {
        const start = gesture.current
        if (start?.pointerId !== event.pointerId) return
        const result = rotated(event, start)
        cancel(event)
        onRotate(result.rotation)
      }}
      onPointerCancel={cancel}
      onLostPointerCapture={cancel}
      onKeyDown={(event) => {
        const step = {
          ArrowLeft: -1,
          ArrowDown: -1,
          ArrowRight: 1,
          ArrowUp: 1,
        }[event.key]
        if (step === undefined || gesture.current) return
        event.preventDefault()
        onRotate(edit.rotation + step * (event.shiftKey ? 15 : 1))
      }}
    >
      <line
        x1={edge.x * sx}
        y1={edge.y * sy}
        x2={x}
        y2={y}
        stroke={color}
        vectorEffect="non-scaling-stroke"
        pointerEvents="none"
      />
      <g transform={`translate(${x} ${y})`}>
        <circle
          r="4"
          fill="white"
          stroke={color}
          vectorEffect="non-scaling-stroke"
        />
        <path
          d="M1.7 -1.5A2.1 2.1 0 1 0 2 0.7M1.7 -3V-1.5H0.2"
          fill="none"
          stroke={color}
          strokeWidth=".65"
          pointerEvents="none"
        />
      </g>
      <title>Drag to rotate. Hold Shift to snap to 15°.</title>
    </g>
  )
}
