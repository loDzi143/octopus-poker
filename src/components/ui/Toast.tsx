import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { CircleAlert, CircleCheck, Info, X } from 'lucide-react'
import { cn } from './cn'

type Tone = 'default' | 'success' | 'danger'
interface ToastItem {
  id: number
  title: string
  description?: string
  tone: Tone
  icon?: ReactNode
}

type ToastFn = (t: { title: string; description?: string; tone?: Tone; icon?: ReactNode }) => void
const ToastContext = createContext<ToastFn>(() => {})

export function useToast() {
  return useContext(ToastContext)
}

let nextId = 1

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const dismiss = useCallback((id: number) => setItems((list) => list.filter((t) => t.id !== id)), [])
  const toast = useCallback<ToastFn>(
    ({ title, description, tone = 'default', icon }) => {
      const id = nextId++
      setItems((list) => [...list.slice(-3), { id, title, description, tone, icon }])
      window.setTimeout(() => dismiss(id), tone === 'danger' ? 5200 : 3200)
    },
    [dismiss],
  )

  return (
    <ToastContext.Provider value={toast}>
      {children}
      {createPortal(
        <div className="pointer-events-none fixed top-4 right-4 left-4 z-[70] flex flex-col items-end gap-2 sm:left-auto" aria-live="polite">
          {items.map((t) => (
            <div
              key={t.id}
              className="animate-toast-in pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl border border-line bg-surface py-3 pr-2.5 pl-3.5 shadow-pop"
            >
              <span className={cn('mt-0.5 [&_svg]:h-[18px] [&_svg]:w-[18px]', t.tone === 'success' ? 'text-success' : t.tone === 'danger' ? 'text-danger' : 'text-primary')}>
                {t.icon ?? (t.tone === 'success' ? <CircleCheck /> : t.tone === 'danger' ? <CircleAlert /> : <Info />)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[13.5px] font-medium text-ink">{t.title}</p>
                {t.description && <p className="mt-0.5 text-[12.5px] text-muted">{t.description}</p>}
              </div>
              <button onClick={() => dismiss(t.id)} aria-label="Закрыть" className="rounded-md p-1 text-muted hover:bg-surface-2 hover:text-ink">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>,
        document.body,
      )}
    </ToastContext.Provider>
  )
}
