import { useEffect, useRef, useState } from 'react'
import { Check, Upload } from 'lucide-react'
import Avatar from '../ui/Avatar'
import Button from '../ui/Button'
import { cn } from '../ui/cn'
import { Field, Input } from '../ui/Field'
import Modal from '../ui/Modal'
import Tooltip from '../ui/Tooltip'
import { AVATAR_PRESETS } from '../../lib/avatars'
import { backend } from '../../lib/backend'
import { prepareAvatar } from '../../lib/image'
import { rememberName } from '../../lib/session'
import { useRoomContext } from './RoomContext'

export default function ProfileModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { snap, session, run } = useRoomContext()
  const { me, participants } = snap
  const [name, setName] = useState(me.name)
  const [avatar, setAvatar] = useState(me.avatar)
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const taken = new Set(participants.filter((p) => p.id !== me.id).map((p) => p.avatar))

  useEffect(() => {
    if (open) {
      setName(me.name)
      setAvatar(me.avatar)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const upload = async (file: File) => {
    setUploading(true)
    const url = await run(async () => backend.uploadAvatar(session, await prepareAvatar(file)))
    setUploading(false)
    if (url) setAvatar(url)
  }

  const save = async () => {
    setSaving(true)
    const patch: { name?: string; avatar?: string } = {}
    if (name.trim() !== me.name) patch.name = name
    if (avatar !== me.avatar) patch.avatar = avatar
    const ok = Object.keys(patch).length ? await run(() => backend.updateProfile(session, patch), 'Профиль обновлён') : true
    setSaving(false)
    if (ok !== undefined) {
      if (patch.name) rememberName(name.trim())
      onClose()
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Ваш профиль"
      description="Имя и аватарка видны всем участникам комнаты."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Отмена
          </Button>
          <Button variant="primary" loading={saving} onClick={save} disabled={!name.trim()}>
            Сохранить
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-6">
        <div className="flex items-center gap-4">
          <Avatar avatar={avatar} name={name} size={64} />
          <Field label="Имя" className="flex-1">
            {(id) => <Input id={id} value={name} maxLength={32} onChange={(e) => setName(e.target.value)} />}
          </Field>
        </div>

        <div>
          <div className="mb-3 flex items-center justify-between">
            <p className="text-[13px] font-medium text-ink-2">Аватарка</p>
            <Button variant="ghost" size="sm" icon={<Upload className="h-3.5 w-3.5" />} loading={uploading} onClick={() => fileRef.current?.click()}>
              Загрузить свою
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) void upload(file)
                e.target.value = ''
              }}
            />
          </div>
          <div className="grid grid-cols-6 gap-2.5 sm:grid-cols-8">
            {AVATAR_PRESETS.map((preset) => {
              const id = `preset:${preset.id}`
              const selected = avatar === id
              const busy = taken.has(id)
              return (
                <Tooltip key={preset.id} content={busy ? `${preset.label} · уже занят` : preset.label}>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setAvatar(id)}
                    aria-label={preset.label}
                    aria-pressed={selected}
                    className={cn(
                      'relative aspect-square w-full rounded-full transition-all duration-150 disabled:cursor-not-allowed disabled:opacity-30',
                      selected ? 'ring-2 ring-primary ring-offset-2 ring-offset-surface' : 'hover:scale-105',
                    )}
                  >
                    <img src={preset.src} alt="" className="h-full w-full rounded-full" />
                    {selected && (
                      <span className="absolute -right-0.5 -bottom-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-white ring-2 ring-surface">
                        <Check className="h-2.5 w-2.5" strokeWidth={3} />
                      </span>
                    )}
                  </button>
                </Tooltip>
              )
            })}
          </div>
          <p className="mt-3 text-[12px] text-muted">Затемнённые аватарки уже выбрали другие участники. Своё изображение обрезается до квадрата 256 × 256.</p>
        </div>
      </div>
    </Modal>
  )
}
