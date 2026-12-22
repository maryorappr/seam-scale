import type { Settings } from './layout'

export type CanvasPoint = { x: number; y: number }

export function pointDistance(
  a: CanvasPoint,
  b: CanvasPoint,
  xScale = 1,
  yScale = xScale,
) {
  return Math.hypot((b.x - a.x) * xScale, (b.y - a.y) * yScale)
}

export function scaleToDistance(
  a: CanvasPoint,
  b: CanvasPoint,
  settings: Pick<Settings, 'scale' | 'scaleY'>,
  targetMm: number,
) {
  const { scale, scaleY = scale } = settings
  if (
    [a.x, a.y, b.x, b.y, scale, scaleY].some((n) => !Number.isFinite(n)) ||
    scale <= 0 ||
    scaleY <= 0
  )
    throw Error('Choose finite points and positive width and height scales.')
  const current = pointDistance(a, b, scale, scaleY)
  if (!Number.isFinite(current) || current < 0.001)
    throw Error('Choose two distinct points.')
  if (!Number.isFinite(targetMm) || targetMm <= 0)
    throw Error('Enter a positive target distance.')
  const multiplier = targetMm / current
  const x = scale * multiplier
  const y = scaleY * multiplier
  if ([x, y].some((n) => n < 0.05 - 1e-12 || n > 5 + 1e-12))
    throw Error(
      'The new width and height scales must each be between 5% and 500%.',
    )
  const percent = (n: number) => String(Math.min(500, Math.max(5, n * 100)))
  return { scale: percent(x), heightScale: percent(y) }
}
