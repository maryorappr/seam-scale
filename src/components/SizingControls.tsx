import type { useWorkspace } from '../hooks/useWorkspace'
import { UNITS, toMm } from '../lib/units'
import type { Unit } from '../lib/units'
export function SizingControls({
  workspace,
}: {
  workspace: ReturnType<typeof useWorkspace>
}) {
  const {
    pattern,
    scale,
    setScale,
    heightScale,
    setHeightScale,
    linked,
    unit,
    setUnit,
    displayNumber,
  } = workspace
  return (
    <section>
      <p className="step">02 / MAKE IT YOUR SIZE</p>
      <h2>Room to grow</h2>
      <div className="field">
        <label htmlFor="measurement-unit">Measurements</label>
        <select
          id="measurement-unit"
          value={unit}
          onChange={(e) => setUnit(e.target.value as Unit)}
        >
          {Object.entries(UNITS).map(([value, item]) => (
            <option key={value} value={value}>
              {item.label} ({value})
            </option>
          ))}
        </select>
      </div>
      <button
        id="link-dimensions"
        className={`link-dimensions ${linked ? 'linked' : ''}`}
        aria-pressed={linked}
        onClick={() => {
          workspace.project.update({
            linked: !linked,
            ...(linked ? { heightScale: scale } : {}),
          })
        }}
      >
        {linked ? '↔ Width & height linked' : '↔ Width & height independent'}
      </button>
      <div className="field">
        <label htmlFor="scale">{linked ? 'Scale' : 'Width scale'}</label>
        <div className="input-unit">
          <input
            id="scale"
            type="number"
            min="5"
            max="500"
            step="1"
            value={scale}
            onChange={(e) => setScale(e.target.value)}
          />
          <span>%</span>
        </div>
      </div>
      <div className="dimensions">
        <div className="field">
          <label htmlFor="width">Target width</label>
          <div className="input-unit">
            <input
              id="width"
              type="number"
              min="1"
              step="any"
              value={
                pattern && scale !== ''
                  ? displayNumber((pattern.width * Number(scale)) / 100)
                  : ''
              }
              onChange={(e) =>
                setScale(
                  e.target.value === ''
                    ? ''
                    : String(
                        (toMm(Number(e.target.value), unit) /
                          (pattern?.width ?? 1)) *
                          100,
                      ),
                )
              }
            />
            <span>{unit}</span>
          </div>
        </div>
        <div className="field">
          <label htmlFor="height">
            Target height{linked ? ' · linked' : ''}
          </label>
          <div className="input-unit">
            <input
              id="height"
              type="number"
              min="0"
              step="any"
              value={
                pattern && (linked ? scale : heightScale) !== ''
                  ? displayNumber(
                      (pattern.height * Number(linked ? scale : heightScale)) /
                        100,
                    )
                  : ''
              }
              onChange={(e) => {
                const value =
                  e.target.value === ''
                    ? ''
                    : String(
                        (toMm(Number(e.target.value), unit) /
                          (pattern?.height ?? 1)) *
                          100,
                      )
                if (linked) setScale(value)
                else setHeightScale(value)
              }}
            />
            <span>{unit}</span>
          </div>
        </div>
      </div>
      <p className="hint">
        {linked
          ? 'Width and height keep their proportions.'
          : 'Width and height can change independently; this stretches the pattern.'}{' '}
        All selected templates use the same settings. Scaling also changes seam
        allowances; garment grading needs a different workflow.
      </p>
    </section>
  )
}
