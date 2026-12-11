import { useEffect, useState } from 'react'
import { Copy, RefreshCw } from 'lucide-react'
import ScalePicker from '../ScalePicker'
import Button from '../ui/Button'
import { Field, Input } from '../ui/Field'
import Modal from '../ui/Modal'
import Segmented from '../ui/Segmented'
import Switch from '../ui/Switch'
import { useToast } from '../ui/Toast'
import { backend } from '../../lib/backend'
import { inviteUrl } from '../../lib/router'
import { parseCustomScale } from '../../lib/scales'
import type { RevealPolicy, ScaleKind, SettingsPolicy } from '../../lib/types'
import { useRoomContext } from './RoomContext'

export default function SettingsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { snap, session, run } = useRoomContext()
  const toast = useToast()
  const { room, permissions, me } = snap
  const s = room.settings
  const [name, setName] = useState(room.name)
  const [scale, setScale] = useState<ScaleKind>(s.scale)
  const [custom, setCustom] = useState(s.customScale.join(', '))
  const [revealPolicy, setRevealPolicy] = useState<RevealPolicy>(s.revealPolicy)
  const [settingsPolicy, setSettingsPolicy] = useState<SettingsPolicy>(s.settingsPolicy)
  const [autoReveal, setAutoReveal] = useState(s.autoReveal)
  const [taskTitles, setTaskTitles] = useState(s.taskTitles)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setName(room.name)
    setScale(s.scale)
    setCustom(s.customScale.join(', '))
    setRevealPolicy(s.revealPolicy)
    setSettingsPolicy(s.settingsPolicy)
    setAutoReveal(s.autoReveal)
    setTaskTitles(s.taskTitles)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const editable = permissions.canEditSettings
  const ownerOnly = me.role === 'owner'
  const scaleChanged = scale !== s.scale || (scale === 'custom' && parseCustomScale(custom).join() !== s.customScale.join())

  const save = async () => {
    setSaving(true)
    const ok = await run(
      () =>
        backend.updateRoom(session, {
          name,
          settings: { scale, customScale: parseCustomScale(custom), revealPolicy, settingsPolicy, autoReveal, taskTitles },
        }),
      'Настройки сохранены',
    )
    setSaving(false)
    if (ok !== undefined) onClose()
  }

  const regenerate = async () => {
    await run(() => backend.regenerateInvite(session), 'Создана новая ссылка — старая больше не работает')
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Настройки комнаты"
      description={editable ? undefined : 'Менять настройки может только владелец или назначенные им модераторы.'}
      size="lg"
      footer={
        editable ? (
          <>
            <Button variant="ghost" onClick={onClose}>
              Отмена
            </Button>
            <Button variant="primary" loading={saving} onClick={save}>
              Сохранить
            </Button>
          </>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-7">
        <Field label="Название комнаты">{(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} disabled={!editable} />}</Field>

        <div className="flex flex-col gap-2">
          <p className="text-[13px] font-medium text-ink-2">Шкала оценки</p>
          <ScalePicker scale={scale} custom={custom} onScale={setScale} onCustom={setCustom} disabled={!editable} />
          {scaleChanged && snap.round.status === 'voting' && <p className="text-[12.5px] text-warning">Голоса текущего раунда будут сброшены после смены шкалы.</p>}
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <p className="text-[13px] font-medium text-ink-2">Кто открывает карты</p>
            <Segmented
              label="Кто открывает карты"
              value={revealPolicy}
              onChange={setRevealPolicy}
              disabled={!ownerOnly}
              options={[
                { value: 'owner', label: 'Владелец' },
                { value: 'permitted', label: 'С разрешением' },
              ]}
            />
          </div>
          <div className="flex flex-col gap-2">
            <p className="text-[13px] font-medium text-ink-2">Кто меняет настройки</p>
            <Segmented
              label="Кто меняет настройки"
              value={settingsPolicy}
              onChange={setSettingsPolicy}
              disabled={!ownerOnly}
              options={[
                { value: 'owner', label: 'Владелец' },
                { value: 'moderators', label: '+ модераторы' },
              ]}
            />
          </div>
          {!ownerOnly && editable && <p className="-mt-2 text-[12px] text-muted sm:col-span-2">Права в комнате меняет только владелец.</p>}
        </div>

        <div className="flex flex-col gap-5">
          <Switch checked={autoReveal} onChange={setAutoReveal} disabled={!editable} label="Автооткрытие карт" description="Когда проголосуют все участники в сети." />
          <Switch checked={taskTitles} onChange={setTaskTitles} disabled={!editable} label="Названия задач" description="Подписывать каждый раунд названием задачи. Если выключено, раунды просто нумеруются." />
        </div>

        <div className="flex flex-col gap-2 border-t border-line pt-6">
          <p className="text-[13px] font-medium text-ink-2">Приглашение</p>
          <div className="flex gap-2">
            <Input readOnly value={inviteUrl(room.inviteCode)} className="font-mono text-[13px]" onFocus={(e) => e.target.select()} />
            <Button
              variant="secondary"
              size="icon"
              className="h-11 w-11"
              aria-label="Скопировать ссылку"
              onClick={() => navigator.clipboard.writeText(inviteUrl(room.inviteCode)).then(() => toast({ title: 'Ссылка скопирована', tone: 'success' }))}
            >
              <Copy className="h-4 w-4" />
            </Button>
          </div>
          {editable && (
            <div className="flex items-center justify-between gap-4">
              <p className="text-[12.5px] text-muted">Если ссылка попала не туда — создайте новую. Участники в комнате останутся.</p>
              <Button variant="ghost" size="sm" icon={<RefreshCw className="h-3.5 w-3.5" />} onClick={regenerate}>
                Новая ссылка
              </Button>
            </div>
          )}
        </div>
      </div>
    </Modal>
  )
}
