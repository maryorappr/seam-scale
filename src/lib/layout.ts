import { DEFAULT_CALIBRATION_MM } from './calibration'
export const MM_TO_PT = 72 / 25.4
export const MAX_TILES = 200
export const PAPER = { Letter: [215.9, 279.4], A4: [210, 297] } as const
export type Paper = keyof typeof PAPER
export type Settings = {
  scale: number
  scaleY?: number
  unit?: import('./units').Unit
  guideStyle?: 'corners' | 'crosses' | 'dashed' | 'none'
  printCuts?: boolean
  guideSize?: number
  guideDarkness?: number
  showLabels?: boolean
  calibrationSize?: number
  includeCalibration?: boolean
  separateCalibration?: boolean
  paper: Paper
  landscape: boolean
  margin: number
  overlap: number
}
export type Tile = {
  group?: { col: number; row: number; rows: number; cols: number }
  cells?: Tile[]
  cutLines?: { x1: number; y1: number; x2: number; y2: number }[]
  sourcePage?: number
  row: number
  col: number
  label: string
  x: number
  y: number
  width: number
  height: number
}
export type Layout = {
  placements?: import('./packing').Placement[]
  reducedSheets?: boolean
  originalPages?: boolean
  sourceSheets?: boolean
  sheetWarning?: string
  overlapX?: number
  overlapY?: number
  width: number
  height: number
  paperWidth: number
  paperHeight: number
  printableWidth: number
  printableHeight: number
  rows: number
  cols: number
  tiles: Tile[]
  settings: Settings
}

export function rowName(row: number): string {
  let n = row + 1
  let label = ''
  while (n > 0) {
    n--
    label = String.fromCharCode(65 + (n % 26)) + label
    n = Math.floor(n / 26)
  }
  return label
}

export function makeLayout(
  sourceWidth: number,
  sourceHeight: number,
  settings: Settings,
): Layout {
  const { scale, margin, overlap, paper, landscape } = settings
  const scaleY = settings.scaleY ?? scale
  if (
    ![sourceWidth, sourceHeight, scale, scaleY, margin, overlap].every(
      Number.isFinite,
    )
  )
    throw new Error('Enter valid numbers for all measurements.')
  if (sourceWidth <= 0 || sourceHeight <= 0)
    throw new Error('The pattern must have positive dimensions.')
  if (scale < 0.05 || scale > 5 || scaleY < 0.05 || scaleY > 5)
    throw new Error('Choose a scale between 5% and 500%.')
  if (margin < 5)
    throw new Error(
      'Use at least 5 mm of margin for labels and printer clearance.',
    )
  if (overlap < 0) throw new Error('Overlap cannot be negative.')
  if (
    settings.guideDarkness !== undefined &&
    (!Number.isFinite(settings.guideDarkness) ||
      settings.guideDarkness < 10 ||
      settings.guideDarkness > 100)
  )
    throw new Error('Guide darkness must be between 10% and 100%.')
  const dimensions = PAPER[paper]
  if (!dimensions) throw new Error('Choose Letter or A4 paper.')
  const [paperWidth, paperHeight] = landscape
    ? [dimensions[1], dimensions[0]]
    : [...dimensions]
  const printableWidth = paperWidth - margin * 2
  const printableHeight = paperHeight - margin * 2
  if (Math.min(printableWidth, printableHeight) < 100)
    throw new Error(
      'Margins must leave at least 100 mm of printable space in each direction.',
    )
  if (overlap >= Math.min(printableWidth, printableHeight) / 2)
    throw new Error('Overlap must be less than half the printable span.')
  const calibrationSize = settings.calibrationSize ?? DEFAULT_CALIBRATION_MM
  if (
    settings.includeCalibration !== false &&
    (!Number.isFinite(calibrationSize) ||
      calibrationSize < 5 ||
      calibrationSize > Math.min(printableWidth, printableHeight - 60))
  )
    throw new Error(
      'The calibration square must be at least 5 mm and fit on the paper below its instructions. Choose a smaller square or smaller margins.',
    )
  const width = sourceWidth * scale
  const height = sourceHeight * scaleY
  const cols = Math.max(
    1,
    Math.ceil((width - overlap) / (printableWidth - overlap) - 1e-9),
  )
  const rows = Math.max(
    1,
    Math.ceil((height - overlap) / (printableHeight - overlap) - 1e-9),
  )
  if (rows * cols > MAX_TILES)
    throw new Error(
      `This layout exceeds ${MAX_TILES} tiles. Reduce the scale or margins.`,
    )
  const tiles: Tile[] = []
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x = col * (printableWidth - overlap)
      const y = row * (printableHeight - overlap)
      tiles.push({
        row,
        col,
        label: `${rowName(row)}${col + 1}`,
        x,
        y,
        width: Math.min(printableWidth, width - x),
        height: Math.min(printableHeight, height - y),
      })
    }
  }
  return {
    width,
    height,
    paperWidth,
    paperHeight,
    printableWidth,
    printableHeight,
    rows,
    cols,
    tiles,
    settings,
  }
}

export function sheetSummary(layout: Layout): string {
  const { scale, scaleY = scale } = layout.settings
  const percent = (value: number) => Number((value * 100).toFixed(4)) + '%'
  const size =
    scale === scaleY
      ? percent(scale) + ' scale'
      : percent(scale) + ' width and ' + percent(scaleY) + ' height'
  const count = layout.tiles.length
  if (!count) return 'No sheets selected for this pattern.'
  const sheets = count === 1 ? 'on one sheet' : 'across ' + count + ' sheets'
  return (
    'At ' +
    size +
    ', this pattern will print ' +
    sheets +
    '. Your requested dimensions are preserved.'
  )
}
