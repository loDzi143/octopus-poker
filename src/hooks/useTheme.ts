import { useEffect, useState } from 'react'

export type Theme = 'light' | 'dark'
export type ThemePreference = Theme | 'system'

const KEY = 'octopus-poker:theme'
const media = typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)') : null

function readPreference(): ThemePreference {
  try {
    const saved = localStorage.getItem(KEY)
    return saved === 'light' || saved === 'dark' ? saved : 'system'
  } catch {
    return 'system'
  }
}

let preference: ThemePreference = typeof window === 'undefined' ? 'system' : readPreference()
const listeners = new Set<() => void>()

const resolve = (): Theme => (preference === 'system' ? (media?.matches ? 'dark' : 'light') : preference)

function apply() {
  document.documentElement.classList.toggle('dark', resolve() === 'dark')
  listeners.forEach((l) => l())
}

if (typeof window !== 'undefined') {
  apply()
  // Follow the OS/browser theme live until the user picks one explicitly.
  media?.addEventListener('change', () => preference === 'system' && apply())
  // Keep other tabs in sync with an explicit choice.
  window.addEventListener('storage', (e) => {
    if (e.key === KEY) {
      preference = readPreference()
      apply()
    }
  })
}

export function setThemePreference(next: ThemePreference) {
  preference = next
  try {
    if (next === 'system') localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, next)
  } catch {
    /* storage unavailable: still apply for this session */
  }
  apply()
}

export function useTheme() {
  const [, rerender] = useState(0)
  useEffect(() => {
    const l = () => rerender((n) => n + 1)
    listeners.add(l)
    return () => void listeners.delete(l)
  }, [])
  const theme = resolve()
  return {
    theme,
    preference,
    setPreference: setThemePreference,
    toggle: () => setThemePreference(theme === 'dark' ? 'light' : 'dark'),
  }
}
