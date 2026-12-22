import { useEffect, useMemo, useRef, useState } from 'react'
import {
  centeredHoopFit,
  commandField,
  fitScaleToHoop,
  hoopScaleLimits,
  inspectMoves,
  rotateStitches,
  type Bounds,
  type EmbroideryRotation,
  type Move,
} from '../lib/embroidery'
import { detectSections } from '../lib/stitch-sections'
import { regenerate, type Overrides } from '../lib/regenerate'
import { StitchControls } from './StitchControls'
import { readPes, writePes, maxPesBytes, type PesDesign } from '../lib/pes'
import {
  embroideryPasses,
  selectEmbroideryPasses,
} from '../lib/embroidery-passes'
import './EmbroideryTool.css'

function dimensions(stats: Bounds) {
  return (
    ((stats.maxX - stats.minX) / 10).toFixed(1) +
    ' × ' +
    ((stats.maxY - stats.minY) / 10).toFixed(1) +
    ' mm'
  )
}

function displayScale(percent: number) {
  return Number.isFinite(percent)
    ? percent.toLocaleString(undefined, { maximumSignificantDigits: 6 }) + '%'
    : 'No geometric limit'
}

function Preview({
  moves,
  bounds,
  hoop,
  range,
  highlights,
}: {
  moves: readonly Move[]
  bounds: Bounds
  hoop: { width: number; height: number; fits: boolean } | null
  range?: { from: number; top: number; to: number }
  highlights?: { from: number; to: number }[]
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d')
    if (!ctx) return
    const { minX, maxX, minY, maxY } = bounds
    const pixelsPerMm = Math.min(
      840 / Math.max(0.1, (maxX - minX) / 10, hoop?.width ?? 0),
      640 / Math.max(0.1, (maxY - minY) / 10, hoop?.height ?? 0),
    )
    const scale = pixelsPerMm / 10
    ctx.reset()
    if (hoop) {
      const width = hoop.width * pixelsPerMm
      const height = hoop.height * pixelsPerMm
      ctx.strokeStyle = hoop.fits ? '#526a50' : '#ac4d2c'
      ctx.lineWidth = 3
      ctx.setLineDash([12, 8])
      ctx.strokeRect(450 - width / 2, 350 - height / 2, width, height)
      ctx.setLineDash([])
    }
    ctx.translate(
      450 - (scale * (maxX + minX)) / 2,
      350 - (scale * (maxY + minY)) / 2,
    )
    let color = 0
    const colors = ['#255d46', '#bb623e', '#415c9e', '#963c68']
    ctx.lineWidth = 2
    ctx.strokeStyle = colors[0]
    ctx.moveTo(0, 0)
    for (const { kind, x, y } of moves) {
      if (kind === 'color') {
        ctx.stroke()
        ctx.beginPath()
        ctx.strokeStyle = colors[++color % colors.length]
      }
      if (kind === 'stitch') ctx.lineTo(x * scale, y * scale)
      else ctx.moveTo(x * scale, y * scale)
    }
    ctx.stroke()
    for (const { kind, x, y } of moves)
      if (kind === 'stitch') ctx.fillRect(x * scale - 2, y * scale - 2, 4, 4)
    const highlight = (from: number, to: number, color: string) => {
      const start = moves[from - 1] ?? { x: 0, y: 0 }
      ctx.lineWidth = 5
      ctx.beginPath()
      ctx.moveTo(start.x * scale, start.y * scale)
      for (let i = from; i < to; i++)
        ctx.lineTo(moves[i].x * scale, moves[i].y * scale)
      ctx.strokeStyle = color
      ctx.stroke()
    }
    if (range) {
      highlight(range.from, range.top, '#316ce4')
      highlight(range.top, range.to, '#d04a17')
    }
    if (highlights)
      for (const { from, to } of highlights) highlight(from, to, '#d04a17')
  }, [moves, bounds, hoop, range, highlights])
  return (
    <canvas
      ref={canvas}
      width={900}
      height={700}
      aria-label={
        highlights
          ? 'Selected passes in the original design'
          : 'Embroidery stitch preview'
      }
    />
  )
}

export function EmbroideryTool({
  disabled,
  piece,
}: {
  disabled: boolean
  piece?: { name: string; percent: number }
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [fileSource, setSource] = useState<{
    name: string
    design: PesDesign
  } | null>(null)
  const [passIds, setPassIds] = useState<number[]>([])
  const passes = useMemo(
    () => fileSource && embroideryPasses(fileSource.design.moves),
    [fileSource],
  )
  const context = useMemo(() => {
    if (!fileSource || !passes || !passIds.length) return null
    return {
      moves: fileSource.design.moves,
      bounds: inspectMoves(fileSource.design.moves).stitchBounds!,
      highlights: passes.filter((_, i) => passIds.includes(i)),
    }
  }, [fileSource, passes, passIds])
  const selection = useMemo(
    () =>
      fileSource && passes && passIds.length
        ? selectEmbroideryPasses(fileSource.design, passes, passIds)
        : null,
    [fileSource, passes, passIds],
  )
  const source = useMemo(
    () =>
      selection && fileSource
        ? { name: fileSource.name, design: selection.design }
        : fileSource,
    [fileSource, selection],
  )
  const [percent, setPercent] = useState('100')
  const [linked, setLinked] = useState(false)
  const scale = linked && piece ? piece.percent : Number(percent)
  function choosePasses(ids: number[]) {
    setPassIds(ids)
    setSelected(-1)
    setSettings({})
    setFitError('')
  }
  const [rotation, setRotation] = useState<EmbroideryRotation>(0)
  const [hoopWidth, setHoopWidth] = useState('')
  const [hoopHeight, setHoopHeight] = useState('')
  const [fitError, setFitError] = useState('')
  const [selected, setSelected] = useState(-1)
  const [settings, setSettings] = useState<Overrides>({})
  const sections = useMemo(
    () => (source ? detectSections(source.design.moves) : []),
    [source],
  )
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  async function open(file: File) {
    setError('')
    setLoading(true)
    try {
      if (file.size > maxPesBytes)
        throw new Error('Choose a PES file up to 32 MB.')
      const design = readPes(new Uint8Array(await file.arrayBuffer()))
      setSource({ name: file.name, design })
      setPercent('100')
      setLinked(false)
      setPassIds([])
      setRotation(0)
      setFitError('')
      setSettings({})
      setSelected(-1)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not open PES.')
    } finally {
      setLoading(false)
    }
  }
  const original = useMemo(
    () => source && inspectMoves(source.design.moves),
    [source],
  )
  const computation = useMemo(() => {
    if (!source) return null
    try {
      return {
        result: regenerate(
          source.design.moves,
          sections,
          scale,
          settings[-1],
          settings,
        ),
      }
    } catch (e) {
      return {
        error: e instanceof Error ? e.message : 'Cannot resize this design.',
      }
    }
  }, [source, scale, sections, settings])
  const result = computation?.result
  const preview = useMemo(() => {
    if (!result?.moves) return null
    const moves = rotateStitches(result.moves, rotation)
    return { moves, stats: inspectMoves(moves) }
  }, [result, rotation])
  const output = useMemo(() => {
    if (!source || !preview) return null
    try {
      return {
        bytes: writePes(source.design, preview.moves, {
          refreshIcons:
            !!selection ||
            rotation === 90 ||
            scale !== 100 ||
            Object.keys(settings).length > 0,
        }),
      }
    } catch (e) {
      return {
        error: e instanceof Error ? e.message : 'Cannot write this PES design.',
      }
    }
  }, [source, preview, rotation, selection, scale, settings])
  const bounds = preview?.stats.stitchBounds
  const width = Number(hoopWidth)
  const height = Number(hoopHeight)
  const originalField = original && commandField(original)
  const limits = originalField
    ? hoopScaleLimits(originalField, width, height)
    : null
  const hoop = useMemo(() => {
    const field = preview && commandField(preview.stats)
    const fits = field ? centeredHoopFit(field, width, height) : null
    const stitchesFit = bounds && centeredHoopFit(bounds, width, height)
    return fits === null ? null : { width, height, fits, stitchesFit }
  }, [bounds, preview, width, height])

  function applyHoopFit() {
    if (!source || !limits || loading) return
    try {
      // Transposing the field is equivalent to transposing the stitch bounds.
      const fitted = fitScaleToHoop(
        limits[rotation],
        rotation === 90 ? height : width,
        rotation === 90 ? width : height,
        (scale) =>
          commandField(
            inspectMoves(
              regenerate(
                source.design.moves,
                sections,
                scale,
                settings[-1],
                settings,
              ).moves,
            ),
          ),
      )
      setLinked(false)
      setPercent(String(fitted))
      setFitError('')
    } catch (e) {
      setFitError(e instanceof Error ? e.message : 'Could not fit this design.')
    }
  }

  const invalidField = (hoopWidth !== '' || hoopHeight !== '') && !limits
  const saveBlocked = loading || hoop?.fits === false || invalidField

  function save() {
    if (!output?.bytes || !source || saveBlocked) return
    const url = URL.createObjectURL(
      new Blob([output.bytes], { type: 'application/octet-stream' }),
    )
    const link = document.createElement('a')
    link.href = url
    const angle = rotation === 90 ? '-90deg' : ''
    link.download =
      source.name.replace(/\.pes$/i, '') +
      '-' +
      (selection ? 'part-' + (Math.min(...passIds) + 1) + '-' : '') +
      scale +
      'pct' +
      angle +
      '.pes'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 60000)
  }
  return (
    <>
      <button disabled={disabled} onClick={() => dialog.current?.showModal()}>
        Embroidery
      </button>
      <dialog
        ref={dialog}
        className="embroidery"
        aria-labelledby="embroidery-title"
      >
        <div className="embroidery-title">
          <h2 id="embroidery-title">Resize embroidery</h2>
          <button onClick={() => dialog.current?.close()}>Close</button>
        </div>
        <p>
          Experimental · Stitch types are inferred from needle positions. Review
          sections, check hoop fit and test on scrap fabric.
        </p>
        <label>
          Open a PES design
          <input
            type="file"
            accept=".pes"
            disabled={loading}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0]
              event.currentTarget.value = ''
              if (file) void open(file)
            }}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        {source && original?.stitchBounds && (
          <div className="embroidery-body">
            <section>
              <strong>{source.name}</strong>
              <p>
                Original · {dimensions(original.stitchBounds)}
                <br />
                {original.stitches.toLocaleString()} stitches
              </p>
              {passes && passes.length > 1 && (
                <details className="pes-passes">
                  <summary>
                    {selection
                      ? passIds.length + ' selected passes'
                      : 'Separate motifs'}
                  </summary>
                  <p>
                    Travel separates passes. Overlapping passes are grouped.
                    Check the preview for missing underlay or outlines. Changing
                    passes resets stitch settings.
                  </p>
                  <label>
                    Motif
                    <select
                      value={selection ? 'custom' : 'all'}
                      onChange={(event) => {
                        const id = event.target.value
                        choosePasses(
                          id === 'all'
                            ? []
                            : passes.flatMap((pass, index) =>
                                pass.group === Number(id) ? [index] : [],
                              ),
                        )
                      }}
                    >
                      <option value="all">Whole design</option>
                      {selection && (
                        <option value="custom" disabled>
                          Selected passes
                        </option>
                      )}
                      {[...new Set(passes.map((pass) => pass.group))].map(
                        (group, i) => (
                          <option key={group} value={group}>
                            Motif {i + 1}
                          </option>
                        ),
                      )}
                    </select>
                  </label>
                  {context && (
                    <>
                      <Preview {...context} hoop={null} />
                      <small>
                        Orange shows selected passes in the original design.
                      </small>
                    </>
                  )}
                  <div className="pes-pass-list">
                    {passes.map((pass, i) => (
                      <label key={i}>
                        <input
                          type="checkbox"
                          checked={!selection || passIds.includes(i)}
                          disabled={passIds.length === 1 && passIds.includes(i)}
                          onChange={(event) => {
                            const next = event.target.checked
                              ? [...passIds, i]
                              : (selection
                                  ? passIds
                                  : passes.map((_, index) => index)
                                ).filter((id) => id !== i)
                            choosePasses(
                              next.length === passes.length ? [] : next,
                            )
                          }}
                        />
                        {i + 1} · Color pass {pass.color + 1} ·{' '}
                        {dimensions(pass.bounds)}
                      </label>
                    ))}
                  </div>
                  {selection && (
                    <p>
                      Original center from file origin (right, down) ·{' '}
                      {selection.centerX / 10}, {selection.centerY / 10} mm.
                      Export recenters the selection and trims between passes.
                    </p>
                  )}
                </details>
              )}
              {fileSource && !passes && (
                <p>
                  More than 512 passes. Only whole-design export is available.
                </p>
              )}
              {piece && (
                <label className="pes-piece">
                  <input
                    type="checkbox"
                    checked={linked}
                    onChange={(event) => {
                      if (!event.target.checked)
                        setPercent(String(piece.percent))
                      setLinked(event.target.checked)
                      setFitError('')
                    }}
                  />
                  Follow selected piece scale · {piece.name} (
                  {displayScale(piece.percent)})
                </label>
              )}
              <label>
                Scale (%)
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={linked && piece ? piece.percent : percent}
                  disabled={linked && !!piece}
                  onChange={(event) => {
                    setPercent(event.target.value)
                    setFitError('')
                  }}
                />
              </label>
              <StitchControls
                sections={sections}
                selected={selected}
                select={setSelected}
                options={settings[selected] ?? {}}
                shared={settings[-1] ?? {}}
                change={(value) => {
                  setSettings({ ...settings, [selected]: value })
                  setFitError('')
                }}
              />
              {computation?.error && <p role="alert">{computation.error}</p>}
              {output?.error && <p role="alert">{output.error}</p>}
              {preview && bounds && (
                <div aria-live="polite">
                  <strong>{dimensions(bounds)}</strong>
                  <p>
                    {preview.stats.stitches.toLocaleString()} stitches ·{' '}
                    {preview.stats.changes} color changes
                  </p>
                  {!!preview.stats.short && (
                    <p>
                      {preview.stats.short} stitches shorter than 0.4 mm,
                      including repeated points.
                    </p>
                  )}
                  {!!result?.splits && (
                    <p role="alert">
                      {result.splits} satin spans over 12 mm split into shorter
                      stitches.
                    </p>
                  )}
                </div>
              )}
              <fieldset className="embroidery-hoop">
                <legend>Usable hoop field</legend>
                <div className="hoop-fields">
                  <label>
                    Width (mm)
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={hoopWidth}
                      onChange={(event) => {
                        setHoopWidth(event.target.value)
                        setFitError('')
                      }}
                    />
                  </label>
                  <label>
                    Height (mm)
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={hoopHeight}
                      onChange={(event) => {
                        setHoopHeight(event.target.value)
                        setFitError('')
                      }}
                    />
                  </label>
                </div>
                <label>
                  Orientation
                  <select
                    id="embroidery-rotation"
                    value={rotation}
                    onChange={(event) => {
                      setRotation(event.target.value === '90' ? 90 : 0)
                      setFitError('')
                    }}
                  >
                    <option value={0}>Original (0°)</option>
                    <option value={90}>90° clockwise</option>
                  </select>
                </label>
                {limits && (
                  <>
                    <p className="hoop-limits">
                      <strong>Maximum scale including travel</strong>
                      <span>
                        Original (0°) · {displayScale(limits[0])}
                        {limits[0] > limits[90] && ' · More room'}
                      </span>
                      <span>
                        90° clockwise · {displayScale(limits[90])}
                        {limits[90] > limits[0] && ' · More room'}
                      </span>
                    </p>
                    <button
                      type="button"
                      className="fit-embroidery-hoop"
                      onClick={applyHoopFit}
                      disabled={
                        loading ||
                        !Number.isFinite(limits[rotation]) ||
                        limits[rotation] <= 0
                      }
                    >
                      {linked && piece
                        ? 'Unlink and fit to hoop'
                        : 'Fit to hoop'}
                    </button>
                  </>
                )}
                {fitError && <p role="alert">{fitError}</p>}
                <div role="status">
                  {hoop
                    ? hoop.fits
                      ? 'Stitches and travel fit when centered in this field.'
                      : hoop.stitchesFit
                        ? 'Stitches fit, but machine travel exceeds this field. Reduce the scale or use a larger field.'
                        : 'Stitches exceed this field when centered.'
                    : invalidField
                      ? 'Enter a positive usable width and height or clear both fields.'
                      : limits
                        ? 'Fit is available when the stitch preview is ready.'
                        : 'Enter the machine’s usable width and height to preview fit.'}
                </div>
              </fieldset>
              <button
                className="save-pes"
                disabled={!output?.bytes || saveBlocked}
                onClick={save}
              >
                Save PES copy
              </button>
              <small>
                Stitch-only PES v1 uses the basic palette. Custom thread charts
                and editing objects are omitted. Separate from the sewing
                project.
              </small>
            </section>
            {preview && bounds && (
              <figure>
                <Preview
                  moves={preview.moves}
                  bounds={bounds}
                  hoop={hoop}
                  range={result?.ranges?.[selected]}
                />
                <figcaption>
                  {selected < 0
                    ? 'Dots mark needle positions. Colors illustrate passes.'
                    : 'Orange marks the selected section. Blue marks added underlay.'}
                </figcaption>
              </figure>
            )}
          </div>
        )}
      </dialog>
    </>
  )
}
