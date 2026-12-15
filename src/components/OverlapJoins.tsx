import { useState } from 'react'
import { overlappingPages, type Assembly, type PlacedCell } from '../lib/grid'

export function OverlapJoins({
  parts,
  assembly,
  onChange,
}: {
  parts: PlacedCell[]
  assembly: Assembly
  onChange: (options: Assembly) => void
}) {
  const [choice, setChoice] = useState('')
  const pairs = overlappingPages(parts)
  const seams = assembly.seams ?? []
  const key = ({ first, second }: { first: number; second: number }) =>
    `${first}:${second}`
  const available = pairs.filter(
    (pair) => !seams.some((seam) => key(seam) === key(pair)),
  )
  const selected =
    available.find((pair) => key(pair) === choice) ?? available[0]
  return (
    <section aria-label="Join overlapping pages">
      <h3>Join overlapping pages</h3>
      <p className="hint">
        Align matching marks first. A join keeps one copy of the artwork on each
        side of the overlap midpoint. Then trace across the join to resize the
        piece as one.
      </p>
      {selected ? (
        <>
          <label>
            Page pair
            <select
              value={key(selected)}
              onChange={(event) => setChoice(event.target.value)}
            >
              {available.map((pair) => (
                <option key={key(pair)} value={key(pair)}>
                  Pages {pair.first} and {pair.second}
                </option>
              ))}
            </select>
          </label>
          <button
            onClick={() =>
              onChange({ ...assembly, seams: [...seams, selected] })
            }
          >
            Join at overlap midpoint
          </button>
        </>
      ) : (
        !seams.length && (
          <p className="hint">Align or overlap two pages to choose a join.</p>
        )
      )}
      {seams.map((pair) => (
        <button
          key={key(pair)}
          onClick={() =>
            onChange({
              ...assembly,
              seams: seams.filter((seam) => seam !== pair),
            })
          }
        >
          Remove join between pages {pair.first} and {pair.second}
        </button>
      ))}
    </section>
  )
}
