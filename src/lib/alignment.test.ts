import { describe, expect, it } from 'vitest'
import {
  analyze,
  alignmentOff,
  suggestedAssembly,
  type Scan,
} from './alignment'
import { gridGeometry, type Assembly } from './grid'
import { patternLayout } from './source-sheets'
import { defaultPreferences, validatePreferences } from './preferences'
import type { Settings } from './layout'

const scan = (page: number): Scan => ({
  page,
  width: 200,
  height: 240,
  pxPerMm: 2,
  ink: new Uint8Array(200 * 240),
})
const base: Assembly = {
  mode: 'grid',
  columns: 2,
  rows: 2,
  trim: 0,
  overlap: 0,
}
const settings: Settings = {
  scale: 1,
  paper: 'Letter',
  margin: 10,
  overlap: 10,
  landscape: false,
}
const result = {
  pages: [16, 17, 18],
  width: 209.55,
  height: 273.05,
  positions: [
    { col: 0, row: 0 },
    { col: 1, row: 0 },
    { col: 1, row: 1 },
  ],
  matches: [],
  trim: 9.525,
  overlap: 19.05,
}
const all = { arrange: true, trim: true, overlap: true }
const assembly = suggestedAssembly(result, base, all)
const pattern = {
  ...gridGeometry(
    result.pages.map((page) => ({
      page,
      width: 190.5,
      height: 254,
      bytes: new Uint8Array(),
    })),
    assembly,
  ),
  name: 'Sparse grid',
  bytes: new Uint8Array(),
  preview: '',
  assembly,
}
describe('optional alignment', () => {
  it('keeps old saved preferences opt-in', () => {
    const prefs = defaultPreferences()
    const legacy = JSON.parse(JSON.stringify(prefs))
    delete legacy.alignment
    legacy.defaults.retileAt100 = true
    legacy.defaults.keepSheets = true
    expect(validatePreferences(legacy)).toEqual(prefs)
    expect(prefs.alignment).toEqual(alignmentOff)
    expect(prefs.defaults).not.toHaveProperty('keepSheets')
    expect(prefs.defaults).not.toHaveProperty('retileAt100')
  })
  it('does not infer joins from blank sheets or a repeated border', () => {
    const pages = [scan(1), scan(2)]
    expect(analyze(pages, 100, 120)).toMatchObject({
      positions: null,
      trim: 0,
      overlap: 0,
    })
    for (const p of pages)
      for (let i = 0; i < 200; i++) p.ink[20 * 200 + i] = 255
    expect(analyze(pages, 100, 120)).toMatchObject({
      positions: null,
      trim: 0,
      overlap: 0,
    })
  })
  it('protects faint edge artwork and retains clearance on whitespace', () => {
    const pages = [scan(1), scan(2)]
    for (const p of pages) p.ink[40 * 200 + 16] = 255
    expect(analyze(pages, 100, 120).trim).toBe(7)
    pages[1].ink[20 * 200 + 2] = 8
    expect(analyze(pages, 100, 120).trim).toBe(0)
  })
  it('counts trim towards overlap and preserves a previously moved cell', () => {
    expect(assembly.overlap).toBe(0)
    const moved = suggestedAssembly(result, base, {
      ...alignmentOff,
      arrange: true,
    })
    const trimmed = suggestedAssembly(result, moved, { ...all, arrange: false })
    expect(trimmed).toEqual(assembly)
    expect(pattern.parts[2]).toMatchObject({ x: 190.5, y: 254 })
  })
})
describe('printing occupied source cells', () => {
  it('leaves the normal output grid alone unless enabled', () => {
    expect(
      patternLayout(pattern, settings, false).tiles.length,
    ).toBeGreaterThan(3)
    const layout = patternLayout(pattern, settings, true)
    expect(layout.tiles.map((t) => [t.label, t.sourcePage])).toEqual([
      ['A1', 16],
      ['A2', 17],
      ['B2', 18],
    ])
    expect(layout).toMatchObject({
      width: 381,
      height: 508,
      sourceSheets: true,
      overlapX: 0,
      overlapY: 0,
    })
    expect(layout.tiles[2]).toMatchObject({
      x: 190.5,
      y: 254,
      width: 190.5,
      height: 254,
    })
  })
  it('falls back without cropping or shrinking when either axis exceeds the paper', () => {
    for (const change of [{ scale: 1.75 }, { scaleY: 1.05 }, { margin: 14 }]) {
      const layout = patternLayout(pattern, { ...settings, ...change }, true)
      expect(layout.sheetWarning).toBeUndefined()
      expect(layout.tiles.length).toBeGreaterThan(3)
      expect(Math.max(...layout.tiles.map((t) => t.x + t.width))).toBeCloseTo(
        381 * (change.scale ?? 1),
      )
      expect(Math.max(...layout.tiles.map((t) => t.y + t.height))).toBeCloseTo(
        508 * (change.scaleY ?? change.scale ?? 1),
      )
    }
  })
  it('never silently omits a page after a collision or a nudge', () => {
    for (const x of [0, 1]) {
      const parts = pattern.parts.map((p, i) => (i === 1 ? { ...p, x } : p))
      expect(
        patternLayout({ ...pattern, parts }, settings, true).sheetWarning,
      ).toMatch(/off grid/)
    }
  })
})
