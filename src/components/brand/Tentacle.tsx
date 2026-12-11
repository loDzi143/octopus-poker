import { useMemo } from 'react'
import { tentacle, type Pt } from './tentacleShape'

export default function Tentacle({
  points,
  width,
  fill = 'var(--primary)',
  suckerFill = 'rgb(255 255 255 / 0.28)',
  suckers = true,
  className,
}: {
  points: Pt[]
  width: number
  fill?: string
  suckerFill?: string
  suckers?: boolean
  className?: string
}) {
  const shape = useMemo(() => tentacle(points, width), [points, width])
  return (
    <g className={className}>
      <path d={shape.d} fill={fill} />
      {suckers && shape.suckers.map((s, i) => <circle key={i} cx={s.x} cy={s.y} r={s.r} fill={suckerFill} />)}
    </g>
  )
}
