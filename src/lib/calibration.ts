export const DEFAULT_CALIBRATION_MM = 50.8
export const CALIBRATION_PRESETS = [
  { value: '2in', label: '2 in × 2 in', mm: 50.8 },
  { value: '1in', label: '1 in × 1 in', mm: 25.4 },
  { value: '3in', label: '3 in × 3 in', mm: 76.2 },
  { value: '5cm', label: '5 cm × 5 cm', mm: 50 },
  { value: '10cm', label: '10 cm × 10 cm', mm: 100 },
] as const
export function calibrationLabel(mm: number): string {
  const preset = CALIBRATION_PRESETS.find(
    (item) => Math.abs(item.mm - mm) < 1e-8,
  )
  return (
    preset?.label ?? `${Number(mm.toFixed(3))} mm × ${Number(mm.toFixed(3))} mm`
  )
}
