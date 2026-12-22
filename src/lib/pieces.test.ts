import { expect, it } from 'vitest'
import { pieceFragments } from './pieces'
import type { Pattern } from './pattern'
import type { PatternPiece } from './document'

it('maps a named piece crossing source pages into clipped fragments with positions inside the piece', () => {
  const pattern = {
    width: 200,
    height: 100,
    parts: [
      { page: 16, x: 0, y: 0, width: 100, height: 100 },
      { page: 17, x: 100, y: 0, width: 100, height: 100 },
    ],
  } as Pattern
  const piece: PatternPiece = {
    id: 'belly',
    name: 'Belly',
    patternIndex: 0,
    notes: '',
    region: { x: 80, y: 20, width: 50, height: 60 },
  }
  expect(pieceFragments(piece, pattern)).toEqual([
    {
      sourcePage: 16,
      sourceRegion: { x: 80, y: 20, width: 20, height: 60 },
      piecePosition: { x: 0, y: 0 },
    },
    {
      sourcePage: 17,
      sourceRegion: { x: 0, y: 20, width: 30, height: 60 },
      piecePosition: { x: 20, y: 0 },
    },
  ])
  expect(
    pieceFragments(
      { ...piece, region: { x: 200, y: 0, width: 10, height: 10 } },
      pattern,
    ),
  ).toEqual([])
})

it('uses the first source page and clips a piece crossing the left boundary when parts are absent', () => {
  const pattern = {
    width: 100,
    height: 100,
    sourcePages: [16, 17],
  } as Pattern
  const piece: PatternPiece = {
    id: 'edge',
    name: 'Edge',
    patternIndex: 0,
    notes: '',
    region: { x: -10, y: 20, width: 30, height: 40 },
  }

  expect(pieceFragments(piece, pattern)).toEqual([
    {
      sourcePage: 16,
      sourceRegion: { x: 0, y: 20, width: 20, height: 40 },
      piecePosition: { x: 10, y: 0 },
    },
  ])
})
