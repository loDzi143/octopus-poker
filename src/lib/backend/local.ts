/**
 * Local real-time adapter: persists to localStorage and syncs every open tab
 * through BroadcastChannel. Used until a Supabase project is configured, and
 * handy for offline development. Swap via src/lib/backend/index.ts.
 */
import type { Reaction, RoomSnapshot, Session } from '../types'
import * as server from './server'
import { BackendError, type Backend } from './types'

const KEY = 'octopus-poker:db:v1'
const CHANNEL = 'octopus-poker:v1'
const REACTION_TTL_MS = 4000

type Message = { type: 'db' } | { type: 'reaction'; reaction: Reaction }

function load(): server.DB {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as server.DB) : server.emptyDB()
  } catch {
    return server.emptyDB()
  }
}

export function createLocalBackend(): Backend {
  const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(CHANNEL) : null
  const dbListeners = new Set<() => void>()
  const reactionListeners = new Set<(r: Reaction) => void>()

  const notifyDb = () => dbListeners.forEach((l) => l())
  const deliverReaction = (r: Reaction) => reactionListeners.forEach((l) => l(r))

  channel?.addEventListener('message', (e: MessageEvent<Message>) => {
    if (e.data.type === 'db') notifyDb()
    if (e.data.type === 'reaction') deliverReaction(e.data.reaction)
  })
  window.addEventListener('storage', (e) => {
    if (e.key === KEY) notifyDb()
  })

  function mutate<T>(fn: (db: server.DB, now: number) => T): Promise<T> {
    try {
      const db = load()
      const result = fn(db, Date.now())
      try {
        localStorage.setItem(KEY, JSON.stringify(db))
      } catch {
        throw new BackendError('invalid', 'Не удалось сохранить данные: хранилище браузера переполнено')
      }
      notifyDb()
      channel?.postMessage({ type: 'db' } satisfies Message)
      return Promise.resolve(result)
    } catch (error) {
      return Promise.reject(error)
    }
  }

  return {
    kind: 'local',
    createRoom: (input) => mutate((db, now) => server.createRoom(db, input, now)),
    previewRoom: async (code) => server.previewRoom(load(), code),
    joinRoom: (code, name) => mutate((db, now) => server.joinRoom(db, code, name, now)),
    subscribe(session, onSnapshot, onError) {
      let last = ''
      const emit = () => {
        try {
          const snapshot: RoomSnapshot = server.buildSnapshot(load(), session.token, Date.now())
          const serialized = JSON.stringify(snapshot)
          if (serialized !== last) {
            last = serialized
            onSnapshot(snapshot)
          }
        } catch (error) {
          onError(error instanceof BackendError ? error : new BackendError('network', String(error)))
        }
      }
      emit()
      dbListeners.add(emit)
      // Presence is time-based, so re-evaluate periodically even without writes.
      const timer = window.setInterval(emit, 3000)
      return () => {
        dbListeners.delete(emit)
        window.clearInterval(timer)
      }
    },
    heartbeat: (s, state) => mutate((db, now) => server.heartbeat(db, s.token, state, now)),
    castVote: (s, value) => mutate((db, now) => server.castVote(db, s.token, value, now)),
    retractVote: (s) => mutate((db) => server.retractVote(db, s.token)),
    reveal: (s) => mutate((db, now) => server.revealRound(db, s.token, now)),
    restartRound: (s, topic) => mutate((db, now) => server.restartRound(db, s.token, topic, now)),
    revote: (s) => mutate((db, now) => server.revoteRound(db, s.token, now)),
    setTopic: (s, topic) => mutate((db, now) => server.setTopic(db, s.token, topic, now)),
    updateRoom: (s, patch) => mutate((db, now) => server.updateRoom(db, s.token, patch, now)),
    regenerateInvite: (s) => mutate((db, now) => server.regenerateInvite(db, s.token, now)),
    updateParticipant: (s, id, patch) => mutate((db) => server.updateParticipant(db, s.token, id, patch)),
    removeParticipant: (s, id) => mutate((db, now) => server.removeParticipant(db, s.token, id, now)),
    transferOwnership: (s, id) => mutate((db) => server.transferOwnership(db, s.token, id)),
    updateProfile: (s, patch) => mutate((db) => server.updateProfile(db, s.token, patch)),
    async uploadAvatar(_s: Session, file: Blob) {
      // Local mode keeps the already-resized image inline; Supabase mode uploads to Storage.
      return await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result))
        reader.onerror = () => reject(new BackendError('invalid', 'Не удалось прочитать файл'))
        reader.readAsDataURL(file)
      })
    },
    leave: (s) => mutate((db, now) => server.leave(db, s.token, now)),
    async sendReaction(s, emoji) {
      const reaction = server.authorizeReaction(load(), s.token, emoji, Date.now())
      deliverReaction(reaction)
      channel?.postMessage({ type: 'reaction', reaction } satisfies Message)
    },
    onReaction(session, listener) {
      const subscribedAt = Date.now()
      // Ephemeral: never replay reactions sent before this subscription or delivered late.
      const filtered = (r: Reaction) => {
        if (r.roomId !== session.roomId) return
        if (r.sentAt < subscribedAt - 500 || Date.now() - r.sentAt > REACTION_TTL_MS) return
        listener(r)
      }
      reactionListeners.add(filtered)
      return () => reactionListeners.delete(filtered)
    },
  }
}
