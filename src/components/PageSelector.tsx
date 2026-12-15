import { useEffect, useRef, useState } from 'react'
import type { PdfSource } from '../lib/import'
import { formatPageRange, parsePageRange } from '../lib/pages'
import type { Assembly } from '../lib/pages'
import { fromMm, toMm } from '../lib/units'
import type { Unit } from '../lib/units'
import './PageSelector.css'

function Thumbnail({
  source,
  page,
  visibility,
}: {
  source: PdfSource
  page: number
  visibility: Record<string, boolean>
}) {
  const root = useRef<HTMLDivElement>(null)
  const [url, setUrl] = useState('')
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let active = true
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return
        observer.disconnect()
        source
          .thumbnail(page, visibility)
          .then((value) => {
            if (active) setUrl(value)
          })
          .catch(() => {
            if (active) setFailed(true)
          })
      },
      { rootMargin: '160px' },
    )
    if (root.current) observer.observe(root.current)
    return () => {
      active = false
      observer.disconnect()
    }
  }, [source, page, visibility])
  return (
    <div className="page-thumbnail" ref={root}>
      {url ? (
        <img src={url} alt={`Preview of PDF page ${page}`} />
      ) : (
        <span>{failed ? 'Preview unavailable' : `Page ${page}`}</span>
      )}
    </div>
  )
}

type Props = {
  source: PdfSource
  unit: Unit
  initialPages: number[]
  initialAssembly: Assembly
  initialVisibility?: Record<string, boolean>
  busy: boolean
  error: string
  onApply: (
    pages: number[],
    assembly: Assembly,
    visibility: Record<string, boolean>,
  ) => void
  onCancel: () => void
}

export function PageSelector({
  source,
  unit,
  initialPages,
  initialAssembly,
  initialVisibility = {},
  busy,
  error,
  onApply,
  onCancel,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [selected, setSelected] = useState(new Set(initialPages))
  const [range, setRange] = useState(formatPageRange(initialPages))
  const [rangeError, setRangeError] = useState('')
  const [assembly, setAssembly] = useState(initialAssembly)
  const [visibility, setVisibility] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(
      source.layers.map((layer) => [
        layer.id,
        initialVisibility[layer.id] ?? layer.visible,
      ]),
    ),
  )
  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])

  function select(pages: number[]) {
    setSelected(new Set(pages))
    setRange(formatPageRange(pages))
    setRangeError('')
    setAssembly((current) => ({
      ...current,
      columns: Math.max(1, Math.min(current.columns, pages.length || 1)),
      rows: undefined,
      offsets: {},
    }))
  }
  function applyRange() {
    try {
      select(parsePageRange(range, source.pageCount))
    } catch (e) {
      setRangeError(e instanceof Error ? e.message : 'Check the page range.')
    }
  }

  return (
    <dialog
      className="page-selector"
      ref={dialog}
      aria-labelledby="page-selector-title"
      onCancel={(event) => {
        event.preventDefault()
        if (!busy) onCancel()
      }}
    >
      <div className="selector-heading">
        <div>
          <p className="eyebrow">CHOOSE WHAT YOU NEED</p>
          <h2 id="page-selector-title">
            Skip the instructions. Keep the templates.
          </h2>
          <p>
            {source.name} · {source.pageCount} PDF pages
          </p>
        </div>
        <button
          className="selector-close"
          aria-label="Cancel page selection"
          disabled={busy}
          onClick={onCancel}
        >
          ×
        </button>
      </div>
      <fieldset disabled={busy} className="selector-fields">
        {source.layers.length > 0 && (
          <fieldset className="pdf-layers">
            <legend>PDF size layers</legend>
            {source.layers.map((layer) => (
              <label key={layer.id}>
                <input
                  type="checkbox"
                  checked={visibility[layer.id]}
                  onChange={(e) => {
                    setAssembly((current) => ({ ...current, joins: undefined }))
                    setVisibility((current) => ({
                      ...current,
                      [layer.id]: e.target.checked,
                    }))
                  }}
                />
                {layer.name}
              </label>
            ))}
            <p className="selector-hint">
              Choose the layers you want. Thumbnails and exported artwork use
              the same visibility. Layered, rotated, and cropped pages are
              normalized to high-resolution images; large enlargements may
              soften lines.
            </p>
          </fieldset>
        )}
        <div className="selection-tools">
          <div>
            <label htmlFor="page-range">PDF pages</label>
            <div className="range-input">
              <input
                id="page-range"
                placeholder="e.g. 8-12, 15"
                value={range}
                onChange={(e) => {
                  setRange(e.target.value)
                  setRangeError('')
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    applyRange()
                  }
                }}
              />
              <button onClick={applyRange}>Select range</button>
            </div>
          </div>
          <div className="selection-shortcuts">
            <button
              onClick={() =>
                select(
                  Array.from({ length: source.pageCount }, (_, i) => i + 1),
                )
              }
            >
              Select all
            </button>
            <button onClick={() => select([])}>Clear</button>
          </div>
        </div>
        <p className="selector-hint">
          Numbers include the instruction pages. Click “From here to end” on the
          first template page, or select individual thumbnails.
        </p>
        <div className="page-thumbnails">
          {Array.from({ length: source.pageCount }, (_, i) => i + 1).map(
            (page) => (
              <div
                key={page}
                className={`page-card ${selected.has(page) ? 'selected' : ''}`}
              >
                <label>
                  <Thumbnail
                    key={JSON.stringify(visibility)}
                    source={source}
                    page={page}
                    visibility={visibility}
                  />
                  <span>
                    <input
                      type="checkbox"
                      aria-label={`Select PDF page ${page}`}
                      checked={selected.has(page)}
                      onChange={() => {
                        const next = new Set(selected)
                        if (next.has(page)) next.delete(page)
                        else next.add(page)
                        select([...next])
                      }}
                    />
                    Page {page}
                  </span>
                </label>
                <button
                  className="select-tail"
                  aria-label={`Select PDF pages ${page} to ${source.pageCount}`}
                  onClick={() =>
                    select(
                      Array.from(
                        { length: source.pageCount - page + 1 },
                        (_, i) => page + i,
                      ),
                    )
                  }
                >
                  From here to end
                </button>
              </div>
            ),
          )}
        </div>
        {source.needsFlattening && (
          <p className="selector-hint">
            This PDF will use high-resolution page images. Physical dimensions
            are preserved; very large enlargements may look softer.
          </p>
        )}
        <div className="assembly-options">
          <div>
            <label htmlFor="assembly-mode">Use selected pages as</label>
            <select
              id="assembly-mode"
              value={assembly.mode}
              onChange={(e) =>
                setAssembly({
                  ...assembly,
                  mode: e.target.value as Assembly['mode'],
                })
              }
            >
              <option value="grid">One pattern joined in a grid</option>
              <option value="separate">Separate templates</option>
            </select>
            <p className="selector-hint">
              {assembly.mode === 'separate'
                ? 'Each selected template is scaled and tiled individually. All use the same scale.'
                : 'Pages join before scaling. Change rows, columns, and page positions directly on the main screen after import.'}
            </p>
          </div>
          {assembly.mode === 'grid' && (
            <div className="grid-controls">
              <div>
                <label htmlFor="source-columns">Columns</label>
                <input
                  id="source-columns"
                  type="number"
                  min="1"
                  max={Math.max(1, selected.size)}
                  value={assembly.columns}
                  onChange={(e) =>
                    setAssembly({
                      ...assembly,
                      columns: Number(e.target.value),
                      rows: undefined,
                      offsets: {},
                    })
                  }
                />
              </div>
              <div>
                <label htmlFor="source-trim">Trim each edge ({unit})</label>
                <input
                  id="source-trim"
                  type="number"
                  min="0"
                  step="any"
                  value={Number(fromMm(assembly.trim, unit).toFixed(4))}
                  onChange={(e) =>
                    setAssembly({
                      ...assembly,
                      joins: undefined,
                      trim: toMm(Number(e.target.value), unit),
                      offsets: {},
                    })
                  }
                />
              </div>
              <div>
                <label htmlFor="source-overlap">Source overlap ({unit})</label>
                <input
                  id="source-overlap"
                  type="number"
                  min="0"
                  step="any"
                  value={Number(fromMm(assembly.overlap, unit).toFixed(4))}
                  onChange={(e) =>
                    setAssembly({
                      ...assembly,
                      joins: undefined,
                      overlap: toMm(Number(e.target.value), unit),
                      offsets: {},
                    })
                  }
                />
              </div>
            </div>
          )}
        </div>
      </fieldset>
      {(rangeError || error) && (
        <p className="selector-error" role="alert">
          {rangeError || error}
        </p>
      )}
      {selected.size > 200 && (
        <p className="selector-error" role="alert">
          Select no more than 200 template pages at a time.
        </p>
      )}
      <div className="selector-footer">
        <span>
          {selected.size} of {source.pageCount} pages selected
          {selected.size ? ` · ${formatPageRange([...selected])}` : ''}
        </span>
        <div>
          <button
            className="selector-cancel"
            disabled={busy}
            onClick={onCancel}
          >
            Cancel
          </button>
          <button
            className="selector-apply"
            disabled={
              busy ||
              !selected.size ||
              selected.size > 200 ||
              range !== formatPageRange([...selected])
            }
            onClick={() =>
              onApply(
                [...selected].sort((a, b) => a - b),
                assembly,
                visibility,
              )
            }
          >
            {busy ? 'Preparing templates…' : 'Use selected pages'}
          </button>
        </div>
      </div>
      {range !== formatPageRange([...selected]) && (
        <p className="selector-hint unapplied-range">
          Click Select range to apply your edited page range.
        </p>
      )}
    </dialog>
  )
}
