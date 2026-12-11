import { useState, type FormEvent } from 'react'
import { ArrowRight, ArrowUpRight, Plus } from 'lucide-react'
import HeroArt from '../components/brand/HeroArt'
import Logo from '../components/brand/Logo'
import ThemeToggle from '../components/ThemeToggle'
import Avatar from '../components/ui/Avatar'
import Button from '../components/ui/Button'
import { Input } from '../components/ui/Field'
import { backend, backendStatus } from '../lib/backend'
import { extractInviteCode, navigate } from '../lib/router'
import { recentRooms } from '../lib/session'

export default function Home() {
  const [invite, setInvite] = useState('')
  const [error, setError] = useState('')
  const [checking, setChecking] = useState(false)
  const recent = recentRooms().slice(0, 3)

  async function join(e: FormEvent) {
    e.preventDefault()
    const code = extractInviteCode(invite)
    if (!code) return setError('Вставьте ссылку-приглашение или код комнаты')
    setChecking(true)
    const preview = await backend.previewRoom(code).catch(() => null)
    setChecking(false)
    if (!preview) return setError('Комната с таким приглашением не найдена')
    navigate({ name: 'room', code })
  }

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-hidden">
      <header className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-5 sm:h-20 sm:px-6">
        <Logo />
        <ThemeToggle />
      </header>

      <main className="mx-auto grid w-full max-w-6xl flex-1 content-center items-center gap-6 px-5 pt-2 pb-10 sm:gap-10 sm:px-6 sm:pt-4 sm:pb-16 lg:grid-cols-[1.02fr_1fr] lg:gap-6 lg:pt-10">
        <section className="animate-rise-in max-w-xl">
          <h1 className="text-[38px] leading-[1.05] font-semibold tracking-[-0.035em] text-balance sm:text-[56px] lg:text-[62px]">
            Оценивайте задачи <span className="text-primary">вместе</span>
          </h1>
          <p className="mt-5 max-w-md text-[16px] leading-relaxed text-ink-2 sm:mt-6 sm:text-[17px]">
            Соберите команду в одной комнате, голосуйте одновременно и находите общее понимание сложности задач
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3 sm:mt-9">
            <Button variant="primary" size="lg" icon={<Plus className="h-[18px] w-[18px]" />} onClick={() => navigate({ name: 'create' })}>
              Создать комнату
            </Button>
          </div>

          <form onSubmit={join} className="mt-8 max-w-md sm:mt-10">
            <label htmlFor="invite" className="text-[13px] font-medium text-ink-2">
              Есть приглашение?
            </label>
            <div className="mt-2 flex gap-2">
              <Input
                id="invite"
                value={invite}
                onChange={(e) => {
                  setInvite(e.target.value)
                  setError('')
                }}
                placeholder="Ссылка или код комнаты"
                invalid={!!error}
                autoComplete="off"
              />
              <Button type="submit" variant="secondary" className="h-11" loading={checking} aria-label="Присоединиться">
                {!checking && <ArrowRight className="h-[18px] w-[18px]" />}
              </Button>
            </div>
            {error && <p className="mt-2 text-[12.5px] text-danger">{error}</p>}
          </form>

          {recent.length > 0 && (
            <div className="mt-8">
              <p className="text-[12px] font-medium tracking-wide text-muted uppercase">Недавние комнаты</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {recent.map((s) => (
                  <button
                    key={s.roomId}
                    onClick={() => navigate({ name: 'room', code: s.inviteCode })}
                    className="group inline-flex items-center gap-2 rounded-full border border-line bg-surface py-1 pr-3 pl-1 text-[13px] transition-colors hover:border-line-strong"
                  >
                    {s.avatar && <Avatar avatar={s.avatar} name={s.name} size={24} />}
                    <span className="max-w-40 truncate font-medium">{s.roomName ?? s.inviteCode}</span>
                    <ArrowUpRight className="h-3.5 w-3.5 text-muted transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>

        <HeroArt />
      </main>

      {backendStatus.kind === 'local' && backendStatus.reason !== 'forced' && backendStatus.reason !== 'not_configured' && (
        <div className="mx-auto w-full max-w-6xl px-5 pb-[max(6.5rem,env(safe-area-inset-bottom))] sm:px-6">
          <p className="rounded-xl bg-warning-soft px-4 py-3 text-[13px] leading-relaxed text-warning">
            <span className="font-semibold">Локальный режим.</span>{' '}
            {backendStatus.reason === 'schema'
              ? 'Supabase подключён, но схема ещё не создана — выполните supabase/migrations/…_octopus_poker.sql в SQL Editor и обновите страницу.'
              : backendStatus.reason === 'auth'
                ? 'Включите Anonymous Sign-ins в Supabase → Authentication → Sign In / Providers и обновите страницу.'
                : 'Supabase сейчас недоступен.'}{' '}
            Пока комнаты синхронизируются только между вкладками этого браузера.
          </p>
        </div>
      )}

    </div>
  )
}
