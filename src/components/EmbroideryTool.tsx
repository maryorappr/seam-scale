import { useEffect, useMemo, useRef, useState } from 'react'
import {
  centeredHoopFit,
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
}: {
  moves: readonly Move[]
  bounds: Bounds
  hoop: { width: number; height: number; fits: boolean } | null
  range?: { from: number; top: number; to: number }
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
    if (range) {
      ctx.lineWidth = 4
      for (const [from, to, color] of [
        [range.from, range.top, '#316ce4'],
        [range.top, range.to, '#d04a17'],
      ] as const) {
        const start = moves[from - 1] ?? { x: 0, y: 0 }
        ctx.beginPath()
        ctx.moveTo(start.x * scale, start.y * scale)
        for (let i = from; i < to; i++)
          ctx.lineTo(moves[i].x * scale, moves[i].y * scale)
        ctx.strokeStyle = color
        ctx.stroke()
      }
    }
  }, [moves, bounds, hoop, range])
  return (
    <canvas
      ref={canvas}
      width={900}
      height={700}
      aria-label="Embroidery stitch preview"
    />
  )
}

export function EmbroideryTool({ disabled }: { disabled: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [source, setSource] = useState<{
    name: string
    design: PesDesign
  } | null>(null)
  const [percent, setPercent] = useState('100')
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
          Number(percent),
          settings[-1],
          settings,
        ),
      }
    } catch (e) {
      return {
        error: e instanceof Error ? e.message : 'Cannot resize this design.',
      }
    }
  }, [source, percent, sections, settings])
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
          refreshIcons: rotation === 90,
        }),
      }
    } catch (e) {
      return {
        error: e instanceof Error ? e.message : 'Cannot write this PES design.',
      }
    }
  }, [source, preview, rotation])
  const bounds = preview?.stats.stitchBounds
  const width = Number(hoopWidth)
  const height = Number(hoopHeight)
  const limits = original?.stitchBounds
    ? hoopScaleLimits(original.stitchBounds, width, height)
    : null
  const hoop = useMemo(() => {
    const fits = bounds ? centeredHoopFit(bounds, width, height) : null
    return fits === null ? null : { width, height, fits }
  }, [bounds, width, height])

  function applyHoopFit() {
    if (!source || !limits || loading) return
    try {
      // Transposing the field is equivalent to transposing the stitch bounds.
      const fitted = fitScaleToHoop(
        limits[rotation],
        rotation === 90 ? height : width,
        rotation === 90 ? width : height,
        (scale) =>
          inspectMoves(
            regenerate(
              source.design.moves,
              sections,
              scale,
              settings[-1],
              settings,
            ).moves,
          ).stitchBounds,
      )
      setPercent(String(fitted))
      setFitError('')
    } catch (e) {
      setFitError(e instanceof Error ? e.message : 'Could not fit this design.')
    }
  }

  function save() {
    if (!output?.bytes || !source || loading) return
    const url = URL.createObjectURL(
      new Blob([output.bytes], { type: 'application/octet-stream' }),
    )
    const link = document.createElement('a')
    link.href = url
    const angle = rotation === 90 ? '-90deg' : ''
    link.download =
      source.name.replace(/\.pes$/i, '') +
      '-' +
      Number(percent) +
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
              <label>
                Scale (%)
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={percent}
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
                      <strong>Geometric maximum scale</strong>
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
                      Fit to hoop
                    </button>
                  </>
                )}
                {fitError && <p role="alert">{fitError}</p>}
                <div role="status">
                  {hoop
                    ? hoop.fits
                      ? 'Stitches fit when centered in this field.'
                      : 'Stitches exceed this field when centered.'
                    : limits
                      ? 'Fit is available when the stitch preview is ready.'
                      : 'Enter the machine’s usable width and height to preview fit.'}
                </div>
              </fieldset>
              <button
                className="save-pes"
                disabled={!output?.bytes || loading}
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
