import type { useWorkspace } from '../hooks/useWorkspace'

export function ProjectToolbar({
  workspace,
}: {
  workspace: ReturnType<typeof useWorkspace>
}) {
  const { project, projectFiles, busy, selection, pdfPreview } = workspace
  const disabled =
    busy || !!selection || !!pdfPreview || workspace.preferencesOpen
  return (
    <div className="project-toolbar" onBlurCapture={project.endGroup}>
      <div>
        <strong>
          {projectFiles.file?.name ?? 'Untitled project'}
          {project.dirty ? ' • Unsaved changes' : ''}
        </strong>
        <small>{projectFiles.recoveryStatus}</small>
      </div>
      <button
        className={
          window.stitchscale ? 'toggle-project-library' : 'open-project'
        }
        disabled={disabled}
        onClick={() =>
          window.stitchscale
            ? projectFiles.showLibrary(!projectFiles.libraryOpen)
            : void projectFiles.openProject()
        }
      >
        {window.stitchscale
          ? projectFiles.libraryOpen
            ? 'Workspace'
            : 'Projects'
          : 'Open project'}
      </button>
      <button
        className="save-project"
        disabled={disabled || !project.patterns.length}
        onClick={() => void projectFiles.saveProject()}
      >
        Save project
      </button>
      <button
        className="save-project-as"
        disabled={disabled || !project.patterns.length}
        onClick={() => void projectFiles.saveProject(true)}
      >
        Save as…
      </button>
      <button
        className="undo-project"
        disabled={disabled || !project.canUndo}
        onClick={project.undo}
      >
        Undo
      </button>
      <button
        className="redo-project"
        disabled={disabled || !project.canRedo}
        onClick={project.redo}
      >
        Redo
      </button>
      {!window.stitchscale && (
        <button
          className="open-preferences"
          disabled={disabled}
          onClick={() => workspace.setPreferencesOpen(true)}
        >
          Preferences
        </button>
      )}
      <input
        ref={projectFiles.picker}
        type="file"
        accept=".stitchscale"
        hidden
        onChange={(event) => {
          const file = event.currentTarget.files?.[0]
          event.currentTarget.value = ''
          if (file)
            void file
              .arrayBuffer()
              .then((bytes) => projectFiles.loadProject(new Uint8Array(bytes)))
        }}
      />
    </div>
  )
}
