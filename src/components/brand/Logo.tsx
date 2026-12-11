import { cn } from '../ui/cn'

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('h-8 w-8', className)} aria-hidden>
      <rect width="32" height="32" rx="9.5" fill="var(--primary)" />
      <path d="M8.6 16.4a7.4 7.4 0 0 1 14.8 0v.6H8.6z" fill="#fff" />
      <g fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round">
        <path d="M10.2 17c-.2 3.6-1.7 5.6-3.9 6.1" />
        <path d="M14 17.4c0 3.4-.9 5.6-2.5 7" />
        <path d="M18 17.4c0 3.4.9 5.6 2.5 7" />
        <path d="M21.8 17c.2 3.6 1.7 5.6 3.9 6.1" />
      </g>
      <circle cx="13.3" cy="13.6" r="1.25" fill="var(--primary)" />
      <circle cx="18.7" cy="13.6" r="1.25" fill="var(--primary)" />
    </svg>
  )
}

export default function Logo({ compact, className }: { compact?: boolean; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark />
      {!compact && (
        <span className="text-[15.5px] font-semibold tracking-tight">
          Octopus <span className="font-normal text-muted">Poker</span>
        </span>
      )}
    </span>
  )
}
