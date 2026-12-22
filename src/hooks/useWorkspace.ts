import { emptyDocument, shouldKeepTrimmedSheets } from '../lib/document'
import { usePreferences } from './usePreferences'
import type { Preferences } from '../lib/preferences'
import { useProjectFiles } from './useProjectFiles'
import { documentLayouts } from '../lib/project-file'
import { useProjectDocument } from './useProjectDocument'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useAlignment } from './useAlignment'
import { useSheets } from './useSheets'
import type { Layout } from '../lib/layout'
import type { Pattern } from '../lib/pattern'
import {
  exportPatterns,
  exportDocument,
  exportSingleSheet,
} from '../lib/export'
import type { ExportDocument } from '../lib/export'
import { DEFAULT_ASSEMBLY } from '../lib/pages'
import type { Assembly } from '../lib/pages'
import type { PdfSource } from '../lib/import'
import { gridGeometry, moveGridCell } from '../lib/grid'

import { scaleToDistance, type CanvasPoint } from '../lib/measurement'
import { extractPiece, outlineBounds, validOutline } from '../lib/piece-artwork'
import {
  pieceChangesArtwork,
  piecePlacement,
  rotatePiecePlacement,
} from '../lib/piece-composition'
import type { PatternPiece } from '../lib/document'
import { fromMm } from '../lib/units'
import { importScan, scanProposal, transformScan } from '../lib/scan'
import { type patternSvg, mmLabel } from '../lib/pattern-svg'
import {
  analyzePieces,
  joinPattern,
  type PieceArt,
} from '../lib/piece-analysis'
import { samePieceOutline } from '../lib/contours'
import { followsPageFrame } from '../lib/page-furniture'

function downloadFile(contents: Blob, filename: string) {
  const url = URL.createObjectURL(contents)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

export function useWorkspace() {
  const project = useProjectDocument()
  const preferences = usePreferences()
  const [joiningPages, setJoiningPages] = useState(false)
  const [reviewingSvg, setReviewingSvg] = useState(false)
  const [preferencesOpen, setPreferencesOpen] = useState(false)
  const [analysis, setAnalysis] = useState<
    { pattern: Pattern; art: PieceArt }[]
  >([])
  const [activeTab, setActiveTab] = useState<
    'Pattern' | 'Size' | 'Pieces' | 'Print'
  >('Pattern')
  const {
    patterns,
    source,
    selectedPages,
    assembly,
    scale,
    setScale,
    heightScale,
    setHeightScale,
    linked,
    setLinked,
    unit,
    setUnit,
    guideStyle,
    includeCalibration,
    skipBlank,
  } = project
  const [requestedPattern, setActivePattern] = useState(0)
  const activePattern = Math.min(
    requestedPattern,
    Math.max(0, patterns.length - 1),
  )
  const pattern = patterns[activePattern] ?? null
  const [selection, setSelection] = useState<{
    source: PdfSource
    pages: number[]
    assembly: Assembly
  } | null>(null)
  const sources = useRef(new Set<PdfSource>())
  const [highlightOverride, setHighlightPages] = useState<boolean>()
  const highlightPages = highlightOverride ?? preferences.value.highlightPages
  const [editingPages, setEditingPages] = useState(true)
  const [snapOverride, setSnapPages] = useState<boolean>()
  const snapPages = snapOverride ?? preferences.value.snapPages
  const [selectedPieceId, setSelectedPieceId] = useState<string | null>(null)
  const [pieceScaleDraft, setPieceScaleDraft] = useState<{
    piece: PatternPiece
    scalePercent: number
  } | null>(null)
  const [pdfPreview, setPdfPreview] = useState<{
    document: ExportDocument
    patterns: Pattern[]
    layouts: Layout[]
    excluded: string[]
    blankKeys: string[]
  } | null>(null)
  const [zoom, setZoom] = useState(100)
  const [busy, setBusy] = useState(true)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const artwork = useMemo(() => analysis.map((entry) => entry.art), [analysis])
  const pieceArt = analysis.find((item) => item.pattern === pattern)?.art
  // Undo and library restores can bring back a different page geometry.
  // Rebuild overlays without creating another undo entry.
  useEffect(() => {
    if (busy || activeTab !== 'Pieces' || !pattern || pieceArt) return
    let cancelled = false
    analyzePieces(
      pattern,
      pattern.autoJoin ?? true,
      source,
      project.layerVisibility,
    )
      .then((art) => {
        if (!cancelled)
          setAnalysis((previous) => [
            ...previous.filter(
              (item) =>
                patterns.includes(item.pattern) && item.pattern !== pattern,
            ),
            { pattern, art },
          ])
      })
      .catch(() => {
        if (!cancelled)
          setError('Could not read the artwork. Trace the piece manually.')
      })
    return () => {
      cancelled = true
    }
  }, [
    busy,
    activeTab,
    pattern,
    patterns,
    pieceArt,
    source,
    project.layerVisibility,
  ])

  const projectFiles = useProjectFiles({
    project,
    busy,
    initialDefaults: preferences.ready ? preferences.value.defaults : null,
    blocked:
      joiningPages ||
      reviewingSvg ||
      !!selection ||
      !!pdfPreview ||
      preferencesOpen,
    setBusy,
    setError,
    setMessage,
    onPattern: load,
    onOpen: () => {
      setHighlightPages(undefined)
      setSnapPages(undefined)
      setZoom(100)
      setActiveTab('Pattern')
      setActivePattern(0)
      setAnalysis([])
      setSelectedPieceId(null)
      setPieceScaleDraft(null)
    },
    registerSource: (doc) => sources.current.add(doc),
  })
  useEffect(() => {
    if (busy) return
    for (const doc of sources.current)
      if (doc !== selection?.source && !project.retainedSources.has(doc))
        closeSource(doc)
  }, [project.retainedSources, selection, busy])
  useEffect(() => {
    const opened = sources.current
    return () => {
      for (const doc of opened) void doc.close()
      opened.clear()
    }
  }, [])

  const alignment = useAlignment({ project, setBusy, setMessage, setError })
  const sheets = useSheets(project.document)
  const { layouts, layoutError } = sheets
  const layout = sheets.visible[activePattern] ?? null
  const tileCount = sheets.visible.reduce(
    (sum, item) => sum + item.tiles.length,
    0,
  )
  const mapCount = sheets.visible.filter(
    (item) => !item.originalPages && item.tiles.length,
  ).length
  async function savePreferences(next: Preferences, apply: boolean) {
    const settings = { ...next.defaults, scale, heightScale, linked }
    if (apply) documentLayouts({ ...project.document, ...settings })
    await preferences.save(next)
    if (next.highlightPages !== preferences.value.highlightPages)
      setHighlightPages(undefined)
    if (next.snapPages !== preferences.value.snapPages) setSnapPages(undefined)
    if (apply) project.update(settings)
    setPreferencesOpen(false)
    setMessage(
      apply
        ? 'Preferences saved. Updated units and print settings for this project.'
        : 'Preferences saved. New PDFs will use your defaults.',
    )
  }

  function closeSource(doc: PdfSource) {
    sources.current.delete(doc)
    void doc.close()
  }

  function commitSelection(
    doc: PdfSource,
    pages: number[],
    options: Assembly,
    next: Pattern[],
    visibility: Record<string, boolean> = {},
  ) {
    const patch = {
      source: doc,
      selectedPages: pages,
      assembly: {
        ...options,
        rows: options.rows ?? Math.ceil(pages.length / options.columns),
      },
      patterns: next,
      pieces: [],
      excludedTiles: [],
      includedTiles: [],
      layerVisibility: visibility,
      ...(source !== doc
        ? { ...preferences.value.defaults, retileAt100: false }
        : {}),
      keepSheets: shouldKeepTrimmedSheets(
        source !== doc ? preferences.value.defaults : project.document,
        options,
      ),
    }
    if (source !== doc) {
      project.reset({ ...emptyDocument(), ...patch })
      project.markSaved(null)
      projectFiles.startNewProject()
    } else project.update(patch)
    setAnalysis([])
    setActiveTab('Pattern')
    setActivePattern(0)
    setSelection(null)
    setMessage(
      `${pages.length} template page${pages.length === 1 ? '' : 's'} ready. Unselected PDF pages will not be printed.${next.some((p) => p.rasterized) ? ' This PDF was imported as high-resolution images; physical dimensions are preserved.' : ''}`,
    )
  }

  async function load(file: File) {
    setBusy(true)
    setError('')
    setMessage('Opening pattern…')
    let opened: PdfSource | undefined
    try {
      const { openPdfSource, importSelectedPages, hydratePatternPreviews } =
        await import('../lib/import')
      if (/\.(png|jpe?g)$/i.test(file.name)) {
        const [scan] = await hydratePatternPreviews([await importScan(file)])
        const patch = {
          ...preferences.value.defaults,
          patterns: [scan],
          source: null,
          selectedPages: [],
          assembly: { ...DEFAULT_ASSEMBLY, columns: 1, rows: 1 },
          pieces: [],
          excludedTiles: [],
          includedTiles: [],
          layerVisibility: {},
          keepSheets: false,
          retileAt100: true,
        }
        project.reset({ ...emptyDocument(), ...patch })
        project.markSaved(null)
        projectFiles.startNewProject()
        setAnalysis([])
        setActivePattern(0)
        setActiveTab('Pattern')
        setHighlightPages(undefined)
        setSnapPages(undefined)
        setMessage(
          'Scan opened. Calibrate it to a known distance before printing.',
        )
        return
      }
      opened = await openPdfSource(file)
      sources.current.add(opened)
      if (opened.pageCount === 1 && !opened.hasLayers) {
        const options = { ...DEFAULT_ASSEMBLY, columns: 1, rows: 1 }
        const next = await importSelectedPages(opened, [1], options)
        commitSelection(opened, [1], options, next)
      } else {
        setSelection({ source: opened, pages: [], assembly: DEFAULT_ASSEMBLY })
        setMessage('Choose the template pages you want to use.')
      }
    } catch (e) {
      if (opened) closeSource(opened)
      setError(e instanceof Error ? e.message : 'Could not open this pattern.')
      setMessage('')
    } finally {
      setBusy(false)
    }
  }

  async function applySelection(
    pages: number[],
    options: Assembly,
    visibility: Record<string, boolean>,
  ) {
    if (!selection) return
    setBusy(true)
    setError('')
    try {
      const { importSelectedPages } = await import('../lib/import')
      const next = await importSelectedPages(
        selection.source,
        pages,
        options,
        visibility,
      )
      commitSelection(selection.source, pages, options, next, visibility)
      const auto = preferences.value.alignment
      if (
        selection.source !== source &&
        options.mode === 'grid' &&
        pages.length > 1 &&
        Object.values(auto).some(Boolean)
      ) {
        await alignment.check(
          {
            source: selection.source,
            pages,
            assembly: options,
            patterns: next,
            visibility,
            settings: preferences.value.defaults,
          },
          auto,
        )
      }
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'Could not prepare the selected pages.',
      )
    } finally {
      setBusy(false)
    }
  }

  function cancelSelection() {
    if (selection && selection.source !== source) closeSource(selection.source)
    setSelection(null)
    setError('')
    setMessage('Page selection canceled.')
  }

  async function reflow(options: Assembly) {
    if (!pattern?.parts || busy) return false
    if (
      pattern.autoJoin !== undefined ||
      pattern.beforeJoin ||
      options.seams?.length ||
      pattern.assembly?.seams?.length
    )
      return (await detectPieces(false, false, options)) ?? false
    setBusy(true)
    setError('')
    try {
      const geometry = gridGeometry(pattern.parts, options)
      const next = {
        width: geometry.width,
        height: geometry.height,
        parts: geometry.parts,
        assembly: options,
      }
      if (!layout)
        throw new Error(
          'Correct the paper and sizing settings before changing the grid.',
        )

      if (
        project.pieces.some(
          (piece) =>
            !piece.detected &&
            piece.patternIndex === activePattern &&
            (piece.region.x + piece.region.width > next.width ||
              piece.region.y + piece.region.height > next.height),
        )
      )
        throw new Error(
          'That arrangement would put a piece outside the canvas. Open Pieces to adjust or forget its outline.',
        )
      const patch = {
        patterns: patterns.map((item, i) =>
          i === activePattern ? { ...item, ...next } : item,
        ),
        assembly: options,
        pieces: project.pieces.filter(
          (p) => p.patternIndex !== activePattern || !p.detected,
        ),
      }
      documentLayouts({ ...project.document, ...patch })
      project.update(patch)
      setMessage(
        'Pattern arrangement updated. The printable PDF uses these page positions.',
      )
      return true
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update the grid.')
      return false
    } finally {
      setBusy(false)
    }
  }

  function movePage(page: number, dx: number, dy: number, snap = snapPages) {
    if (!pattern?.parts || busy) return
    try {
      void reflow(moveGridCell(pattern.parts, assembly, page, dx, dy, snap))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not move that page.')
    }
  }

  const displayNumber = (mm: number) =>
    Number(fromMm(mm, unit).toFixed(unit === 'in' || unit === 'ft' ? 4 : 2))

  function sourcePageAt({ x, y }: CanvasPoint) {
    return pattern?.parts?.findLast(
      (part) =>
        x >= part.x &&
        y >= part.y &&
        x < part.x + part.width &&
        y < part.y + part.height,
    )
  }

  async function matchPagePoints(a: CanvasPoint, b: CanvasPoint) {
    if (!pattern?.parts || busy) return false
    const fixed = sourcePageAt(a)
    const moving = sourcePageAt(b)
    if (!fixed || !moving || fixed.page === moving.page) {
      setError('Pick the same registration mark on two different source pages.')
      return false
    }
    try {
      const moved = await reflow(
        moveGridCell(
          pattern.parts,
          assembly,
          moving.page,
          a.x - b.x,
          a.y - b.y,
          false,
        ),
      )
      if (moved)
        setMessage(
          `Moved PDF page ${moving.page} to align its mark with PDF page ${fixed.page}. Check the join on the canvas.`,
        )
      return moved
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not align those pages.')
      return false
    }
  }

  function applyMeasuredDistance(
    a: CanvasPoint,
    b: CanvasPoint,
    targetMm: number,
  ) {
    if (!layout || busy) return false
    setError('')
    try {
      const patch = scaleToDistance(a, b, layout.settings, targetMm)
      const next = { ...project.document, ...patch }
      documentLayouts({
        ...next,
        keepSheets: shouldKeepTrimmedSheets(next, assembly),
      })
      project.update(patch)
      setMessage('Pattern resized using the measured distance.')
      return true
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Could not resize from these points.',
      )
      return false
    }
  }

  async function applyScanTransform(points: CanvasPoint[], target?: number) {
    if (!pattern?.scan || busy) return false
    setBusy(true)
    setError('')
    try {
      const transform = scanProposal(pattern.scan, points, target)
      const next = await transformScan(pattern, transform)
      const changed =
        transform.factor !== pattern.scan.factor ||
        transform.angle !== pattern.scan.angle
      if (
        changed &&
        project.pieces.some((piece) => !piece.detected) &&
        !window.confirm(
          'Changing the scan geometry will reset edited pieces. You can undo this change. Continue?',
        )
      )
        return false
      const { hydratePatternPreviews } = await import('../lib/import')
      const patch = {
        patterns: await hydratePatternPreviews([
          changed ? { ...next, autoJoin: undefined } : next,
        ]),
        pieces: changed ? [] : project.pieces,
        excludedTiles: [],
        includedTiles: [],
      }
      documentLayouts({ ...project.document, ...patch })
      project.update(patch)
      setMessage(
        target === undefined
          ? 'Scan straightened. Its physical scale is unchanged.'
          : 'Scan calibrated. Save the project to keep its physical dimensions.',
      )
      return true
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update this scan.')
      return false
    } finally {
      setBusy(false)
    }
  }

  function addTracedPiece(points: CanvasPoint[]) {
    if (!pattern || busy) return false
    const region = outlineBounds(points)
    if (!validOutline(points, region)) {
      setError(
        'Draw a closed outline with at least three points and no crossing edges.',
      )
      return false
    }
    const match = project.pieces.find(
      (p) =>
        p.patternIndex === activePattern &&
        p.outline &&
        samePieceOutline(p.outline, points),
    )
    if (match) {
      if (match.removed && !updatePiece(match, { ...match, removed: false }))
        return false
      setPieceScaleDraft(null)
      setSelectedPieceId(match.id)
      setError('')
      setMessage(
        'Selected ' + match.name + '. Use Edit outline to correct its points.',
      )
      return true
    }
    if (project.pieces.length >= 1000) {
      setError('A project can hold up to 1,000 pieces.')
      return false
    }
    const id = crypto.randomUUID()
    project.update({
      pieces: [
        ...project.pieces,
        {
          id,
          name: 'Piece ' + (project.pieces.length + 1),
          patternIndex: activePattern,
          notes: '',
          region,
          outline: points,
          resizeInPattern: true,
        },
      ],
    })
    setError('')
    setSelectedPieceId(id)
    setActiveTab('Pieces')
    return true
  }

  async function savePiecePdf(piece: PatternPiece) {
    if (!pattern || !layout || busy) return
    setBusy(true)
    setError('')
    try {
      const extracted = await extractPiece(pattern, piece)
      const scale = String(piece.scalePercent ?? 100)
      const plans = documentLayouts({
        ...project.document,
        patterns: [extracted],
        pieces: [],
        scale,
        heightScale: scale,
        linked: true,
        keepSheets: false,
        printLayout: 'standard',
      })
      await saveGenerated(await exportPatterns([extracted], plans))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the piece PDF.')
    } finally {
      setBusy(false)
    }
  }

  async function openPieces() {
    setActiveTab('Pieces')
    if (
      !busy &&
      pattern &&
      (analysis.length !== patterns.length ||
        patterns.some((p, i) => analysis[i]?.pattern !== p))
    )
      await detectPieces()
  }

  async function detectPieces(
    join?: boolean,
    forExport = false,
    placement?: Assembly | 'restore',
  ) {
    if (busy || !pattern) return
    setBusy(true)
    setError('')
    setMessage('Finding closed outlines and checking page joins…')
    try {
      const next: Pattern[] = []
      const pieces: PatternPiece[] = []
      const results: { pattern: Pattern; art: PieceArt }[] = []
      for (const [index, input] of patterns.entries()) {
        const existing = project.pieces.filter((p) => p.patternIndex === index)
        const auto = join ?? input.autoJoin ?? true
        const discover =
          join !== undefined ||
          ((forExport || !existing.length) && input.autoJoin === undefined) ||
          existing.some(
            (p) =>
              p.detected &&
              p.outline &&
              followsPageFrame(p.outline, input.width, input.height),
          )
        let retained = discover ? existing.filter((p) => !p.detected) : existing
        let candidate = input
        if (
          discover &&
          input.parts &&
          !(forExport && retained.length) &&
          (placement ||
            input.beforeJoin ||
            !retained.length ||
            join !== input.autoJoin)
        ) {
          const base = input.beforeJoin ?? input.assembly ?? assembly
          const manual =
            placement && placement !== 'restore' ? placement : undefined
          const options =
            manual ??
            (!auto && input.autoJoin === false && !placement
              ? (input.assembly ?? base)
              : base)
          const grid = gridGeometry(input.parts, options)
          const original = {
            ...input,
            assembly: options,
            parts: grid.parts,
            width: grid.width,
            height: grid.height,
          }
          candidate = auto
            ? await joinPattern(
                original,
                options,
                source,
                project.layerVisibility,
              )
            : original
          const moving = candidate.parts?.some((part, i) => {
            const old = input.parts![i]
            return (
              Math.abs(part.x - old.x) > 0.001 ||
              Math.abs(part.y - old.y) > 0.001
            )
          })
          if (moving && retained.length) {
            if (
              !window.confirm(
                'Changing the page positions will reset edited pieces on this grid. You can undo this change. Continue?',
              )
            ) {
              setMessage('Kept current pieces and page positions.')
              return
            }
            retained = []
          }
          candidate = {
            ...candidate,
            beforeJoin: candidate.assembly === base ? undefined : base,
          }
        }
        const art =
          (!discover &&
            analysis.find((entry) => entry.pattern === input)?.art) ||
          (await analyzePieces(
            candidate,
            auto,
            source,
            project.layerVisibility,
          ))
        if (discover) {
          candidate = { ...candidate, autoJoin: auto }
          const additions = art.outlines.filter(
            (ring) =>
              !retained.some(
                (p) => p.outline && samePieceOutline(ring, p.outline),
              ),
          )
          const taken = new Set(retained.map((p) => p.name))
          let number = 1
          for (const outline of additions) {
            let name = art.names?.get(outline)
            if (!name || taken.has(name)) {
              while (taken.has('Piece ' + number)) number++
              name = 'Piece ' + number++
            }
            taken.add(name)
            pieces.push({
              id: crypto.randomUUID(),
              patternIndex: index,
              name,
              region: outlineBounds(outline),
              outline,
              notes: '',
              detected: true,
              resizeInPattern: true,
            })
          }
        }
        pieces.push(...retained)
        next.push(candidate)
        results.push({ pattern: candidate, art })
      }
      if (pieces.length > 1000)
        throw Error('More than 1,000 pieces found. Select fewer pages.')
      if (next.some((item, i) => item !== patterns[i])) {
        const patch = {
          patterns: next,
          pieces,
          assembly: next[0].assembly ?? assembly,
        }
        documentLayouts({ ...project.document, ...patch })
        project.update(patch)
        setSelectedPieceId(null)
        setPieceScaleDraft(null)
      }
      setAnalysis(results)
      if (forExport) setReviewingSvg(true)
      if (placement) setJoiningPages(false)
      const count = pieces.filter((p) => !p.removed && p.outline).length
      setMessage(
        count
          ? count +
              (count === 1 ? ' outline.' : ' outlines.') +
              ' Select a piece on the canvas or in the list to adjust it.'
          : 'No closed pieces found. Check page alignment or trace an outline.',
      )
      return true
    } catch (e) {
      setMessage('Manual tracing is available.')
      setError(e instanceof Error ? e.message : 'Could not identify pieces.')
    } finally {
      setBusy(false)
    }
  }

  const svgDocument =
    pieceScaleDraft &&
    pieceScaleDraft.piece.id === selectedPieceId &&
    pieceScaleDraft.piece.patternIndex === activePattern
      ? {
          ...project.document,
          pieces: project.pieces.map((p) =>
            p === pieceScaleDraft.piece
              ? { ...p, scalePercent: pieceScaleDraft.scalePercent }
              : p,
          ),
        }
      : project.document
  function reviewSvg() {
    if (busy || !pattern) return
    setActiveTab('Pieces')
    void detectPieces(undefined, true)
  }
  async function savePatternSvg(
    { svg, filename, width, height, count }: ReturnType<typeof patternSvg>,
    reference = false,
  ) {
    if (busy) return
    setBusy(true)
    setError('')
    setMessage('Saving SVG...')
    try {
      if (window.seamAndScale) {
        const saved = await window.seamAndScale.savePieceSvg(svg, filename)
        if (!saved) {
          setMessage('SVG save canceled.')
          return
        }
      } else downloadFile(new Blob([svg], { type: 'image/svg+xml' }), filename)
      if (reference) {
        setMessage(
          'Saved reference SVG. Import it separately to check the size.',
        )
        return
      }
      setReviewingSvg(false)
      setMessage(
        'Saved ' +
          count +
          (count === 1 ? ' piece for Cricut at ' : ' pieces for Cricut at ') +
          mmLabel(width) +
          ' × ' +
          mmLabel(height) +
          ' mm.',
      )
    } catch (e) {
      setMessage('')
      setError(
        e instanceof Error ? e.message : 'Could not save the Cricut SVG.',
      )
    } finally {
      setBusy(false)
    }
  }

  function updatePiece(original: PatternPiece, replacement?: PatternPiece) {
    if (replacement) replacement = { ...replacement, detected: false }
    const pieces = replacement
      ? project.pieces.map((piece) =>
          piece.id === original.id ? replacement : piece,
        )
      : project.pieces.filter((piece) => piece.id !== original.id)
    const moved =
      !!replacement &&
      (original.position?.x !== replacement.position?.x ||
        original.position?.y !== replacement.position?.y)
    const rotated = (original.rotation ?? 0) !== (replacement?.rotation ?? 0)
    const artworkChanged =
      (pieceChangesArtwork(original) || pieceChangesArtwork(replacement)) &&
      (original.removed !== replacement?.removed ||
        original.outline !== replacement?.outline ||
        original.resizeInPattern !== replacement?.resizeInPattern ||
        original.scalePercent !== replacement?.scalePercent ||
        original.region !== replacement?.region ||
        moved ||
        rotated)
    const keepOtherSheets = (key: string) =>
      !key.startsWith(`${original.patternIndex}:`)
    const patch = {
      pieces,
      ...(artworkChanged
        ? {
            excludedTiles: project.excludedTiles.filter(keepOtherSheets),
            includedTiles: project.includedTiles.filter(keepOtherSheets),
          }
        : {}),
    }
    try {
      documentLayouts({ ...project.document, ...patch })
      project.update(patch)
      setPieceScaleDraft(null)
      if (!replacement || replacement.removed) setSelectedPieceId(null)
      setError('')
      setMessage(
        replacement && !replacement.removed
          ? rotated
            ? `Rotated ${replacement.name} to ${replacement.rotation ?? 0}°. The full PDF uses this angle.`
            : moved
              ? `Moved ${replacement.name}. The full PDF uses this position.`
              : `${replacement.name} is included in the pattern at ${replacement.scalePercent ?? 100}%.`
          : 'Piece removed.',
      )
      return true
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update this piece.')
      return false
    }
  }

  function movePiece(piece: PatternPiece, position: CanvasPoint) {
    const current = piece.position ?? piece.region
    if (busy || (position.x === current.x && position.y === current.y)) return
    updatePiece(piece, {
      ...piece,
      position:
        position.x === piece.region.x && position.y === piece.region.y
          ? undefined
          : position,
    })
  }

  function rotatePiece(piece: PatternPiece, angle: number) {
    if (busy || !Number.isFinite(angle)) return
    const current = piecePlacement(piece)
    const rotated = rotatePiecePlacement(current, angle)
    if (rotated === current) return
    updatePiece(piece, {
      ...piece,
      rotation: rotated.rotation,
      position: rotated.position,
    })
  }

  async function download() {
    if (!pattern || !layout || selection || pdfPreview) return
    setBusy(true)
    setError('')
    setMessage('Preparing printable PDF…')
    try {
      const { excluded } = await sheets.plan()
      await saveGenerated(
        await exportPatterns(sheets.patterns, layouts, excluded),
      )
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Export failed.')
      setMessage('')
    } finally {
      setBusy(false)
    }
  }

  async function saveGenerated(
    bytes: Uint8Array,
    sheetKey?: string,
  ): Promise<boolean> {
    if (window.seamAndScale) {
      const saved = await window.seamAndScale.savePdf(bytes, sheetKey)
      setMessage(
        saved
          ? `Saved ${saved.name}. Print at 100% / Actual Size.`
          : 'Save canceled. Your pattern is still open.',
      )
      return !!saved
    }
    downloadFile(
      new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }),
      sheetKey
        ? 'seam-and-scale-sheet-' + sheetKey.replace(':', '-') + '.pdf'
        : 'seam-and-scale-pattern.pdf',
    )
    setMessage('PDF exported. Print at 100% / Actual Size.')
    return true
  }

  async function printPattern() {
    if (
      !window.seamAndScale?.printPdf ||
      busy ||
      !layout ||
      selection ||
      preferencesOpen
    )
      return
    setBusy(true)
    setError('')
    setMessage('Preparing the print job…')
    try {
      const bytes = pdfPreview
        ? pdfPreview.document.bytes
        : await exportPatterns(
            sheets.patterns,
            layouts,
            (await sheets.plan()).excluded,
          )
      const result = await window.seamAndScale.printPdf(bytes)
      if (result === 'submitted') {
        setPdfPreview(null)
        setMessage('Sent to the printer.')
      } else {
        setMessage('Printing canceled.')
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not print this pattern.')
      setMessage('')
    } finally {
      setBusy(false)
    }
  }

  async function openPdfPreview() {
    if (!layout || busy) return
    setBusy(true)
    setError('')
    setMessage(
      skipBlank
        ? 'Checking artwork for blank sheets…'
        : 'Preparing PDF preview…',
    )
    try {
      const { blankKeys, excluded: omitted } = await sheets.plan()
      const document = await exportDocument(sheets.patterns, layouts, omitted)
      setPdfPreview({
        document,
        patterns: sheets.patterns,
        layouts: [...layouts],
        excluded: omitted,
        blankKeys,
      })
      setMessage('PDF preview ready. Save uses exactly the PDF shown here.')
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Could not prepare the PDF preview.',
      )
      setMessage('')
    } finally {
      setBusy(false)
    }
  }

  async function excludePreviewSheet(key: string, exclude: boolean) {
    if (!pdfPreview || busy) return
    setBusy(true)
    setError('')
    try {
      const excluded = exclude
        ? [...new Set([...pdfPreview.excluded, key])]
        : pdfPreview.excluded.filter((item) => item !== key)
      const document = await exportDocument(
        pdfPreview.patterns,
        pdfPreview.layouts,
        excluded,
      )
      project.update({
        excludedTiles: exclude
          ? [...new Set([...project.excludedTiles, key])]
          : project.excludedTiles.filter((item) => item !== key),
        includedTiles: exclude
          ? project.includedTiles.filter((item) => item !== key)
          : [...new Set([...project.includedTiles, key])],
      })
      setPdfPreview({ ...pdfPreview, document, excluded })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update the PDF.')
    } finally {
      setBusy(false)
    }
  }

  async function savePdfPreview(sheetIndex?: number): Promise<boolean> {
    if (!pdfPreview || busy) return false
    setBusy(true)
    setError('')
    try {
      const { document } = pdfPreview
      if (sheetIndex !== undefined) {
        const bytes = await exportSingleSheet(document, sheetIndex)
        const key = document.pages[sheetIndex].key
        return await saveGenerated(bytes, key)
      }
      const saved = await saveGenerated(document.bytes)
      if (saved) setPdfPreview(null)
      return saved
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Could not save the preview PDF.',
      )
      return false
    } finally {
      setBusy(false)
    }
  }

  useEffect(() =>
    window.seamAndScale?.onCommand((command) => {
      if (busy || joiningPages || reviewingSvg || selection || preferencesOpen)
        return
      if (
        projectFiles.libraryOpen &&
        ['print', 'export', 'pieces'].includes(command)
      )
        return
      if (command === 'print') {
        void printPattern()
        return
      }
      if (pdfPreview) return
      if (command === 'preferences') setPreferencesOpen(true)
      if (command === 'pieces') {
        void openPieces()
      }
      if (command === 'undo') project.undo()
      if (command === 'redo') project.redo()
      if (command === 'projects')
        projectFiles.showLibrary(!projectFiles.libraryOpen)
      if (command === 'close-project') void projectFiles.closeProject()
      if (command === 'open-project' || command === 'open')
        void projectFiles.openProject()
      if (command === 'save-project') void projectFiles.saveProject()
      if (command === 'save-project-as') void projectFiles.saveProject(true)
      if (command === 'save-project-and-close')
        void projectFiles.saveProject(false, true)
      if (command === 'export') void download()
    }),
  )

  return {
    project,
    projectFiles,
    joiningPages,
    openPageJoin: () => {
      setError('')
      setJoiningPages(true)
    },
    cancelPageJoin: () => {
      setError('')
      setJoiningPages(false)
    },
    applyPageJoin: (placement: Assembly | 'restore') =>
      detectPieces(false, false, placement),
    preferences,
    preferencesOpen,
    setPreferencesOpen,
    savePreferences,
    svgDocument,
    reviewingSvg,
    reviewSvg,
    closeSvg: () => {
      setReviewingSvg(false)
      setError('')
    },
    artwork,
    openPieces,
    detectPieces,
    pieceArt,
    activeTab,
    setActiveTab,
    selectedPieceId,
    setSelectedPieceId,
    patterns,
    activePattern,
    setActivePattern,
    pattern,
    source,
    selectedPages,
    assembly,
    selection,
    setSelection,
    scale,
    setScale,
    heightScale,
    setHeightScale,
    linked,
    setLinked,
    unit,
    setUnit,
    guideStyle,
    includeCalibration,
    editingPages,
    setEditingPages,
    snapPages,
    setSnapPages,
    skipBlank,
    pdfPreview,
    setPdfPreview,
    highlightPages,
    setHighlightPages,
    zoom,
    setZoom,
    busy,
    message,
    error,
    setError,
    layouts,
    layout,
    layoutError,
    tileCount,
    mapCount,
    sheets,
    alignment,
    applySelection,
    cancelSelection,
    reflow,
    movePage,
    displayNumber,
    download,
    openPdfPreview,
    printPattern,
    excludePreviewSheet,
    savePdfPreview,
    applyMeasuredDistance,
    applyScanTransform,
    matchPagePoints,
    sourcePageAt,
    addTracedPiece,
    savePiecePdf,
    savePatternSvg,
    updatePiece,
    movePiece,
    rotatePiece,
    pieceScaleDraft,
    setPieceScaleDraft,
  }
}
