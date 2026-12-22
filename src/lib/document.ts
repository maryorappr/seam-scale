import type { Pattern } from './pattern'
import type { PdfSource } from './import'
import { DEFAULT_ASSEMBLY } from './pages'
import type { Assembly } from './grid'
import type { Paper, Settings } from './layout'
import type { CanvasPoint } from './measurement'
import type { Unit } from './units'

// Document data is independent of transient dialogs, PDF workers and undo stacks.
export type DocumentSettings = {
  scale: string
  heightScale: string
  linked: boolean
  unit: Unit
  guideStyle: NonNullable<Settings['guideStyle']>
  printCuts: boolean
  guideSize: number
  guideDarkness: number
  showLabels: boolean
  calibrationPreset: string
  calibrationSize: string
  includeCalibration: boolean
  separateCalibration: boolean
  skipBlank: boolean
  paper: Paper
  landscape: boolean
  margin: string
  overlap: string
}
export function atOriginalSize(settings: DocumentSettings) {
  return (
    Number(settings.scale) === 100 &&
    (settings.linked || Number(settings.heightScale) === 100)
  )
}

export function shouldKeepTrimmedSheets(
  settings: DocumentSettings,
  assembly: Assembly,
) {
  return (
    assembly.mode === 'grid' && assembly.trim > 0 && atOriginalSize(settings)
  )
}

export const DEFAULT_SETTINGS: DocumentSettings = {
  scale: '100',
  heightScale: '100',
  linked: true,
  unit: 'mm',
  guideStyle: 'corners',
  printCuts: true,
  guideSize: 2,
  guideDarkness: 50,
  showLabels: true,
  calibrationPreset: '2in',
  calibrationSize: '50.8',
  includeCalibration: true,
  separateCalibration: false,
  skipBlank: false,
  paper: 'Letter',
  landscape: false,
  margin: '10',
  overlap: '10',
}
export type PatternPiece = {
  id: string
  name: string
  patternIndex: number
  // Explicit user-defined region in unscaled assembled-pattern millimeters.
  region: { x: number; y: number; width: number; height: number }
  outline?: CanvasPoint[]
  detected?: boolean
  removed?: boolean
  scalePercent?: number
  resizeInPattern?: boolean
  // Top-left of the transformed crop bounds in assembled-pattern millimeters.
  position?: CanvasPoint
  rotation?: number
  notes: string
}
// Stored in projects for compatibility with existing sheet IDs and exclusions.
// These are per-project output decisions, never defaults for the next PDF.
export const DEFAULT_OUTPUT = {
  printLayout: 'standard' as 'standard' | 'whole' | 'pages',
  retileAt100: false,
  keepSheets: false,
}
export type WorkspaceDocument = DocumentSettings &
  typeof DEFAULT_OUTPUT & {
    patterns: Pattern[]
    source: PdfSource | null
    selectedPages: number[]
    assembly: Assembly
    pieces: PatternPiece[]
    excludedTiles: string[]
    includedTiles: string[]
    layerVisibility: Record<string, boolean>
  }
export function emptyDocument(): WorkspaceDocument {
  return {
    ...DEFAULT_SETTINGS,
    ...DEFAULT_OUTPUT,
    patterns: [],
    source: null,
    selectedPages: [],
    assembly: { ...DEFAULT_ASSEMBLY },
    pieces: [],
    excludedTiles: [],
    includedTiles: [],
    layerVisibility: {},
  }
}
