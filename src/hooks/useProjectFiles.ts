import { useEffect, useRef, useState } from 'react'
import type { useProjectDocument } from './useProjectDocument'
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
  registerSource,
}: Props) {
  const [file, setFile] = useState<{ id: string; name: string } | null>(null)
  const [ready, setReady] = useState(false)
  const [recoveryStatus, setRecoveryStatus] = useState('')
  const picker = useRef<HTMLInputElement>(null)
  const latest = useRef(project.document)
  useEffect(() => {
    latest.current = project.document
  }, [project.document])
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
    return { ...decoded.document, patterns, source }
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
        const recovery = await window.stitchscale?.recoverProject()
        const document = recovery
          ? await restore(recovery)
          : {
              ...emptyDocument(),
              ...initialDefaults,
              patterns: [await demoPattern()],
            }
        if (!active) {
          await document.source?.close()
          return
        }
        project.reset(document)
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
    void window.stitchscale?.documentStatus({
      dirty: project.dirty,
      canUndo: project.canUndo,
      canRedo: project.canRedo,
      busy: busy || blocked,
    })
  }, [project.dirty, project.canUndo, project.canRedo, busy, blocked])
  useEffect(() => {
    if (!ready || !project.document.patterns.length || !window.stitchscale)
      return
    const snapshot = project.document
    const timer = setTimeout(() => {
      setRecoveryStatus('Saving recovery copy…')
      autosaveQueue.current = autosaveQueue.current
        .catch(() => {})
        .then(async () => {
          if (latest.current !== snapshot) return
          const bytes = await encodeProject(snapshot)
          if (latest.current !== snapshot) return
          await window.stitchscale!.autosaveProject(bytes)
          setRecoveryStatus('Recovery copy saved')
        })
        .catch((error) =>
          setRecoveryStatus(
            `Recovery failed: ${error instanceof Error ? error.message : 'Save a project manually.'}`,
          ),
        )
    }, 1000)
    return () => clearTimeout(timer)
  }, [project.document, ready])
  async function saveProject(saveAs = false, close = false) {
    if (busy || blocked) return false
    setBusy(true)
    setError('')
    const snapshot = project.document
    try {
      const bytes = await encodeProject(snapshot)
      if (window.stitchscale) {
        const saved = await window.stitchscale.saveProject(
          bytes,
          saveAs ? undefined : file?.id,
        )
        if (!saved) {
          setMessage('Project save canceled. Your arrangement is still open.')
          return false
        }
        setFile(saved)
        project.markSaved(snapshot)
        setMessage(`Saved project ${saved.name}.`)
        if (close) await window.stitchscale.finishClose()
      } else {
        const url = URL.createObjectURL(
          new Blob([new Uint8Array(bytes)], { type: 'application/zip' }),
        )
        const a = document.createElement('a')
        a.href = url
        a.download = 'my-pattern.stitchscale'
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
  async function loadProject(
    bytes: Uint8Array,
    selected?: { id: string; name: string },
  ) {
    if (busy || blocked) return
    setBusy(true)
    setError('')
    try {
      const document = await restore(bytes)
      project.reset(document)
      setFile(selected ?? null)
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
  async function openProject() {
    if (busy || blocked) return
    if (
      project.dirty &&
      !window.confirm(
        'Replace the current unsaved project? Cancel to save it first.',
      )
    )
      return
    if (!window.stitchscale) {
      picker.current?.click()
      return
    }
    try {
      const selected = await window.stitchscale.openProject()
      if (selected) await loadProject(selected.bytes, selected)
    } catch (error) {
      setError(
        error instanceof Error ? error.message : 'Could not open the project.',
      )
    }
  }
  return {
    file,
    startNewProject: () => setFile(null),
    ready,
    recoveryStatus,
    picker,
    saveProject,
    loadProject,
    openProject,
  }
}
