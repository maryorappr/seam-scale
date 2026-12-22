import { useCallback, useMemo, useRef, useState } from 'react'
import type { SetStateAction } from 'react'
import { emptyDocument, shouldKeepTrimmedSheets } from '../lib/document'
import type { WorkspaceDocument } from '../lib/document'
import { change, undo, redo } from '../lib/history'
import type { History } from '../lib/history'

export function useProjectDocument() {
  const [history, setHistory] = useState<History<WorkspaceDocument>>(() => ({
    past: [],
    present: emptyDocument(),
    future: [],
  }))
  const [saved, setSaved] = useState<WorkspaceDocument | null>(null)
  const group = useRef({ key: '', time: 0 })
  const endGroup = useCallback(() => {
    group.current = { key: '', time: 0 }
  }, [])
  const update = useCallback(
    (
      patch:
        | Partial<WorkspaceDocument>
        | ((current: WorkspaceDocument) => Partial<WorkspaceDocument>),
      key = '',
    ) => {
      const now = Date.now()
      const merge =
        !!key && group.current.key === key && now - group.current.time < 800
      group.current = { key, time: now }
      setHistory((current) => {
        const fields =
          typeof patch === 'function' ? patch(current.present) : patch
        if (
          Object.entries(fields).every(
            ([k, value]) =>
              current.present[k as keyof WorkspaceDocument] === value,
          )
        )
          return current
        const next = { ...current.present, ...fields }
        // Restored projects keep their saved sheet plan until sizing changes.
        if (
          next.scale !== current.present.scale ||
          next.heightScale !== current.present.heightScale ||
          next.linked !== current.present.linked
        ) {
          next.keepSheets = shouldKeepTrimmedSheets(next, next.assembly)
        }
        // A sheet ID can cover different artwork after scaling or moving a page.
        // Never transfer an old removal to a new layout.
        if (
          (next.excludedTiles.length || next.includedTiles.length) &&
          (
            [
              'patterns',
              'scale',
              'heightScale',
              'linked',
              'paper',
              'landscape',
              'printLayout',
              ...(next.printLayout !== 'standard' ? (['pieces'] as const) : []),
              ...(next.printLayout === 'pages'
                ? (['calibrationSize', 'includeCalibration'] as const)
                : []),
              'margin',
              'overlap',
              'keepSheets',
              'retileAt100',
            ] as const
          ).some((k) => current.present[k] !== next[k])
        ) {
          next.excludedTiles = []
          next.includedTiles = []
        }
        return change(current, next, merge)
      })
    },
    [],
  )
  const reset = useCallback(
    (document: WorkspaceDocument) => {
      endGroup()
      setHistory({ past: [], present: document, future: [] })
      setSaved(document)
    },
    [endGroup],
  )
  const setters = useMemo(() => {
    const fields = Object.keys(emptyDocument()) as (keyof WorkspaceDocument)[]
    return Object.fromEntries(
      fields.map((key) => [
        `set${key[0].toUpperCase()}${key.slice(1)}`,
        (value: SetStateAction<WorkspaceDocument[typeof key]>) =>
          update(
            (current) => ({
              [key]: typeof value === 'function' ? value(current[key]) : value,
            }),
            key,
          ),
      ]),
    ) as {
      [K in keyof WorkspaceDocument as `set${Capitalize<K>}`]: (
        value: SetStateAction<WorkspaceDocument[K]>,
      ) => void
    }
  }, [update])
  return {
    ...history.present,
    ...setters,
    document: history.present,
    update,
    reset,
    endGroup,
    retainedSources: new Set(
      [...history.past, history.present, ...history.future]
        .map((document) => document.source)
        .filter((source) => source !== null),
    ),
    undo: () => {
      endGroup()
      setHistory(undo)
    },
    redo: () => {
      endGroup()
      setHistory(redo)
    },
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    dirty: saved !== history.present && history.present.patterns.length > 0,
    markSaved: setSaved,
  }
}
