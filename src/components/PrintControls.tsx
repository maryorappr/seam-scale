import { useRef, useState } from 'react'
import type { useWorkspace } from '../hooks/useWorkspace'
import type { Layout, Paper, Settings } from '../lib/layout'
import { fromMm, toMm, measurement } from '../lib/units'
import { CALIBRATION_PRESETS } from '../lib/calibration'
import type { DocumentSettings } from '../lib/document'
export function PrintFields({
  settings,
  update,
  prefix = '',
  layout,
  choosePaper,
  automatic = false,
}: {
  settings: DocumentSettings
  update: (fields: Partial<DocumentSettings>, key?: string) => void
  prefix?: string
  layout?: Layout | null
  automatic?: boolean
  choosePaper?: (value: Paper | 'original') => void
}) {
  const originalPages = layout?.originalPages
  const {
    unit,
    calibrationPreset,
    separateCalibration,
    guideStyle,
    printCuts,
    guideSize,
    guideDarkness,
    showLabels,
    calibrationSize,
    includeCalibration,
    skipBlank,
    paper,
    landscape,
    margin,
    overlap,
  } = settings
  const displayNumber = (mm: number) =>
    Number(fromMm(mm, unit).toFixed(unit === 'in' || unit === 'ft' ? 4 : 2))
  const setGuideStyle = (value: DocumentSettings['guideStyle']) =>
    update({ guideStyle: value }, 'guideStyle')
  const setGuideSize = (value: DocumentSettings['guideSize']) =>
    update({ guideSize: value }, 'guideSize')
  const setGuideDarkness = (value: DocumentSettings['guideDarkness']) =>
    update({ guideDarkness: value }, 'guideDarkness')
  const setShowLabels = (value: DocumentSettings['showLabels']) =>
    update({ showLabels: value }, 'showLabels')
  const setCalibrationSize = (value: DocumentSettings['calibrationSize']) =>
    update({ calibrationSize: value }, 'calibrationSize')
  const setIncludeCalibration = (
    value: DocumentSettings['includeCalibration'],
  ) => update({ includeCalibration: value }, 'includeCalibration')
  const setSkipBlank = (value: DocumentSettings['skipBlank']) =>
    update({ skipBlank: value }, 'skipBlank')
  const setPaper = (value: Paper | 'original') => {
    if (choosePaper) choosePaper(value)
    else if (value !== 'original') update({ paper: value }, 'paper')
  }
  const setLandscape = (value: DocumentSettings['landscape']) =>
    update({ landscape: value }, 'landscape')
  const setMargin = (value: DocumentSettings['margin']) =>
    update({ margin: value }, 'margin')
  const setOverlap = (value: DocumentSettings['overlap']) =>
    update({ overlap: value }, 'overlap')
  return (
    <>
      <div className={originalPages ? undefined : 'dimensions'}>
        <div className="field">
          <label htmlFor={prefix + 'paper'}>Paper</label>
          <select
            id={prefix + 'paper'}
            value={originalPages ? 'original' : paper}
            onChange={(e) => setPaper(e.target.value as Paper | 'original')}
          >
            {choosePaper && <option value="original">Original PDF</option>}
            <option>Letter</option>
            <option>A4</option>
          </select>
        </div>
        {!originalPages && (
          <div className="field">
            <label htmlFor={prefix + 'orientation'}>Orientation</label>
            <select
              id={prefix + 'orientation'}
              disabled={automatic}
              value={automatic ? 'auto' : landscape ? 'landscape' : 'portrait'}
              onChange={(e) => setLandscape(e.target.value === 'landscape')}
            >
              {automatic && (
                <option value="auto">
                  {layout?.settings.landscape
                    ? 'Auto · Landscape'
                    : 'Auto · Portrait'}
                </option>
              )}
              <option value="portrait">Portrait</option>
              <option value="landscape">Landscape</option>
            </select>
          </div>
        )}
      </div>
      {originalPages && (
        <p className="hint">
          {measurement(layout.paperWidth, unit)} ×{' '}
          {measurement(layout.paperHeight, unit)} per page. Choose Letter or A4
          to split the pattern across printer sheets at actual size.
        </p>
      )}
      <fieldset
        className="controls-lock"
        disabled={!!originalPages}
        hidden={!!originalPages}
      >
        <div className="dimensions">
          <div className="field">
            <label htmlFor={prefix + 'margin'}>Margins</label>
            <div className="input-unit">
              <input
                id={prefix + 'margin'}
                type="number"
                min={fromMm(5, unit)}
                step="any"
                value={margin === '' ? '' : displayNumber(Number(margin))}
                onChange={(e) =>
                  setMargin(
                    e.target.value === ''
                      ? ''
                      : String(toMm(Number(e.target.value), unit)),
                  )
                }
              />
              <span>{unit}</span>
            </div>
          </div>
          {!layout?.sourceSheets && !layout?.reducedSheets && (
            <div className="field">
              <label htmlFor={prefix + 'overlap'}>Print overlap</label>
              <div className="input-unit">
                <input
                  id={prefix + 'overlap'}
                  type="number"
                  min="0"
                  step="any"
                  value={overlap === '' ? '' : displayNumber(Number(overlap))}
                  onChange={(e) =>
                    setOverlap(
                      e.target.value === ''
                        ? ''
                        : String(toMm(Number(e.target.value), unit)),
                    )
                  }
                />
                <span>{unit}</span>
              </div>
            </div>
          )}
        </div>
        {layout?.reducedSheets ? (
          <label className="check-label">
            <input
              id="source-cuts"
              type="checkbox"
              checked={printCuts}
              onChange={(e) =>
                update({ printCuts: e.target.checked }, 'printCuts')
              }
            />
            Print dashed cut lines
          </label>
        ) : (
          <div className="dimensions">
            <div className="field">
              <label htmlFor={prefix + 'guide-style'}>Alignment guides</label>
              <select
                id={prefix + 'guide-style'}
                value={guideStyle}
                onChange={(e) =>
                  setGuideStyle(
                    e.target.value as NonNullable<Settings['guideStyle']>,
                  )
                }
              >
                <option value="corners">Small corners</option>
                <option value="crosses">Small crosses</option>
                <option value="dashed">Dashed edges</option>
                <option value="none">Off</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor={prefix + 'guide-size'}>Mark size</label>
              <select
                id={prefix + 'guide-size'}
                value={guideSize}
                disabled={guideStyle === 'none' || guideStyle === 'dashed'}
                onChange={(e) => setGuideSize(Number(e.target.value))}
              >
                {[1, 2, 4].map((value) => (
                  <option key={value} value={value}>
                    {measurement(value, unit)}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
        {prefix && (
          <label className="check-label">
            <input
              type="checkbox"
              id={prefix + 'source-cuts'}
              checked={printCuts}
              onChange={(e) => update({ printCuts: e.target.checked })}
            />
            Print cut lines on reduced pages
          </label>
        )}
        <div className="field guide-darkness">
          <label htmlFor={prefix + 'guide-darkness'}>
            Guide darkness{' '}
            <output htmlFor={prefix + 'guide-darkness'}>
              {guideDarkness}%
            </output>
          </label>
          <input
            id={prefix + 'guide-darkness'}
            type="range"
            min="10"
            max="100"
            step="5"
            value={guideDarkness}
            disabled={
              layout?.reducedSheets ? !printCuts : guideStyle === 'none'
            }
            onChange={(e) => setGuideDarkness(Number(e.target.value))}
          />
          <small>
            Light to dark · Applies to preview and printed alignment guides.
          </small>
        </div>
        <label className="check-label sheet-labels">
          <input
            id={prefix + 'sheet-labels'}
            type="checkbox"
            checked={showLabels}
            onChange={(e) => setShowLabels(e.target.checked)}
          />
          Show small sheet labels
        </label>
        <div className="print-note">
          <strong>Print check</strong>
          <label className="check-label">
            <input
              id={prefix + 'include-calibration'}
              type="checkbox"
              checked={includeCalibration}
              onChange={(e) => setIncludeCalibration(e.target.checked)}
            />
            Include calibration square
          </label>
          <label className="check-label">
            <input
              id={prefix + 'separate-calibration'}
              type="checkbox"
              disabled={!includeCalibration}
              checked={separateCalibration}
              onChange={(e) =>
                update({ separateCalibration: e.target.checked })
              }
            />
            Use a separate page
          </label>
          <div className="field">
            <label htmlFor={prefix + 'calibration-size'}>Square size</label>
            <select
              id={prefix + 'calibration-size'}
              value={calibrationPreset}
              disabled={!includeCalibration}
              onChange={(e) => {
                const preset = CALIBRATION_PRESETS.find(
                  (item) => item.value === e.target.value,
                )
                update({
                  calibrationPreset: e.target.value,
                  ...(preset ? { calibrationSize: String(preset.mm) } : {}),
                })
              }}
            >
              {CALIBRATION_PRESETS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
              <option value="custom">Custom size</option>
            </select>
          </div>
          {calibrationPreset === 'custom' && (
            <div className="field">
              <label htmlFor={prefix + 'custom-calibration'}>
                Side length ({unit})
              </label>
              <input
                id={prefix + 'custom-calibration'}
                type="number"
                min={fromMm(5, unit)}
                step="any"
                disabled={!includeCalibration}
                value={
                  calibrationSize === ''
                    ? ''
                    : displayNumber(Number(calibrationSize))
                }
                onChange={(e) =>
                  setCalibrationSize(
                    e.target.value === ''
                      ? ''
                      : String(toMm(Number(e.target.value), unit)),
                  )
                }
              />
            </div>
          )}
          <p>
            {includeCalibration
              ? (separateCalibration
                  ? 'Print page 2 first.'
                  : 'The square is on the first assembly map.') +
                ' Use 100% / Actual Size and measure both sides.'
              : 'Calibration is off.'}
          </p>
        </div>
      </fieldset>
      <label className="check-label">
        <input
          id={prefix + 'skip-blank'}
          type="checkbox"
          checked={skipBlank}
          onChange={(e) => setSkipBlank(e.target.checked)}
        />
        Skip blank pattern sheets
      </label>
      <p className="hint">
        Checks the pattern artwork before adding guides. Preview lets you remove
        or restore individual sheets.
      </p>
    </>
  )
}
export function ExportActions({
  workspace,
  tracing,
}: {
  tracing: boolean
  workspace: ReturnType<typeof useWorkspace>
}) {
  const [expanded, setExpanded] = useState(false)
  const toggle = useRef<HTMLButtonElement>(null)
  const {
    mapCount,
    sheets,
    project,
    includeCalibration,
    busy,
    layout,
    tileCount,
    download,
    openPdfPreview,
  } = workspace
  return (
    <div className="export-actions">
      <button
        className="preview-export"
        disabled={busy || !layout}
        onClick={() => void openPdfPreview()}
      >
        Preview PDF
      </button>
      <div
        className="save-options"
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setExpanded(false)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            setExpanded(false)
            toggle.current?.focus()
          }
        }}
      >
        <button
          className="export"
          disabled={busy || !layout}
          onClick={() => {
            setExpanded(false)
            void download()
          }}
        >
          {busy ? 'Working...' : 'Save PDF'}
        </button>
        <button
          className="export-formats"
          ref={toggle}
          aria-label="More save formats"
          title="More save formats"
          aria-expanded={expanded}
          disabled={busy || !workspace.pattern}
          onClick={() => setExpanded(!expanded)}
        >
          <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
            <path
              d="m3 6 5 5 5-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            />
          </svg>
        </button>
        {expanded && (
          <div className="format-options">
            <button
              className="export-svg"
              disabled={busy || tracing}
              onClick={() => {
                setExpanded(false)
                toggle.current?.focus()
                workspace.reviewSvg()
              }}
            >
              Save SVG
            </button>
            {tracing && <p>Finish or cancel the current outline first.</p>}
          </div>
        )}
      </div>
      <p className="export-meta">
        {layout
          ? !sheets.ready
            ? 'Checking for blank sheets…'
            : layout.originalPages
              ? `${tileCount} original PDF page${tileCount === 1 ? '' : 's'} · 100%`
              : `${tileCount} pattern sheet${tileCount === 1 ? '' : 's'} + ${mapCount} assembly map${mapCount === 1 ? '' : 's'}${includeCalibration && project.separateCalibration ? ' + calibration page' : ''}`
          : 'Adjust settings to prepare your export'}
      </p>
    </div>
  )
}
