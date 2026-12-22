import { useId, useLayoutEffect, useRef, useState } from 'react'
import type {
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
} from 'react'
import type { Pattern } from '../lib/pattern'
import type { CanvasPoint } from '../lib/measurement'
import type { Layout } from '../lib/layout'
import { tileGuides, guideGray } from '../lib/guides'
import { measurement } from '../lib/units'
import type { PatternPiece } from '../lib/document'
import {
  piecePlacement,
  piecePoint,
  pieceTransform,
  type PiecePlacement,
} from '../lib/piece-composition'
import { PieceRotationHandle } from './PieceRotationHandle'
import { joinIndicators } from '../lib/piece-analysis'
import { MAX_OUTLINE_POINTS } from '../lib/piece-artwork'
import { pointDistance } from '../lib/measurement'
import { seamCuts } from '../lib/grid'
import type { Segment } from '../lib/vector-lines'
import type { TraceGuide } from '../lib/trace-guide'
import type { HighlightColors } from '../lib/preferences'
type Props = {
  colors: HighlightColors
  pattern: Pattern
  layout: Layout
  zoom: number
  highlightPages: boolean
  pieces?: PatternPiece[]
  joins?: Segment[]
  onSelectPiece: (id: string) => void
  selectedPiece?: PatternPiece
  pieceEdits?: PiecePlacement[]
  editing: boolean
  busy: boolean
  snap: boolean
  sourceOverlap: number
  picker?: {
    points: CanvasPoint[]
    onPick: (p: CanvasPoint) => void
    onUndo: () => void
    onCancel: () => void
    guide?: TraceGuide
    editingOutline?: boolean
    closing?: CanvasPoint[]
    onEdit?: (points: CanvasPoint[]) => void
    onStroke?: (points: CanvasPoint[], radius: number) => void
  }
  onMove: (page: number, dx: number, dy: number) => void
  onMovePiece?: (position: CanvasPoint) => void
  onRotatePiece?: (rotation: number) => void
}
type Drag = {
  page: number
  startX: number
  startY: number
  dx: number
  dy: number
}
type PieceDrag = {
  id: string
  pointerId: number
  start: CanvasPoint
  origin: CanvasPoint
}

export function PatternCanvas({
  pattern,
  layout,
  zoom,
  highlightPages,
  colors,
  selectedPiece,
  pieces,
  joins,
  onSelectPiece,
  pieceEdits,
  editing,
  busy,
  snap,
  sourceOverlap,
  onMove,
  onMovePiece,
  onRotatePiece,
  picker,
}: Props) {
  const svg = useRef<SVGSVGElement>(null)
  const dragRef = useRef<Drag | null>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [lineSnap, setLineSnap] = useState<CanvasPoint>()
  const [keyCursor, setKeyCursor] = useState<CanvasPoint>()
  const keyMarker = useRef<SVGPathElement>(null)
  const pen = useRef<{
    id: number
    startX: number
    startY: number
    drawing: boolean
    preview: CanvasPoint[]
    points: CanvasPoint[]
    step: number
  } | null>(null)
  const suppressClick = useRef(false)
  const [stroke, setStroke] = useState<CanvasPoint[]>([])
  const pieceDrag = useRef<PieceDrag | null>(null)
  const [piecePreview, setPiecePreview] = useState<{
    edit: PiecePlacement
    moving: boolean
  } | null>(null)
  const artworkId = useId()
  const sx = layout.settings.scale
  const sy = layout.settings.scaleY ?? sx
  const sourceWidth = layout.placements
    ? Math.max(
        pattern.width * sx,
        ...layout.placements.map((p) => p.x + p.width),
      )
    : layout.width
  const sourceHeight = layout.placements
    ? Math.max(
        pattern.height * sy,
        ...layout.placements.map((p) => p.y + p.height),
      )
    : layout.height
  const cursor = keyCursor ??
    picker?.points.at(-1) ?? {
      x: pattern.width / 2,
      y: pattern.height / 2,
    }
  const originalEdits = drag ? [] : (pieceEdits ?? [])
  const previewPlacement =
    piecePreview?.edit.id === selectedPiece?.id
      ? (piecePreview?.edit ?? null)
      : null
  const edits = previewPlacement
    ? [
        ...originalEdits.filter((edit) => edit.id !== previewPlacement.id),
        previewPlacement,
      ]
    : originalEdits
  const selectedEdit = edits.find((edit) => edit.id === selectedPiece?.id)
  const pieceAnchor = selectedEdit?.position ?? selectedPiece?.region
  const selectedPlacement =
    selectedPiece && (selectedEdit ?? piecePlacement(selectedPiece))
  const polygonPoints = (outline: CanvasPoint[]) =>
    outline.map(({ x, y }) => [x * sx, y * sy].join(',')).join(' ')
  const gray = Math.round(guideGray(layout.settings.guideDarkness) * 255)
  const cuts = seamCuts(
    pattern.parts ?? [],
    drag ? undefined : pattern.assembly?.seams,
  )
  // Let pieces fill the work area. Page highlighting restores the print context.
  const tiles =
    (pieces || picker?.onEdit) && !highlightPages ? [] : layout.tiles
  const viewWidth =
    Math.max(
      layout.width,
      ...tiles.map((t) => t.x + (t.cells ? t.width : layout.printableWidth)),
    ) + 20
  const viewHeight =
    Math.max(
      layout.height,
      ...tiles.map((t) => t.y + (t.cells ? t.height : layout.printableHeight)),
    ) + 20
  function point(event: { clientX: number; clientY: number }, inset = 0) {
    const matrix = svg.current?.getScreenCTM()
    if (!matrix) return { x: 0, y: 0 }
    const position = new DOMPoint(event.clientX, event.clientY).matrixTransform(
      matrix.inverse(),
    )
    return { x: (position.x - inset) / sx, y: (position.y - inset) / sy }
  }
  function snapAt(p: CanvasPoint) {
    const matrix = svg.current?.getScreenCTM()
    if (!picker?.guide || !matrix) return
    return picker.guide.snap(
      p,
      sx * Math.hypot(matrix.a, matrix.b),
      sy * Math.hypot(matrix.c, matrix.d),
      pen.current?.points.at(-1) ?? picker.points.at(-1),
    )
  }
  useLayoutEffect(() => {
    keyMarker.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [keyCursor, zoom])

  function pickFromKeyboard(event: ReactKeyboardEvent<SVGRectElement>) {
    if (!picker || busy) return
    const direction = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    }[event.key]
    if (direction) {
      event.preventDefault()
      const step = event.ctrlKey ? 0.1 : event.shiftKey ? 10 : 1
      setKeyCursor({
        x: Math.min(pattern.width, Math.max(0, cursor.x + direction[0] * step)),
        y: Math.min(
          pattern.height,
          Math.max(0, cursor.y + direction[1] * step),
        ),
      })
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      picker.onPick((event.altKey ? undefined : snapAt(cursor)) ?? cursor)
    } else if (event.key === 'Backspace') {
      event.preventDefault()
      picker.onUndo()
    } else if (event.key === 'Escape') {
      event.preventDefault()
      picker.onCancel()
    }
  }
  function tracePoint(event: {
    clientX: number
    clientY: number
    altKey: boolean
  }) {
    const p = point(event, 10)
    const snapped = (!event.altKey && snapAt(p)) || p
    if (
      snapped.x >= 0 &&
      snapped.x <= pattern.width &&
      snapped.y >= 0 &&
      snapped.y <= pattern.height
    )
      return snapped
    return {
      x: Math.max(0, Math.min(pattern.width, snapped.x)),
      y: Math.max(0, Math.min(pattern.height, snapped.y)),
    }
  }
  function move(event: ReactPointerEvent<SVGGElement>) {
    if (!dragRef.current) return
    const p = point(event)
    const next = {
      ...dragRef.current,
      dx: Math.round((p.x - dragRef.current.startX) * 10) / 10,
      dy: Math.round((p.y - dragRef.current.startY) * 10) / 10,
    }
    dragRef.current = next
    setDrag(next)
  }
  function draggedPosition(
    event: ReactPointerEvent<SVGGElement>,
    state: PieceDrag,
  ) {
    const current = point(event)
    return {
      x: Math.max(
        0,
        state.origin.x + Math.round((current.x - state.start.x) * 10) / 10,
      ),
      y: Math.max(
        0,
        state.origin.y + Math.round((current.y - state.start.y) * 10) / 10,
      ),
    }
  }
  function cancelPieceDrag(event: ReactPointerEvent<SVGGElement>) {
    if (pieceDrag.current?.pointerId !== event.pointerId) return
    pieceDrag.current = null
    setPiecePreview(null)
  }
  return (
    <svg
      ref={svg}
      className={`pattern-canvas ${editing ? 'editing-pages' : ''}`}
      role={picker ? 'group' : 'img'}
      aria-label={`Pattern ${measurement(layout.width, layout.settings.unit ?? 'mm')} by ${measurement(layout.height, layout.settings.unit ?? 'mm')}, ${layout.rows} print rows by ${layout.cols} print columns`}
      viewBox={`0 0 ${viewWidth} ${viewHeight}`}
      style={{
        width: `min(${zoom}cqw, ${(zoom * viewWidth) / viewHeight}cqh)`,
        overflow: piecePreview ? 'visible' : undefined,
      }}
    >
      <defs>
        <pattern id="dots" width="5" height="5" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r="0.18" fill="#c5c9bc" />
        </pattern>
        {edits.length > 0 && (
          <mask
            id={artworkId + '-original'}
            maskUnits="userSpaceOnUse"
            x={0}
            y={0}
            width={sourceWidth}
            height={sourceHeight}
          >
            <rect width={sourceWidth} height={sourceHeight} fill="white" />
            {edits.map(({ id, outline }) => (
              <polygon key={id} points={polygonPoints(outline)} fill="black" />
            ))}
          </mask>
        )}
        {edits.map((edit, i) => (
          <clipPath key={edit.id} id={artworkId + '-piece-' + i}>
            <polygon
              points={polygonPoints(
                edit.outline.map((point) =>
                  piecePoint(point, pieceTransform(edit)),
                ),
              )}
            />
          </clipPath>
        ))}
      </defs>
      <rect width={viewWidth} height={viewHeight} fill="url(#dots)" />
      <g transform="translate(10 10)">
        <rect width={layout.width} height={layout.height} fill="white" />
        <g display={layout.placements ? 'none' : undefined}>
          <g id={artworkId + '-source'}>
            <g mask={edits.length ? `url(#${artworkId}-original)` : undefined}>
              <g id={artworkId}>
                {pattern.parts ? (
                  pattern.parts.map((part) => {
                    const offset =
                      drag?.page === part.page ? drag : { dx: 0, dy: 0 }
                    const x = (part.x + offset.dx) * sx
                    const y = (part.y + offset.dy) * sy
                    return (
                      <g
                        key={part.page}
                        className={`source-page ${drag?.page === part.page ? 'dragging' : ''}`}
                        data-page={part.page}
                        role={editing ? 'button' : undefined}
                        tabIndex={editing && !busy ? 0 : undefined}
                        aria-label={`Move PDF page ${part.page}`}
                        transform={`translate(${x} ${y})`}
                        onPointerDown={(event) => {
                          if (!editing || busy || event.button !== 0) return
                          event.preventDefault()
                          const p = point(event)
                          dragRef.current = {
                            page: part.page,
                            startX: p.x,
                            startY: p.y,
                            dx: 0,
                            dy: 0,
                          }
                          setDrag(dragRef.current)
                          event.currentTarget.setPointerCapture(event.pointerId)
                        }}
                        onPointerMove={move}
                        onPointerUp={(event) => {
                          if (!dragRef.current) return
                          move(event)
                          const current = dragRef.current!
                          dragRef.current = null
                          setDrag(null)
                          event.currentTarget.releasePointerCapture(
                            event.pointerId,
                          )
                          if (current.dx || current.dy)
                            onMove(current.page, current.dx, current.dy)
                        }}
                        onPointerCancel={() => {
                          dragRef.current = null
                          setDrag(null)
                        }}
                        onKeyDown={(event) => {
                          if (
                            !editing ||
                            busy ||
                            !event.key.startsWith('Arrow')
                          )
                            return
                          event.preventDefault()
                          const stepX = snap
                            ? part.width - sourceOverlap
                            : event.shiftKey
                              ? 10
                              : 1
                          const stepY = snap
                            ? part.height - sourceOverlap
                            : event.shiftKey
                              ? 10
                              : 1
                          onMove(
                            part.page,
                            event.key === 'ArrowLeft'
                              ? -stepX
                              : event.key === 'ArrowRight'
                                ? stepX
                                : 0,
                            event.key === 'ArrowUp'
                              ? -stepY
                              : event.key === 'ArrowDown'
                                ? stepY
                                : 0,
                          )
                        }}
                      >
                        <image
                          href={part.preview}
                          mask={
                            cuts.has(part.page)
                              ? `url(#${artworkId}-seam-${part.page})`
                              : undefined
                          }
                          width={part.width * sx}
                          height={part.height * sy}
                          preserveAspectRatio="none"
                        />
                        {cuts.has(part.page) && (
                          <mask
                            id={`${artworkId}-seam-${part.page}`}
                            maskUnits="userSpaceOnUse"
                            x={0}
                            y={0}
                            width={part.width * sx}
                            height={part.height * sy}
                          >
                            <rect
                              width={part.width * sx}
                              height={part.height * sy}
                              fill="white"
                            />
                            {cuts.get(part.page)!.map((cut, index) => (
                              <rect
                                key={index}
                                x={(cut.x - part.x) * sx}
                                y={(cut.y - part.y) * sy}
                                width={cut.width * sx}
                                height={cut.height * sy}
                                fill="black"
                              />
                            ))}
                          </mask>
                        )}
                        {editing && (
                          <>
                            <rect
                              className="source-page-outline"
                              width={part.width * sx}
                              height={part.height * sy}
                              fill="transparent"
                              stroke="#7c9c88"
                              strokeWidth="0.3"
                              vectorEffect="non-scaling-stroke"
                            />
                            <rect
                              width="22"
                              height="6"
                              x="1"
                              y="1"
                              rx="1"
                              fill="#eff5e9"
                              opacity="0.92"
                            />
                            <text x="3" y="5" fontSize="3.1" fill="#446b51">
                              PDF {part.page} · drag
                            </text>
                            <title>
                              Drag to move page {part.page}. Arrow keys move a
                              page; turn off Snap for fine positioning.
                            </title>
                          </>
                        )}
                      </g>
                    )
                  })
                ) : (
                  <image
                    href={pattern.preview}
                    width={pattern.width * sx}
                    height={pattern.height * sy}
                    preserveAspectRatio="none"
                  />
                )}
              </g>
            </g>
            {edits.map((edit, i) => {
              if (edit.removed) return null
              const { a, b, c, d, x, y } = pieceTransform(edit)
              return (
                <g
                  key={edit.id}
                  className="resized-pattern-piece"
                  clipPath={`url(#${artworkId}-piece-${i})`}
                  pointerEvents="none"
                  style={{ mixBlendMode: 'multiply' }}
                >
                  <use
                    href={`#${artworkId}`}
                    transform={`matrix(${a} ${(b * sy) / sx} ${(c * sx) / sy} ${d} ${x * sx} ${y * sy})`}
                  />
                </g>
              )
            })}
          </g>
        </g>
        {layout.placements?.map(
          ({ x, y, width, height, dx, dy, rotated, mask }, i) => (
            <g
              key={i}
              className="packed-piece"
              transform={
                rotated
                  ? `translate(${dx + height} ${dy}) rotate(90)`
                  : `translate(${dx} ${dy})`
              }
            >
              <svg
                width={width}
                height={height}
                viewBox={`${x} ${y} ${width} ${height}`}
                overflow="hidden"
              >
                {mask && (
                  <clipPath id={artworkId + '-crop-' + i}>
                    {mask.map((rect, j) => (
                      <rect key={j} {...rect} />
                    ))}
                  </clipPath>
                )}
                <use
                  href={'#' + artworkId + '-source'}
                  clipPath={
                    mask ? 'url(#' + artworkId + '-crop-' + i + ')' : undefined
                  }
                />
              </svg>
            </g>
          ),
        )}
        <g pointerEvents="none">
          {tiles.map((tile) => (
            <g key={tile.label}>
              <rect
                x={tile.x}
                y={tile.y}
                width={tile.cells ? tile.width : layout.printableWidth}
                height={tile.cells ? tile.height : layout.printableHeight}
                fill="none"
                stroke="#9aab96"
                strokeWidth="0.15"
              />
              {layout.settings.guideStyle !== 'none' &&
                tile.cutLines?.map((line, i) => (
                  <line
                    key={'cut' + i}
                    className="source-cut"
                    {...line}
                    stroke={`rgb(${gray}, ${gray}, ${gray})`}
                    strokeWidth={0.22}
                    strokeDasharray="1.6 0.9"
                  />
                ))}
              {tileGuides(tile, layout).map((line, i) => (
                <line
                  key={i}
                  x1={tile.x + line.x1}
                  y1={tile.y + line.y1}
                  x2={tile.x + line.x2}
                  y2={tile.y + line.y2}
                  className="alignment-guide"
                  stroke={`rgb(${gray}, ${gray}, ${gray})`}
                  strokeWidth="0.18"
                  strokeDasharray={line.dashed ? '0.5 0.9' : undefined}
                />
              ))}
              {layout.settings.showLabels !== false && (
                <text
                  className="sheet-label"
                  x={tile.x + 1}
                  y={tile.y + 4}
                  fontSize="2.8"
                  fill="#567650"
                  fontFamily="sans-serif"
                >
                  {tile.label}
                </text>
              )}
            </g>
          ))}
        </g>
        {pieces?.map((piece) => {
          if (!piece.outline) return null
          const matrix = pieceTransform(
            edits.find((e) => e.id === piece.id) ?? piecePlacement(piece),
          )
          const mapped = (p: CanvasPoint) => piecePoint(p, matrix)
          return (
            <g key={piece.id}>
              {piece !== selectedPiece && (
                <polygon
                  className="piece-target"
                  points={polygonPoints(piece.outline.map(mapped))}
                  fill={colors.namedPieces}
                  fillOpacity=".055"
                  stroke={colors.namedPieces}
                  strokeWidth="1.5"
                  vectorEffect="non-scaling-stroke"
                  role="button"
                  tabIndex={0}
                  aria-label={'Select ' + piece.name}
                  onClick={() => {
                    if (!busy) onSelectPiece(piece.id)
                  }}
                  onKeyDown={(event) => {
                    if (!busy && (event.key === 'Enter' || event.key === ' ')) {
                      event.preventDefault()
                      onSelectPiece(piece.id)
                    }
                  }}
                >
                  <title>{piece.name}</title>
                </polygon>
              )}
              {joinIndicators(piece.outline, joins ?? []).map((p, i) => {
                const marker = mapped(p)
                return (
                  <circle
                    key={i}
                    className="join-marker"
                    cx={marker.x * sx}
                    cy={marker.y * sy}
                    r="2"
                    stroke="#9c5205"
                    fill="#ffca5e"
                    vectorEffect="non-scaling-stroke"
                    pointerEvents="none"
                  />
                )
              })}
            </g>
          )
        })}
        {selectedPiece && selectedPlacement && pieceAnchor && (
          <g
            className={`piece-highlight${onMovePiece ? ' movable-piece' : ''}${piecePreview?.moving ? ' dragging-piece' : ''}`}
            pointerEvents={onMovePiece && !busy ? undefined : 'none'}
            role={onMovePiece ? 'group' : undefined}
            aria-label={
              onMovePiece
                ? `Move ${selectedPiece.name} with the arrow keys`
                : undefined
            }
            tabIndex={onMovePiece && !busy ? 0 : undefined}
            onPointerDown={(event) => {
              if (
                !onMovePiece ||
                busy ||
                event.button !== 0 ||
                pieceDrag.current
              )
                return
              event.preventDefault()
              event.currentTarget.focus({ preventScroll: true })
              event.currentTarget.setPointerCapture(event.pointerId)
              pieceDrag.current = {
                id: selectedPiece.id,
                pointerId: event.pointerId,
                start: point(event),
                origin: pieceAnchor,
              }
            }}
            onPointerMove={(event) => {
              const state = pieceDrag.current
              if (state?.pointerId === event.pointerId)
                setPiecePreview({
                  edit: {
                    ...piecePlacement(selectedPiece),
                    position: draggedPosition(event, state),
                  },
                  moving: true,
                })
            }}
            onPointerUp={(event) => {
              const state = pieceDrag.current
              if (state?.pointerId !== event.pointerId) return
              cancelPieceDrag(event)
              if (state.id === selectedPiece.id)
                onMovePiece?.(draggedPosition(event, state))
            }}
            onPointerCancel={cancelPieceDrag}
            onLostPointerCapture={cancelPieceDrag}
            onKeyDown={(event) => {
              if (!onMovePiece || busy || pieceDrag.current) return
              const offset = {
                ArrowLeft: [-1, 0],
                ArrowRight: [1, 0],
                ArrowUp: [0, -1],
                ArrowDown: [0, 1],
              }[event.key]
              if (!offset) return
              event.preventDefault()
              const step = event.shiftKey ? 10 : 1
              onMovePiece({
                x: Math.max(0, pieceAnchor.x + offset[0] * step),
                y: Math.max(0, pieceAnchor.y + offset[1] * step),
              })
            }}
          >
            {selectedPiece.outline || selectedEdit?.rotation ? (
              <polygon
                points={polygonPoints(
                  selectedEdit
                    ? selectedEdit.outline.map((point) =>
                        piecePoint(point, pieceTransform(selectedEdit)),
                      )
                    : selectedPlacement.outline,
                )}
                fill={colors.namedPieces}
                fillOpacity=".08"
                stroke={colors.namedPieces}
                strokeWidth="2"
                vectorEffect="non-scaling-stroke"
              />
            ) : (
              <rect
                x={pieceAnchor.x * sx}
                y={pieceAnchor.y * sy}
                width={
                  selectedPiece.region.width * sx * (selectedEdit?.factor ?? 1)
                }
                height={
                  selectedPiece.region.height * sy * (selectedEdit?.factor ?? 1)
                }
                fill={colors.namedPieces}
                fillOpacity=".08"
                stroke={colors.namedPieces}
                strokeWidth="2"
                vectorEffect="non-scaling-stroke"
              />
            )}
            <text
              x={pieceAnchor.x * sx + 3}
              y={pieceAnchor.y * sy + 8}
              fontSize="5"
              fill={colors.namedPieces}
            >
              {selectedPiece.name}
            </text>
          </g>
        )}
        {selectedPiece && selectedPlacement && onRotatePiece && !busy && (
          <PieceRotationHandle
            edit={selectedPlacement}
            name={selectedPiece.name}
            color={colors.namedPieces}
            sx={sx}
            sy={sy}
            viewWidth={viewWidth}
            viewHeight={viewHeight}
            point={(event) => point(event, 10)}
            onPreview={(edit) =>
              setPiecePreview(edit ? { edit, moving: false } : null)
            }
            onRotate={onRotatePiece}
          />
        )}
        {highlightPages && (
          <g className="page-highlights" pointerEvents="none">
            {!layout.placements &&
              pattern.parts?.map((part) => {
                const offset =
                  drag?.page === part.page ? drag : { dx: 0, dy: 0 }
                return (
                  <rect
                    key={part.page}
                    className="source-boundary-highlight"
                    x={(part.x + offset.dx) * sx}
                    y={(part.y + offset.dy) * sy}
                    width={part.width * sx}
                    height={part.height * sy}
                    fill="none"
                    stroke={colors.sourcePages}
                    strokeWidth="2"
                    strokeDasharray="7 4"
                    vectorEffect="non-scaling-stroke"
                  />
                )
              })}
            {tiles.map((tile) => (
              <g key={tile.label}>
                <rect
                  className="print-boundary-highlight"
                  data-sheet={tile.label}
                  x={tile.x}
                  y={tile.y}
                  width={tile.cells ? tile.width : layout.printableWidth}
                  height={tile.cells ? tile.height : layout.printableHeight}
                  fill={colors.printedSheets}
                  fillOpacity="0.035"
                  stroke={colors.printedSheets}
                  strokeDasharray={layout.sourceSheets ? '4 7' : undefined}
                  strokeDashoffset={layout.sourceSheets ? 4 : undefined}
                  strokeWidth="2"
                  vectorEffect="non-scaling-stroke"
                />
                <rect
                  x={tile.x + 1}
                  y={tile.y + 1}
                  width="14"
                  height="7"
                  rx="1"
                  fill="#ffffff"
                />
                <text
                  x={tile.x + 3}
                  y={tile.y + 6}
                  fontSize="4.5"
                  fill={colors.printedSheets}
                >
                  {tile.label}
                </text>
              </g>
            ))}
          </g>
        )}
        {picker && (
          <g className="point-picker" fill={colors.namedPieces}>
            <polyline
              points={picker.points
                .map((p) => [p.x * sx, p.y * sy].join(','))
                .join(' ')}
              fill="none"
              stroke={colors.namedPieces}
              strokeWidth="2"
              vectorEffect="non-scaling-stroke"
            />
            {!picker.onEdit &&
              picker.points.map((p, i) => (
                <g key={i} transform={`translate(${p.x * sx} ${p.y * sy})`}>
                  <path
                    d="M-1.8 0H1.8M0-1.8V1.8"
                    fill="none"
                    stroke={colors.namedPieces}
                    strokeWidth="2"
                    vectorEffect="non-scaling-stroke"
                  />
                  <text x="2" y="-2" fontSize="4">
                    {i + 1}
                  </text>
                </g>
              ))}
            {picker.guide &&
              lineSnap &&
              !picker.editingOutline &&
              !stroke.length &&
              picker.points.length > 0 && (
                <polyline
                  points={polygonPoints([
                    picker.points.at(-1)!,
                    ...picker.guide.between(picker.points.at(-1), lineSnap),
                    lineSnap,
                  ])}
                  fill="none"
                  stroke="#bc6005"
                  strokeWidth="2"
                  strokeDasharray="5 3"
                  vectorEffect="non-scaling-stroke"
                  pointerEvents="none"
                />
              )}
            {picker.guide && lineSnap && (
              <circle
                cx={lineSnap.x * sx}
                cy={lineSnap.y * sy}
                r="1.5"
                vectorEffect="non-scaling-stroke"
                strokeWidth="3"
                stroke="#bc6005"
                fill="white"
                pointerEvents="none"
              />
            )}
            <path
              ref={keyMarker}
              className="keyboard-point-cursor"
              d="M-3 0h6M0 -3v6"
              transform={`translate(${cursor.x * sx} ${cursor.y * sy})`}
              fill="none"
              stroke={colors.namedPieces}
              strokeWidth="3"
              vectorEffect="non-scaling-stroke"
              pointerEvents="none"
            />
            <rect
              width={pattern.width * sx}
              height={pattern.height * sy}
              fill="transparent"
              role="application"
              aria-label="Canvas point picker"
              aria-describedby="canvas-point-keys"
              tabIndex={busy ? -1 : 0}
              onFocus={() =>
                setKeyCursor(
                  picker.points.at(-1) ?? {
                    x: pattern.width / 2,
                    y: pattern.height / 2,
                  },
                )
              }
              onBlur={() => setKeyCursor(undefined)}
              onKeyDown={pickFromKeyboard}
              onPointerDown={(event) => {
                suppressClick.current = false
                if (
                  !picker.onStroke ||
                  busy ||
                  event.button !== 0 ||
                  !event.isPrimary
                )
                  return
                const step =
                  2 / ((svg.current?.getScreenCTM()?.a ?? 1) * Math.max(sx, sy))
                pen.current = {
                  id: event.pointerId,
                  startX: event.clientX,
                  startY: event.clientY,
                  drawing: false,
                  preview: [],
                  points: [tracePoint(event)],
                  step,
                }
                event.currentTarget.setPointerCapture(event.pointerId)
              }}
              onPointerUp={(event) => {
                const current = pen.current
                if (!current || current.id !== event.pointerId) return
                const last = tracePoint(event)
                pen.current = null
                setStroke([])
                if (
                  !current.drawing &&
                  Math.hypot(
                    event.clientX - current.startX,
                    event.clientY - current.startY,
                  ) < 4
                )
                  return
                if (pointDistance(last, current.points.at(-1)!) > 0.001)
                  current.points.push(last)
                if (current.points.length > 1) {
                  suppressClick.current = true
                  picker.onStroke?.(current.points, 6 * current.step)
                }
              }}
              onLostPointerCapture={() => {
                pen.current = null
                setStroke([])
              }}
              onPointerMove={(event) => {
                const current = pen.current
                if (current?.id === event.pointerId) {
                  if (
                    !current.drawing &&
                    Math.hypot(
                      event.clientX - current.startX,
                      event.clientY - current.startY,
                    ) < 4
                  )
                    return
                  current.drawing = true
                  const p = tracePoint(event)
                  if (
                    pointDistance(p, current.points.at(-1)!) >= current.step &&
                    current.points.length < 5000
                  ) {
                    current.points.push(p)
                    if (picker.guide) {
                      const from =
                        current.preview.at(-1) ?? picker.points.at(-1)
                      const segment = current.preview.length
                        ? [p]
                        : current.points
                      current.preview.push(
                        ...picker.guide.follow(from, segment),
                      )
                      setStroke(current.preview.slice())
                    } else setStroke(current.points.slice())
                  }
                }
                if (picker.guide)
                  setLineSnap(
                    event.altKey ? undefined : snapAt(point(event, 10)),
                  )
              }}
              onPointerLeave={() => setLineSnap(undefined)}
              onClick={(event) => {
                if (busy) return
                if (suppressClick.current) {
                  suppressClick.current = false
                  return
                }
                picker.onPick(tracePoint(event))
              }}
            />
            {picker.onEdit && (
              <>
                {stroke.length > 0 && (
                  <polyline
                    points={polygonPoints(stroke)}
                    fill="none"
                    stroke={colors.namedPieces}
                    strokeWidth="2"
                    vectorEffect="non-scaling-stroke"
                    pointerEvents="none"
                  />
                )}
                {picker.points.length >= 3 && (
                  <polygon
                    points={polygonPoints([
                      ...picker.points,
                      ...(picker.closing ?? []),
                    ])}
                    stroke={colors.namedPieces}
                    fill="none"
                    strokeWidth="1.5"
                    vectorEffect="non-scaling-stroke"
                    pointerEvents="none"
                  />
                )}
                {picker.points.map((p, i) => {
                  const q = picker.points[(i + 1) % picker.points.length]
                  return (
                    <g key={i}>
                      {picker.editingOutline && picker.points.length >= 3 && (
                        <line
                          x1={p.x * sx}
                          y1={p.y * sy}
                          x2={q.x * sx}
                          y2={q.y * sy}
                          stroke="transparent"
                          strokeWidth="8"
                          vectorEffect="non-scaling-stroke"
                          onDoubleClick={(event) => {
                            if (
                              !busy &&
                              picker.points.length < MAX_OUTLINE_POINTS
                            )
                              picker.onEdit?.([
                                ...picker.points.slice(0, i + 1),
                                tracePoint(event),
                                ...picker.points.slice(i + 1),
                              ])
                          }}
                        />
                      )}
                    </g>
                  )
                })}
                {picker.points.map((p, i) =>
                  !picker.editingOutline &&
                  picker.guide?.interpolated(p) ? null : (
                    <circle
                      key={i}
                      className="trace-node"
                      cx={p.x * sx}
                      cy={p.y * sy}
                      r="1.3"
                      stroke={colors.namedPieces}
                      fill="white"
                      vectorEffect="non-scaling-stroke"
                      onPointerDown={(event) => {
                        if (!busy && event.button === 0)
                          event.currentTarget.setPointerCapture(event.pointerId)
                      }}
                      onPointerMove={(event) => {
                        if (
                          !busy &&
                          event.currentTarget.hasPointerCapture(event.pointerId)
                        )
                          picker.onEdit?.(
                            picker.points.map((old, j) =>
                              j === i ? tracePoint(event) : old,
                            ),
                          )
                      }}
                      onContextMenu={(event) => {
                        event.preventDefault()
                        if (!busy)
                          picker.onEdit?.(
                            picker.points.filter((_, j) => i !== j),
                          )
                      }}
                    />
                  ),
                )}
              </>
            )}
          </g>
        )}
      </g>
    </svg>
  )
}
