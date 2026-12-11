export type Pt = [number, number]

function catmullRom(points: Pt[], steps = 16): Pt[] {
  const out: Pt[] = []
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i]
    const p1 = points[i]
    const p2 = points[i + 1]
    const p3 = points[i + 2] ?? p2
    for (let s = 0; s < steps; s++) {
      const t = s / steps
      const t2 = t * t
      const t3 = t2 * t
      const f = (a: number, b: number, c: number, d: number) =>
        0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3)
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])])
    }
  }
  out.push(points[points.length - 1])
  return out
}

/** Builds a tapered tentacle outline along a smooth centerline, plus sucker positions. */
export function tentacle(points: Pt[], baseWidth: number, tipWidth = 1.2) {
  const pts = catmullRom(points)
  const lengths = [0]
  for (let i = 1; i < pts.length; i++) lengths.push(lengths[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
  const total = lengths[lengths.length - 1]
  const left: Pt[] = []
  const right: Pt[] = []
  const suckers: { x: number; y: number; r: number }[] = []
  let nextSucker = baseWidth * 0.5

  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)]
    const b = pts[Math.min(pts.length - 1, i + 1)]
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    const nx = -(b[1] - a[1]) / len
    const ny = (b[0] - a[0]) / len
    const f = lengths[i] / total
    const w = tipWidth + (baseWidth - tipWidth) * Math.pow(1 - f, 1.1)
    left.push([p[0] + (nx * w) / 2, p[1] + (ny * w) / 2])
    right.push([p[0] - (nx * w) / 2, p[1] - (ny * w) / 2])
    if (lengths[i] >= nextSucker && f < 0.86) {
      suckers.push({ x: p[0] - nx * w * 0.2, y: p[1] - ny * w * 0.2, r: w * 0.15 })
      nextSucker += Math.max(w * 0.62, 5)
    }
  })

  const fmt = (p: Pt) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`
  const tipR = (tipWidth / 2).toFixed(1)
  const d =
    `M${fmt(left[0])}` +
    left.slice(1).map((p) => `L${fmt(p)}`).join('') +
    `A${tipR} ${tipR} 0 0 1 ${fmt(right[right.length - 1])}` +
    right
      .slice(0, -1)
      .reverse()
      .map((p) => `L${fmt(p)}`)
      .join('') +
    'Z'
  return { d, suckers }
}
