import { useEffect, useRef, useState } from 'react'
import type { useWorkspace } from '../hooks/useWorkspace'
import { defaultPreferences } from '../lib/preferences'
import { UNITS } from '../lib/units'
import type { Unit } from '../lib/units'
import { PrintFields } from './PrintControls'
import './PreferencesDialog.css'

const colors = [
  ['printedSheets', 'Printed sheets'],
  ['sourcePages', 'Original PDF pages'],
  ['namedPieces', 'Named pieces'],
] as const

export function PreferencesDialog({
  workspace,
}: {
  workspace: ReturnType<typeof useWorkspace>
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [draft, setDraft] = useState(workspace.preferences.value)
  const [apply, setApply] = useState(false)
  const [choosing, setChoosing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const close = () => workspace.setPreferencesOpen(false)
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  async function save() {
    setSaving(true)
    try {
      await workspace.savePreferences(draft, apply)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save preferences.')
      setSaving(false)
    }
  }
  return (
    <dialog
      className="preferences"
      aria-labelledby="preferences-title"
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault()
        if (!saving) close()
      }}
    >
      <div className="preferences-title">
        <h2 id="preferences-title">Preferences</h2>
        <span>Saved on this device</span>
      </div>
      <div className="preferences-body" inert={saving || choosing}>
        {window.seamAndScale && (
          <section>
            <h3>Projects folder</h3>
            <p className="project-folder">
              {draft.projectsFolder || 'Default app folder'}
            </p>
            <button
              type="button"
              onClick={async () => {
                setChoosing(true)
                setError('')
                try {
                  const folder =
                    await window.seamAndScale!.chooseProjectsFolder()
                  if (folder)
                    setDraft((current) => ({
                      ...current,
                      projectsFolder: folder,
                    }))
                } catch (e) {
                  setError(
                    e instanceof Error
                      ? e.message
                      : 'Could not choose a folder.',
                  )
                } finally {
                  setChoosing(false)
                }
              }}
            >
              Choose folder…
            </button>
            {draft.projectsFolder && (
              <button
                type="button"
                onClick={() =>
                  setDraft((current) => ({
                    ...current,
                    projectsFolder: undefined,
                  }))
                }
              >
                Use default folder
              </button>
            )}
            <p className="hint">
              Save preferences to switch libraries. Existing project files stay
              where they are.
            </p>
          </section>
        )}
        <div>
          <h3>New PDFs</h3>
          <div className="field">
            <label htmlFor="pref-unit">Default measurements</label>
            <select
              id="pref-unit"
              value={draft.defaults.unit}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  defaults: { ...draft.defaults, unit: e.target.value as Unit },
                })
              }
            >
              {Object.entries(UNITS).map(([key, u]) => (
                <option key={key} value={key}>
                  {u.label} ({key})
                </option>
              ))}
            </select>
          </div>
          <label className="check-label">
            <input
              type="checkbox"
              checked={draft.defaults.linked}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  defaults: { ...draft.defaults, linked: e.target.checked },
                })
              }
            />
            Link width and height
          </label>
          <h3>Automatic alignment</h3>
          <p className="hint">
            On new grid imports of 2–24 pages, use strong matches only. Check
            joins before printing. Undo restores the original grid.
          </p>
          {(
            [
              ['overlap', 'Detect repeated artwork'],
              ['trim', 'Trim matching borders or empty margins'],
              ['arrange', 'Arrange pages by matching edges'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="check-label">
              <input
                type="checkbox"
                id={'pref-align-' + key}
                checked={draft.alignment[key]}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    alignment: { ...draft.alignment, [key]: e.target.checked },
                  })
                }
              />
              {label}
            </label>
          ))}
          <h3>Workspace</h3>
          <label className="check-label">
            <input
              id="pref-highlight"
              type="checkbox"
              checked={draft.highlightPages}
              onChange={(e) =>
                setDraft({ ...draft, highlightPages: e.target.checked })
              }
            />
            Highlight page boundaries by default
          </label>
          <label className="check-label">
            <input
              type="checkbox"
              checked={draft.snapPages}
              onChange={(e) =>
                setDraft({ ...draft, snapPages: e.target.checked })
              }
            />
            Snap pages to the grid by default
          </label>
          <h3>Highlight colors</h3>
          <p className="hint">
            Screen only. Print guides use the guide darkness setting.
          </p>
          {colors.map(([key, label]) => (
            <label key={key} className="color-setting">
              <input
                type="color"
                id={'pref-' + key}
                value={draft.colors[key]}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    colors: { ...draft.colors, [key]: e.target.value },
                  })
                }
              />
              {label}
              <code>{draft.colors[key]}</code>
            </label>
          ))}
          <div className="color-sample" aria-hidden="true">
            <i style={{ borderColor: draft.colors.printedSheets }} />
            <i style={{ borderColor: draft.colors.sourcePages }} />
          </div>
        </div>
        <div>
          <h3>Print defaults</h3>
          <PrintFields
            settings={draft.defaults}
            prefix="pref-"
            update={(fields) =>
              setDraft({ ...draft, defaults: { ...draft.defaults, ...fields } })
            }
          />
        </div>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="preferences-actions">
        <label className="check-label">
          <input
            id="apply-current"
            type="checkbox"
            disabled={saving}
            checked={apply}
            onChange={(e) => setApply(e.target.checked)}
          />
          Also apply units and print settings to this project. Keep its scale.
        </label>
        <div>
          <button
            className="restore-preferences"
            disabled={saving}
            onClick={() => {
              setDraft(defaultPreferences())
              setError('')
            }}
          >
            Restore defaults
          </button>
          <button
            className="cancel-preferences"
            disabled={saving}
            onClick={close}
          >
            Cancel
          </button>
          <button
            className="save-preferences"
            disabled={saving}
            onClick={() => void save()}
          >
            {saving ? 'Saving…' : 'Save preferences'}
          </button>
        </div>
      </div>
    </dialog>
  )
}
