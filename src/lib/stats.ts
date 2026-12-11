import { numericValue } from './scales'

export interface VoteGroup {
  value: string
  participantIds: string[]
}

export interface RoundStats {
  voted: number
  skipped: number
  groups: VoteGroup[]
  average: string | null
  median: string | null
  min: string | null
  max: string | null
  consensus: boolean
  /** Deck value closest to the median, used as the default final estimate. */
  suggestion: string | null
}

function formatNumber(n: number) {
  return Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, '')
}

export function computeStats(votes: { participantId: string; value: string | null }[], deck: string[]): RoundStats {
  const cast = votes.filter((v): v is { participantId: string; value: string } => v.value !== null)
  const skipped = votes.length - cast.length
  const order = (value: string) => {
    const i = deck.indexOf(value)
    return i === -1 ? deck.length : i
  }

  const groupMap = new Map<string, string[]>()
  for (const v of cast) groupMap.set(v.value, [...(groupMap.get(v.value) ?? []), v.participantId])
  const groups = [...groupMap.entries()]
    .map(([value, participantIds]) => ({ value, participantIds }))
    .sort((a, b) => order(a.value) - order(b.value))

  const estimable = cast.filter((v) => v.value !== '?')
  const empty: RoundStats = { voted: cast.length, skipped, groups, average: null, median: null, min: null, max: null, consensus: false, suggestion: null }
  if (!estimable.length) return empty

  const allNumeric = estimable.every((v) => numericValue(v.value) !== null)
  const consensus = new Set(estimable.map((v) => v.value)).size === 1 && estimable.length > 1

  if (allNumeric) {
    const nums = estimable.map((v) => numericValue(v.value)!).sort((a, b) => a - b)
    const avg = nums.reduce((s, n) => s + n, 0) / nums.length
    const mid = Math.floor(nums.length / 2)
    const median = nums.length % 2 ? nums[mid] : (nums[mid - 1] + nums[mid]) / 2
    const deckNums = deck.map((d) => ({ d, n: numericValue(d) })).filter((x): x is { d: string; n: number } => x.n !== null)
    const suggestion = deckNums.length
      ? deckNums.reduce((best, x) => (Math.abs(x.n - median) < Math.abs(best.n - median) ? x : best)).d
      : null
    const toLabel = (n: number) => deck.find((d) => numericValue(d) === n) ?? formatNumber(n)
    return {
      ...empty,
      average: formatNumber(avg),
      median: formatNumber(median),
      min: toLabel(nums[0]),
      max: toLabel(nums[nums.length - 1]),
      consensus,
      suggestion,
    }
  }

  // Ordinal scales (T-shirt sizes, custom labels): statistics over deck positions.
  const idx = estimable.map((v) => order(v.value)).sort((a, b) => a - b)
  const at = (i: number) => deck[Math.min(Math.max(Math.round(i), 0), deck.length - 1)] ?? null
  const avgIdx = idx.reduce((s, n) => s + n, 0) / idx.length
  const mid = Math.floor(idx.length / 2)
  const medIdx = idx.length % 2 ? idx[mid] : (idx[mid - 1] + idx[mid]) / 2
  return {
    ...empty,
    average: at(avgIdx),
    median: at(medIdx),
    min: at(idx[0]),
    max: at(idx[idx.length - 1]),
    consensus,
    suggestion: at(medIdx),
  }
}
