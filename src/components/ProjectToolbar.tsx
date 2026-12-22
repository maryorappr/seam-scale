import type { useWorkspace } from '../hooks/useWorkspace'
import type { PatternPiece } from '../lib/document'
import { EmbroideryTool } from './EmbroideryTool'

export function ProjectToolbar({
  workspace,
  selectedPiece,
}: {
  workspace: ReturnType<typeof useWorkspace>
  selectedPiece?: PatternPiece
}) {
  const { project, projectFiles, busy, selection, pdfPreview } = workspace
  const disabled =
    busy || !!selection || !!pdfPreview || workspace.preferencesOpen
  return (
    <div className="project-toolbar" onBlurCapture={project.endGroup}>
      <div>
        {!!project.patterns.length && (
          <>
            <strong>
              {projectFiles.file?.name ?? 'Untitled project'}
              {project.dirty ? ' • Unsaved changes' : ''}
            </strong>
            <small>{projectFiles.recoveryStatus}</small>
          </>
        )}
      </div>
      {!projectFiles.libraryOpen && (
        <>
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
          {!window.seamAndScale && (
            <button
              className="open-preferences"
              disabled={disabled}
              onClick={() => workspace.setPreferencesOpen(true)}
            >
              Preferences
            </button>
          )}
        </>
      )}
      {window.seamAndScale && !!project.patterns.length && (
        <button
          className="close-project"
          disabled={disabled}
          onClick={() => void projectFiles.closeProject()}
        >
          Close project
        </button>
      )}
      <EmbroideryTool
        disabled={disabled}
        piece={
          selectedPiece && !projectFiles.libraryOpen
            ? {
                name: selectedPiece.name,
                percent: selectedPiece.scalePercent ?? 100,
              }
            : undefined
        }
      />
      <button
        className="new-project import"
        disabled={disabled}
        onClick={() => void projectFiles.openProject()}
        title="Open a saved project, PDF, PNG or JPEG"
      >
        + New project
      </button>
      <input
        ref={projectFiles.picker}
        type="file"
        accept=".seamproject,.seam,.stitchscale,.pdf,.png,.jpg,.jpeg"
        hidden
        onChange={(event) => {
          const file = event.currentTarget.files?.[0]
          event.currentTarget.value = ''
          if (file) void projectFiles.openFile(file)
        }}
      />
    </div>
  )
}
