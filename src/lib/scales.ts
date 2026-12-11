import type { ScaleKind } from './types'

export const SKIP = '__skip__'

export interface ScaleDefinition {
  kind: ScaleKind
  label: string
  hint: string
  values: string[]
}

export const SCALES: ScaleDefinition[] = [
  { kind: 'fibonacci', label: 'Fibonacci', hint: 'Классика для story points', values: ['1', '2', '3', '5', '8'] },
  { kind: 'modified', label: 'Modified Fibonacci', hint: 'Округлённые крупные значения', values: ['0', '½', '1', '2', '3', '5', '8', '13', '20', '40', '100'] },
  { kind: 'tshirt', label: 'T-shirt sizes', hint: 'Относительный размер задачи', values: ['XS', 'S', 'M', 'L', 'XL', 'XXL'] },
  { kind: 'powers', label: 'Powers of 2', hint: 'Удвоение сложности', values: ['0', '1', '2', '4', '8', '16', '32', '64'] },
  { kind: 'custom', label: 'Своя шкала', hint: 'Значения через запятую', values: [] },
]

export function scaleValues(kind: ScaleKind, custom: string[]): string[] {
  if (kind === 'custom') return custom.length ? custom : ['1', '2', '3']
  return SCALES.find((s) => s.kind === kind)!.values
}

export function parseCustomScale(input: string): string[] {
  const seen = new Set<string>()
  return input
    .split(/[,;\n]/)
    .map((v) => v.trim().slice(0, 6))
    .filter((v) => v && !seen.has(v) && seen.add(v))
    .slice(0, 20)
}

export function numericValue(value: string): number | null {
  if (value === '½') return 0.5
  if (value === '¼') return 0.25
  const n = Number(value.replace(',', '.'))
  return Number.isFinite(n) ? n : null
}
