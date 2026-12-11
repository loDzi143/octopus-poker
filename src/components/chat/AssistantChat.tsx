import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Send, X } from 'lucide-react'
import answersText from '../../../answers.txt?raw'
import { pickAnswer, parseAnswers } from '../../lib/assistantAnswers'
import { LogoMark } from '../brand/Logo'
import Button from '../ui/Button'
import { Input } from '../ui/Field'

const POOL = parseAnswers(answersText)
const STORAGE_KEY = 'octopus-poker:assistant-chat'
const GREETING = 'Приветствую, я ИИ-ассистент Octopus. Напишите вопрос, и я обязательно отвечу в свое рабочее время (24/7) 🐙'

const THINKING_STATUSES = [
  'Думаю...',
  'Опрашиваю экстракторы...',
  'Читаю Jira...',
  'Тяну время...',
  'Ищу смысл...',
  'Считаю до 8...',
  'Жду вдохновения...',
  'Делаю вид, что думаю...',
  'Проверяю логи...',
  'Изучаю контекст...',
  'Анализирую запрос...',
  'Перевожу с китайского...',
  'Обхожу блокировки...',
  'Уточняю приоритеты....',
  'Обновляю векторную базу...',
]

type ChatMessage = {
  id: string
  role: 'user' | 'assistant'
  text: string
}

function loadMessages(): ChatMessage[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.flatMap((item) => {
      if (!item || typeof item !== 'object') return []
      const message = item as Partial<ChatMessage>
      if ((message.role !== 'user' && message.role !== 'assistant') || typeof message.text !== 'string' || typeof message.id !== 'string') return []
      const text = message.text.trim()
      if (!text) return []
      return [{ id: message.id, role: message.role, text }]
    })
  } catch {
    return []
  }
}

function saveMessages(messages: ChatMessage[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(messages))
  } catch {
    // Private mode or a full quota — the conversation still works until reload.
  }
}

function randomStatus() {
  return THINKING_STATUSES[Math.floor(Math.random() * THINKING_STATUSES.length)]
}

/** How long the thinking indicator stays up: 3–6 seconds. */
function thinkingDelayMs() {
  return 3000 + Math.floor(Math.random() * 3001)
}

function statusLabel(status: string) {
  return status.replace(/\.+$/u, '')
}

function OctopusIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <path d="M8.6 16.4a7.4 7.4 0 0 1 14.8 0v.6H8.6z" fill="currentColor" />
      <g fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
        <path d="M10.2 17c-.2 3.6-1.7 5.6-3.9 6.1" />
        <path d="M14 17.4c0 3.4-.9 5.6-2.5 7" />
        <path d="M18 17.4c0 3.4.9 5.6 2.5 7" />
        <path d="M21.8 17c.2 3.6 1.7 5.6 3.9 6.1" />
      </g>
      <circle cx="13.3" cy="13.6" r="1.25" fill="var(--primary)" />
      <circle cx="18.7" cy="13.6" r="1.25" fill="var(--primary)" />
    </svg>
  )
}

function Ellipsis() {
  return (
    <span aria-hidden>
      {[0, 1, 2].map((i) => (
        <span key={i} className="chat-dot" style={{ animationDelay: `${i * 160}ms` }}>
          .
        </span>
      ))}
    </span>
  )
}

function AssistantRow({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-end gap-2">
      <LogoMark className="mb-0.5 shrink-0" />
      <div className="min-w-0 max-w-[calc(100%-2.5rem)] rounded-2xl rounded-bl-md bg-surface-2 px-3.5 py-2.5 text-[14px] leading-relaxed text-ink">{children}</div>
    </div>
  )
}

export default function AssistantChat() {
  const panelId = useId()
  const inputId = useId()
  const listRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const timerRef = useRef<number | null>(null)
  const [messages, setMessages] = useState(loadMessages)
  const messagesRef = useRef(messages)
  const [thinking, setThinking] = useState<string | null>(() => (loadMessages().at(-1)?.role === 'user' ? randomStatus() : null))
  const [open, setOpen] = useState(false)
  const openRef = useRef(false)
  const [unread, setUnread] = useState(false)
  const [draft, setDraft] = useState('')

  const deliverRef = useRef<() => void>(() => {})
  deliverRef.current = () => {
    const history = messagesRef.current.filter((message) => message.role === 'assistant').map((message) => message.text)
    const text = pickAnswer(history, POOL)
    const next = [...messagesRef.current, { id: crypto.randomUUID(), role: 'assistant' as const, text }]
    messagesRef.current = next
    setMessages(next)
    saveMessages(next)
    setThinking(null)
    if (openRef.current) requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }))
    else setUnread(true)
  }

  function clearTimer() {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }

  function armTimer() {
    clearTimer()
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null
      deliverRef.current()
    }, thinkingDelayMs())
  }

  // If a reload happened while a reply was still pending, finish it.
  useEffect(() => {
    if (messagesRef.current.at(-1)?.role !== 'user') return
    armTimer()
    return clearTimer
  }, [])

  useEffect(() => {
    if (!open) return
    inputRef.current?.focus({ preventScroll: true })
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      if (document.querySelector('[aria-modal="true"]')) return
      openRef.current = false
      setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  useEffect(() => {
    if (!open) return
    const list = listRef.current
    if (!list) return
    list.scrollTop = list.scrollHeight
  }, [open, messages, thinking])

  function setChatOpen(next: boolean) {
    openRef.current = next
    setOpen(next)
    if (next) setUnread(false)
  }

  function send(event: FormEvent) {
    event.preventDefault()
    const text = (inputRef.current?.value ?? draft).trim()
    if (!text || thinking) return
    const next = [...messagesRef.current, { id: crypto.randomUUID(), role: 'user' as const, text }]
    messagesRef.current = next
    setMessages(next)
    saveMessages(next)
    setDraft('')
    setThinking(randomStatus())
    armTimer()
  }

  return createPortal(
    <div className="pointer-events-none fixed right-[max(1rem,env(safe-area-inset-right))] bottom-[max(1rem,env(safe-area-inset-bottom))] z-[60] flex flex-col items-end gap-3">
      {open && (
        <section
          id={panelId}
          role="dialog"
          aria-label="Чат с ИИ-ассистентом Octopus"
          className="animate-pop-in pointer-events-auto flex h-[min(36rem,calc(100dvh-7rem))] w-[min(22.5rem,calc(100vw-2rem))] origin-bottom-right flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-pop"
        >
          <header className="flex shrink-0 items-center gap-2.5 border-b border-line px-3.5 py-3">
            <LogoMark className="shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="text-[14px] font-semibold tracking-tight">Octopus</p>
              <p className="text-[12px] text-muted">ИИ-ассистент · 24/7</p>
            </div>
            <button
              type="button"
              onClick={() => setChatOpen(false)}
              aria-label="Закрыть чат"
              className="-mr-1 rounded-lg p-2 text-muted transition-colors hover:bg-surface-2 hover:text-ink"
            >
              <X className="h-4 w-4" />
            </button>
          </header>

          <div ref={listRef} className="scrollbar-thin flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto overscroll-contain px-3.5 py-3.5" aria-live="polite">
            <AssistantRow>
              <p className="whitespace-pre-wrap break-words">{GREETING}</p>
            </AssistantRow>
            {messages.map((message) =>
              message.role === 'user' ? (
                <p
                  key={message.id}
                  className="ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-primary px-3.5 py-2.5 text-[14px] leading-relaxed whitespace-pre-wrap break-words text-white"
                >
                  {message.text}
                </p>
              ) : (
                <AssistantRow key={message.id}>
                  <p className="whitespace-pre-wrap break-words">{message.text}</p>
                </AssistantRow>
              ),
            )}
            {thinking && (
              <AssistantRow>
                <p className="text-muted">
                  <span className="sr-only">{thinking}</span>
                  <span aria-hidden>
                    {statusLabel(thinking)}
                    <Ellipsis />
                  </span>
                </p>
              </AssistantRow>
            )}
          </div>

          <form onSubmit={send} className="flex shrink-0 items-end gap-2 border-t border-line p-3">
            <label htmlFor={inputId} className="sr-only">
              Вопрос ассистенту
            </label>
            <Input
              ref={inputRef}
              id={inputId}
              value={draft}
              maxLength={2000}
              disabled={thinking !== null}
              autoComplete="off"
              enterKeyHint="send"
              placeholder="Напишите вопрос…"
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== 'Enter' || event.shiftKey) return
                event.preventDefault()
                event.currentTarget.form?.requestSubmit()
              }}
              className="min-w-0 flex-1"
            />
            <Button type="submit" variant="primary" size="icon" aria-label="Отправить" disabled={!draft.trim() || thinking !== null}>
              <Send className="h-4 w-4" />
            </Button>
          </form>
        </section>
      )}

      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        title="ИИ-ассистент Octopus"
        onClick={() => setChatOpen(!open)}
        className="pointer-events-auto relative flex h-14 w-14 items-center justify-center rounded-full bg-primary text-white shadow-pop transition-[transform,background-color] duration-150 hover:bg-primary-hover active:scale-[0.98]"
      >
        {open ? <X className="h-6 w-6" /> : <OctopusIcon className="h-9 w-9" />}
        <span className="sr-only">{open ? 'Закрыть чат' : unread ? 'Открыть чат, есть новый ответ' : 'Открыть чат'}</span>
        {unread && !open && <span className="absolute top-0.5 right-0.5 h-3.5 w-3.5 rounded-full bg-danger ring-2 ring-bg" aria-hidden />}
      </button>
    </div>,
    document.body,
  )
}
