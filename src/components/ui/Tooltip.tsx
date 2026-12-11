import { useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { usePopover, type Placement } from './usePopover'

export default function Tooltip({ content, children, placement = 'top' }: { content: ReactNode; children: ReactNode; placement?: Placement }) {
  const [open, setOpen] = useState(false)
  const timer = useRef<number>(0)
  const { anchorRef, panelRef, style } = usePopover(open, placement, 6)
  const show = () => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setOpen(true), 280)
  }
  const hide = () => {
    window.clearTimeout(timer.current)
    setOpen(false)
  }
  return (
    <span
      ref={(el) => void (anchorRef.current = el)}
      className="inline-flex"
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocus={show}
      onBlur={hide}
      onMouseDown={hide}
    >
      {children}
      {open &&
        content &&
        createPortal(
          <div ref={panelRef} style={style} role="tooltip" className="pointer-events-none">
            <div className="animate-pop-in max-w-60 rounded-lg bg-ink px-2.5 py-1.5 text-[12px] leading-snug font-medium text-bg shadow-pop">{content}</div>
          </div>,
          document.body,
        )}
    </span>
  )
}
