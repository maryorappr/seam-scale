import type { Pattern } from './pattern'
import type { PdfSource } from './import'
import { DEFAULT_ASSEMBLY } from './pages'
import type { Assembly } from './grid'
import type { Paper, Settings } from './layout'
import type { Unit } from './units'

// Document data is independent of transient dialogs, PDF workers and undo stacks.
export type DocumentSettings = {
  scale: string
  heightScale: string
  linked: boolean
  unit: Unit
  guideStyle: NonNullable<Settings['guideStyle']>
  guideSize: number
  guideDarkness: number
  showLabels: boolean
  calibrationPreset: string
  calibrationSize: string
  includeCalibration: boolean
  separateCalibration: boolean
  retileAt100: boolean
  keepSheets: boolean
  skipBlank: boolean
  paper: Paper
  landscape: boolean
  margin: string
  overlap: string
}
export const DEFAULT_SETTINGS: DocumentSettings = {
  scale: '100',
  heightScale: '100',
  linked: true,
  unit: 'mm',
  guideStyle: 'corners',
  guideSize: 2,
  guideDarkness: 50,
  showLabels: true,
  calibrationPreset: '2in',
  calibrationSize: '50.8',
  includeCalibration: true,
  separateCalibration: false,
  retileAt100: false,
  keepSheets: false,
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
  notes: string
}
export type WorkspaceDocument = DocumentSettings & {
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
