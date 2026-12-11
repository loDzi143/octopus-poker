import type { ReactNode } from 'react'
import type { Pt } from './tentacleShape'
import Tentacle from './Tentacle'
import { cn } from '../ui/cn'

const curl: Pt[] = [
  [6, 118], [36, 104], [52, 76], [48, 48], [62, 30], [82, 34], [84, 54], [70, 60], [64, 50],
]

export function EmptyIllustration({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 140 120" className={cn('h-24 w-28', className)} aria-hidden>
      <rect x="70" y="30" width="44" height="62" rx="9" transform="rotate(10 92 61)" fill="var(--surface)" stroke="var(--line-strong)" strokeWidth="1.5" strokeDasharray="4 4" />
      <Tentacle points={curl} width={16} fill="var(--lilac)" suckerFill="rgb(255 255 255 / 0.4)" />
      <circle cx="118" cy="22" r="3" fill="none" stroke="var(--lavender)" strokeWidth="1.5" />
      <circle cx="128" cy="36" r="1.8" fill="none" stroke="var(--lavender)" strokeWidth="1.5" />
    </svg>
  )
}

export default function EmptyState({ title, description, action, className }: { title: string; description?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center px-6 py-10 text-center', className)}>
      <EmptyIllustration />
      <p className="mt-4 text-[15px] font-semibold">{title}</p>
      {description && <p className="mt-1 max-w-xs text-[13.5px] text-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}
