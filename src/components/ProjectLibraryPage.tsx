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
  const defaultName = (
    files.file?.name ??
    project.source?.name ??
    project.patterns[0]?.name ??
    ''
  )
    .replace(/\.(seamproject|seam|stitchscale|pdf|png|jpe?g)$/i, '')
    .slice(0, 80)
  const [name, setName] = useState(defaultName)
  const [renaming, setRenaming] = useState<{
    key: string
    created: number
  } | null>(null)
  const [newName, setNewName] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState('recent')
  const entries =
    library?.projects
      .filter((item) =>
        item.name
          .toLocaleLowerCase()
          .includes(query.trim().toLocaleLowerCase()),
      )
      .sort((a, b) =>
        sort === 'recent'
          ? b.modified - a.modified
          : a.name.localeCompare(b.name, undefined, { numeric: true }),
      ) ?? []
  const api = window.seamAndScale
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
  }, [api, files.file, refresh, w.preferences.value.projectsFolder])

  function requestSave() {
    setName(defaultName)
    if (files.file?.libraryKey && files.file.libraryRoot === library?.folder)
      void files.saveProject()
    else files.requestLibrarySave()
  }

  return (
    <main className="project-library" aria-labelledby="projects-title">
      <header>
        <div>
          <h1 id="projects-title">Projects</h1>
          <p>
            Open a saved project or use <b>New project</b> for a PDF, scan or
            Seam &amp; Scale file.
          </p>
        </div>
        {!!project.patterns.length && !files.naming && (
          <div className="library-actions">
            <button
              type="button"
              className="save-library-project"
              disabled={busy || !project.patterns.length}
              onClick={requestSave}
            >
              {files.file?.libraryKey &&
              files.file.libraryRoot === library?.folder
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
        )}
      </header>
      {files.naming && (
        <form
          className="project-name-form"
          onSubmit={(event) => {
            event.preventDefault()
            setQuery('')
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
      {!error && /^(Saved|Project renamed)/.test(message) && (
        <p role="status">{message}</p>
      )}
      {!library && !listError && <p>Loading projects…</p>}
      {library && (
        <div className="library-filters">
          <input
            type="search"
            aria-label="Search projects"
            placeholder="Search projects"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <select
            aria-label="Sort projects"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            <option value="recent">Recently edited</option>
            <option value="name">Name (A to Z)</option>
          </select>
        </div>
      )}
      {library && !entries.length && (
        <div className="library-empty">
          <h2>
            {library.projects.length
              ? 'No matching projects'
              : 'No saved projects yet'}
          </h2>
          {library.projects.length ? (
            <button onClick={() => setQuery('')}>Clear search</button>
          ) : (
            <p>Save a project to this folder to see it here.</p>
          )}
        </div>
      )}
      {library && !!entries.length && (
        <ul className="library-list">
          {entries.map((item) => (
            <li key={item.key}>
              <svg
                className="project-icon"
                width="42"
                height="46"
                viewBox="0 0 42 46"
                fill="none"
                stroke="currentColor"
                aria-hidden="true"
              >
                <path
                  d="M7 3H25L35 13V43H7Z"
                  strokeWidth="1.5"
                  fill="#eef4e7"
                />
                <path
                  d="M25 3V13H35M12 35Q22 35 23 18L30 34Z"
                  strokeDasharray="2.4 1.5"
                />
              </svg>
              <div className="library-name">
                <strong>{item.name}</strong>
                <small>
                  {files.file?.libraryRoot === library.folder &&
                  files.file.libraryKey === item.key &&
                  files.file.libraryCreated === item.created
                    ? 'Current project · '
                    : ''}
                  Edited {new Date(item.modified).toLocaleString()}
                </small>
              </div>
              <div className="library-actions">
                <button
                  className="open-library-project"
                  aria-label={'Open ' + item.name}
                  disabled={busy}
                  onClick={() => void files.openProject(item.key)}
                >
                  Open
                </button>
                <button
                  aria-label={'Rename ' + item.name}
                  disabled={busy}
                  onClick={() => {
                    setRenaming(item)
                    setNewName(item.name)
                  }}
                >
                  Rename…
                </button>
                <button
                  className="remove-library-project"
                  aria-label={'Delete ' + item.name}
                  disabled={busy}
                  onClick={async () => {
                    if (
                      !window.confirm(
                        'Move the saved copy of “' +
                          item.name +
                          '” to the Recycle Bin or Trash? Other files in its folder will stay there.',
                      )
                    )
                      return
                    if (
                      await files.changeLibraryProject(item, library.folder)
                    ) {
                      setRenaming(null)
                      setRefresh((value) => value + 1)
                    }
                  }}
                >
                  Delete…
                </button>
              </div>
              {renaming?.key === item.key &&
                renaming.created === item.created && (
                  <form
                    className="project-name-form"
                    onSubmit={async (event) => {
                      event.preventDefault()
                      if (
                        await files.changeLibraryProject(
                          item,
                          library.folder,
                          newName,
                        )
                      ) {
                        setRenaming(null)
                        setRefresh((value) => value + 1)
                      }
                    }}
                  >
                    <label>
                      New name{' '}
                      <input
                        autoFocus
                        maxLength={80}
                        value={newName}
                        onChange={(event) => setNewName(event.target.value)}
                      />
                    </label>
                    <button disabled={busy || !newName.trim()}>
                      Save name
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setRenaming(null)}
                    >
                      Cancel
                    </button>
                  </form>
                )}
            </li>
          ))}
        </ul>
      )}
      {library && (
        <footer>
          <span className="project-folder">{library.folder}</span>
          <button
            disabled={busy}
            onClick={() =>
              void api?.showProjectsFolder().catch((e) => w.setError(e.message))
            }
          >
            Open folder
          </button>
          <button
            className="refresh-projects"
            disabled={busy}
            onClick={() => setRefresh((value) => value + 1)}
          >
            Refresh
          </button>
        </footer>
      )}
    </main>
  )
}
