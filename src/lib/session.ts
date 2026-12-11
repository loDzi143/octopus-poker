import type { Session } from './types'

export interface StoredSession extends Session {
  inviteCode: string
  name: string
  roomName?: string
  avatar?: string
  savedAt: number
}

const REMEMBERED = 'octopus-poker:sessions'
const TAB = 'octopus-poker:tab-sessions'

function read(storage: Storage, key: string): StoredSession[] {
  try {
    return JSON.parse(storage.getItem(key) ?? '[]') as StoredSession[]
  } catch {
    return []
  }
}
function write(storage: Storage, key: string, list: StoredSession[]) {
  storage.setItem(key, JSON.stringify(list.slice(0, 20)))
}

/** Session bound to this tab — restored automatically after reloads or dropped connections. */
export function tabSession(inviteCode: string) {
  return read(sessionStorage, TAB).find((s) => s.inviteCode === inviteCode) ?? null
}

/** Last session on this device — offered as "continue as …" when opening the link in a new tab. */
export function rememberedSession(inviteCode: string) {
  return read(localStorage, REMEMBERED).find((s) => s.inviteCode === inviteCode) ?? null
}

export function saveSession(session: StoredSession) {
  for (const [storage, key] of [[sessionStorage, TAB], [localStorage, REMEMBERED]] as const) {
    write(storage, key, [session, ...read(storage, key).filter((s) => s.roomId !== session.roomId)])
  }
}

export function forgetSession(roomId: string) {
  for (const [storage, key] of [[sessionStorage, TAB], [localStorage, REMEMBERED]] as const) {
    write(storage, key, read(storage, key).filter((s) => s.roomId !== roomId))
  }
}

export function recentRooms() {
  return read(localStorage, REMEMBERED)
}

export function lastName() {
  return localStorage.getItem('octopus-poker:last-name') ?? ''
}
export function rememberName(name: string) {
  localStorage.setItem('octopus-poker:last-name', name)
}
