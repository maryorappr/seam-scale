import { useEffect, useRef, useState } from 'react'
import type { useProjectDocument } from './useProjectDocument'
import type { ProjectFile } from '../desktop'
import type { PdfSource } from '../lib/import'
import { encodeProject, decodeProject } from '../lib/project-file'
import { demoPattern } from '../lib/pattern'
import type { DocumentSettings } from '../lib/document'
import { emptyDocument } from '../lib/document'

type Props = {
  project: ReturnType<typeof useProjectDocument>
  busy: boolean
  initialDefaults: DocumentSettings | null
  blocked: boolean
  setBusy: (value: boolean) => void
  setError: (value: string) => void
  setMessage: (value: string) => void
  onPattern: (file: File) => Promise<void>
  onOpen: () => void
  registerSource: (source: PdfSource) => void
}
export function useProjectFiles({
  project,
  busy,
  initialDefaults,
  blocked,
  setBusy,
  setError,
  setMessage,
  onPattern,
  onOpen,
  registerSource,
}: Props) {
  const [file, setFile] = useState<ProjectFile | null>(null)
  const [libraryOpen, setLibraryOpen] = useState(false)
  const [naming, setNaming] = useState<{ close: boolean } | null>(null)
  const [ready, setReady] = useState(false)
  const [recoveryStatus, setRecoveryStatus] = useState('')
  const picker = useRef<HTMLInputElement>(null)
  const opening = useRef(false)
  const closing = useRef(false)
  const libraryKey = file?.libraryKey
  const libraryCreated = file?.libraryCreated
  const latest = useRef({
    document: project.document,
    libraryKey,
    libraryCreated,
  })
  useEffect(() => {
    latest.current = { document: project.document, libraryKey, libraryCreated }
  }, [project.document, libraryKey, libraryCreated])
  const autosaveQueue = useRef(Promise.resolve())
  async function restore(bytes: Uint8Array) {
    const decoded = await decodeProject(bytes)
    const { openPdfSource, hydratePatternPreviews } =
      await import('../lib/import')
    const patterns = await hydratePatternPreviews(decoded.document.patterns)
    let source: PdfSource | null = null
    if (decoded.source)
      source = await openPdfSource(
        new File([new Uint8Array(decoded.source.bytes)], decoded.source.name, {
          type: 'application/pdf',
        }),
      )
    if (source) registerSource(source)
    return {
      document: { ...decoded.document, patterns, source },
      recoveryProject: decoded.recoveryProject,
    }
  }
  const defaultsReady = initialDefaults !== null
  // Initialization intentionally runs once per mount. Its operations use the
  // initial reset callback; document edits must never re-run recovery.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!initialDefaults) return
    let active = true
    setBusy(true)
    void (async () => {
      try {
        const recovery = await window.seamAndScale?.recoverProject()
        const restored = recovery ? await restore(recovery) : null
        const reference = restored?.recoveryProject
        const recoveredFile = reference
          ? await window.seamAndScale
              ?.resumeLibraryProject(reference.key, reference.created)
              .catch(() => null)
          : null
        const document = restored?.document ?? {
          ...emptyDocument(),
          ...initialDefaults,
          patterns: [await demoPattern()],
        }
        if (!active) {
          await document.source?.close()
          return
        }
        project.reset(document)
        if (recoveredFile) setFile(recoveredFile)
        if (recovery) project.markSaved(null)
        if (recovery)
          setMessage(
            'Recovered your previous session. Save a project file to keep a portable copy.',
          )
      } catch (error) {
        if (active) {
          project.reset({
            ...emptyDocument(),
            ...initialDefaults,
            patterns: [await demoPattern()],
          })
          setError(
            `Could not recover the previous session: ${error instanceof Error ? error.message : 'Unknown error'}. Open a saved project to continue.`,
          )
        }
      } finally {
        if (active) {
          setReady(true)
          setBusy(false)
        }
      }
    })()
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defaultsReady])
  useEffect(() => {
    void window.seamAndScale?.documentStatus({
      dirty: project.dirty,
      canUndo: project.canUndo,
      canRedo: project.canRedo,
      busy: busy || blocked,
    })
  }, [project.dirty, project.canUndo, project.canRedo, busy, blocked])
  useEffect(() => {
    if (!ready || !project.document.patterns.length || !window.seamAndScale)
      return
    const snapshot = latest.current
    const timer = setTimeout(() => {
      if (closing.current) return
      setRecoveryStatus('Saving recovery copy…')
      autosaveQueue.current = autosaveQueue.current
        .catch(() => {})
        .then(async () => {
          if (latest.current !== snapshot) return
          const identity =
            snapshot.libraryKey && snapshot.libraryCreated !== undefined
              ? { key: snapshot.libraryKey, created: snapshot.libraryCreated }
              : undefined
          const bytes = await encodeProject(snapshot.document, identity)
          if (latest.current !== snapshot) return
          await window.seamAndScale!.autosaveProject(bytes)
          setRecoveryStatus('Recovery copy saved')
        })
        .catch((error) =>
          setRecoveryStatus(
            `Recovery failed: ${error instanceof Error ? error.message : 'Save a project manually.'}`,
          ),
        )
    }, 1000)
    return () => clearTimeout(timer)
  }, [project.document, ready, libraryKey, libraryCreated])
  function requestLibrarySave(close = false) {
    if (busy || blocked) return
    setError('')
    setNaming({ close })
    setLibraryOpen(true)
  }
  function showLibrary(open: boolean) {
    if (busy || blocked || (!open && !project.patterns.length)) return
    setError('')
    setNaming(null)
    setLibraryOpen(open)
  }
  async function saveProject(
    saveAs = false,
    close = false,
    libraryName?: string,
  ) {
    if (busy || blocked || !project.patterns.length) return false
    if (window.seamAndScale && !file && !saveAs && libraryName === undefined) {
      requestLibrarySave(close)
      return false
    }
    setBusy(true)
    setError('')
    const snapshot = project.document
    try {
      const bytes = await encodeProject(snapshot)
      if (window.seamAndScale) {
        const saved =
          libraryName === undefined
            ? await window.seamAndScale.saveProject(
                bytes,
                saveAs ? undefined : file?.id,
              )
            : await window.seamAndScale.createLibraryProject(libraryName, bytes)
        if (!saved) {
          setMessage('Project save canceled. Your arrangement is still open.')
          return false
        }
        setFile(saved)
        setNaming(null)
        project.markSaved(snapshot)
        setMessage(`Saved project ${saved.name}.`)
        if (close) await window.seamAndScale.finishClose()
      } else {
        const url = URL.createObjectURL(
          new Blob([new Uint8Array(bytes)], { type: 'application/zip' }),
        )
        const a = document.createElement('a')
        a.href = url
        a.download = 'my-pattern.seamproject'
        a.click()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
        project.markSaved(snapshot)
        setMessage('Project downloaded.')
      }
      return true
    } catch (error) {
      setError(
        error instanceof Error ? error.message : 'Could not save the project.',
      )
      return false
    } finally {
      setBusy(false)
    }
  }
  async function loadProject(bytes: Uint8Array, selected?: ProjectFile) {
    if (busy || blocked) return
    setBusy(true)
    setError('')
    try {
      const restored = await restore(bytes)
      project.reset(restored.document)
      onOpen()
      setFile(selected ?? null)
      setLibraryOpen(false)
      setNaming(null)
      setMessage(
        'Project loaded. Your arrangement, pieces, and print settings are restored.',
      )
    } catch (error) {
      setError(
        error instanceof Error ? error.message : 'Could not load the project.',
      )
    } finally {
      setBusy(false)
    }
  }
  async function closeProject() {
    if (busy || blocked || !project.patterns.length || !window.seamAndScale)
      return
    if (
      project.dirty &&
      !window.confirm(
        'Discard unsaved changes and close this project? Cancel to save it first.',
      )
    )
      return
    closing.current = true
    setBusy(true)
    try {
      await autosaveQueue.current
      await window.seamAndScale.clearRecovery()
      project.reset({ ...emptyDocument(), ...initialDefaults })
      onOpen()
      setFile(null)
      setRecoveryStatus('')
      setNaming(null)
      setLibraryOpen(true)
      setError('')
      setMessage('')
    } catch {
      setError('Could not clear the recovery copy. The project is still open.')
    } finally {
      closing.current = false
      setBusy(false)
    }
  }
  function confirmReplace() {
    return (
      !project.dirty ||
      window.confirm(
        'Discard unsaved changes and open this file? Cancel to save first.',
      )
    )
  }
  async function openFile(input: File) {
    if (busy || blocked || !confirmReplace()) return
    try {
      if (/\.(seamproject|seam|stitchscale)$/i.test(input.name))
        await loadProject(new Uint8Array(await input.arrayBuffer()))
      else await onPattern(input)
    } catch {
      setError('Could not read this file.')
    }
  }
  async function openProject(key?: string) {
    if (busy || blocked || opening.current) return
    if (!window.seamAndScale) {
      picker.current?.click()
      return
    }
    opening.current = true
    setBusy(true)
    setError('')
    try {
      const selected =
        key === undefined
          ? await window.seamAndScale.openProject()
          : await window.seamAndScale.openLibraryProject(key)
      if (!selected) {
        setMessage('Open canceled.')
        return
      }
      if (!confirmReplace()) return
      const { bytes, ...metadata } = selected
      if ('id' in metadata && typeof metadata.id === 'string')
        await loadProject(bytes, { ...metadata, id: metadata.id })
      else await onPattern(new File([new Uint8Array(bytes)], selected.name))
    } catch (error) {
      setError(
        error instanceof Error ? error.message : 'Could not open the project.',
      )
    } finally {
      opening.current = false
      setBusy(false)
    }
  }
  async function changeLibraryProject(
    entry: { key: string; created: number },
    root: string,
    name?: string,
  ) {
    const api = window.seamAndScale
    if (!api || busy || blocked) return false
    setBusy(true)
    setError('')
    try {
      if (name !== undefined) {
        const active = await api.renameLibraryProject(
          entry.key,
          entry.created,
          name,
          file?.id,
        )
        if (active) setFile(active)
        setMessage('Project renamed.')
      } else {
        await api.trashLibraryProject(entry.key, entry.created)
        if (
          file?.libraryRoot === root &&
          file.libraryKey === entry.key &&
          file.libraryCreated === entry.created
        ) {
          setFile(null)
          project.markSaved(null)
        }
        setMessage('Saved project moved to the Recycle Bin or Trash.')
      }
      return true
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : 'Could not update the saved project.',
      )
      return false
    } finally {
      setBusy(false)
    }
  }
  return {
    file,
    changeLibraryProject,
    libraryOpen,
    showLibrary,
    naming,
    cancelNaming: () => setNaming(null),
    requestLibrarySave,
    startNewProject: () => {
      onOpen()
      setNaming(null)
      setRecoveryStatus('')
      setLibraryOpen(false)
      setFile(null)
    },
    ready,
    recoveryStatus,
    picker,
    saveProject,
    closeProject,
    openFile,
    openProject,
  }
}
