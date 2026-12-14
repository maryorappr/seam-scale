export {}

declare global {
  interface Window {
    stitchscale?: {
      platform: string
      loadPreferences: () => Promise<unknown>
      savePreferences: (
        value: import('./lib/preferences').Preferences,
      ) => Promise<void>
      openPdf: () => Promise<{ name: string; bytes: Uint8Array } | null>
      printPdf: (bytes: Uint8Array) => Promise<'submitted' | 'canceled'>
      savePdf: (
        bytes: Uint8Array,
        sheetKey?: string,
      ) => Promise<{ name: string } | null>
      openProject: () => Promise<{
        id: string
        name: string
        bytes: Uint8Array
      } | null>
      saveProject: (
        bytes: Uint8Array,
        id?: string,
      ) => Promise<{ id: string; name: string } | null>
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
