export {}

export type ProjectFile = {
  id: string
  name: string
  libraryKey?: string
  libraryCreated?: number
  libraryRoot?: string
}
export type ProjectLibrary = {
  folder: string
  projects: { key: string; name: string; modified: number; created: number }[]
}

declare global {
  interface Window {
    seamAndScale?: {
      platform: string
      loadPreferences: () => Promise<unknown>
      savePreferences: (
        value: import('./lib/preferences').Preferences,
      ) => Promise<void>
      clearRecovery: () => Promise<void>
      printPdf: (bytes: Uint8Array) => Promise<'submitted' | 'canceled'>
      savePdf: (
        bytes: Uint8Array,
        sheetKey?: string,
      ) => Promise<{ name: string } | null>
      savePieceSvg: (
        svg: string,
        filename: string,
      ) => Promise<{ name: string } | null>
      chooseProjectsFolder: () => Promise<string | null>
      renameLibraryProject: (
        key: string,
        created: number,
        name: string,
        id?: string,
      ) => Promise<ProjectFile | null>
      trashLibraryProject: (key: string, created: number) => Promise<void>
      listProjects: () => Promise<ProjectLibrary>
      showProjectsFolder: () => Promise<void>
      openLibraryProject: (
        key: string,
      ) => Promise<ProjectFile & { bytes: Uint8Array }>
      resumeLibraryProject: (
        key: string,
        created: number,
      ) => Promise<ProjectFile | null>
      createLibraryProject: (
        name: string,
        bytes: Uint8Array,
      ) => Promise<ProjectFile>
      openProject: () => Promise<
        ((ProjectFile | { name: string }) & { bytes: Uint8Array }) | null
      >
      saveProject: (
        bytes: Uint8Array,
        id?: string,
      ) => Promise<ProjectFile | null>
      documentStatus: (status: {
        dirty: boolean
        busy: boolean
        canUndo: boolean
        canRedo: boolean
      }) => Promise<void>
      finishClose: () => Promise<void>
      recoverProject: () => Promise<Uint8Array | null>
      autosaveProject: (bytes: Uint8Array) => Promise<void>
      onCommand: (
        callback: (
          command:
            | 'open'
            | 'export'
            | 'print'
            | 'open-project'
            | 'close-project'
            | 'projects'
            | 'save-project'
            | 'save-project-as'
            | 'save-project-and-close'
            | 'undo'
            | 'redo'
            | 'pieces'
            | 'preferences',
        ) => void,
      ) => () => void
    }
  }
}
