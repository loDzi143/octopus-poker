import { useState, type FormEvent, type ReactNode } from 'react'
import { ArrowLeft } from 'lucide-react'
import Logo from '../components/brand/Logo'
import ScalePicker from '../components/ScalePicker'
import ThemeToggle from '../components/ThemeToggle'
import Button from '../components/ui/Button'
import { Field, Input } from '../components/ui/Field'
import Segmented from '../components/ui/Segmented'
import Switch from '../components/ui/Switch'
import { useToast } from '../components/ui/Toast'
import { backend } from '../lib/backend'
import { navigate } from '../lib/router'
import { parseCustomScale, scaleValues } from '../lib/scales'
import { lastName, rememberName, saveSession } from '../lib/session'
import type { RevealPolicy, ScaleKind, SettingsPolicy } from '../lib/types'

function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <section className="grid gap-4 border-t border-line py-7 first:border-t-0 first:pt-0 md:grid-cols-[200px_1fr] md:gap-8">
      <div>
        <h2 className="text-[14.5px] font-semibold">{title}</h2>
        {description && <p className="mt-1 text-[13px] leading-relaxed text-muted">{description}</p>}
      </div>
      <div className="flex flex-col gap-4">{children}</div>
    </section>
  )
}

export default function CreateRoom() {
  const toast = useToast()
  const [roomName, setRoomName] = useState('')
  const [ownerName, setOwnerName] = useState(lastName)
  const [scale, setScale] = useState<ScaleKind>('fibonacci')
  const [custom, setCustom] = useState('1, 2, 3, 5, 8')
  const [revealPolicy, setRevealPolicy] = useState<RevealPolicy>('owner')
  const [settingsPolicy, setSettingsPolicy] = useState<SettingsPolicy>('owner')
  const [autoReveal, setAutoReveal] = useState(true)
  const [taskTitles, setTaskTitles] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [loading, setLoading] = useState(false)

  const customScale = parseCustomScale(custom)
  const deck = scaleValues(scale, customScale)
  const errors = {
    roomName: !roomName.trim() ? 'Введите название комнаты' : '',
    ownerName: !ownerName.trim() ? 'Как вас представить команде?' : '',
    custom: scale === 'custom' && customScale.length < 2 ? 'Нужно минимум два значения' : '',
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setSubmitted(true)
    if (errors.roomName || errors.ownerName || errors.custom) return
    setLoading(true)
    try {
      const { inviteCode: code, ...session } = await backend.createRoom({
        roomName,
        ownerName,
        settings: { scale, customScale, revealPolicy, settingsPolicy, autoReveal, taskTitles },
      })
      rememberName(ownerName.trim())
      saveSession({ ...session, inviteCode: code, name: ownerName.trim(), roomName: roomName.trim(), savedAt: Date.now() })
      navigate({ name: 'room', code })
    } catch (error) {
      setLoading(false)
      toast({ title: 'Не удалось создать комнату', description: (error as Error).message, tone: 'danger' })
    }
  }

  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex h-16 max-w-5xl items-center justify-between px-5 sm:h-20 sm:px-6">
        <button onClick={() => navigate({ name: 'home' })} className="rounded-lg" aria-label="На главную">
          <Logo />
        </button>
        <ThemeToggle />
      </header>

      <main className="mx-auto grid max-w-5xl gap-12 px-5 pt-2 pb-[max(7rem,env(safe-area-inset-bottom))] sm:px-6 sm:pt-4 sm:pb-24 lg:grid-cols-[1fr_300px]">
        <form onSubmit={submit} noValidate className="animate-rise-in">
          <button type="button" onClick={() => navigate({ name: 'home' })} className="mb-6 inline-flex items-center gap-1.5 text-[13px] text-muted transition-colors hover:text-ink">
            <ArrowLeft className="h-3.5 w-3.5" /> Назад
          </button>
          <h1 className="text-[30px] leading-tight sm:text-[34px] font-semibold tracking-[-0.03em]">Новая комната</h1>
          <p className="mt-2 mb-8 text-[15px] text-muted sm:mb-10"></p>

          <Section title="Основное">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Название комнаты" error={submitted && errors.roomName}>
                {(id) => <Input id={id} value={roomName} onChange={(e) => setRoomName(e.target.value)} placeholder="Название" maxLength={60} autoFocus invalid={submitted && !!errors.roomName} />}
              </Field>
              <Field label="Ваше имя" error={submitted && errors.ownerName}>
                {(id) => <Input id={id} value={ownerName} onChange={(e) => setOwnerName(e.target.value)} placeholder="Например, Octopus" maxLength={32} invalid={submitted && !!errors.ownerName} />}
              </Field>
            </div>
          </Section>

          <Section title="Шкала оценки" description="Карты, из которых участники выбирают оценку.">
            <ScalePicker scale={scale} custom={custom} onScale={setScale} onCustom={setCustom} />
            {submitted && errors.custom && <p className="-mt-2 text-[12.5px] text-danger">{errors.custom}</p>}
          </Section>

          <Section title="Права" description="Кто управляет голосованием и комнатой.">
            <div className="flex flex-col gap-2">
              <p className="text-[13px] font-medium text-ink-2">Кто открывает карты</p>
              <Segmented
                label="Кто открывает карты"
                value={revealPolicy}
                onChange={setRevealPolicy}
                options={[
                  { value: 'owner', label: 'Только владелец' },
                  { value: 'permitted', label: 'С разрешением', description: 'Владелец выдаёт право' },
                ]}
              />
            </div>
            <div className="flex flex-col gap-2">
              <p className="text-[13px] font-medium text-ink-2">Кто меняет настройки</p>
              <Segmented
                label="Кто меняет настройки"
                value={settingsPolicy}
                onChange={setSettingsPolicy}
                options={[
                  { value: 'owner', label: 'Только владелец' },
                  { value: 'moderators', label: 'Владелец и модераторы' },
                ]}
              />
            </div>
            <div className="pt-2">
              <Switch checked={autoReveal} onChange={setAutoReveal} label="Автооткрытие карт" description="Карты откроются сами, когда проголосуют все участники в сети." />
            </div>
            <Switch checked={taskTitles} onChange={setTaskTitles} label="Названия задач" description="Ведущий подписывает каждый раунд. Если выключено, раунды просто нумеруются." />
          </Section>

          <div className="flex flex-col items-stretch gap-3 border-t border-line pt-7 sm:flex-row sm:items-center">
            <Button type="submit" variant="primary" size="lg" loading={loading}>
              Создать и войти
            </Button>
            <p className="text-center text-[13px] text-muted sm:text-left">Вы станете владельцем комнаты.</p>
          </div>
        </form>

        <aside className="hidden lg:block">
          <div className="sticky top-8">
            <p className="text-[12px] font-medium tracking-wide text-muted uppercase">Колода</p>
            <div className="mt-4 flex flex-wrap gap-2">
              {deck.map((v, i) => (
                <span
                  key={`${scale}-${v}`}
                  className="animate-pop-in flex h-[68px] w-[48px] items-center justify-center rounded-[11px] border border-line bg-surface text-[18px] font-semibold tabular shadow-soft"
                  style={{ animationDelay: `${i * 25}ms` }}
                >
                  {v}
                </span>
              ))}
            </div>
          </div>
        </aside>
      </main>
    </div>
  )
}
