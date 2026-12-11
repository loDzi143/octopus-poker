import { cn } from './cn'

interface Option<T extends string> {
  value: T
  label: string
  description?: string
}

export default function Segmented<T extends string>({
  value,
  onChange,
  options,
  disabled,
  label,
}: {
  value: T
  onChange: (v: T) => void
  options: Option<T>[]
  disabled?: boolean
  label: string
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cn('grid gap-1 rounded-xl bg-surface-2 p-1', options.length === 2 ? 'grid-cols-2' : 'grid-cols-3', disabled && 'opacity-50')}>
      {options.map((o) => {
        const active = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={disabled}
            onClick={() => onChange(o.value)}
            className={cn(
              'rounded-[10px] px-3 py-2 text-left transition-all duration-150',
              active ? 'bg-surface text-ink shadow-soft' : 'text-ink-2 hover:text-ink',
            )}
          >
            <span className="block text-[13.5px] font-medium">{o.label}</span>
            {o.description && <span className="mt-0.5 block text-[12px] leading-snug text-muted">{o.description}</span>}
          </button>
        )
      })}
    </div>
  )
}
