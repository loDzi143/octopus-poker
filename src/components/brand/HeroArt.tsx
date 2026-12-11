import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import type { Pt } from './tentacleShape'
import Tentacle from './Tentacle'
import { cn } from '../ui/cn'

const front: Pt[] = [
  [560, 470], [470, 452], [360, 440], [250, 438], [160, 420], [108, 372], [100, 312], [122, 268], [160, 258], [180, 284], [168, 310], [144, 308], [140, 292],
]
const back: Pt[] = [
  [560, 230], [500, 210], [452, 160], [448, 104], [476, 72], [508, 82], [510, 112], [490, 120], [480, 106],
]
const ghost: Pt[] = [
  [-30, 330], [30, 300], [62, 240], [56, 176], [30, 150], [8, 168], [16, 190], [32, 186],
]

const cards = [
  { value: '2', rotate: -21, x: -132, y: 34 },
  { value: '3', rotate: -7, x: -46, y: 6 },
  { value: '5', rotate: 7, x: 44, y: 4 },
  { value: '8', rotate: 21, x: 130, y: 30 },
]

interface Motion {
  /** Max bend per joint, radians. */
  amp: number
  /** Wave speed, radians per second. */
  speed: number
  /** Phase lag between neighbouring joints. */
  lag: number
  /** Extra tightening of the curled tip, radians at the very end. */
  curl: number
  phase: number
}

function rotate([x, y]: Pt, a: number): Pt {
  const c = Math.cos(a)
  const s = Math.sin(a)
  return [x * c - y * s, x * s + y * c]
}

/**
 * Bends the centerline as a kinematic chain: each joint turns a little, the turns accumulate
 * toward the tip, so segment lengths and the curl shape survive while the arm ripples.
 */
function bend(points: Pt[], t: number, m: Motion): Pt[] {
  const out: Pt[] = [points[0]]
  let angle = 0
  const n = points.length - 1
  for (let i = 1; i <= n; i++) {
    const s = i / n
    angle += m.amp * Math.sin(t * m.speed - i * m.lag + m.phase) + m.curl * s * s * s * Math.sin(t * m.speed * 0.45 + m.phase) / n
    const seg: Pt = [points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]]
    const [dx, dy] = rotate(seg, angle)
    const prev = out[i - 1]
    out.push([prev[0] + dx, prev[1] + dy])
  }
  return out
}

function useClock() {
  const [t, setT] = useState(0)
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let raf = 0
    const start = performance.now()
    const tick = (now: number) => {
      setT((now - start) / 1000)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])
  return t
}

function LiveTentacle({ points, motion, ...rest }: { points: Pt[]; motion: Motion } & Omit<Parameters<typeof Tentacle>[0], 'points'>) {
  const t = useClock()
  return <Tentacle points={bend(points, t, motion)} {...rest} />
}

/** Card that is picked on its own after the deal; afterwards the visitor can pick any card. */
const INITIAL_PICK = 2
const ART_WIDTH = 520

export default function HeroArt() {
  const rootRef = useRef<HTMLDivElement>(null)
  // Cards are sized in design pixels; the layer is scaled so the fan fits narrow screens.
  const [scale, setScale] = useState(1)
  const [picked, setPicked] = useState<number | null>(null)

  useLayoutEffect(() => {
    const el = rootRef.current
    if (!el) return
    const measure = () => setScale(Math.min(1, el.clientWidth / ART_WIDTH))
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => setPicked((p) => (p === null ? INITIAL_PICK : p)), 1000)
    return () => window.clearTimeout(timer)
  }, [])

  return (
    <div ref={rootRef} className="relative mx-auto aspect-[520/480] w-full max-w-[540px] select-none" aria-hidden>
      <svg viewBox="0 0 520 480" className="pointer-events-none absolute inset-0 h-full w-full overflow-visible">
        <g className="hero-tentacle-in" style={{ transformOrigin: '560px 230px', animationDelay: '80ms' }}>
          <LiveTentacle points={back} width={30} fill="var(--lilac)" suckerFill="rgb(255 255 255 / 0.35)" motion={{ amp: 0.035, speed: 1.1, lag: 0.7, curl: 0.9, phase: 1.2 }} />
        </g>
        <g className="hero-tentacle-in" style={{ transformOrigin: '-30px 330px', animationDelay: '220ms' }} opacity="0.55">
          <LiveTentacle points={ghost} width={18} fill="var(--lilac)" suckers={false} motion={{ amp: 0.045, speed: 0.8, lag: 0.8, curl: 1.1, phase: 2.6 }} />
        </g>
        <circle className="hero-bubble" style={{ animationDuration: '7s' }} cx="420" cy="300" r="6" fill="none" stroke="var(--lavender)" strokeWidth="1.5" />
        <circle className="hero-bubble" style={{ animationDuration: '8.5s', animationDelay: '2.4s' }} cx="440" cy="270" r="3.5" fill="none" stroke="var(--lavender)" strokeWidth="1.5" />
        <circle className="hero-bubble" style={{ animationDuration: '9s', animationDelay: '4.2s' }} cx="70" cy="80" r="4" fill="none" stroke="var(--lavender)" strokeWidth="1.5" />
      </svg>

      <div className="absolute top-[47%] left-1/2 h-0 w-0" style={{ transform: `scale(${scale})` }}>
        {cards.map((c, i) => {
          const selected = picked === i
          return (
            <div
              key={c.value}
              className="hero-deal absolute"
              style={{ '--x': `${c.x}px`, '--y': `${c.y}px`, '--r': `${c.rotate}deg`, left: -58, top: -150, animationDelay: `${160 + i * 90}ms` } as CSSProperties}
            >
              <div className="hero-float" style={{ animationDelay: `${1.1 + i * 0.55}s`, animationDuration: `${5.2 + i * 0.6}s` }}>
                {/* One element owns the lift, so selection, hover and release never fight over the transform. */}
                <div
                  onClick={() => setPicked(i)}
                  className={cn(
                    'group relative flex h-[168px] w-[116px] cursor-pointer items-center justify-center rounded-[18px] border will-change-transform',
                    'transition-[translate,background-color,border-color,color] duration-[600ms] ease-[cubic-bezier(.22,1,.36,1)]',
                    selected
                      ? '-translate-y-5 border-primary bg-primary text-white'
                      : 'translate-y-0 border-line bg-surface text-ink [@media(hover:hover)]:hover:-translate-y-2.5 [@media(hover:hover)]:hover:border-primary/50',
                  )}
                >
                  {/* Shadows cross-fade as two layers instead of interpolating different box-shadows. */}
                  <span className={cn('pointer-events-none absolute inset-0 rounded-[18px] shadow-pop transition-opacity duration-[600ms] ease-[cubic-bezier(.22,1,.36,1)]', selected && 'opacity-0')} />
                  <span
                    className={cn(
                      'pointer-events-none absolute inset-0 rounded-[18px] shadow-[0_24px_48px_-16px_rgb(80_40_180/0.55)] transition-opacity duration-[600ms] ease-[cubic-bezier(.22,1,.36,1)]',
                      !selected && 'opacity-0',
                    )}
                  />
                  <span className="relative text-[56px] leading-none font-semibold tracking-tight tabular">{c.value}</span>
                </div>
              </div>
            </div>
          )
        })}
      </div>

      <svg viewBox="0 0 520 480" className="pointer-events-none absolute inset-0 h-full w-full overflow-visible">
        <g className="hero-tentacle-in" style={{ transformOrigin: '560px 470px' }}>
          <LiveTentacle points={front} width={40} motion={{ amp: 0.013, speed: 0.95, lag: 0.6, curl: 1.6, phase: 0 }} />
        </g>
      </svg>
    </div>
  )
}
