import { SCALES, scaleValues } from '../lib/scales'
import type { ScaleKind } from '../lib/types'
import { cn } from './ui/cn'
import { Input } from './ui/Field'

export default function ScalePicker({
  scale,
  custom,
  onScale,
  onCustom,
  disabled,
}: {
  scale: ScaleKind
  custom: string
  onScale: (s: ScaleKind) => void
  onCustom: (v: string) => void
  disabled?: boolean
}) {
  return (
    <div className="flex flex-col gap-2">
      <div role="radiogroup" aria-label="Шкала оценки" className="grid gap-2 sm:grid-cols-2">
        {SCALES.map((s) => {
          const active = s.kind === scale
          const sample = s.kind === 'custom' ? [] : scaleValues(s.kind, []).filter((v) => v !== '?').slice(0, 7)
          return (
            <button
              key={s.kind}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={disabled}
              onClick={() => onScale(s.kind)}
              className={cn(
                'rounded-xl border px-3.5 py-3 text-left transition-all duration-150 disabled:cursor-not-allowed disabled:opacity-50',
                active ? 'border-primary bg-primary-soft/60 ring-4 ring-primary/10' : 'border-line bg-surface hover:border-line-strong',
              )}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="text-[14px] font-medium">{s.label}</span>
                <span className={cn('h-4 w-4 rounded-full border-2 transition-colors', active ? 'border-primary bg-primary shadow-[inset_0_0_0_2.5px_var(--surface)]' : 'border-line-strong')} />
              </span>
              <span className="mt-1.5 block truncate font-mono text-[12px] text-muted">{sample.length ? sample.join(' · ') : s.hint}</span>
            </button>
          )
        })}
      </div>
      {scale === 'custom' && (
        <Input value={custom} onChange={(e) => onCustom(e.target.value)} placeholder="Например: 1, 2, 4, 8, ☕" disabled={disabled} aria-label="Значения своей шкалы" />
      )}
    </div>
  )
}
