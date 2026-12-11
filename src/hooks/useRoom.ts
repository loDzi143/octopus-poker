import { useCallback, useEffect, useRef, useState } from 'react'
import { backend, BackendError } from '../lib/backend'
import type { PresenceState } from '../lib/backend/types'
import type { RoomSnapshot, Session } from '../lib/types'

export type RoomState =
  | { status: 'loading' }
  | { status: 'ready'; snapshot: RoomSnapshot }
  | { status: 'error'; error: BackendError }

const HEARTBEAT_MS = 8000
const NUDGE_MS = 3000

const presenceNow = (): PresenceState => (document.visibilityState === 'visible' ? 'active' : 'away')

/** True when every voter who is still online has voted, i.e. the server should auto-reveal now. */
function readyToReveal(s: RoomSnapshot) {
  if (!s.room.settings.autoReveal || s.round.status !== 'voting') return false
  const voters = s.participants.filter((p) => p.role !== 'observer' && p.presence !== 'offline')
  const voted = new Set(s.votes.map((v) => v.participantId))
  return voters.length > 0 && voters.every((p) => voted.has(p.id))
}

/** Subscribes to a room, keeps presence alive and recovers after connection loss. */
export function useRoom(session: Session) {
  const [state, setState] = useState<RoomState>({ status: 'loading' })
  const [online, setOnline] = useState(() => navigator.onLine)
  const sessionRef = useRef(session)
  sessionRef.current = session
  const latest = useRef<RoomSnapshot | null>(null)
  const lastNudge = useRef(0)

  useEffect(() => {
    setState({ status: 'loading' })
    return backend.subscribe(
      session,
      (snapshot) => {
        latest.current = snapshot
        setState({ status: 'ready', snapshot })
      },
      (error) => {
        if (error.code === 'network') return
        setState({ status: 'error', error })
      },
    )
  }, [session])

  const beat = useCallback((state: PresenceState) => {
    backend.heartbeat(sessionRef.current, state).catch((error: unknown) => {
      if (error instanceof BackendError && error.code !== 'network') setState({ status: 'error', error })
    })
  }, [])

  // Participants go offline by time alone (closed laptop, lost network), which writes nothing to the
  // server. Instead of waiting for the next — possibly throttled — heartbeat, ask the server to
  // re-check as soon as this client sees that everyone online has voted. The server re-validates.
  useEffect(() => {
    const nudge = () => {
      const s = latest.current
      if (!s || !readyToReveal(s) || Date.now() - lastNudge.current < 2000) return
      lastNudge.current = Date.now()
      beat(presenceNow())
    }
    nudge()
    const timer = window.setInterval(nudge, NUDGE_MS)
    return () => window.clearInterval(timer)
  }, [state, beat])

  useEffect(() => {
    const presence = presenceNow
    beat(presence())
    const timer = window.setInterval(() => beat(presence()), HEARTBEAT_MS)
    const onVisibility = () => beat(presence())
    const onHide = () => beat('offline')
    const onOnline = () => {
      setOnline(true)
      beat(presence())
    }
    const onOffline = () => setOnline(false)
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', onHide)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', onHide)
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [session, beat])

  return { state, online }
}
