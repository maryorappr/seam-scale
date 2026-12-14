export const UNITS = {
  mm: { label: 'Millimeters', mm: 1 },
  cm: { label: 'Centimeters', mm: 10 },
  in: { label: 'Inches', mm: 25.4 },
  ft: { label: 'Feet', mm: 304.8 },
} as const
export type Unit = keyof typeof UNITS
export const fromMm = (value: number, unit: Unit) => value / UNITS[unit].mm
export const toMm = (value: number, unit: Unit) => value * UNITS[unit].mm
export function measurement(value: number, unit: Unit): string {
  return `${fromMm(value, unit).toFixed(unit === 'in' || unit === 'ft' ? 3 : 1)} ${unit}`
}
