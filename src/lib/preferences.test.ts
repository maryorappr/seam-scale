import { expect, test } from 'vitest'
import { defaultPreferences, validatePreferences } from './preferences'

test('preferences whitelist fields and keep factory settings independent', () => {
  const draft = defaultPreferences()
  draft.defaults.unit = 'in'
  draft.colors.sourcePages = '#FF1100'
  const saved = validatePreferences({
    ...draft,
    defaults: { ...draft.defaults, pieces: ['bad'] },
  })
  expect(saved.defaults).toEqual(draft.defaults)
  expect(saved.colors.sourcePages).toBe('#ff1100')
  expect(defaultPreferences().defaults.unit).toBe('mm')
})
test('preferences reject unknown versions, invalid colors and unusable print settings', () => {
  const p = defaultPreferences()
  for (const input of [
    null,
    {},
    { ...p, version: 2 },
    { ...p, colors: { ...p.colors, sourcePages: 'red' } },
    ...[
      { margin: '0' },
      { overlap: '1000' },
      { overlap: '' },
      { scale: '125' },
      { unit: 'x' },
      { guideDarkness: 120 },
      { calibrationSize: 'NaN' },
      { calibrationSize: '30' },
    ].map((fields) => ({ ...p, defaults: { ...p.defaults, ...fields } })),
  ])
    expect(() => validatePreferences(input)).toThrow()
})
