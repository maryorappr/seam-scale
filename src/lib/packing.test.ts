import { artworkBoxes } from './artwork-boxes'
import { edges } from './contours'
import { detectLines } from './piece-analysis'
import { outlineBounds } from './piece-artwork'
import { expect, it } from 'vitest'
import { emptyDocument } from './document'
import { demoPattern } from './pattern'
import { documentPrintPlan, encodeProject, decodeProject } from './project-file'

it.each([0, 0.5])(
  'keeps detected squares separate across a %s mm gap',
  async (gap) => {
    const starts = [10, 140 + gap]
    const lines = starts.flatMap((a) =>
      edges([
        { x: a, y: a },
        { x: a + 130, y: a },
        { x: a + 130, y: a + 130 },
        { x: a, y: a + 130 },
      ]),
    )
    const rings = detectLines(lines, 300, 300)
    expect(rings).toHaveLength(2)
    const pixels = new Uint8ClampedArray(1800 * 1800 * 4).fill(255)
    for (const a of starts) {
      for (let i = a * 6; i < (a + 130) * 6; i++) {
        for (const j of [a * 6, (a + 130) * 6 - 1]) {
          pixels[(i * 1800 + j) * 4] = 0
          pixels[(j * 1800 + i) * 4] = 0
        }
      }
    }
    const known = rings.map((outline) => ({
      ...outlineBounds(outline),
      outline,
    }))
    const regions = artworkBoxes(pixels, 1800, 1800, 6, known)
    expect(regions).toHaveLength(2)
    const pattern = { ...(await demoPattern()), width: 300, height: 300 }
    for (const printLayout of ['whole', 'pages'] as const) {
      const doc = { ...emptyDocument(), patterns: [pattern], printLayout }
      const [plan] = documentPrintPlan(doc, [regions]).layouts
      expect(plan.tiles).toHaveLength(2)
      expect(plan.placements?.map((p) => [p.width, p.height])).toEqual([
        [130, 130],
        [130, 130],
      ])
    }
  },
)

it('keeps both facing cut edges on their own pieces inside a single millimetre', () => {
  const pixels = new Uint8ClampedArray(600 * 600 * 4).fill(255)
  const lines = [
    [60, 301],
    [304, 540],
  ].flatMap(([left, right]) => {
    for (let y = 60; y < 300; y++) {
      pixels[(y * 600 + left) * 4] = 0
      pixels[(y * 600 + right - 1) * 4] = 0
    }
    return edges([
      { x: left / 6, y: 10 },
      { x: right / 6, y: 10 },
      { x: right / 6, y: 50 },
      { x: left / 6, y: 50 },
    ])
  })
  const known = detectLines(lines, 100, 100).map((outline) => ({
    ...outlineBounds(outline),
    outline,
  }))
  expect(known).toHaveLength(2)
  const [a, b] = artworkBoxes(pixels, 600, 600, 6, known).sort(
    (a, b) => a.x - b.x,
  )
  expect(a.x + a.width).toBeCloseTo(301 / 6, 8)
  expect(b.x).toBeCloseTo(304 / 6, 8)
  expect([a.mask, b.mask]).toEqual([undefined, undefined])
})

it('keeps an offset piece whole after scaling and quarter-turns it if needed', async () => {
  const pattern = await demoPattern()
  const doc = {
    ...emptyDocument(),
    patterns: [pattern],
    scale: '125',
    heightScale: '80',
    linked: false,
    printLayout: 'whole' as const,
  }
  const {
    layouts: [layout],
  } = documentPrintPlan(doc, [[{ x: 60, y: 100, width: 200, height: 200 }]])
  expect(layout.tiles).toHaveLength(1)
  expect(layout.placements).toEqual([
    { x: 75, y: 80, width: 250, height: 160, dx: 0, dy: 0, rotated: true },
  ])
  expect(
    (await decodeProject(await encodeProject(doc))).document.printLayout,
  ).toBe('whole')
})

it('keeps three fitting squares intact even when splitting would save a sheet', async () => {
  const doc = {
    ...emptyDocument(),
    patterns: [{ ...(await demoPattern()), width: 900 }],
    printLayout: 'whole' as const,
  }
  const boxes = [
    [0, 300, 600].map((x) => ({ x, y: 0, width: 130, height: 130 })),
  ]
  expect(documentPrintPlan(doc, boxes).layouts[0].tiles).toHaveLength(3)
  const pages = documentPrintPlan({ ...doc, printLayout: 'pages' }, boxes)
    .layouts[0]
  expect(pages.tiles).toHaveLength(3)
  expect(pages.placements).toHaveLength(3)
})

it('packs distant pieces together and preserves overlap on oversized pieces', async () => {
  const doc = {
    ...emptyDocument(),
    patterns: [{ ...(await demoPattern()), width: 900 }],
    printLayout: 'whole' as const,
  }
  const boxes = [
    [
      { x: 0, y: 0, width: 340, height: 250 },
      { x: 510, y: 5, width: 60, height: 70 },
      { x: 800, y: 100, width: 60, height: 70 },
    ],
  ]
  const layout = documentPrintPlan(doc, boxes).layouts[0]
  expect(layout.tiles).toHaveLength(3)
  expect(layout.tiles[1].x).toBeCloseTo(185.9)
  expect(layout.placements?.[1].dy).toBe(layout.placements?.[2].dy)
})

it('keeps interior markings and nearby strokes with the outline but separates distant ink', () => {
  const pixels = new Uint8ClampedArray(100 * 80 * 4).fill(255)
  function dot(x: number, y: number) {
    pixels[(y * 100 + x) * 4] = 0
  }
  for (let i = 10; i <= 40; i++) {
    dot(i, 10)
    dot(i, 40)
    dot(10, i)
    dot(40, i)
  }
  dot(21, 25)
  dot(80, 35)
  const boxes = artworkBoxes(pixels, 100, 80, 1, [])
  expect(boxes).toHaveLength(2)
  expect(
    boxes.some((b) => b.x <= 10 && b.x + b.width >= 41 && b.width < 40),
  ).toBe(true)
  expect(
    artworkBoxes(pixels, 100, 80, 1, [{ x: 8, y: 8, width: 75, height: 38 }]),
  ).toHaveLength(1)
})

it('separates interlocking outlines without duplicating their shared bounding area', () => {
  const pixels = new Uint8ClampedArray(100 * 100 * 4).fill(255)
  for (let i = 0; i < 80; i++) {
    for (const [x, y] of [
      [5 + i, 5],
      [5, 5 + i],
      [5 + i, 84 - i],
      [15 + i, 94],
      [94, 15 + i],
      [15 + i, 94 - i],
    ])
      pixels[(y * 100 + x) * 4] = 0
  }
  const boxes = artworkBoxes(pixels, 100, 100, 1, [])
  expect(boxes).toHaveLength(2)
  expect(boxes.every((b) => b.mask?.length)).toBe(true)
})

it('fits exact printable A4 bounds and keeps the assembly map compact', async () => {
  const doc = {
    ...emptyDocument(),
    paper: 'A4' as const,
    printLayout: 'whole' as const,
    patterns: [await demoPattern()],
  }
  const boxes = Array.from({ length: 16 }, (_, i) => ({
    x: i * 300,
    y: 0,
    width: 277,
    height: 190,
  }))
  const plan = documentPrintPlan(doc, [boxes]).layouts[0]
  expect(plan.tiles).toHaveLength(16)
  expect(plan.rows).toBe(4)
  expect(plan.cols).toBe(4)
  expect(plan.placements?.every((p) => p.rotated)).toBe(true)
})

it('automatically uses portrait when a landscape map cannot fit the calibration square', async () => {
  const doc = {
    ...emptyDocument(),
    landscape: true,
    calibrationSize: '150',
    printLayout: 'pages' as const,
    patterns: [await demoPattern()],
  }
  const layout = documentPrintPlan(doc, [
    [{ x: 10, y: 10, width: 160, height: 240 }],
  ]).layouts[0]
  expect(layout.settings.landscape).toBe(false)
  expect(layout.tiles).toHaveLength(1)
})

it('never increases whole-mode sheet count and never splits a fitting piece across print boundaries', async () => {
  const pattern = await demoPattern()
  for (const paper of ['A4', 'Letter'] as const)
    for (const landscape of [false, true])
      for (const scale of ['65', '100', '142']) {
        const doc = {
          ...emptyDocument(),
          paper,
          landscape,
          scale,
          printLayout: 'whole' as const,
          patterns: [pattern],
        }
        const regions = Array.from({ length: 24 }, (_, i) => ({
          x: i * 310,
          y: 10,
          width: 35 + ((i * 47) % 220),
          height: 28 + ((i * 67) % 180),
        }))
        const whole = documentPrintPlan(doc, [regions]).layouts[0]
        const pages = documentPrintPlan({ ...doc, printLayout: 'pages' }, [
          regions,
        ]).layouts[0]
        expect(pages.tiles.length).toBeLessThanOrEqual(whole.tiles.length)
        for (const layout of [whole, pages]) {
          expect(new Set(layout.tiles.map((t) => t.label)).size).toBe(
            layout.tiles.length,
          )
          expect(layout.placements).toHaveLength(regions.length)
          for (const p of layout.placements!) {
            const w = p.rotated ? p.height : p.width,
              h = p.rotated ? p.width : p.height
            const hits = layout.tiles.filter(
              (t) =>
                p.dx < t.x + t.width - 1e-6 &&
                p.dy < t.y + t.height - 1e-6 &&
                p.dx + w > t.x + 1e-6 &&
                p.dy + h > t.y + 1e-6,
            )
            expect(hits.length).toBeGreaterThan(0)
            const fits = (a: number, b: number) =>
              a <= layout.printableWidth && b <= layout.printableHeight
            if (fits(w, h) || fits(h, w)) expect(hits).toHaveLength(1)
            for (const q of layout.placements!) {
              if (p === q) continue
              expect(
                p.dx + w <= q.dx + 1e-6 ||
                  p.dy + h <= q.dy + 1e-6 ||
                  q.dx + (q.rotated ? q.height : q.width) <= p.dx + 1e-6 ||
                  q.dy + (q.rotated ? q.width : q.height) <= p.dy + 1e-6,
              ).toBe(true)
            }
          }
        }
      }
})
