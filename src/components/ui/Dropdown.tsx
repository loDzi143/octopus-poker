import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { cn } from './cn'
import { usePopover, type Placement } from './usePopover'

const CloseContext = createContext<() => void>(() => {})

export function Dropdown({
  trigger,
  children,
  placement = 'bottom-end',
  className,
  open: controlledOpen,
  onOpenChange,
}: {
  trigger: ReactNode
  children: ReactNode
  placement?: Placement
  className?: string
  open?: boolean
  onOpenChange?: (open: boolean) => void
}) {
  const [innerOpen, setInnerOpen] = useState(false)
  const open = controlledOpen ?? innerOpen
  const setOpen = (v: boolean) => {
    setInnerOpen(v)
    onOpenChange?.(v)
  }
  const { anchorRef, panelRef, style } = usePopover(open, placement)

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node
      if (!panelRef.current?.contains(t) && !anchorRef.current?.contains(t)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  return (
    <>
      <span ref={(el) => void (anchorRef.current = el)} className="inline-flex" onClick={() => setOpen(!open)}>
        {trigger}
      </span>
      {open &&
        createPortal(
          <div ref={panelRef} style={style}>
            <div role="menu" className={cn('animate-pop-in min-w-52 rounded-xl border border-line bg-surface p-1.5 shadow-pop', className)}>
              <CloseContext.Provider value={() => setOpen(false)}>{children}</CloseContext.Provider>
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}

export function DropdownItem({
  icon,
  children,
  onSelect,
  danger,
  disabled,
  hint,
}: {
  icon?: ReactNode
  children: ReactNode
  onSelect: () => void
  danger?: boolean
  disabled?: boolean
  hint?: ReactNode
}) {
  const close = useContext(CloseContext)
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      onClick={() => {
        close()
        onSelect()
      }}
      className={cn(
        'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13.5px] transition-colors disabled:opacity-40 [&_svg]:h-4 [&_svg]:w-4 [&_svg]:shrink-0',
        danger ? 'text-danger hover:bg-danger-soft' : 'text-ink hover:bg-surface-2 [&_svg]:text-muted',
      )}
    >
      {icon}
      <span className="flex-1">{children}</span>
      {hint && <span className="text-[12px] text-muted">{hint}</span>}
    </button>
  )
}

export function DropdownLabel({ children }: { children: ReactNode }) {
  return <div className="px-2.5 pt-1.5 pb-1 text-[11.5px] font-medium tracking-wide text-muted uppercase">{children}</div>
}

export function DropdownSeparator() {
  return <div className="-mx-1.5 my-1.5 h-px bg-line" />
}
