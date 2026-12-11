import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { ArrowRight, LogIn } from 'lucide-react'
import EmptyState from '../components/brand/EmptyState'
import Logo from '../components/brand/Logo'
import FullScreenLoader from '../components/brand/FullScreenLoader'
import { RoomProvider } from '../components/room/RoomContext'
import RoomView from '../components/room/RoomView'
import ThemeToggle from '../components/ThemeToggle'
import Avatar from '../components/ui/Avatar'
import Button from '../components/ui/Button'
import { Field, Input } from '../components/ui/Field'
import Skeleton from '../components/ui/Skeleton'
import { useRoom } from '../hooks/useRoom'
import { backend } from '../lib/backend'
import { navigate } from '../lib/router'
import { forgetSession, lastName, rememberName, rememberedSession, saveSession, tabSession, type StoredSession } from '../lib/session'
import type { RoomPreview } from '../lib/types'

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex h-16 max-w-5xl items-center justify-between px-5 sm:h-20 sm:px-6">
        <button onClick={() => navigate({ name: 'home' })} aria-label="На главную" className="rounded-lg">
          <Logo />
        </button>
        <ThemeToggle />
      </header>
      {children}
    </div>
  )
}

function RoomSkeleton() {
  return (
    <div className="flex min-h-dvh flex-col">
      <div className="flex h-14 items-center gap-4 border-b border-line px-3 sm:h-16 sm:px-5">
        <Skeleton className="h-8 w-8 rounded-[10px]" />
        <Skeleton className="h-4 w-40" />
        <div className="flex-1" />
        <Skeleton className="h-10 w-32 rounded-xl" />
        <Skeleton className="h-9 w-9 rounded-full" />
      </div>
      <div className="flex flex-1">
        <div className="flex flex-1 flex-col items-center justify-center gap-8 p-8">
          <div className="flex gap-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="flex flex-col items-center gap-2">
                <Skeleton className="h-10 w-10 rounded-full" />
                <Skeleton className="h-3 w-14" />
              </div>
            ))}
          </div>
          <Skeleton className="h-52 w-full max-w-[620px] rounded-[30px]" />
        </div>
        <div className="hidden w-[340px] flex-col gap-3 border-l border-line p-5 lg:flex">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="flex items-center gap-3">
              <Skeleton className="h-9 w-9 rounded-full" />
              <Skeleton className="h-3.5 flex-1" />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function JoinGate({ code, onJoined }: { code: string; onJoined: (s: StoredSession) => void }) {
  const [preview, setPreview] = useState<RoomPreview | null | undefined>(undefined)
  const [name, setName] = useState(lastName)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const remembered = rememberedSession(code)

  useEffect(() => {
    backend.previewRoom(code).then(setPreview, () => setPreview(null))
  }, [code])

  async function join(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return setError('Как вас представить команде?')
    setLoading(true)
    try {
      const { inviteCode, ...session } = await backend.joinRoom(code, name)
      rememberName(name.trim())
      const stored = { ...session, inviteCode, name: name.trim(), roomName: preview?.name, savedAt: Date.now() }
      saveSession(stored)
      onJoined(stored)
    } catch (err) {
      setLoading(false)
      setError((err as Error).message)
    }
  }

  if (preview === undefined) return <FullScreenLoader label="Проверяем приглашение" />
  if (preview === null) {
    return (
      <Shell>
        <EmptyState
          className="pt-20"
          title="Комната не найдена"
          description="Ссылка устарела, или владелец создал новое приглашение. Попросите актуальную ссылку."
          action={
            <Button variant="primary" onClick={() => navigate({ name: 'home' })}>
              На главную
            </Button>
          }
        />
      </Shell>
    )
  }

  return (
    <Shell>
      <main className="animate-rise-in mx-auto max-w-md px-5 pt-6 pb-[max(7rem,env(safe-area-inset-bottom))] sm:px-6 sm:pt-16 sm:pb-20">
        <p className="text-[13px] font-medium text-primary-ink">Приглашение в комнату</p>
        <h1 className="mt-2 text-[32px] leading-tight font-semibold tracking-[-0.03em] text-balance">{preview.name}</h1>
        <p className="mt-2 text-[14.5px] text-muted">
          Ведущий — {preview.ownerName || 'не назначен'} · {preview.participantCount} {preview.participantCount === 1 ? 'участник' : 'участников'}
        </p>

        {remembered && (
          <button
            onClick={() => onJoined(remembered)}
            className="group mt-8 flex w-full items-center gap-3 rounded-2xl border border-line bg-surface p-3 pr-4 text-left transition-colors hover:border-primary/50"
          >
            {remembered.avatar && <Avatar avatar={remembered.avatar} name={remembered.name} size={40} />}
            <span className="flex-1">
              <span className="block text-[14.5px] font-medium">Продолжить как {remembered.name}</span>
              <span className="block text-[12.5px] text-muted">Восстановить прежнюю сессию на этом устройстве</span>
            </span>
            <ArrowRight className="h-4 w-4 text-muted transition-transform group-hover:translate-x-0.5" />
          </button>
        )}

        <form onSubmit={join} className="mt-8 flex flex-col gap-4">
          {remembered && <p className="text-[12px] font-medium tracking-wide text-muted uppercase">Или войти как новый участник</p>}
          <Field label="Ваше имя" error={error}>
            {(id) => (
              <Input
                id={id}
                value={name}
                maxLength={32}
                autoFocus={!remembered}
                onChange={(e) => {
                  setName(e.target.value)
                  setError('')
                }}
                placeholder="Например, Octopus"
                invalid={!!error}
              />
            )}
          </Field>
          <Button type="submit" variant={remembered ? 'secondary' : 'primary'} size="lg" loading={loading} icon={<LogIn className="h-[18px] w-[18px]" />}>
            Присоединиться
          </Button>
          <p className="text-[12.5px] text-muted">Аватарку мы подберём автоматически — поменять её можно в профиле.</p>
        </form>
      </main>
    </Shell>
  )
}

function ConnectedRoom({ session, onLost }: { session: StoredSession; onLost: (reason: 'removed' | 'session' | 'not_found') => void }) {
  const { state, online } = useRoom(session)

  useEffect(() => {
    if (state.status === 'error' && ['removed', 'session', 'not_found'].includes(state.error.code)) {
      onLost(state.error.code as 'removed' | 'session' | 'not_found')
    }
  }, [state, onLost])

  if (state.status !== 'ready') return <RoomSkeleton />
  return (
    <RoomProvider snap={state.snapshot} session={session}>
      <RoomView online={online} />
    </RoomProvider>
  )
}

export default function RoomPage({ code }: { code: string }) {
  const [session, setSession] = useState<StoredSession | null>(() => tabSession(code))
  const [lost, setLost] = useState<'removed' | 'session' | 'not_found' | null>(null)

  if (lost === 'removed') {
    return (
      <Shell>
        <EmptyState
          className="pt-20"
          title="Вы больше не в этой комнате"
          description="Ведущий удалил вас из комнаты или вы вышли из неё в другой вкладке."
          action={
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => navigate({ name: 'home' })}>
                На главную
              </Button>
              <Button variant="primary" onClick={() => setLost(null)}>
                Войти снова
              </Button>
            </div>
          }
        />
      </Shell>
    )
  }

  if (!session) {
    return (
      <JoinGate
        code={code}
        onJoined={(s) => {
          saveSession({ ...s, savedAt: Date.now() })
          setLost(null)
          setSession(s)
        }}
      />
    )
  }

  return (
    <ConnectedRoom
      key={session.token}
      session={session}
      onLost={(reason) => {
        forgetSession(session.roomId)
        setSession(null)
        if (reason === 'removed') setLost('removed')
      }}
    />
  )
}
