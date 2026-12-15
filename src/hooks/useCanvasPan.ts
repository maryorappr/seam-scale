import { useRef } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'

export function useCanvasPan(active: boolean) {
  const drag = useRef<{
    id: number
    x: number
    y: number
    left: number
    top: number
  } | null>(null)
  function end(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id === event.pointerId) drag.current = null
  }
  return {
    onPointerDownCapture(event: PointerEvent<HTMLDivElement>) {
      if ((!active || event.button !== 0) && event.button !== 1) return
      if (drag.current) return
      event.preventDefault()
      event.stopPropagation()
      const stage = event.currentTarget
      stage.focus({ preventScroll: true })
      stage.setPointerCapture(event.pointerId)
      drag.current = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        left: stage.scrollLeft,
        top: stage.scrollTop,
      }
    },
    onPointerMove(event: PointerEvent<HTMLDivElement>) {
      const start = drag.current
      if (start?.id !== event.pointerId) return
      event.currentTarget.scrollTo(
        start.left + start.x - event.clientX,
        start.top + start.y - event.clientY,
      )
    },
    onPointerUp: end,
    onPointerCancel: end,
    onLostPointerCapture: end,
    onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
      if (!active || event.target !== event.currentTarget) return
      const movement = {
        ArrowLeft: [-40, 0],
        ArrowRight: [40, 0],
        ArrowUp: [0, -40],
        ArrowDown: [0, 40],
      }[event.key]
      if (!movement) return
      event.preventDefault()
      event.currentTarget.scrollBy(movement[0], movement[1])
    },
  }
}
