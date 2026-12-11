import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'

export type Placement = 'bottom-start' | 'bottom-end' | 'top-start' | 'top-end' | 'top' | 'bottom'

/** Positions a fixed, portaled panel next to an anchor and keeps it there on scroll/resize. */
export function usePopover(open: boolean, placement: Placement, gap = 8) {
  const anchorRef = useRef<HTMLElement | null>(null)
  const panelRef = useRef<HTMLDivElement | null>(null)
  const [style, setStyle] = useState<CSSProperties>({ position: 'fixed', top: -9999, left: -9999 })

  const update = useCallback(() => {
    const anchor = anchorRef.current
    if (!anchor) return
    const r = anchor.getBoundingClientRect()
    const panel = panelRef.current
    const pw = panel?.offsetWidth ?? 0
    const ph = panel?.offsetHeight ?? 0
    const vw = window.innerWidth
    const vh = window.innerHeight
    let side = placement.startsWith('top') ? 'top' : 'bottom'
    if (side === 'bottom' && r.bottom + gap + ph > vh - 8 && r.top - gap - ph > 8) side = 'top'
    if (side === 'top' && r.top - gap - ph < 8 && r.bottom + gap + ph < vh - 8) side = 'bottom'
    const top = side === 'top' ? r.top - gap - ph : r.bottom + gap
    let left = placement.endsWith('start') ? r.left : placement.endsWith('end') ? r.right - pw : r.left + r.width / 2 - pw / 2
    left = Math.min(Math.max(8, left), vw - pw - 8)
    setStyle({ position: 'fixed', top, left, zIndex: 60 })
  }, [placement, gap])

  useLayoutEffect(() => {
    if (!open) return
    update()
    const raf = requestAnimationFrame(update)
    return () => cancelAnimationFrame(raf)
  }, [open, update])

  useEffect(() => {
    if (!open) return
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, true)
    return () => {
      window.removeEventListener('resize', update)
      window.removeEventListener('scroll', update, true)
    }
  }, [open, update])

  return { anchorRef, panelRef, style }
}
