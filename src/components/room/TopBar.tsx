import { useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { Check, Link2, LogOut, Monitor, Moon, PanelRight, Settings2, Sun, UserRound, Wifi, WifiOff } from 'lucide-react'
import Logo from '../brand/Logo'
import ThemeToggle from '../ThemeToggle'
import Avatar from '../ui/Avatar'
import Button from '../ui/Button'
import { cn } from '../ui/cn'
import { Dropdown, DropdownItem, DropdownLabel, DropdownSeparator } from '../ui/Dropdown'
import Tooltip from '../ui/Tooltip'
import { useToast } from '../ui/Toast'
import { useTheme } from '../../hooks/useTheme'
import { backend } from '../../lib/backend'
import { inviteUrl, navigate } from '../../lib/router'
import { ROLE_LABEL } from '../../lib/types'
import { useRoomContext } from './RoomContext'

function InviteButton({ buttonRef }: { buttonRef: RefObject<HTMLButtonElement | null> }) {
  const { snap } = useRoomContext()
  const toast = useToast()
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl(snap.room.inviteCode))
      setCopied(true)
      toast({ title: 'Ссылка-приглашение скопирована', description: 'Отправьте её команде в чат встречи.', tone: 'success' })
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      toast({ title: 'Не удалось скопировать', description: inviteUrl(snap.room.inviteCode), tone: 'danger' })
    }
  }
  return (
    <Tooltip content="Скопировать ссылку-приглашение" placement="bottom">
      <button
        ref={buttonRef}
        onClick={copy}
        className={cn(
          'group inline-flex h-10 min-w-10 items-center justify-center gap-2 rounded-xl border px-2.5 text-[13px] font-medium transition-colors sm:px-3',
          copied ? 'border-success/40 bg-success-soft text-success' : 'border-line bg-surface hover:border-line-strong',
        )}
      >
        {copied ? <Check className="h-4 w-4" /> : <Link2 className="h-4 w-4 text-muted group-hover:text-primary" />}
        {/* Both labels share one grid cell so copying never changes the button width. */}
        <span className="hidden sm:inline-grid">
          <span className={cn('col-start-1 row-start-1', copied && 'invisible')}>Пригласить</span>
          <span className={cn('col-start-1 row-start-1', !copied && 'invisible')} aria-hidden={!copied}>
            Скопировано
          </span>
        </span>
        <span className="hidden font-mono text-[12px] text-muted md:inline">{snap.room.inviteCode}</span>
      </button>
    </Tooltip>
  )
}

const THEMES = [
  { value: 'light' as const, label: 'Светлая', icon: Sun },
  { value: 'dark' as const, label: 'Тёмная', icon: Moon },
  { value: 'system' as const, label: 'Как в системе', icon: Monitor },
]

export default function TopBar({
  online,
  onSettings,
  onProfile,
  onLeave,
  onPanel,
  onInviteEdge,
}: {
  online: boolean
  onSettings: () => void
  onProfile: () => void
  onLeave: () => void
  onPanel: () => void
  /** Reports the distance from the invite button's left edge to the right edge of the bar. */
  onInviteEdge?: (width: number) => void
}) {
  const { snap } = useRoomContext()
  const { preference, setPreference } = useTheme()
  const headerRef = useRef<HTMLElement>(null)
  const inviteRef = useRef<HTMLButtonElement>(null)

  useLayoutEffect(() => {
    const header = headerRef.current
    const invite = inviteRef.current
    if (!header || !invite || !onInviteEdge) return
    const measure = () => onInviteEdge(Math.round(header.getBoundingClientRect().right - invite.getBoundingClientRect().left))
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(header)
    observer.observe(invite)
    return () => observer.disconnect()
  }, [onInviteEdge])
  const { room, me, participants } = snap
  const onlineCount = participants.filter((p) => p.presence !== 'offline').length

  return (
    <header ref={headerRef} className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-line bg-bg/85 px-3 backdrop-blur-md sm:h-16 sm:gap-3 sm:px-5">
      <button onClick={() => navigate({ name: 'home' })} aria-label="На главную" className="shrink-0 rounded-lg">
        {/* Wrappers own visibility: Logo sets its own display, which would override `hidden`. */}
        <span className="flex sm:hidden">
          <Logo compact />
        </span>
        <span className="hidden sm:flex">
          <Logo />
        </span>
      </button>
      <span className="hidden h-6 w-px bg-line sm:block" />
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-[15px] leading-tight font-semibold tracking-tight">{room.name}</h1>
        <p className="mt-0.5 flex items-center gap-1.5 overflow-hidden text-[12px] whitespace-nowrap text-muted">
          <Tooltip
            content={
              online
                ? backend.kind === 'local'
                  ? 'Локальный режим: синхронизация между вкладками этого браузера'
                  : 'Подключено к серверу'
                : 'Нет соединения — переподключимся автоматически'
            }
            placement="bottom-start"
          >
            <span className={cn('inline-flex shrink-0 items-center gap-1', online ? 'text-success' : 'text-danger')} aria-label={online ? 'На связи' : 'Нет связи'}>
              {online ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
              <span className="hidden sm:inline">{online ? 'на связи' : 'нет связи'}</span>
            </span>
          </Tooltip>
          <span className="hidden sm:inline">·</span>
          <span className="truncate tabular">
            {onlineCount} из {participants.length} в сети
          </span>
        </p>
      </div>

      <div className="flex shrink-0 items-center gap-0.5 sm:gap-1.5">
        <InviteButton buttonRef={inviteRef} />
        {/* On phones theme and settings live in the profile menu to leave room for the title. */}
        <div className="hidden items-center gap-1.5 sm:flex">
          <ThemeToggle />
          <Tooltip content="Настройки комнаты" placement="bottom">
            <Button variant="ghost" size="icon" onClick={onSettings} aria-label="Настройки комнаты">
              <Settings2 className="h-[18px] w-[18px]" />
            </Button>
          </Tooltip>
        </div>
        <Button variant="ghost" size="icon" onClick={onPanel} aria-label="Участники и история" className="lg:hidden">
          <PanelRight className="h-[18px] w-[18px]" />
        </Button>
        <Dropdown
          trigger={
            <button className="ml-1 flex rounded-full transition-transform hover:scale-105" aria-label="Мой профиль">
              <Avatar avatar={me.avatar} name={me.name} size={32} />
            </button>
          }
        >
          <div className="flex items-center gap-3 px-2.5 py-2">
            <Avatar avatar={me.avatar} name={me.name} size={36} />
            <div className="min-w-0">
              <p className="truncate text-[14px] font-medium">{me.name}</p>
              <p className="text-[12px] text-muted">{ROLE_LABEL[me.role]}</p>
            </div>
          </div>
          <DropdownSeparator />
          <DropdownLabel>Профиль</DropdownLabel>
          <DropdownItem icon={<UserRound />} onSelect={onProfile}>
            Имя и аватарка
          </DropdownItem>
          <div className="sm:hidden">
            <DropdownItem icon={<Settings2 />} onSelect={onSettings}>
              Настройки комнаты
            </DropdownItem>
            <DropdownSeparator />
            <DropdownLabel>Тема</DropdownLabel>
            {THEMES.map((t) => (
              <DropdownItem key={t.value} icon={<t.icon />} onSelect={() => setPreference(t.value)} hint={preference === t.value ? <Check className="h-4 w-4 text-primary" /> : undefined}>
                {t.label}
              </DropdownItem>
            ))}
          </div>
          <DropdownSeparator />
          <DropdownItem danger icon={<LogOut />} onSelect={onLeave}>
            Покинуть комнату
          </DropdownItem>
        </Dropdown>
      </div>
    </header>
  )
}
