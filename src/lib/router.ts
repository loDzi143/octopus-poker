import { useEffect, useState } from 'react'

const EVENT = 'octopus:navigate'

export type Route = { name: 'home' } | { name: 'create' } | { name: 'room'; code: string }

function parse(): Route {
  const params = new URLSearchParams(window.location.search)
  const code = params.get('room')
  if (code) return { name: 'room', code: code.toLowerCase() }
  if (params.has('new')) return { name: 'create' }
  return { name: 'home' }
}

export function navigate(route: Route, replace = false) {
  const url = new URL(window.location.href)
  url.search = route.name === 'room' ? `?room=${route.code}` : route.name === 'create' ? '?new' : ''
  url.hash = ''
  window.history[replace ? 'replaceState' : 'pushState'](null, '', url)
  window.dispatchEvent(new Event(EVENT))
}

export function useRoute() {
  const [route, setRoute] = useState(parse)
  useEffect(() => {
    const update = () => setRoute(parse())
    window.addEventListener('popstate', update)
    window.addEventListener(EVENT, update)
    return () => {
      window.removeEventListener('popstate', update)
      window.removeEventListener(EVENT, update)
    }
  }, [])
  return route
}

export function inviteUrl(code: string) {
  return `${window.location.origin}${window.location.pathname}?room=${code}`
}

/** Accepts a full invite link or a bare code. */
export function extractInviteCode(input: string) {
  const value = input.trim()
  if (!value) return ''
  try {
    const url = new URL(value)
    return (url.searchParams.get('room') ?? '').toLowerCase()
  } catch {
    return value.replace(/[^a-z0-9]/gi, '').toLowerCase()
  }
}
