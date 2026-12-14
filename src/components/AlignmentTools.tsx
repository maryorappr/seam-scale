import { useState } from 'react'
import type { useWorkspace } from '../hooks/useWorkspace'
import { ALIGNMENT_LIMIT, type Alignment } from '../lib/alignment'
import { fromMm } from '../lib/units'

type W = ReturnType<typeof useWorkspace>
function Review({ w, result: r }: { w: W; result: Alignment }) {
  const [choices, setChoices] = useState({
    arrange: !!r.positions,
    trim: !!r.trim,
    overlap: !!r.overlap,
  })
  const unit = w.unit
  const dimension = (mm: number) =>
    Number(fromMm(mm, unit).toFixed(unit === 'mm' ? 4 : 5))
  const unknown = r.pages.filter(
    (page) =>
      !r.matches.some((m) => m.reliable && (m.from === page || m.to === page)),
  )
  const columns = r.positions
    ? 1 + Math.max(...r.positions.map((p) => p.col))
    : 1
  const rows = r.positions ? 1 + Math.max(...r.positions.map((p) => p.row)) : 1
  return (
    <div className="join-review">
      <div>
        <strong>Detected joins</strong>{' '}
        <button onClick={w.alignment.dismiss}>Close</button>
      </div>
      {r.matches.map((m) => (
        <p
          key={m.axis + m.from}
          className={m.reliable ? 'strong-join' : 'weak-join'}
        >
          {m.from} {m.axis === 'right' ? '→' : '↓'} {m.to} ·{' '}
          {Math.round(m.score * 100)}% match ·{' '}
          {m.reliable ? 'Strong' : 'Check manually'}
        </p>
      ))}
      {unknown.length > 0 && (
        <p className="weak-join">No clear match for {unknown.join(', ')}.</p>
      )}
      {r.partialGrid && (
        <p>
          Use {columns} columns to line up the matched edges in PDF order. Other
          pages remain separate.
        </p>
      )}
      {!r.positions && r.framed && (
        <p>
          Matching borders found. Trim the repeated edges to join adjacent
          matches. Other pages stay in place.
        </p>
      )}
      {!r.positions && !r.framed && (
        <p>Could not verify the whole grid. Use manual positioning below.</p>
      )}
      {r.positions && (
        <div
          className="join-map"
          style={{
            gridTemplateColumns: 'repeat(' + columns + ', minmax(26px,1fr))',
          }}
          aria-label="Suggested PDF positions"
        >
          {Array.from({ length: rows * columns }, (_, i) => {
            const page =
              r.pages[
                r.positions!.findIndex(
                  (p) =>
                    p.col === i % columns && p.row === Math.floor(i / columns),
                )
              ]
            return (
              <span key={i} className={page ? 'occupied' : ''}>
                {page ?? '–'}
              </span>
            )
          })}
        </div>
      )}
      {r.positions && !r.partialGrid && !r.overlap && (
        <p className="weak-join">Overlap varies. Check the spacing manually.</p>
      )}
      {r.positions && (
        <label className="check-label">
          <input
            id="use-positions"
            type="checkbox"
            checked={choices.arrange}
            onChange={(e) =>
              setChoices({ ...choices, arrange: e.target.checked })
            }
          />
          Arrange by matching edges
        </label>
      )}
      {!!r.overlap && (
        <label className="check-label">
          <input
            id="use-overlap"
            type="checkbox"
            checked={choices.overlap}
            onChange={(e) =>
              setChoices({ ...choices, overlap: e.target.checked })
            }
          />
          Match {dimension(r.overlap)} {unit} of repeated artwork
        </label>
      )}
      {!!r.trim && (
        <label className="check-label">
          <input
            id="use-trim"
            type="checkbox"
            checked={choices.trim}
            onChange={(e) => setChoices({ ...choices, trim: e.target.checked })}
          />
          Trim {dimension(r.trim)} {unit} from each edge
          {r.framed ? ' and join matching pages' : ''}
        </label>
      )}
      {choices.trim && choices.overlap && (
        <p>Trim counts toward overlap. The same strip is removed only once.</p>
      )}
      {!!(w.project.excludedTiles.length || w.project.includedTiles.length) && (
        <p>Applying resets removed and restored sheets.</p>
      )}
      <button
        className="apply-alignment"
        disabled={!choices.arrange && !choices.overlap && !choices.trim}
        onClick={() => void w.alignment.apply(choices)}
      >
        Apply alignment
      </button>
    </div>
  )
}
export function AlignmentTools({ workspace: w }: { workspace: W }) {
  const [page, setPage] = useState<number>()
  const [step, setStep] = useState(1)
  const current =
    page && w.selectedPages.includes(page) ? page : w.selectedPages[0]
  const result = w.alignment.result
  return (
    <div className="alignment-tools">
      {result ? (
        <Review key={w.selectedPages.join(',')} w={w} result={result} />
      ) : w.selectedPages.length <= ALIGNMENT_LIMIT ? (
        <button
          className="analyze-joins"
          onClick={() => void w.alignment.check()}
        >
          Check alignment &amp; margins
        </button>
      ) : (
        <p>
          Automatic checks support 2–24 pages. Arrange larger grids manually.
        </p>
      )}
      <details>
        <summary>Fine-tune a page</summary>
        <div className="nudge-select">
          <select
            aria-label="Page to nudge"
            value={current}
            onChange={(e) => setPage(Number(e.target.value))}
          >
            {w.selectedPages.map((n) => (
              <option key={n} value={n}>
                PDF {n}
              </option>
            ))}
          </select>
          <select
            aria-label="Movement step"
            value={step}
            onChange={(e) => setStep(Number(e.target.value))}
          >
            {[0.1, 1, 5, 10].map((n) => (
              <option key={n} value={n}>
                {w.displayNumber(n)} {w.unit}
              </option>
            ))}
          </select>
        </div>
        <div className="nudge-buttons">
          {(['Left', 'Up', 'Down', 'Right'] as const).map((dir, i) => (
            <button
              key={dir}
              aria-label={'Nudge ' + dir}
              onClick={() =>
                w.movePage(
                  current,
                  [-step, 0, 0, step][i],
                  [0, -step, step, 0][i],
                  false,
                )
              }
            >
              {['←', '↑', '↓', '→'][i]}
            </button>
          ))}
        </div>
        <p>Moves without snapping. Undo reverses each step.</p>
      </details>
    </div>
  )
}
