import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Eye, History, Users } from 'lucide-react'
import Avatar from '../ui/Avatar'
import { cn } from '../ui/cn'
import ConfirmModal from '../ui/ConfirmModal'
import Modal from '../ui/Modal'
import { useToast } from '../ui/Toast'
import { backend } from '../../lib/backend'
import { navigate } from '../../lib/router'
import { forgetSession, saveSession } from '../../lib/session'
import type { RoomSnapshot } from '../../lib/types'
import { ROLE_LABEL } from '../../lib/types'
import Hand from './Hand'
import HistoryPanel from './HistoryPanel'
import ParticipantsPanel from './ParticipantsPanel'
import ProfileModal from './ProfileModal'
import { ReactionButton, ReactionLayer } from './Reactions'
import ResultsBoard from './Results'
import { useRoomContext } from './RoomContext'
import SettingsModal from './SettingsModal'
import Table from './Table'
import TopBar from './TopBar'

function Sidebar() {
  const { snap } = useRoomContext()
  const [tab, setTab] = useState<'people' | 'history'>('people')
  const tabs = [
    { id: 'people' as const, label: 'Участники', icon: Users, count: snap.participants.length },
    { id: 'history' as const, label: 'История', icon: History, count: snap.history.length },
  ]
  return (
    <div className="flex h-full flex-col">
      <div role="tablist" className="flex gap-1 px-4 pt-4 pb-3">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              'flex h-9 flex-1 items-center justify-center gap-2 rounded-lg text-[13.5px] font-medium transition-colors',
              tab === t.id ? 'bg-surface-2 text-ink' : 'text-muted hover:text-ink',
            )}
          >
            <t.icon className="h-4 w-4" />
            {t.label}
            <span className="text-[12px] text-muted tabular">{t.count}</span>
          </button>
        ))}
      </div>
      <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto pb-4 lg:pb-24">{tab === 'people' ? <ParticipantsPanel /> : <HistoryPanel />}</div>
    </div>
  )
}

/** Turns snapshot diffs into gentle notifications. */
function useRoomEvents(snap: RoomSnapshot) {
  const toast = useToast()
  const prev = useRef<RoomSnapshot | null>(null)
  useEffect(() => {
    const before = prev.current
    prev.current = snap
    if (!before) return
    const known = new Set(before.participants.map((p) => p.id))
    for (const p of snap.participants) {
      if (!known.has(p.id) && p.id !== snap.me.id) toast({ title: `${p.name} в комнате`, icon: <Avatar avatar={p.avatar} name={p.name} size={18} /> })
    }
    if (before.round.id === snap.round.id && before.round.status === 'voting' && snap.round.status === 'revealed') {
      toast({ title: 'Карты открыты', description: snap.round.revealedBy === 'auto' ? 'Все активные участники проголосовали.' : undefined, icon: <Eye /> })
    }
    if (before.round.id === snap.round.id && before.round.status === 'revealed' && snap.round.status === 'voting') {
      toast({ title: 'Переголосование', description: 'Раунд открыт заново — выберите карту ещё раз.' })
    }
    if (before.round.id !== snap.round.id) toast({ title: `Раунд ${snap.round.number}`, description: 'Новое голосование началось — выбирайте карту.' })
    if (before.me.role !== snap.me.role) toast({ title: `Ваша роль: ${ROLE_LABEL[snap.me.role].toLowerCase()}`, tone: 'success' })
  }, [snap, toast])
}

export default function RoomView({ online }: { online: boolean }) {
  const { snap, session, run } = useRoomContext()
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [leaveOpen, setLeaveOpen] = useState(false)
  const [panelOpen, setPanelOpen] = useState(false)
  // The side panel starts exactly under the invite button in the top bar.
  const [asideWidth, setAsideWidth] = useState(380)
  const revealed = snap.round.status === 'revealed'
  useRoomEvents(snap)

  // Keep the stored session and URL in sync with the current invite and profile.
  useEffect(() => {
    saveSession({ ...session, inviteCode: snap.room.inviteCode, name: snap.me.name, avatar: snap.me.avatar, roomName: snap.room.name, savedAt: Date.now() })
    const url = new URL(window.location.href)
    if (url.searchParams.get('room') !== snap.room.inviteCode) {
      url.search = `?room=${snap.room.inviteCode}`
      window.history.replaceState(null, '', url)
    }
  }, [session, snap.room.inviteCode, snap.room.name, snap.me.name, snap.me.avatar])

  useEffect(() => {
    document.title = `${snap.room.name} · Octopus Poker`
    return () => void (document.title = 'Octopus Poker')
  }, [snap.room.name])

  return (
    <div className="flex min-h-dvh flex-col lg:h-dvh">
      <TopBar online={online} onSettings={() => setSettingsOpen(true)} onProfile={() => setProfileOpen(true)} onLeave={() => setLeaveOpen(true)} onPanel={() => setPanelOpen(true)} onInviteEdge={setAsideWidth} />

      <div className="flex min-h-0 flex-1">
        <main className="flex min-w-0 flex-1 flex-col">
          <div className="scrollbar-thin flex min-h-0 flex-1 flex-col overflow-y-auto">
            <div className="my-auto w-full">{revealed ? <ResultsBoard key={snap.round.id} /> : <Table />}</div>
          </div>
          <div className="sticky bottom-0 z-20 border-t border-line bg-surface/90 backdrop-blur-md">
            <div className="pb-safe mx-auto flex max-w-6xl items-end gap-3 pt-3 pl-3 pr-20 sm:gap-4 sm:pl-6 lg:pr-6">
              <div className="shrink-0 pb-1">
                <ReactionButton />
              </div>
              {!revealed && (
                <div className="animate-rise-in min-w-0 flex-1">
                  <Hand />
                </div>
              )}
            </div>
          </div>
        </main>
        <aside className="hidden w-[var(--aside-w)] shrink-0 border-l border-line bg-surface lg:block" style={{ '--aside-w': `${Math.max(340, asideWidth)}px` } as CSSProperties}>
          <Sidebar />
        </aside>
      </div>

      <Modal open={panelOpen} onClose={() => setPanelOpen(false)} title={snap.room.name}>
        <div className="-mx-5 sm:-mx-6 sm:-mb-6">
          <Sidebar />
        </div>
      </Modal>
      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <ProfileModal open={profileOpen} onClose={() => setProfileOpen(false)} />
      <ConfirmModal
        open={leaveOpen}
        onClose={() => setLeaveOpen(false)}
        title="Покинуть комнату?"
        description={
          snap.me.role === 'owner'
            ? 'Владение перейдёт к модератору или самому давнему участнику. Вернуться можно по ссылке-приглашению.'
            : 'Вы исчезнете из списка участников. Вернуться можно по ссылке-приглашению.'
        }
        confirmLabel="Покинуть"
        danger
        onConfirm={async () => {
          const ok = await run(() => backend.leave(session))
          if (ok !== undefined) {
            forgetSession(session.roomId)
            navigate({ name: 'home' })
          }
        }}
      />
      <ReactionLayer />
    </div>
  )
}
