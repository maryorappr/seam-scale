import { useEffect, useMemo, useState } from 'react'
import { withResizedPieces } from '../lib/piece-composition'
import type { Box } from '../lib/packing'
import type { Pattern } from '../lib/pattern'
import type { Layout } from '../lib/layout'
import type { WorkspaceDocument } from '../lib/document'
import { documentPrintPlan } from '../lib/project-file'

// Preview, export and the canvas share the same exclusions. Debounce the
// background check, but let an explicit Preview or Save start it immediately.
function makeBlankCheck(
  patterns: Pattern[],
  layouts: Layout[],
  enabled: boolean,
) {
  let pending: Promise<string[]> | undefined
  return () => {
    if (!enabled || !layouts.length) return Promise.resolve([])
    pending ??= import('../lib/pdf-preview')
      .then((m) => m.findBlankTiles(patterns, layouts))
      .catch((e) => {
        pending = undefined
        throw e
      })
    return pending
  }
}
export function useSheets(document: WorkspaceDocument) {
  const { skipBlank, excludedTiles, includedTiles } = document
  const { patterns: sources, pieces, printLayout } = document
  const packed = printLayout !== 'standard'
  const input = useMemo(
    () =>
      packed
        ? sources.map((source, i) => {
            const local = pieces.filter((p) => p.patternIndex === i)
            return { pattern: withResizedPieces(source, local), local }
          })
        : null,
    [packed, sources, pieces],
  )
  const [analysis, setAnalysis] = useState<{
    input: typeof input
    regions?: Box[][]
    error?: string
  }>()
  useEffect(() => {
    if (!input) return
    let active = true
    async function scan() {
      const { findArtwork } = await import('../lib/pdf-preview')
      const regions: Box[][] = []
      for (const { pattern, local } of input!) {
        if (!active) return
        regions.push(await findArtwork(pattern, local))
      }
      if (active) setAnalysis({ input, regions })
    }
    void scan().catch((e) => {
      if (active)
        setAnalysis({
          input,
          error:
            e instanceof Error
              ? e.message
              : 'Cannot arrange artwork. Choose Standard layout.',
        })
    })
    return () => {
      active = false
    }
  }, [input])
  const result = analysis?.input === input ? analysis : undefined
  const { patterns, layouts, layoutError } = useMemo(() => {
    try {
      if (input && !result?.regions)
        return { patterns: [], layouts: [], layoutError: result?.error ?? '' }
      return {
        ...documentPrintPlan(document, result?.regions),
        layoutError: '',
      }
    } catch (e) {
      return {
        layouts: [],
        patterns: [],
        layoutError:
          e instanceof Error ? e.message : 'Check your layout settings.',
      }
    }
  }, [document, input, result])
  const check = useMemo(
    () => makeBlankCheck(patterns, layouts, skipBlank),
    [patterns, layouts, skipBlank],
  )
  const [checked, setChecked] = useState<{
    check: typeof check
    blank: string[]
    error?: string
  }>()
  useEffect(() => {
    if (!skipBlank || !layouts.length) return
    let active = true
    const timer = setTimeout(
      () =>
        void check()
          .then((blank) => {
            if (active) setChecked({ check, blank })
          })
          .catch(() => {
            if (active)
              setChecked({
                check,
                blank: [],
                error:
                  'Blank sheet check failed. Retry preview or turn off blank skipping.',
              })
          }),
      300,
    )
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [check, layouts, skipBlank])
  const ready = !skipBlank || checked?.check === check
  const blank = skipBlank && checked?.check === check ? checked.blank : []
  const omitted = (keys: string[]) => [
    ...new Set([
      ...keys.filter((k) => !includedTiles.includes(k)),
      ...excludedTiles,
    ]),
  ]
  const excluded = new Set(omitted(blank))
  const visible = layouts.map((l, i) => ({
    ...l,
    tiles: l.tiles.filter((t) => !excluded.has(i + ':' + t.label)),
  }))
  async function plan() {
    const blankKeys = await check()
    return { blankKeys, excluded: omitted(blankKeys) }
  }
  return {
    patterns,
    layouts,
    layoutError,
    visible,
    ready,
    plan,
    error: skipBlank && checked?.check === check ? checked.error : undefined,
  }
}
