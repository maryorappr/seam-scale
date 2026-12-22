import { zip, unzip, strToU8, strFromU8 } from 'fflate'
import type { Unzipped } from 'fflate'
import { PDFDocument } from 'pdf-lib'
import { DEFAULT_SETTINGS, DEFAULT_OUTPUT, emptyDocument } from './document'
import type { WorkspaceDocument, PatternPiece } from './document'
import type { Pattern } from './pattern'
import type { Assembly, PlacedCell } from './grid'
import { gridGeometry } from './grid'
import { patternLayout } from './source-sheets'
import { validOutline } from './piece-artwork'
import { withResizedPieces } from './piece-composition'
import { packedLayout, type Box } from './packing'
import { MM_TO_PT, makeLayout, type Settings } from './layout'
import { scanSize, type Scan } from './scan'

export const PROJECT_VERSION = 1
export const MAX_PROJECT_BYTES = 100 * 1024 * 1024
const MAX_MANIFEST_BYTES = 16 * 1024 * 1024
const MAX_EXPANDED_BYTES = 300 * 1024 * 1024
type AssetPattern = Omit<
  Pattern,
  'bytes' | 'preview' | 'parts' | 'pieceEdits' | 'scan' | 'scanPreview'
> & {
  asset?: string
  scan?: Omit<Scan, 'original'> & { asset: string }
  parts?: (Omit<PlacedCell, 'bytes' | 'preview'> & { asset: string })[]
}
const projectSettings = { ...DEFAULT_SETTINGS, ...DEFAULT_OUTPUT }
type RecoveryProject = { key: string; created: number }
type Manifest = {
  recoveryProject?: RecoveryProject
  format: 'seam-and-scale' | 'stitchscale'
  version: number
  settings: typeof projectSettings
  selectedPages: number[]
  assembly: Assembly
  patterns: AssetPattern[]
  pieces: PatternPiece[]
  excludedTiles: string[]
  includedTiles: string[]
  layerVisibility: Record<string, boolean>
  source: { name: string; asset: string } | null
}
function check(
  condition: unknown,
  message = 'This project contains invalid or unsupported data.',
): asserts condition {
  if (!condition) throw new Error(message)
}
const positive = (n: unknown) =>
  typeof n === 'number' && Number.isFinite(n) && n > 0 && n <= 100_000
const finite = (n: unknown) =>
  typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= 100_000
async function digest(bytes: Uint8Array): Promise<string> {
  return [
    ...new Uint8Array(
      await crypto.subtle.digest('SHA-256', new Uint8Array(bytes)),
    ),
  ]
    .map((n) => n.toString(16).padStart(2, '0'))
    .join('')
}
export function documentLayouts(document: WorkspaceDocument) {
  // Project validation also runs before PDF rendering, when only paper
  // settings can be checked. Never use a placeholder as a printable tile.
  if (document.printLayout !== 'standard') {
    const settings = printSettings(document)
    makeLayout(
      1,
      1,
      document.printLayout === 'pages'
        ? { ...settings, landscape: false }
        : settings,
    )
    return []
  }
  return documentPrintPlan(document).layouts
}

function printSettings(s: WorkspaceDocument): Settings {
  return {
    scale: Number(s.scale) / 100,
    scaleY: Number(s.linked ? s.scale : s.heightScale) / 100,
    unit: s.unit,
    guideStyle: s.guideStyle,
    printCuts: s.printCuts,
    guideSize: s.guideSize,
    guideDarkness: s.guideDarkness,
    showLabels: s.showLabels,
    calibrationSize: Number(s.calibrationSize),
    includeCalibration: s.includeCalibration,
    separateCalibration: s.separateCalibration,
    paper: s.paper,
    landscape: s.landscape,
    margin: Number(s.margin),
    overlap: Number(s.overlap),
  }
}

export function documentPrintPlan(
  document: WorkspaceDocument,
  regions?: Box[][],
) {
  const s = document
  const settings = printSettings(s)
  const patterns = s.patterns.map((pattern, index) =>
    withResizedPieces(
      pattern,
      s.pieces.filter((piece) => piece.patternIndex === index),
    ),
  )
  const layouts = patterns.map((pattern, index) => {
    if (s.printLayout !== 'standard') {
      const boxes = regions?.[index]
      if (!boxes) throw Error('Waiting for artwork detection.')
      if (boxes.length)
        return packedLayout(boxes, settings, s.printLayout === 'pages')
      return makeLayout(
        pattern.width,
        pattern.height,
        s.printLayout === 'pages'
          ? { ...settings, landscape: false }
          : settings,
      )
    }
    return patternLayout(
      pattern,
      settings,
      s.keepSheets,
      pattern.assembly ?? document.assembly,
      s.retileAt100,
    )
  })
  check(
    layouts.reduce((n, layout) => n + layout.tiles.length, 0) <= 200,
    'The selected templates exceed 200 printed tiles in total. Reduce the scale or select fewer pages.',
  )
  return { patterns, layouts }
}
export async function encodeProject(
  document: WorkspaceDocument,
  recoveryProject?: RecoveryProject,
): Promise<Uint8Array> {
  check(document.patterns.length, 'Open a pattern before saving a project.')
  documentLayouts(document)
  const files: Unzipped = Object.create(null)
  let expanded = 0
  async function asset(bytes: Uint8Array) {
    const name = `assets/${await digest(bytes)}.pdf`
    if (!files[name]) {
      expanded += bytes.length
      check(expanded <= MAX_EXPANDED_BYTES, 'The project is too large to save.')
      files[name] = new Uint8Array(bytes)
    }
    return name
  }
  const patterns: AssetPattern[] = []
  for (const pattern of document.patterns) {
    const record: AssetPattern = {
      name: pattern.name,
      width: pattern.width,
      height: pattern.height,
      sourcePages: pattern.sourcePages,
      rasterized: pattern.rasterized,
      beforeJoin: pattern.beforeJoin,
      autoJoin: pattern.autoJoin,
    }
    if (pattern.scan) {
      const { original, ...scan } = pattern.scan
      record.scan = { ...scan, asset: await asset(original) }
    }
    if (pattern.parts) {
      record.assembly = pattern.assembly ?? document.assembly
      record.parts = []
      for (const part of pattern.parts)
        record.parts.push({
          page: part.page,
          width: part.width,
          height: part.height,
          x: part.x,
          y: part.y,
          asset: await asset(part.bytes),
        })
    } else record.asset = await asset(pattern.bytes)
    patterns.push(record)
  }
  const settings = Object.fromEntries(
    Object.keys(projectSettings).map((key) => [
      key,
      document[key as keyof typeof projectSettings],
    ]),
  ) as typeof projectSettings
  const manifest: Manifest = {
    format: 'seam-and-scale',
    recoveryProject,
    version: PROJECT_VERSION,
    settings,
    selectedPages: document.selectedPages,
    assembly: document.assembly,
    patterns,
    pieces: document.pieces,
    excludedTiles: document.excludedTiles,
    includedTiles: document.includedTiles,
    layerVisibility: document.layerVisibility,
    source: document.source
      ? {
          name: document.source.name,
          asset: await asset(document.source.bytes),
        }
      : null,
  }
  files['project.json'] = strToU8(JSON.stringify(manifest))
  check(
    files['project.json'].length <= MAX_MANIFEST_BYTES &&
      files['project.json'].length + expanded <= MAX_EXPANDED_BYTES,
    'This project has too much outline detail. Select fewer pages.',
  )
  const bytes = await new Promise<Uint8Array>((resolve, reject) =>
    zip(files, { level: 1 }, (error, result) =>
      error ? reject(error) : resolve(result),
    ),
  )
  check(
    bytes.length <= MAX_PROJECT_BYTES,
    'The project exceeds the 100 MB file limit.',
  )
  return bytes
}
export type DecodedProject = {
  recoveryProject?: RecoveryProject
  document: WorkspaceDocument
  source: { name: string; bytes: Uint8Array } | null
}
export async function decodeProject(
  bytes: Uint8Array,
): Promise<DecodedProject> {
  check(
    bytes.length <= MAX_PROJECT_BYTES,
    'The project exceeds the 100 MB file limit.',
  )
  let expanded = 0
  let count = 0
  const files = await new Promise<Unzipped>((resolve, reject) =>
    unzip(
      bytes,
      {
        filter: (file) => {
          expanded += file.originalSize
          count++
          check(
            Number.isSafeInteger(file.originalSize) &&
              expanded <= MAX_EXPANDED_BYTES &&
              count <= 1002,
            'The project archive exceeds safe size limits.',
          )
          check(
            file.name === 'project.json' ||
              /^assets\/[a-f0-9]{64}\.pdf$/.test(file.name),
            'The project archive contains an unexpected entry.',
          )
          if (file.name === 'project.json')
            check(file.originalSize <= MAX_MANIFEST_BYTES)
          return true
        },
      },
      (error, result) => (error ? reject(error) : resolve(result)),
    ),
  )
  check(files['project.json'], 'This is not a Seam & Scale project.')
  const m: Manifest = JSON.parse(strFromU8(files['project.json']))
  check(
    m?.format === 'seam-and-scale' || m?.format === 'stitchscale',
    'This is not a Seam & Scale project.',
  )
  check(
    m.version === PROJECT_VERSION,
    `Project version ${m.version} is not supported. Open it with a compatible Seam & Scale version.`,
  )
  check(m.settings && typeof m.settings === 'object')
  if (!Object.hasOwn(m.settings, 'printLayout'))
    m.settings.printLayout = 'standard'
  check(['standard', 'whole', 'pages'].includes(m.settings.printLayout))
  const legacySheets = !Object.hasOwn(m.settings, 'printCuts')
  if (legacySheets) m.settings.printCuts = m.settings.guideStyle !== 'none'
  // Projects saved before 0.6.1 always used the selected printer paper.
  if (!Object.hasOwn(m.settings, 'retileAt100')) m.settings.retileAt100 = true
  if (!Object.hasOwn(m.settings, 'keepSheets')) m.settings.keepSheets = false
  // v0.4 archives always used a dedicated sheet when calibration was on.
  if (!Object.hasOwn(m.settings, 'separateCalibration'))
    m.settings.separateCalibration = true
  for (const [key, initial] of Object.entries(projectSettings)) {
    const value = m.settings[key as keyof typeof projectSettings]
    check(
      typeof value === typeof initial &&
        (typeof value !== 'string' || value.length <= 80),
    )
  }
  check(
    ['mm', 'cm', 'in', 'ft'].includes(m.settings.unit) &&
      ['corners', 'crosses', 'dashed', 'none'].includes(m.settings.guideStyle),
  )
  check(
    ['2in', '1in', '3in', '5cm', '10cm', 'custom'].includes(
      m.settings.calibrationPreset,
    ),
  )
  check(
    Number.isFinite(m.settings.guideSize) &&
      m.settings.guideSize >= 0.5 &&
      m.settings.guideSize <= 8,
  )
  check(
    Array.isArray(m.patterns) &&
      m.patterns.length > 0 &&
      m.patterns.length <= 200,
  )
  check(
    Array.isArray(m.selectedPages) &&
      m.selectedPages.length <= 200 &&
      m.selectedPages.every((n) => Number.isInteger(n) && n > 0 && n <= 1000),
  )
  check(
    m.assembly &&
      ['grid', 'separate'].includes(m.assembly.mode) &&
      finite(m.assembly.trim) &&
      m.assembly.trim >= 0 &&
      finite(m.assembly.overlap) &&
      m.assembly.overlap >= 0,
  )
  const checked = new Map<string, Promise<Uint8Array>>()
  function readAsset(
    name: string,
    dimensions?: { width: number; height: number },
  ) {
    check(
      typeof name === 'string' &&
        /^assets\/[a-f0-9]{64}\.pdf$/.test(name) &&
        files[name],
    )
    if (!checked.has(name))
      checked.set(
        name,
        (async () => {
          const data = files[name]
          check(strFromU8(data.subarray(0, 5)) === '%PDF-')
          check(
            (await digest(data)) === name.slice(7, -4),
            'A project asset is damaged (checksum mismatch).',
          )
          return data
        })(),
      )
    return checked.get(name)!.then(async (data) => {
      if (dimensions) {
        const pdf = await PDFDocument.load(data)
        check(pdf.getPageCount() === 1)
        check(
          Math.abs(pdf.getPage(0).getWidth() / MM_TO_PT - dimensions.width) <
            0.01 &&
            Math.abs(
              pdf.getPage(0).getHeight() / MM_TO_PT - dimensions.height,
            ) < 0.01,
          'Project asset dimensions do not match its manifest.',
        )
      }
      return data
    })
  }
  const patterns: Pattern[] = []
  let partCount = 0
  for (const record of m.patterns) {
    check(
      record &&
        typeof record.name === 'string' &&
        record.name.length <= 512 &&
        positive(record.width) &&
        positive(record.height),
    )
    check(
      record.sourcePages === undefined ||
        (Array.isArray(record.sourcePages) &&
          record.sourcePages.length <= 200 &&
          record.sourcePages.every(
            (n) => Number.isInteger(n) && n > 0 && n <= 1000,
          )),
    )
    const pattern: Pattern = {
      name: record.name,
      width: record.width,
      height: record.height,
      sourcePages: record.sourcePages,
      rasterized: record.rasterized === true,
      preview: '',
      bytes: new Uint8Array(),
    }
    if (record.parts) {
      check(
        Array.isArray(record.parts) &&
          record.parts.length > 0 &&
          (partCount += record.parts.length) <= 200,
      )
      const parts: PlacedCell[] = []
      for (const part of record.parts) {
        check(
          Number.isInteger(part.page) &&
            part.page > 0 &&
            part.page <= 1000 &&
            positive(part.width) &&
            positive(part.height) &&
            finite(part.x) &&
            finite(part.y),
        )
        parts.push({
          page: part.page,
          width: part.width,
          height: part.height,
          x: part.x,
          y: part.y,
          bytes: await readAsset(part.asset, part),
        })
      }
      check(new Set(parts.map((p) => p.page)).size === parts.length)
      const geometry = gridGeometry(parts, record.assembly!)
      check(
        Math.abs(geometry.width - pattern.width) < 0.01 &&
          Math.abs(geometry.height - pattern.height) < 0.01,
      )
      pattern.parts = geometry.parts
      if (record.beforeJoin) {
        check(
          record.beforeJoin.mode === 'grid' &&
            record.beforeJoin.trim === record.assembly!.trim,
        )
        gridGeometry(parts, record.beforeJoin)
        pattern.beforeJoin = record.beforeJoin
      }
      pattern.assembly = record.assembly
      pattern.bytes = parts[0].bytes
    } else pattern.bytes = await readAsset(record.asset!, record)
    if (record.scan !== undefined) {
      const scan = record.scan
      check(
        scan &&
          !record.parts &&
          !record.sourcePages &&
          positive(scan.width) &&
          positive(scan.height) &&
          Number.isFinite(scan.factor) &&
          scan.factor > 0 &&
          Number.isFinite(scan.angle) &&
          scan.angle >= -180 &&
          scan.angle <= 180 &&
          typeof scan.calibrated === 'boolean',
      )
      const { asset, ...transform } = scan
      pattern.scan = { ...transform, original: await readAsset(asset, scan) }
      const size = scanSize(pattern.scan, pattern.scan)
      check(
        Math.abs(size.width - pattern.width) < 0.01 &&
          Math.abs(size.height - pattern.height) < 0.01,
      )
    }
    if (record.autoJoin !== undefined) {
      check(typeof record.autoJoin === 'boolean')
      pattern.autoJoin = record.autoJoin
    }
    patterns.push(pattern)
  }
  check(
    Array.isArray(m.excludedTiles) &&
      m.excludedTiles.length <= 200 &&
      m.excludedTiles.every(
        (k) => typeof k === 'string' && /^\d+:[A-Z]+\d+$/.test(k),
      ),
  )
  check(
    Array.isArray(m.includedTiles) &&
      m.includedTiles.length <= 200 &&
      m.includedTiles.every(
        (k) => typeof k === 'string' && /^\d+:[A-Z]+\d+$/.test(k),
      ),
  )
  check(
    m.layerVisibility &&
      typeof m.layerVisibility === 'object' &&
      Object.keys(m.layerVisibility).length <= 1000 &&
      Object.values(m.layerVisibility).every(
        (value) => typeof value === 'boolean',
      ),
  )
  check(Array.isArray(m.pieces) && m.pieces.length <= 1000)
  for (const piece of m.pieces) {
    check(
      piece &&
        (piece.removed === undefined || typeof piece.removed === 'boolean') &&
        (piece.detected === undefined || typeof piece.detected === 'boolean'),
    )
    check(
      piece &&
        typeof piece.id === 'string' &&
        piece.id.length <= 100 &&
        typeof piece.name === 'string' &&
        piece.name.length <= 200 &&
        typeof piece.notes === 'string' &&
        piece.notes.length <= 2000,
    )
    check(
      Number.isInteger(piece.patternIndex) &&
        piece.patternIndex >= 0 &&
        piece.patternIndex < patterns.length,
    )
    const r = piece.region
    const p = patterns[piece.patternIndex]
    check(
      r &&
        finite(r.x) &&
        finite(r.y) &&
        r.x >= 0 &&
        r.y >= 0 &&
        positive(r.width) &&
        positive(r.height) &&
        r.x + r.width <= p.width + 0.01 &&
        r.y + r.height <= p.height + 0.01,
    )
    check(
      piece.outline === undefined || validOutline(piece.outline, r),
      'Invalid pattern piece outline.',
    )
    check(
      piece.scalePercent === undefined ||
        (finite(piece.scalePercent) &&
          piece.scalePercent >= 5 &&
          piece.scalePercent <= 500),
      'Invalid pattern piece scale.',
    )
    check(
      piece.resizeInPattern === undefined ||
        typeof piece.resizeInPattern === 'boolean',
    )
    check(
      piece.position === undefined ||
        (piece.position &&
          finite(piece.position.x) &&
          finite(piece.position.y) &&
          piece.position.x >= 0 &&
          piece.position.y >= 0),
      'Invalid pattern piece position.',
    )
    check(
      piece.rotation === undefined ||
        (finite(piece.rotation) && piece.rotation >= 0 && piece.rotation < 360),
      'Invalid pattern piece rotation.',
    )
  }
  check(new Set(m.pieces.map((p) => p.id)).size === m.pieces.length)
  const document = {
    ...emptyDocument(),
    ...m.settings,
    patterns,
    selectedPages: m.selectedPages,
    assembly: m.assembly,
    pieces: m.pieces,
    excludedTiles: m.excludedTiles,
    includedTiles: m.includedTiles,
    layerVisibility: m.layerVisibility,
  }
  const layouts = documentLayouts(document)
  if (legacySheets) {
    // Old tile IDs may now refer to different pages grouped on the same sheet.
    const unchanged = (key: string) =>
      !layouts[Number(key.split(':')[0])]?.reducedSheets
    document.excludedTiles = document.excludedTiles.filter(unchanged)
    document.includedTiles = document.includedTiles.filter(unchanged)
  }
  let source = null
  if (m.source) {
    check(typeof m.source.name === 'string' && m.source.name.length <= 512)
    const data = await readAsset(m.source.asset)
    check(data.length <= 25 * 1024 * 1024)
    source = { name: m.source.name, bytes: data }
  }
  const recovery = m.recoveryProject
  return {
    document,
    source,
    recoveryProject:
      recovery &&
      typeof recovery.key === 'string' &&
      recovery.key.length <= 80 &&
      Number.isFinite(recovery.created)
        ? recovery
        : undefined,
  }
}
