import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react'
import { useToast } from '../ui/Toast'
import { scaleValues } from '../../lib/scales'
import type { Participant, RoomSnapshot, Session } from '../../lib/types'

type Person = Pick<Participant, 'id' | 'name' | 'avatar'>

interface RoomContextValue {
  snap: RoomSnapshot
  session: Session
  deck: string[]
  person: (id: string) => Person
  run: <T>(action: () => Promise<T>, success?: string) => Promise<T | undefined>
}

const Ctx = createContext<RoomContextValue | null>(null)

export function RoomProvider({ snap, session, children }: { snap: RoomSnapshot; session: Session; children: ReactNode }) {
  const toast = useToast()
  const run = useCallback(
    async <T,>(action: () => Promise<T>, success?: string) => {
      try {
        const result = await action()
        if (success) toast({ title: success, tone: 'success' })
        return result
      } catch (error) {
        toast({ title: 'Не получилось', description: (error as Error).message, tone: 'danger' })
        return undefined
      }
    },
    [toast],
  )

  const value = useMemo<RoomContextValue>(() => {
    const people = new Map<string, Person>()
    for (const p of snap.formerParticipants) people.set(p.id, p)
    for (const p of snap.participants) people.set(p.id, p)
    return {
      snap,
      session,
      deck: scaleValues(snap.room.settings.scale, snap.room.settings.customScale),
      person: (id) => people.get(id) ?? { id, name: 'Бывший участник', avatar: 'preset:bubble' },
      run,
    }
  }, [snap, session, run])

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useRoomContext() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useRoomContext must be used inside RoomProvider')
  return ctx
}
