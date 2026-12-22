import { useEffect, useMemo, useRef, useState } from 'react'
import type { useWorkspace } from '../hooks/useWorkspace'
import {
  mmLabel,
  patternSvg,
  referenceSvg,
  type Layers,
} from '../lib/pattern-svg'
import { pieceCutGeometry } from '../lib/piece-svg'
import { joinIndicators } from '../lib/piece-analysis'
import { PieceIcon } from './PieceEditor'

function SvgPreview({ svg, zoom }: { svg: string; zoom: number }) {
  const image = useRef<HTMLImageElement>(null)
  useEffect(() => {
    // Keep paths legible at fit-to-window scale. The saved SVG stays unstyled.
    const display = svg.replace(
      '<g ',
      '<style>path{vector-effect:non-scaling-stroke;stroke-width:1px} #outline path{stroke:#255d46;stroke-width:1.4px;fill:#6fb18b;fill-opacity:0.18;stroke-linejoin:round}</style><g ',
    )
    const url = URL.createObjectURL(
      new Blob([display], { type: 'image/svg+xml' }),
    )
    image.current!.src = url
    return () => URL.revokeObjectURL(url)
  }, [svg])
  return (
    <img
      ref={image}
      alt="Selected paths at export scale"
      style={{ width: zoom + '%', height: zoom + '%' }}
    />
  )
}

export function SvgReview({
  workspace: w,
}: {
  workspace: ReturnType<typeof useWorkspace>
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const { svgDocument: doc, artwork, busy } = w
  const pieces = useMemo(
    () => doc.pieces.filter((p) => !p.removed && p.outline),
    [doc.pieces],
  )
  const [selected, setSelected] = useState(
    () => new Set(pieces.map((p) => p.id)),
  )
  const [layers, setLayers] = useState<Layers>({
    outline: true,
    seam: false,
    markings: false,
  })
  const [zoom, setZoom] = useState(100)
  const selectAll = useRef<HTMLInputElement>(null)
  useEffect(() => {
    dialog.current?.showModal()
  }, [])
  useEffect(() => {
    if (selectAll.current)
      selectAll.current.indeterminate =
        selected.size > 0 && selected.size < pieces.length
  }, [selected, pieces])
  const result = useMemo(() => {
    if (!selected.size)
      return {
        error: pieces.length
          ? 'Choose at least one piece.'
          : 'No closed outlines found. Return to Pieces to check joins or trace a piece.',
      }
    try {
      const output = patternSvg(
        { ...doc, pieces: pieces.filter((p) => selected.has(p.id)) },
        artwork,
        layers,
      )
      return { output }
    } catch (error) {
      return {
        error:
          error instanceof Error
            ? error.message
            : 'Could not prepare your SVG.',
      }
    }
  }, [doc, pieces, artwork, layers, selected])
  const output = result.output
  const refSize = referenceSvg(doc)
  const namedRegions = doc.pieces.filter((p) => !p.removed && !p.outline).length
  return (
    <dialog
      className="svg-preview"
      ref={dialog}
      aria-labelledby="review-title"
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) w.closeSvg()
      }}
    >
      <header>
        <h2 id="review-title">Review pieces for Cricut</h2>
        <p>
          Check the outlines, joins and sizes. Move overlapping pieces apart in
          Pieces before cutting.
        </p>
      </header>
      <div className="review-grid">
        <div className="svg-choices">
          <label className="select-all">
            <input
              type="checkbox"
              ref={selectAll}
              disabled={busy || !pieces.length}
              checked={!!pieces.length && selected.size === pieces.length}
              onChange={(e) =>
                setSelected(
                  new Set(e.target.checked ? pieces.map((p) => p.id) : []),
                )
              }
            />
            Select all{' '}
            <span>
              {selected.size} of {pieces.length}
            </span>
          </label>
          <div className="svg-items">
            {pieces.map((piece) => {
              const cut = pieceCutGeometry(piece, doc)
              const joined =
                joinIndicators(
                  piece.outline!,
                  artwork[piece.patternIndex]?.joins ?? [],
                ).length > 0
              return (
                <label key={piece.id}>
                  <input
                    type="checkbox"
                    disabled={busy}
                    checked={selected.has(piece.id)}
                    onChange={(e) => {
                      const next = new Set(selected)
                      if (e.target.checked) next.add(piece.id)
                      else next.delete(piece.id)
                      setSelected(next)
                    }}
                  />
                  <PieceIcon cut={cut} />
                  <span className="piece-info">
                    <strong title={piece.name}>{piece.name}</strong>
                    {doc.patterns.length > 1 && (
                      <small>Template {piece.patternIndex + 1}</small>
                    )}
                    {cut && (
                      <small>
                        {mmLabel(cut.width)} × {mmLabel(cut.height)} mm
                      </small>
                    )}
                  </span>
                  {joined && <span className="piece-joined">Joined</span>}
                </label>
              )
            })}
            {!!namedRegions && (
              <p>
                {namedRegions} rectangular{' '}
                {namedRegions === 1 ? 'region has' : 'regions have'} no cut
                outline. Trace to include.
              </p>
            )}
          </div>
          <details>
            <summary>SVG layers</summary>
            <div className="layer-options">
              {(['outline', 'seam', 'markings'] as const).map((key) => (
                <label key={key}>
                  <input
                    type="checkbox"
                    checked={layers[key]}
                    disabled={busy}
                    onChange={(e) =>
                      setLayers({ ...layers, [key]: e.target.checked })
                    }
                  />
                  {
                    {
                      outline: 'Cut outlines',
                      seam: 'Dotted seams',
                      markings: 'Markings & text',
                    }[key]
                  }
                </label>
              ))}
            </div>
            {(layers.seam || layers.markings) && (
              <p>
                Set blue seams and red markings to Draw in Design Space, then
                Attach.
              </p>
            )}
          </details>
          {refSize && (
            <details className="size-check">
              <summary>Check size with a 2 in square</summary>
              <p>
                At {doc.scale}% width and{' '}
                {doc.linked ? doc.scale : doc.heightScale}% height, expect{' '}
                <strong>
                  {mmLabel(refSize.width / 25.4)} &times;{' '}
                  {mmLabel(refSize.height / 25.4)} in
                </strong>{' '}
                ({mmLabel(refSize.width)} &times; {mmLabel(refSize.height)} mm).
                This file uses the pattern scale only.
              </p>
              <button
                className="save-reference"
                disabled={busy}
                onClick={() => void w.savePatternSvg(refSize, true)}
              >
                Save reference SVG
              </button>
            </details>
          )}
        </div>
        <div className="review-drawing">
          <div className="review-size">
            <strong>
              {output &&
                mmLabel(output.width / 25.4) +
                  ' \u00d7 ' +
                  mmLabel(output.height / 25.4) +
                  ' in / ' +
                  mmLabel(output.width) +
                  ' × ' +
                  mmLabel(output.height) +
                  ' mm'}
            </strong>
            <label>
              Zoom{' '}
              <input
                type="range"
                min="100"
                max="600"
                step="25"
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
              />
            </label>
          </div>
          <div className="review-paper">
            {output ? (
              <SvgPreview svg={output.svg} zoom={zoom} />
            ) : (
              <p role="status">{result.error}</p>
            )}
          </div>
        </div>
      </div>
      {w.error && (
        <p className="error" role="alert">
          {w.error}
        </p>
      )}
      {(w.message === 'SVG save canceled.' ||
        w.message.startsWith('Saved reference SVG')) && (
        <p role="status">{w.message}</p>
      )}
      <footer>
        <button disabled={busy} className="back-to-pieces" onClick={w.closeSvg}>
          Back to Pieces
        </button>
        <button
          className="save-piece-svg"
          disabled={busy || !output}
          onClick={() => output && void w.savePatternSvg(output)}
        >
          Confirm and save SVG
        </button>
      </footer>
    </dialog>
  )
}
