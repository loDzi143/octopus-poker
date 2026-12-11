import type { Pt } from './tentacleShape'
import Tentacle from './Tentacle'

const curl: Pt[] = [
  [40, 4], [52, 18], [54, 38], [44, 52], [30, 54], [24, 44], [30, 36], [38, 40],
]

export default function FullScreenLoader({ label = 'Загружаем комнату' }: { label?: string }) {
  return (
    <div className="fixed inset-0 flex flex-col items-center justify-center gap-4 p-6" role="status" aria-live="polite">
      <svg viewBox="0 0 64 64" className="h-14 w-14 animate-[curl-spin_2.4s_cubic-bezier(.6,.1,.4,.9)_infinite]" aria-hidden>
        <Tentacle points={curl} width={12} />
      </svg>
      <p className="text-[13.5px] text-muted">{label}</p>
    </div>
  )
}
