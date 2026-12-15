import { DEFAULT_SETTINGS, emptyDocument } from './document'
import type { DocumentSettings } from './document'
import { documentLayouts } from './project-file'
import { CALIBRATION_PRESETS } from './calibration'
import { alignmentOff, type AlignmentChoices } from './alignment'

export type HighlightColors = {
  printedSheets: string
  sourcePages: string
  namedPieces: string
}
export type Preferences = {
  version: 1
  projectsFolder?: string
  defaults: DocumentSettings
  colors: HighlightColors
  highlightPages: boolean
  snapPages: boolean
  alignment: AlignmentChoices
}
export const DEFAULT_COLORS: HighlightColors = {
  printedSheets: '#bd6800',
  sourcePages: '#1968d0',
  namedPieces: '#8a32b1',
}
export function defaultPreferences(): Preferences {
  return {
    version: 1,
    defaults: { ...DEFAULT_SETTINGS },
    colors: { ...DEFAULT_COLORS },
    highlightPages: false,
    snapPages: true,
    alignment: { ...alignmentOff },
  }
}
export function validatePreferences(input: unknown): Preferences {
  let p = input as Preferences
  const invalid = () => {
    throw new Error(
      'Preferences contain invalid settings. Check the measurements and colors.',
    )
  }
  if (
    !p ||
    p.version !== 1 ||
    !p.defaults ||
    !p.colors ||
    typeof p.highlightPages !== 'boolean' ||
    typeof p.snapPages !== 'boolean'
  )
    invalid()
  if (!Object.hasOwn(p.defaults, 'printCuts'))
    p = {
      ...p,
      defaults: { ...p.defaults, printCuts: p.defaults.guideStyle !== 'none' },
    }
  if (
    p.projectsFolder !== undefined &&
    (typeof p.projectsFolder !== 'string' || p.projectsFolder.length > 4000)
  )
    invalid()
  const alignment = p.alignment === undefined ? alignmentOff : p.alignment
  if (
    !alignment ||
    typeof alignment.arrange !== 'boolean' ||
    typeof alignment.trim !== 'boolean' ||
    typeof alignment.overlap !== 'boolean'
  )
    invalid()
  for (const [key, initial] of Object.entries(DEFAULT_SETTINGS))
    if (typeof p.defaults[key as keyof DocumentSettings] !== typeof initial)
      invalid()
  if (
    !['mm', 'cm', 'in', 'ft'].includes(p.defaults.unit) ||
    !['corners', 'crosses', 'dashed', 'none'].includes(p.defaults.guideStyle)
  )
    invalid()
  if (!Number.isInteger(p.defaults.guideDarkness / 5)) invalid()
  if (
    !Number.isFinite(p.defaults.guideDarkness) ||
    p.defaults.guideDarkness < 10 ||
    p.defaults.guideDarkness > 100
  )
    invalid()
  if (
    p.defaults.scale !== '100' ||
    p.defaults.heightScale !== '100' ||
    ![1, 2, 4].includes(p.defaults.guideSize)
  )
    invalid()
  for (const value of [
    p.defaults.margin,
    p.defaults.overlap,
    p.defaults.calibrationSize,
  ])
    if (!value.trim() || !Number.isFinite(Number(value))) invalid()
  const preset = CALIBRATION_PRESETS.find(
    (item) => item.value === p.defaults.calibrationPreset,
  )
  if (!preset && p.defaults.calibrationPreset !== 'custom') invalid()
  if (
    preset &&
    Math.abs(Number(p.defaults.calibrationSize) - preset.mm) > 0.0001
  )
    invalid()
  for (const key of Object.keys(DEFAULT_COLORS) as (keyof HighlightColors)[])
    if (
      typeof p.colors[key] !== 'string' ||
      !/^#[a-f\d]{6}$/i.test(p.colors[key])
    )
      invalid()
  for (const key of Object.keys(DEFAULT_SETTINGS) as (keyof DocumentSettings)[])
    if (
      typeof p.defaults[key] === 'string' &&
      String(p.defaults[key]).length > 80
    )
      invalid()
  documentLayouts({
    ...emptyDocument(),
    ...p.defaults,
    patterns: [
      {
        name: 'Preferences validation',
        bytes: new Uint8Array(),
        preview: '',
        width: 100,
        height: 100,
      },
    ],
  })
  // Whitelist fields rather than letting additional JSON properties enter state.
  return {
    version: 1,
    defaults: Object.fromEntries(
      Object.keys(DEFAULT_SETTINGS).map((key) => [
        key,
        p.defaults[key as keyof DocumentSettings],
      ]),
    ) as DocumentSettings,
    colors: {
      printedSheets: p.colors.printedSheets.toLowerCase(),
      sourcePages: p.colors.sourcePages.toLowerCase(),
      namedPieces: p.colors.namedPieces.toLowerCase(),
    },
    highlightPages: p.highlightPages,
    snapPages: p.snapPages,
    ...(p.projectsFolder ? { projectsFolder: p.projectsFolder } : {}),
    alignment: {
      trim: alignment.trim,
      arrange: alignment.arrange,
      overlap: alignment.overlap,
    },
  }
}
