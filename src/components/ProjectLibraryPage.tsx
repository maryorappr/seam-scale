import { useEffect, useState } from 'react'
import type { useWorkspace } from '../hooks/useWorkspace'
import type { ProjectLibrary } from '../desktop'

export function ProjectLibraryPage({
  workspace: w,
}: {
  workspace: ReturnType<typeof useWorkspace>
}) {
  const { projectFiles: files, busy, error, message, project } = w
  const [library, setLibrary] = useState<ProjectLibrary | null>(null)
  const [listError, setListError] = useState('')
  const [name, setName] = useState(
    project.source?.name.replace(/\.pdf$/i, '').slice(0, 80) ?? '',
  )
  const [refresh, setRefresh] = useState(0)
  const api = window.stitchscale
  useEffect(() => {
    if (!api) return
    let active = true
    api.listProjects().then(
      (result) => {
        if (active) {
          setLibrary(result)
          setListError('')
        }
      },
      (error) => {
        if (active)
          setListError(
            error instanceof Error ? error.message : 'Could not list projects.',
          )
      },
    )
    return () => {
      active = false
    }
  }, [api, files.file, refresh])

  function requestSave() {
    setName(
      (
        files.file?.name.replace(/\.stitchscale$/i, '') ??
        project.source?.name.replace(/\.pdf$/i, '') ??
        ''
      ).slice(0, 80),
    )
    if (files.file?.libraryKey) void files.saveProject()
    else files.requestLibrarySave()
  }

  return (
    <main className="project-library" aria-labelledby="projects-title">
      <header>
        <div>
          <h1 id="projects-title">Projects</h1>
          {library && <p className="project-folder">{library.folder}</p>}
        </div>
        <div className="library-actions">
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void api?.showProjectsFolder().catch((e) => w.setError(e.message))
            }
          >
            Open folder
          </button>
          <button
            type="button"
            className="browse-projects"
            disabled={busy}
            onClick={() => void files.openProject()}
          >
            Browse project files…
          </button>
          <button
            type="button"
            className="save-library-project"
            disabled={busy || !project.patterns.length}
            onClick={requestSave}
          >
            {files.file?.libraryKey
              ? 'Save current project'
              : 'Save current project here…'}
          </button>
          {files.file?.libraryKey && (
            <button
              type="button"
              className="duplicate-library-project"
              disabled={busy}
              onClick={() => {
                setName(files.file!.name)
                files.requestLibrarySave()
              }}
            >
              Save as new…
            </button>
          )}
        </div>
      </header>
      {files.naming && (
        <form
          className="project-name-form"
          onSubmit={(event) => {
            event.preventDefault()
            void files.saveProject(false, files.naming?.close, name)
          }}
        >
          <label htmlFor="library-project-name">Project name</label>
          <input
            id="library-project-name"
            autoFocus
            maxLength={80}
            value={name}
            onChange={(event) => setName(event.target.value)}
            disabled={busy}
          />
          <button
            className="confirm-library-save"
            disabled={busy || !name.trim()}
          >
            Save project
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => files.cancelNaming()}
          >
            Cancel
          </button>
        </form>
      )}
      {(error || listError) && (
        <p className="error" role="alert">
          {error || listError}
        </p>
      )}
      {!error && message && <p role="status">{message}</p>}
      {!library && !listError && <p>Loading projects…</p>}
      {library?.projects.length === 0 && <p>No saved projects yet.</p>}
      {!!library?.projects.length && (
        <ul className="library-list">
          {library.projects.map((item) => (
            <li key={item.key}>
              <div>
                <strong>{item.name}</strong>
                <small>
                  {files.file?.libraryKey === item.key
                    ? 'Current project · '
                    : ''}
                  {new Date(item.modified).toLocaleString()}
                </small>
              </div>
              <button
                className="open-library-project"
                aria-label={'Open ' + item.name}
                disabled={busy}
                onClick={() => void files.openProject(item.key)}
              >
                Open
              </button>
            </li>
          ))}
        </ul>
      )}
      {library && (
        <button
          className="refresh-projects"
          disabled={busy}
          onClick={() => setRefresh((value) => value + 1)}
        >
          Refresh
        </button>
      )}
    </main>
  )
}
