import { describe, expect, it } from 'vitest'
import { makeLayout, MM_TO_PT, rowName, sheetSummary } from './layout'
import type { Settings } from './layout'

const settings: Settings = {
  scale: 1,
  paper: 'Letter',
  landscape: false,
  margin: 10,
  overlap: 10,
}

describe('physical layout', () => {
  it('converts one inch to exactly 72 PDF points', () => {
    expect(25.4 * MM_TO_PT).toBeCloseTo(72, 12)
  })
  it('fits an exact printable boundary on one sheet', () => {
    expect(makeLayout(195.9, 259.4, settings).tiles).toHaveLength(1)
  })
  it('does not add a blank column at an exact two-tile boundary', () => {
    expect(makeLayout(381.8, 259.4, settings).cols).toBe(2)
    expect(makeLayout(381.81, 259.4, settings).cols).toBe(3)
  })
  it('applies proportional size and physical paper orientation', () => {
    const layout = makeLayout(280, 360, {
      ...settings,
      scale: 1.5,
      paper: 'A4',
      landscape: true,
    })
    expect(layout.width).toBe(420)
    expect(layout.height).toBe(540)
    expect(layout.paperWidth).toBe(297)
    expect(layout.paperHeight).toBe(210)
  })
  it('covers the complete pattern without gaps and with exact shared overlap', () => {
    for (const paper of ['Letter', 'A4'] as const)
      for (const landscape of [false, true])
        for (const scale of [0.1, 0.7, 1, 2, 5]) {
          const l = makeLayout(280, 360, {
            ...settings,
            paper,
            landscape,
            scale,
          })
          const last = l.tiles.at(-1)!
          expect(last.x + last.width).toBeCloseTo(l.width, 8)
          expect(last.y + last.height).toBeCloseTo(l.height, 8)
          for (const t of l.tiles) {
            expect(t.width).toBeGreaterThan(0)
            expect(t.height).toBeGreaterThan(0)
            if (t.col > 0) {
              const left = l.tiles.find(
                (x) => x.row === t.row && x.col === t.col - 1,
              )!
              expect(left.x + left.width - t.x).toBeCloseTo(10, 8)
            }
            if (t.row > 0) {
              const above = l.tiles.find(
                (x) => x.row === t.row - 1 && x.col === t.col,
              )!
              expect(above.y + above.height - t.y).toBeCloseTo(10, 8)
            }
          }
        }
  })
  it.each([
    { scale: 0 },
    { scale: NaN },
    { scale: 6 },
    { margin: 2 },
    { margin: 90 },
    { overlap: -1 },
    { overlap: 100 },
  ])('rejects invalid settings %j', (changes) => {
    expect(() => makeLayout(280, 360, { ...settings, ...changes })).toThrow()
  })
  it('rejects excessive tile jobs before creating a large array', () => {
    expect(() => makeLayout(10000, 10000, settings)).toThrow('200')
  })
  it('uses unambiguous row names beyond Z', () => {
    expect(rowName(25)).toBe('Z')
    expect(rowName(26)).toBe('AA')
  })
})

describe('print status', () => {
  it('reports the actual scale and sheet count for the enlarged three-page grid', () => {
    const layout = makeLayout(381, 508, { ...settings, scale: 1.45 })
    expect(sheetSummary(layout)).toBe(
      'At 145% scale, this pattern will print across 9 sheets. Your requested dimensions are preserved.',
    )
    expect(sheetSummary({ ...layout, tiles: layout.tiles.slice(1) })).toContain(
      'across 8 sheets',
    )
  })
  it('displays both scales when dimensions are independent', () => {
    const layout = makeLayout(100, 100, {
      ...settings,
      scale: 1.1,
      scaleY: 1.255,
    })
    expect(sheetSummary(layout)).toContain(
      '110% width and 125.5% height, this pattern will print on one sheet',
    )
    expect(sheetSummary({ ...layout, tiles: [] })).toBe(
      'No sheets selected for this pattern.',
    )
  })
})
