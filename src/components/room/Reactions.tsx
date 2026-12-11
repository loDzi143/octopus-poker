import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { SmilePlus } from 'lucide-react'
import Avatar from '../ui/Avatar'
import Button from '../ui/Button'
import { cn } from '../ui/cn'
import Tooltip from '../ui/Tooltip'
import { usePopover } from '../ui/usePopover'
import { backend } from '../../lib/backend'
import { REACTIONS, type Reaction } from '../../lib/types'
import { useRoomContext } from './RoomContext'

export function ReactionButton() {
  const { session, run } = useRoomContext()
  const [open, setOpen] = useState(false)
  const [pressed, setPressed] = useState<string | null>(null)
  const lastSent = useRef(0)
  const { anchorRef, panelRef, style } = usePopover(open, 'top-start', 10)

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
  }, [open, anchorRef, panelRef])

  const send = (emoji: string) => {
    const now = Date.now()
    if (now - lastSent.current < 180) return
    lastSent.current = now
    setPressed(emoji)
    window.setTimeout(() => setPressed((p) => (p === emoji ? null : p)), 450)
    void run(() => backend.sendReaction(session, emoji))
  }

  return (
    <>
      <span ref={(el) => void (anchorRef.current = el)} className="inline-flex">
        <Tooltip content="Реакции">
          <Button variant={open ? 'soft' : 'secondary'} size="icon" aria-label="Отправить реакцию" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="h-11 w-11 rounded-full">
            <SmilePlus className="h-5 w-5" />
          </Button>
        </Tooltip>
      </span>
      {open &&
        createPortal(
          <div ref={panelRef} style={style}>
            <div className="animate-pop-in grid grid-cols-4 gap-1 rounded-2xl border border-line bg-surface p-2 shadow-pop" style={{ transformOrigin: 'bottom left' }}>
              {REACTIONS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => send(emoji)}
                  aria-label={`Реакция ${emoji}`}
                  className={cn(
                    'flex h-11 w-11 items-center justify-center rounded-xl text-[24px] transition-transform duration-150 hover:scale-115 hover:bg-surface-2 active:scale-95',
                    emoji === '🐙' && 'bg-primary-soft hover:bg-primary-soft',
                    pressed === emoji && 'animate-wiggle',
                  )}
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}

interface Flying {
  reaction: Reaction
  x: number
  y: number
  drift: number[]
}

function origin(participantId: string) {
  for (const selector of [`[data-seat="${participantId}"] img`, `[data-participant-row="${participantId}"] img`]) {
    const el = document.querySelector(selector)
    const r = el?.getBoundingClientRect()
    if (r && r.width > 0 && r.bottom > 0 && r.top < window.innerHeight) return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
  }
  return { x: 56, y: window.innerHeight - 120 }
}

/** Renders reactions as bubbles rising from the author's seat with a tentacle-like sway. */
export function ReactionLayer() {
  const { session, person } = useRoomContext()
  const [items, setItems] = useState<Flying[]>([])

  useEffect(
    () =>
      backend.onReaction(session, (reaction) => {
        const { x, y } = origin(reaction.participantId)
        const side = Math.random() > 0.5 ? 1 : -1
        const drift = [10, -14, 12, -6].map((d, i) => d * side + (Math.random() - 0.5) * (6 + i * 4))
        setItems((list) => [...list.slice(-30), { reaction, x: x + (Math.random() - 0.5) * 16, y, drift }])
        window.setTimeout(() => setItems((list) => list.filter((f) => f.reaction.id !== reaction.id)), 2800)
      }),
    [session],
  )

  return createPortal(
    <div className="pointer-events-none fixed inset-0 z-[55] overflow-hidden" aria-live="polite">
      {items.map(({ reaction, x, y, drift }) => {
        const author = person(reaction.participantId)
        const octo = reaction.emoji === '🐙'
        return (
          <div key={reaction.id}>
            <span
              className="absolute rounded-full border-2 border-primary/60"
              style={{ left: x, top: y, width: octo ? 120 : 64, height: octo ? 120 : 64, animation: `ink-ring ${octo ? 1.1 : 0.8}s cubic-bezier(.2,.8,.2,1) both` }}
            />
            {octo && (
              <span
                className="absolute rounded-full bg-primary/15"
                style={{ left: x, top: y, width: 84, height: 84, animation: 'ink-ring 1.4s cubic-bezier(.2,.8,.2,1) 0.1s both' }}
              />
            )}
            <div
              className="absolute flex flex-col items-center"
              style={
                {
                  left: x,
                  top: y - 24,
                  '--dx1': `${drift[0]}px`,
                  '--dx2': `${drift[1]}px`,
                  '--dx3': `${drift[2]}px`,
                  '--dx4': `${drift[3]}px`,
                  animation: 'reaction-float 2.6s cubic-bezier(.3,.7,.4,1) both',
                } as CSSProperties
              }
            >
              <span className="block origin-bottom" style={{ animation: 'reaction-scale 2.6s cubic-bezier(.3,.7,.4,1) both' }}>
                <span className={cn('block leading-none drop-shadow-[0_6px_10px_rgb(30_10_80/0.25)]', octo ? 'animate-[wiggle_0.6s_ease-in-out_3] text-[30px]' : 'text-[26px]')}>{reaction.emoji}</span>
              </span>
              <span className="mt-2 flex items-center gap-1 rounded-full border border-line bg-surface/95 py-0.5 pr-2 pl-0.5 text-[11.5px] font-medium whitespace-nowrap text-ink shadow-soft backdrop-blur">
                <Avatar avatar={author.avatar} name={author.name} size={16} />
                {author.name}
              </span>
            </div>
          </div>
        )
      })}
    </div>,
    document.body,
  )
}
