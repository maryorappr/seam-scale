import { useState } from 'react'
import type { useProjectDocument } from './useProjectDocument'
import {
  ALIGNMENT_LIMIT,
  suggestedAssembly,
  suggestGrid,
  type Alignment,
  type AlignmentChoices,
} from '../lib/alignment'
import { gridGeometry, type Assembly } from '../lib/grid'
import type { PdfSource } from '../lib/import'
import type { Pattern } from '../lib/pattern'
import { documentLayouts } from '../lib/project-file'
import { shouldKeepTrimmedSheets, type DocumentSettings } from '../lib/document'

type Context = {
  source: PdfSource
  pages: number[]
  assembly: Assembly
  patterns: Pattern[]
  visibility: Record<string, boolean>
  settings: DocumentSettings
}
type Options = {
  project: ReturnType<typeof useProjectDocument>
  setBusy: (v: boolean) => void
  setMessage: (v: string) => void
  setError: (v: string) => void
}
export function useAlignment({
  project,
  setBusy,
  setMessage,
  setError,
}: Options) {
  const [review, setReview] = useState<{
    patterns: Pattern[]
    result: Alignment
  } | null>(null)
  function context(): Context {
    return {
      source: project.source!,
      pages: project.selectedPages,
      assembly: project.assembly,
      patterns: project.patterns,
      visibility: project.layerVisibility,
      settings: project.document,
    }
  }
  async function perform(
    c: Context,
    result: Alignment,
    choices: AlignmentChoices,
    automatic: boolean,
  ) {
    const options = suggestedAssembly(result, c.assembly, choices)
    const p = c.patterns[0]
    if (!p.parts) throw Error('Choose a joined grid to align pages.')
    let patterns: Pattern[]
    if (options.trim !== c.assembly.trim) {
      const { importSelectedPages } = await import('../lib/import')
      patterns = await importSelectedPages(
        c.source,
        c.pages,
        options,
        c.visibility,
      )
    } else {
      const { parts, width, height } = gridGeometry(p.parts, options)
      patterns = [{ ...p, parts, width, height, assembly: options }]
    }
    if (
      !automatic &&
      project.pieces.some(
        ({ region: r }) =>
          r.x + r.width > patterns[0].width + 0.001 ||
          r.y + r.height > patterns[0].height + 0.001,
      )
    )
      throw Error(
        'A named piece would be outside the new grid. Adjust it under Edit first.',
      )
    const patch = {
      patterns,
      assembly: options,
      keepSheets: shouldKeepTrimmedSheets(c.settings, options),
      excludedTiles: [],
      includedTiles: [],
    }
    documentLayouts({
      ...project.document,
      ...c.settings,
      ...patch,
    })
    project.update(patch)
    setReview(null)
    setMessage(
      'Alignment applied. Check the joins before printing. Undo restores the previous grid.',
    )
  }
  async function check(c: Context = context(), auto?: AlignmentChoices) {
    if (!c.source) {
      setError('Reopen the original PDF to check its margins.')
      return
    }
    if (c.pages.length > ALIGNMENT_LIMIT) {
      setMessage(
        'Automatic checks support up to 24 pages. Use the manual grid controls for this selection.',
      )
      return
    }
    setBusy(true)
    setReview(null)
    setError('')
    setMessage('Comparing artwork and registration marks along the page edges…')
    try {
      const result = suggestGrid(
        await c.source.analyzeJoins(c.pages, c.visibility),
        c.assembly,
      )
      setReview({ patterns: c.patterns, result })
      const change =
        auto &&
        ((auto.arrange && result.positions) ||
          (auto.trim && result.trim) ||
          (auto.overlap && result.overlap))
      if (change) await perform(c, result, auto, true)
      else
        setMessage(
          result.positions || result.framed
            ? 'Check the proposed joins in Pattern before applying.'
            : 'No complete, unambiguous match. Review the page positions manually.',
        )
    } catch (e) {
      setMessage('Kept the current page layout.')
      setError(
        e instanceof Error ? e.message : 'Could not analyze these pages.',
      )
    } finally {
      setBusy(false)
    }
  }
  async function apply(choices: AlignmentChoices) {
    if (!review || review.patterns !== project.patterns) return
    setBusy(true)
    setError('')
    try {
      await perform(context(), review.result, choices, false)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not apply alignment.')
    } finally {
      setBusy(false)
    }
  }
  return {
    result: review?.patterns === project.patterns ? review.result : null,
    check,
    apply,
    dismiss: () => setReview(null),
  }
}
