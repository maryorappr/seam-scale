import type { useWorkspace } from '../hooks/useWorkspace'
import type { Paper, Settings } from '../lib/layout'
import { fromMm, toMm, measurement } from '../lib/units'
import { CALIBRATION_PRESETS } from '../lib/calibration'
export function PrintControls({
  workspace,
}: {
  workspace: ReturnType<typeof useWorkspace>
}) {
  const {
    patterns,
    unit,
    guideStyle,
    setGuideStyle,
    guideSize,
    setGuideSize,
    guideDarkness,
    setGuideDarkness,
    showLabels,
    setShowLabels,
    calibrationPreset,
    setCalibrationPreset,
    calibrationSize,
    setCalibrationSize,
    includeCalibration,
    setIncludeCalibration,
    skipBlank,
    setSkipBlank,
    paper,
    setPaper,
    landscape,
    setLandscape,
    margin,
    setMargin,
    overlap,
    setOverlap,
    busy,
    layout,
    tileCount,
    displayNumber,
    download,
    openPdfPreview,
  } = workspace
  return (
    <section>
      <p className="step">03 / PAPER & PRINT</p>
      <h2>Piece it together</h2>
      <div className="dimensions">
        <div className="field">
          <label htmlFor="paper">Paper</label>
          <select
            id="paper"
            value={paper}
            onChange={(e) => setPaper(e.target.value as Paper)}
          >
            <option>Letter</option>
            <option>A4</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="orientation">Orientation</label>
          <select
            id="orientation"
            value={landscape ? 'landscape' : 'portrait'}
            onChange={(e) => setLandscape(e.target.value === 'landscape')}
          >
            <option value="portrait">Portrait</option>
            <option value="landscape">Landscape</option>
          </select>
        </div>
      </div>
      <div className="dimensions">
        <div className="field">
          <label htmlFor="margin">Margins</label>
          <div className="input-unit">
            <input
              id="margin"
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
        <div className="field">
          <label htmlFor="overlap">Overlap</label>
          <div className="input-unit">
            <input
              id="overlap"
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
      </div>
      <div className="dimensions">
        <div className="field">
          <label htmlFor="guide-style">Alignment guides</label>
          <select
            id="guide-style"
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
          <label htmlFor="guide-size">Mark size</label>
          <select
            id="guide-size"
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
      <div className="field guide-darkness">
        <label htmlFor="guide-darkness">
          Guide darkness{' '}
          <output htmlFor="guide-darkness">{guideDarkness}%</output>
        </label>
        <input
          id="guide-darkness"
          type="range"
          min="10"
          max="100"
          step="5"
          value={guideDarkness}
          disabled={guideStyle === 'none'}
          onChange={(e) => setGuideDarkness(Number(e.target.value))}
        />
        <small>
          Light to dark · Applies to preview and printed alignment guides.
        </small>
      </div>
      <label className="check-label sheet-labels">
        <input
          id="sheet-labels"
          type="checkbox"
          checked={showLabels}
          onChange={(e) => setShowLabels(e.target.checked)}
        />
        Show small sheet labels
      </label>
      <div className="print-note">
        <strong>Measure once. Print with confidence.</strong>
        <label className="check-label">
          <input
            id="include-calibration"
            type="checkbox"
            checked={includeCalibration}
            onChange={(e) => setIncludeCalibration(e.target.checked)}
          />
          Include calibration page
        </label>
        <div className="field">
          <label htmlFor="calibration-size">Calibration square</label>
          <select
            id="calibration-size"
            value={calibrationPreset}
            disabled={!includeCalibration}
            onChange={(e) => {
              setCalibrationPreset(e.target.value)
              const preset = CALIBRATION_PRESETS.find(
                (item) => item.value === e.target.value,
              )
              if (preset) setCalibrationSize(String(preset.mm))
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
            <label htmlFor="custom-calibration">Side length ({unit})</label>
            <input
              id="custom-calibration"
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
          Print at 100% / Actual Size and measure the square in both directions.
          Calibration is independent of pattern scaling.
        </p>
      </div>
      <label className="check-label">
        <input
          id="skip-blank"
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
      <button
        className="preview-export"
        disabled={busy || !layout}
        onClick={() => void openPdfPreview()}
      >
        Preview PDF before saving
      </button>
      <button
        className="export"
        onClick={() => void download()}
        disabled={busy || !layout}
      >
        {busy
          ? 'Working…'
          : window.stitchscale
            ? 'Save printable PDF'
            : 'Export printable PDF'}{' '}
        <span aria-hidden="true">↗</span>
      </button>
      <p className="export-meta">
        {layout
          ? `${tileCount} pattern sheets + ${patterns.length} assembly map${patterns.length === 1 ? '' : 's'}${includeCalibration ? ' & calibration' : ''}`
          : 'Adjust settings to prepare your export'}
      </p>
    </section>
  )
}
