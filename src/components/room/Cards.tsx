import { cn } from '../ui/cn'

function Curl({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden>
      <path d="M4 36c12-2 20-10 20-20 0-6-4-9-8-8-3 .8-4 4-2 6s5 1 5-2" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" />
    </svg>
  )
}

export function DeckCard({
  value,
  selected,
  disabled,
  onClick,
}: {
  value: string
  selected: boolean
  disabled?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={selected}
      aria-label={`Оценка ${value}`}
      className={cn(
        'group relative flex aspect-[17/25] min-w-[42px] max-w-[68px] flex-1 flex-col items-center justify-center overflow-hidden rounded-[15px] border transition-[transform,background-color,border-color,box-shadow,color] duration-200 ease-[cubic-bezier(.2,.8,.2,1)] disabled:cursor-not-allowed disabled:opacity-40 sm:aspect-auto sm:h-[112px] sm:w-[76px] sm:max-w-none sm:flex-none sm:shrink-0',
        selected
          ? '-translate-y-4 border-primary bg-primary text-white shadow-[0_20px_32px_-14px_rgb(90_50_200/0.65)]'
          : 'border-line bg-surface text-ink shadow-soft hover:-translate-y-1.5 hover:border-primary/50 hover:shadow-pop active:translate-y-0',
      )}
    >
      <span className={cn('font-semibold tracking-tight tabular', value.length > 2 ? 'text-[20px] sm:text-[26px]' : 'text-[28px] sm:text-[36px]')}>{value}</span>
      {selected && <Curl className="absolute -right-1 -bottom-1 h-9 w-9 text-white/25" />}
    </button>
  )
}

export type SlotState = 'empty' | 'hidden' | 'revealed' | 'missing'

export function SeatCard({ state, value, delay = 0, highlight }: { state: SlotState; value?: string; delay?: number; highlight?: boolean }) {
  const base = 'h-[60px] w-[42px] rounded-[10px]'
  if (state === 'empty' || state === 'missing') {
    return <div className={cn(base, 'border-[1.5px] border-dashed', state === 'missing' ? 'border-line opacity-60' : 'border-line-strong')} />
  }
  const revealed = state === 'revealed'
  return (
    <div className={cn(base, 'animate-card-drop [perspective:600px]')}>
      <div
        className="relative h-full w-full transition-transform duration-[650ms] ease-[cubic-bezier(.3,1.3,.5,1)] [transform-style:preserve-3d]"
        style={{ transform: revealed ? 'rotateY(0deg)' : 'rotateY(180deg)', transitionDelay: revealed ? `${delay}ms` : '0ms' }}
      >
        <div
          className={cn(
            'absolute inset-0 flex items-center justify-center rounded-[10px] border text-[19px] font-semibold tabular [backface-visibility:hidden]',
            highlight ? 'border-primary bg-primary-soft text-primary-ink' : 'border-line bg-surface text-ink shadow-soft',
            (value?.length ?? 0) > 2 && 'text-[14px]',
          )}
        >
          {value}
        </div>
        <div className="card-back absolute inset-0 rounded-[10px] shadow-soft [backface-visibility:hidden] [transform:rotateY(180deg)]" />
      </div>
    </div>
  )
}
