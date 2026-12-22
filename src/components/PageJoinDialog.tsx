import { refinePair } from '../lib/piece-analysis'
import type { patternVectors } from '../lib/import'
import { useEffect, useRef, useState, useMemo } from 'react'
import type { useWorkspace } from '../hooks/useWorkspace'
import type { PlacedCell } from '../lib/grid'
import { placePair } from '../lib/page-joins'
import type { CanvasPoint } from '../lib/measurement'

export function PageJoinDialog({
  workspace: w,
  parts,
}: {
  workspace: ReturnType<typeof useWorkspace>
  parts: PlacedCell[]
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    dialog.current?.showModal()
  }, [])
  const base = w.pattern?.assembly ?? w.assembly
  const [pair, setPair] = useState([parts[0], parts[1]])
  const [a, b] = pair
  const [marks, setMarks] = useState<(CanvasPoint | undefined)[]>([])
  const [zoom, setZoom] = useState(100)
  const [overlay, setOverlay] = useState(false)
  const [offset, setOffset] = useState<{ x: string; y: string }>()
  const [vectors, setVectors] =
    useState<Awaited<ReturnType<typeof patternVectors>>>()
  const [magnet, setMagnet] = useState(true)
  const {
    pattern,
    source,
    project: { layerVisibility },
  } = w
  useEffect(() => {
    if (!pattern) return
    let active = true
    void import('../lib/import')
      .then(({ patternVectors }) =>
        patternVectors({ ...pattern, parts: [a, b] }, source, layerVisibility),
      )
      .then((pages) => {
        if (active) setVectors(pages)
      })
      .catch(() => {
        /* Image-only patterns still allow manual placement. */
      })
    return () => {
      active = false
    }
  }, [pattern, source, layerVisibility, a, b])
  const refined = useMemo(() => {
    if (
      vectors?.[0]?.part !== a ||
      vectors?.[1]?.part !== b ||
      !marks[0] ||
      !marks[1]
    )
      return
    return refinePair(vectors[0], vectors[1], {
      x: marks[0].x - marks[1].x,
      y: marks[0].y - marks[1].y,
    })
  }, [vectors, a, b, marks])
  const inputs =
    magnet && refined
      ? coords(refined.x, refined.y)
      : (offset ?? coords(b.x - a.x, b.y - a.y))
  function coords(x: number, y: number) {
    return { x: String(Number(x.toFixed(5))), y: String(Number(y.toFixed(5))) }
  }
  function pick(i: number, p: CanvasPoint) {
    const next = marks.slice()
    next[i] = p
    setMarks(next)
    if (next[0] && next[1])
      setOffset(coords(next[0].x - next[1].x, next[0].y - next[1].y))
  }
  const dx = Number(inputs.x),
    dy = Number(inputs.y)
  let placement: ReturnType<typeof placePair> | undefined,
    problem = ''
  try {
    if (!inputs.x.trim() || !inputs.y.trim()) throw Error('Enter both offsets.')
    placement = placePair(parts, base, a.page, b.page, { x: dx, y: dy })
  } catch (e) {
    problem = e instanceof Error ? e.message : 'Check the page positions.'
  }
  const partial = marks.filter(Boolean).length === 1
  const horizontal = Math.abs(dx / a.width) >= Math.abs(dy / a.height)
  const overlap = Math.max(
    0,
    horizontal ? a.width - Math.abs(dx) : a.height - Math.abs(dy),
  )
  return (
    <dialog
      ref={dialog}
      className="join-dialog"
      aria-labelledby="join-heading"
      onCancel={(e) => {
        e.preventDefault()
        if (!w.busy) w.cancelPageJoin()
      }}
    >
      <h2 id="join-heading">Join pages manually</h2>
      <p>
        Pick the same mark on each page or enter the second page’s position
        relative to the first. Check the overlay before joining.
      </p>
      <fieldset disabled={w.busy}>
        <div className="join-toolbar">
          {pair.map((part, i) => (
            <label key={i}>
              {i ? 'Move' : 'Keep fixed'}
              <select
                value={part.page}
                aria-label={i ? 'Moving page' : 'Fixed page'}
                onChange={(e) => {
                  const next = parts.find(
                    (p) => p.page === Number(e.target.value),
                  )!
                  const other = next === pair[1 - i] ? part : pair[1 - i]
                  setPair(i ? [other, next] : [next, other])
                  setMarks([])
                  setOffset(undefined)
                  setOverlay(false)
                }}
              >
                {parts.map((p) => (
                  <option key={p.page} value={p.page}>
                    Page {p.page}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <label>
            Zoom{' '}
            <input
              type="range"
              min={100}
              max={600}
              step={25}
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
            />
          </label>
          <button
            type="button"
            disabled={!overlay && (!placement || partial)}
            onClick={() => setOverlay(!overlay)}
          >
            {overlay ? 'Pick marks' : 'Preview overlay'}
          </button>
        </div>
        <div className="join-sheets">
          {overlay ? (
            <div>
              <svg
                viewBox={[
                  Math.min(dx, 0),
                  Math.min(dy, 0),
                  a.width + Math.abs(dx),
                  a.height + Math.abs(dy),
                ].join(' ')}
                style={{ width: zoom + '%', height: zoom + '%' }}
              >
                <image
                  href={a.preview}
                  width={a.width}
                  height={a.height}
                  preserveAspectRatio="none"
                />
                <image
                  href={b.preview}
                  x={dx}
                  y={dy}
                  width={b.width}
                  height={b.height}
                  opacity={0.55}
                  preserveAspectRatio="none"
                />
                {placement && (
                  <line
                    x1={horizontal ? (a.width + dx) / 2 : Math.max(0, dx)}
                    x2={
                      horizontal
                        ? (a.width + dx) / 2
                        : a.width + Math.min(0, dx)
                    }
                    y1={!horizontal ? (a.height + dy) / 2 : Math.max(0, dy)}
                    y2={
                      !horizontal
                        ? (a.height + dy) / 2
                        : a.height + Math.min(0, dy)
                    }
                    stroke="#cc7209"
                    strokeWidth="2"
                    vectorEffect="non-scaling-stroke"
                    strokeDasharray="5 4"
                  />
                )}
              </svg>
            </div>
          ) : (
            pair.map((part, i) => {
              const mark = marks[i]
              return (
                <div key={i}>
                  <svg
                    className="join-sheet"
                    aria-label={'Pick mark on page ' + part.page}
                    viewBox={'0 0 ' + part.width + ' ' + part.height}
                    style={{ width: zoom + '%', height: zoom + '%' }}
                    onClick={(e) => {
                      if (w.busy) return
                      const matrix = e.currentTarget.getScreenCTM()
                      if (!matrix) return
                      const { x, y } = new DOMPoint(
                        e.clientX,
                        e.clientY,
                      ).matrixTransform(matrix.inverse())
                      if (
                        x >= 0 &&
                        y >= 0 &&
                        x <= part.width &&
                        y <= part.height
                      )
                        pick(i, { x, y })
                    }}
                  >
                    <image
                      href={part.preview}
                      width={part.width}
                      height={part.height}
                      preserveAspectRatio="none"
                    />
                    {mark && (
                      <g
                        transform={'translate(' + mark.x + ' ' + mark.y + ')'}
                        stroke="#c05206"
                        fill="none"
                      >
                        <circle
                          r={(part.width * 1.65) / zoom}
                          vectorEffect="non-scaling-stroke"
                          strokeWidth={2}
                        />
                        <path
                          d="M -4 0 H 4 M 0 -4 V 4"
                          vectorEffect="non-scaling-stroke"
                          strokeWidth={1.5}
                        />
                      </g>
                    )}
                  </svg>
                  <span>
                    Page {part.page}
                    {mark ? ' · Mark set' : ''}
                  </span>
                </div>
              )
            })
          )}
        </div>
        <div className="join-toolbar">
          {(['x', 'y'] as const).map((k) => (
            <label key={k}>
              {k.toUpperCase()} (mm)
              <input
                type="number"
                aria-label={'Page offset ' + k}
                step="0.01"
                value={inputs[k]}
                onChange={(e) => {
                  setOffset({ ...inputs, [k]: e.target.value })
                  setMarks([])
                }}
              />
            </label>
          ))}
          <button
            onClick={() => {
              setOffset(undefined)
              setMarks([])
              setOverlay(false)
            }}
          >
            Reset
          </button>
          {refined && (
            <label>
              <input
                type="checkbox"
                checked={magnet}
                onChange={(e) => setMagnet(e.target.checked)}
              />
              Snap to matching lines
            </label>
          )}
          <span role="status">
            {partial
              ? 'Pick the matching mark on the other sheet.'
              : problem || 'Overlap ' + Number(overlap.toFixed(3)) + ' mm'}
          </span>
        </div>
      </fieldset>
      {w.error && (
        <p className="error" role="alert">
          {w.error}
        </p>
      )}
      <footer>
        <button disabled={w.busy} onClick={w.cancelPageJoin}>
          Cancel
        </button>
        <button
          className="apply-page-join"
          disabled={w.busy || !placement || partial}
          onClick={() => placement && void w.applyPageJoin(placement)}
        >
          {w.busy ? 'Joining…' : 'Join and find pieces'}
        </button>
      </footer>
    </dialog>
  )
}
