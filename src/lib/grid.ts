import { PDFDocument } from 'pdf-lib'
import { MM_TO_PT as P } from './layout'

export type Assembly = {
  mode: 'separate' | 'grid'
  columns: number
  rows?: number
  trim: number
  overlap: number
  joins?: { from: number; to: number; axis: 'right' | 'down' }[]
  offsets?: Record<number, { x: number; y: number }>
}
export type GridCell = {
  page: number
  bytes: Uint8Array
  width: number
  height: number
  preview?: string
}
export type PlacedCell = GridCell & { x: number; y: number }

export function gridSizeError(
  columns: number,
  rows: number,
  count: number,
): string | null {
  if (
    ![columns, rows].every((n) => Number.isInteger(n) && n >= 1 && n <= count)
  )
    return `Rows and columns must be whole numbers between 1 and ${count}.`
  if (columns * rows < count)
    return `This ${columns} × ${rows} grid has ${columns * rows} cells for ${count} selected pages. It would leave ${count - columns * rows} page${count - columns * rows === 1 ? '' : 's'} out. Increase the rows or columns.`
  if (columns * rows > 400) return 'Use a grid with no more than 400 cells.'
  return null
}

export function gridGeometry(cells: GridCell[], options: Assembly) {
  if (!cells.length) throw new Error('Select at least one page to arrange.')
  if (
    options.joins !== undefined &&
    (!Array.isArray(options.joins) ||
      options.joins.length > 48 ||
      options.joins.some(
        (j) =>
          !j ||
          !Number.isInteger(j.from) ||
          !Number.isInteger(j.to) ||
          !['right', 'down'].includes(j.axis),
      ))
  )
    throw Error('Invalid page joins.')
  const columns = options.columns
  const rows = options.rows ?? Math.ceil(cells.length / columns)
  const sizeError = gridSizeError(columns, rows, cells.length)
  if (sizeError) throw new Error(sizeError)
  const { width: cellWidth, height: cellHeight } = cells[0]
  if (
    cells.some(
      (c) =>
        Math.abs(c.width - cellWidth) > 0.01 ||
        Math.abs(c.height - cellHeight) > 0.01,
    )
  )
    throw new Error(
      'Grid assembly needs matching page sizes. Use separate templates for mixed-size pages.',
    )
  if (
    !Number.isFinite(options.overlap) ||
    options.overlap < 0 ||
    options.overlap >= Math.min(cellWidth, cellHeight) / 2
  )
    throw new Error('Source overlap must be less than half a page.')
  const stepX = cellWidth - options.overlap
  const stepY = cellHeight - options.overlap
  const raw = cells.map((cell, i) => {
    const offset = options.offsets?.[cell.page] ?? { x: 0, y: 0 }
    if (
      ![offset.x, offset.y].every(
        (n) => Number.isFinite(n) && Math.abs(n) <= 50_000,
      )
    )
      throw new Error(
        'Page positions must be valid measurements within 50 meters of the grid.',
      )
    return {
      ...cell,
      x: (i % columns) * stepX + offset.x,
      y: Math.floor(i / columns) * stepY + offset.y,
    }
  })
  const originX = Math.min(0, ...raw.map((c) => c.x))
  const originY = Math.min(0, ...raw.map((c) => c.y))
  const width =
    Math.max(
      cellWidth + (columns - 1) * stepX,
      ...raw.map((c) => c.x + c.width),
    ) - originX
  const height =
    Math.max(
      cellHeight + (rows - 1) * stepY,
      ...raw.map((c) => c.y + c.height),
    ) - originY
  const parts = raw.map((c) => ({ ...c, x: c.x - originX, y: c.y - originY }))
  return { width, height, parts, columns, rows, stepX, stepY, originX, originY }
}

export function moveGridCell(
  cells: GridCell[],
  options: Assembly,
  page: number,
  dx: number,
  dy: number,
  snap: boolean,
): Assembly {
  const geometry = gridGeometry(cells, options)
  const part = geometry.parts.find((c) => c.page === page)
  if (!part) throw new Error('That page is not in the current grid.')
  const offsets = { ...options.offsets }
  const old = offsets[page] ?? { x: 0, y: 0 }
  if (!snap) offsets[page] = { x: old.x + dx, y: old.y + dy }
  else {
    const column = Math.max(
      0,
      Math.min(
        geometry.columns - 1,
        Math.round((part.x + dx + geometry.originX) / geometry.stepX),
      ),
    )
    const row = Math.max(
      0,
      Math.min(
        geometry.rows - 1,
        Math.round((part.y + dy + geometry.originY) / geometry.stepY),
      ),
    )
    const x = column * geometry.stepX - geometry.originX
    const y = row * geometry.stepY - geometry.originY
    const occupant = geometry.parts.find(
      (c) =>
        c.page !== page && Math.abs(c.x - x) < 0.01 && Math.abs(c.y - y) < 0.01,
    )
    offsets[page] = { x: old.x + x - part.x, y: old.y + y - part.y }
    if (occupant) {
      const other = offsets[occupant.page] ?? { x: 0, y: 0 }
      offsets[occupant.page] = {
        x: other.x + part.x - occupant.x,
        y: other.y + part.y - occupant.y,
      }
    }
  }
  return { ...options, offsets }
}

export async function composeGrid(cells: GridCell[], options: Assembly) {
  const geometry = gridGeometry(cells, options)
  const doc = await PDFDocument.create()
  const page = doc.addPage([geometry.width * P, geometry.height * P])
  for (const part of geometry.parts) {
    const input = await PDFDocument.load(part.bytes)
    const embedded = await doc.embedPage(input.getPage(0))
    page.drawPage(embedded, {
      x: part.x * P,
      y: (geometry.height - part.y - part.height) * P,
      width: part.width * P,
      height: part.height * P,
    })
  }
  return {
    bytes: await doc.save(),
    width: geometry.width,
    height: geometry.height,
    parts: geometry.parts,
    sourcePages: cells.map((c) => c.page),
  }
}
