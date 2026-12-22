import type { Section, StitchType } from '../lib/stitch-sections'
import type { Settings } from '../lib/regenerate'

type Props = {
  sections: Section[]
  selected: number
  select: (index: number) => void
  options: Settings
  shared: Settings
  change: (value: Settings) => void
}
export function StitchControls({
  sections,
  selected,
  select,
  options,
  shared,
  change,
}: Props) {
  const current = sections[selected]
  const type = options.type ?? current?.type
  const field = (
    name: 'spacing' | 'length' | 'pull' | 'underlaySpacing',
    label: string,
    placeholder: string,
    min: number,
    max: number,
  ) => (
    <label>
      {label}
      <input
        type="number"
        step="any"
        min={min}
        max={max}
        placeholder={String(shared[name] ?? placeholder)}
        value={options[name] ?? ''}
        onChange={(event) =>
          change({
            ...options,
            [name]:
              event.target.value === ''
                ? undefined
                : event.target.valueAsNumber,
          })
        }
      />
    </label>
  )
  const count = sections.filter((section) => section.rows.length).length
  return (
    <div className="stitch-controls">
      <label>
        Review sections
        <select
          value={selected}
          aria-label="Review sections"
          onChange={(event) => select(Number(event.target.value))}
        >
          <option value={-1}>All · {count} inferred row groups</option>
          {sections.length > 500 && current && (
            <option value={selected}>
              {selected + 1} · {current.type}
            </option>
          )}
          {sections.length <= 500 &&
            sections.map((section, i) => (
              <option key={i} value={i}>
                {i + 1} · {section.type} · {section.to - section.from} stitches
              </option>
            ))}
        </select>
      </label>
      {sections.length > 500 && (
        <label>
          Section number (1–{sections.length})
          <input
            type="number"
            value={selected === -1 ? '' : selected + 1}
            min="1"
            max={sections.length}
            onChange={(e) =>
              select(
                Math.min(
                  sections.length,
                  Math.max(0, Math.floor(Number(e.target.value))),
                ) - 1,
              )
            }
          />
        </label>
      )}
      {current && !!current.rows.length && (
        <label>
          Interpretation
          <select
            value={options.type ?? ''}
            onChange={(e) =>
              change({
                ...options,
                type: (e.target.value || undefined) as StitchType | undefined,
              })
            }
          >
            <option value="">Detected {current.type}</option>
            <option value="fill">Fill</option>
            <option value="satin">Satin</option>
            <option value="underlay">Existing row underlay</option>
            <option value="running">Running</option>
          </select>
        </label>
      )}
      {current && !current.rows.length && (
        <p>
          Running path. No repeated rows detected. Original stitch spacing
          guides resizing.
        </p>
      )}
      {type !== 'running' && !!count && (
        <>
          <small>
            {current
              ? 'Overrides the shared settings for this section.'
              : 'Settings apply to all inferred rows unless overridden.'}{' '}
            Smaller spacing increases density.
          </small>
          <div className="stitch-fields">
            {type !== 'underlay' &&
              field(
                'spacing',
                'Row spacing (mm)',
                current ? current.spacing.toFixed(2) : 'Original',
                0.05,
                10,
              )}
            {field('length', 'Fill length (mm)', '3', 0.5, 12)}
            {type !== 'underlay' &&
              field('pull', 'Pull per side (mm)', '0', 0, 2)}
            {type !== 'underlay' && (
              <label>
                Extra underlay
                <select
                  value={options.foundation ?? ''}
                  onChange={(e) =>
                    change({
                      ...options,
                      foundation: (e.target.value ||
                        undefined) as Settings['foundation'],
                    })
                  }
                >
                  <option value="">{current ? 'Inherit' : 'None'}</option>
                  {current && <option value="none">None</option>}
                  <option value="center">Center walk</option>
                  <option value="zigzag">Inset zigzag</option>
                </select>
              </label>
            )}
            {(type === 'underlay' ||
              (options.foundation ?? shared.foundation) === 'center' ||
              (options.foundation ?? shared.foundation) === 'zigzag') &&
              field(
                'underlaySpacing',
                'Underlay pitch (mm)',
                type === 'underlay' ? 'Original' : '2',
                0.3,
                10,
              )}
          </div>
          <small>
            Existing stitches stay in sequence. Check for existing underlay
            before adding another layer.
          </small>
          <button onClick={() => change({})}>
            Reset {current ? 'section' : 'shared settings'}
          </button>
        </>
      )}
      {!count && <p>No repeating rows found. Running stitches only.</p>}
    </div>
  )
}
