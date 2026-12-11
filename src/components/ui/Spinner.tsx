import { cn } from './cn'

/** Curling-tentacle spinner. */
export default function Spinner({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cn('animate-[curl-spin_0.9s_linear_infinite]', className)} aria-hidden>
      <path d="M12 3a9 9 0 1 1-8.5 6" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" opacity=".9" />
      <path d="M3.5 9c1-2 3-2.5 4.2-1.4" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" opacity=".9" />
    </svg>
  )
}
