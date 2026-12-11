/**
 * Authoritative room logic for the local adapter.
 * It mirrors the security-definer RPCs in supabase/migrations: every function
 * resolves the actor from a session token and validates permissions itself.
 */
import { PRESET_IDS, pickAvatar } from '../avatars'
import { SKIP, scaleValues } from '../scales'
import type {
  Participant,
  Permissions,
  Presence,
  Reaction,
  Role,
  Room,
  RoomPreview,
  RoomSettings,
  RoomSnapshot,
  Round,
  RoundStatus,
  RoundSummary,
  VoteView,
} from '../types'
import { REACTIONS } from '../types'
import { BackendError, type CreateRoomInput, type PresenceState } from './types'

export interface RoomRow {
  id: string
  name: string
  owner_id: string
  settings: RoomSettings
  current_round_id: string
  created_at: number
}
export interface InvitationRow {
  code: string
  room_id: string
  created_by: string
  created_at: number
  revoked_at: number | null
}
export interface ParticipantRow {
  id: string
  room_id: string
  name: string
  avatar: string
  role: Role
  can_reveal: boolean
  joined_at: number
  last_seen_at: number
  presence_state: PresenceState
  removed_at: number | null
}
export interface RoundRow {
  id: string
  room_id: string
  number: number
  topic: string
  status: RoundStatus
  started_at: number
  revealed_at: number | null
  revealed_by: string | null
}
export interface VoteRow {
  round_id: string
  participant_id: string
  value: string | null
  updated_at: number
}
export interface SessionRow {
  token: string
  participant_id: string
  room_id: string
  created_at: number
}
export interface DB {
  version: 1
  rooms: Record<string, RoomRow>
  invitations: Record<string, InvitationRow>
  participants: Record<string, ParticipantRow>
  rounds: Record<string, RoundRow>
  votes: Record<string, VoteRow>
  sessions: Record<string, SessionRow>
}

export const emptyDB = (): DB => ({ version: 1, rooms: {}, invitations: {}, participants: {}, rounds: {}, votes: {}, sessions: {} })

export const ONLINE_WINDOW_MS = 25_000
const HOST_GRACE_MS = 30_000
const MAX_AVATAR_URL = 400_000

const uid = () => crypto.randomUUID()
const CODE_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'
function inviteCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(8))
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('')
}

function clean(text: string, max: number, field: string) {
  const value = text.replace(/\s+/g, ' ').trim()
  if (!value) throw new BackendError('invalid', `Заполните поле «${field}»`)
  return value.slice(0, max)
}

function validateSettings(s: RoomSettings): RoomSettings {
  const scale = ['fibonacci', 'modified', 'tshirt', 'powers', 'custom'].includes(s.scale) ? s.scale : 'fibonacci'
  const customScale = s.customScale.map((v) => v.trim().slice(0, 6)).filter(Boolean).slice(0, 20)
  if (scale === 'custom' && customScale.length < 2) throw new BackendError('invalid', 'В своей шкале должно быть минимум два значения')
  return {
    revealPolicy: s.revealPolicy === 'permitted' ? 'permitted' : 'owner',
    settingsPolicy: s.settingsPolicy === 'moderators' ? 'moderators' : 'owner',
    scale,
    customScale,
    autoReveal: Boolean(s.autoReveal),
    taskTitles: Boolean(s.taskTitles),
  }
}

// ---------- Queries ----------

export function presenceOf(p: ParticipantRow, now: number): Presence {
  if (p.presence_state === 'offline' || now - p.last_seen_at > ONLINE_WINDOW_MS) return 'offline'
  return p.presence_state === 'away' ? 'away' : 'online'
}

const roomMembers = (db: DB, roomId: string) =>
  Object.values(db.participants)
    .filter((p) => p.room_id === roomId && p.removed_at === null)
    .sort((a, b) => a.joined_at - b.joined_at)

const roundVotes = (db: DB, roundId: string) => Object.values(db.votes).filter((v) => v.round_id === roundId)

/** The owner leads the room; if they are gone for longer than a grace period, the next online moderator (or participant) acts as host. */
export function effectiveHost(db: DB, room: RoomRow, now: number): ParticipantRow | undefined {
  const owner = db.participants[room.owner_id]
  if (owner && owner.removed_at === null && (presenceOf(owner, now) !== 'offline' || now - owner.last_seen_at < HOST_GRACE_MS)) return owner
  const rank: Record<Role, number> = { owner: 0, moderator: 1, member: 2, observer: 3 }
  const online = roomMembers(db, room.id)
    .filter((p) => presenceOf(p, now) !== 'offline')
    .sort((a, b) => rank[a.role] - rank[b.role] || a.joined_at - b.joined_at)
  return online[0] ?? owner
}

export function permissionsFor(db: DB, room: RoomRow, p: ParticipantRow, now: number): Permissions {
  const isOwner = p.role === 'owner'
  const isActingHost = !isOwner && effectiveHost(db, room, now)?.id === p.id
  return {
    isActingHost,
    canReveal: isOwner || isActingHost || (room.settings.revealPolicy === 'permitted' && p.can_reveal),
    canEditSettings: isOwner || isActingHost || (room.settings.settingsPolicy === 'moderators' && p.role === 'moderator'),
    canManageParticipants: isOwner || p.role === 'moderator',
  }
}

function authenticate(db: DB, token: string) {
  const session = db.sessions[token]
  if (!session) throw new BackendError('session', 'Сессия не найдена. Присоединитесь к комнате заново.')
  const participant = db.participants[session.participant_id]
  const room = db.rooms[session.room_id]
  if (!room) throw new BackendError('not_found', 'Комната не найдена')
  if (!participant) throw new BackendError('session', 'Сессия не найдена')
  if (participant.removed_at !== null) throw new BackendError('removed', 'Вы больше не участник этой комнаты')
  return { participant, room }
}

function ensure(condition: boolean, message = 'Недостаточно прав для этого действия') {
  if (!condition) throw new BackendError('forbidden', message)
}

function resolveInvite(db: DB, code: string) {
  const normalized = code.trim().toLowerCase()
  const invite = db.invitations[normalized]
  if (!invite || invite.revoked_at !== null) return null
  return db.rooms[invite.room_id] ?? null
}

const toParticipant = (p: ParticipantRow, now: number): Participant => ({
  id: p.id,
  roomId: p.room_id,
  name: p.name,
  avatar: p.avatar,
  role: p.role,
  canReveal: p.can_reveal,
  joinedAt: p.joined_at,
  lastSeenAt: p.last_seen_at,
  presence: presenceOf(p, now),
})

const toRound = (r: RoundRow): Round => ({
  id: r.id,
  roomId: r.room_id,
  number: r.number,
  topic: r.topic,
  status: r.status,
  startedAt: r.started_at,
  revealedAt: r.revealed_at,
  revealedBy: r.revealed_by,
})

export function buildSnapshot(db: DB, token: string, now: number): RoomSnapshot {
  const { participant: me, room } = authenticate(db, token)
  const round = db.rounds[room.current_round_id]
  const members = roomMembers(db, room.id)
  const activeInvite = Object.values(db.invitations).find((i) => i.room_id === room.id && i.revoked_at === null)

  // Vote values never leave the server before reveal — except the viewer's own vote.
  const votes: VoteView[] = roundVotes(db, round.id).map((v) => ({
    participantId: v.participant_id,
    skipped: v.value === null,
    ...(round.status === 'revealed' || v.participant_id === me.id ? { value: v.value ?? undefined } : {}),
  }))

  // A revealed current round is already part of history; a revote reopens the same round in place.
  const history: RoundSummary[] = Object.values(db.rounds)
    .filter((r) => r.room_id === room.id && (r.id !== round.id || r.status === 'revealed'))
    .sort((a, b) => b.number - a.number)
    .map((r) => {
      const rv = roundVotes(db, r.id)
      return {
        round: toRound(r),
        votes: r.status === 'revealed' ? rv.map((v) => ({ participantId: v.participant_id, value: v.value })) : [],
        participation: rv.length,
      }
    })

  const roomView: Room = {
    id: room.id,
    name: room.name,
    ownerId: room.owner_id,
    inviteCode: activeInvite?.code ?? '',
    settings: { ...room.settings, taskTitles: Boolean(room.settings.taskTitles) },
    currentRoundId: room.current_round_id,
    createdAt: room.created_at,
  }

  return {
    room: roomView,
    me: toParticipant(me, now),
    participants: members.map((p) => toParticipant(p, now)),
    formerParticipants: Object.values(db.participants)
      .filter((p) => p.room_id === room.id && p.removed_at !== null)
      .map((p) => ({ id: p.id, name: p.name, avatar: p.avatar })),
    round: toRound(round),
    votes,
    history,
    hostId: effectiveHost(db, room, now)?.id ?? room.owner_id,
    permissions: permissionsFor(db, room, me, now),
  }
}

export function previewRoom(db: DB, code: string): RoomPreview | null {
  const room = resolveInvite(db, code)
  if (!room) return null
  return {
    id: room.id,
    name: room.name,
    participantCount: roomMembers(db, room.id).length,
    ownerName: db.participants[room.owner_id]?.name ?? '',
  }
}

// ---------- Mutations ----------

function newRound(db: DB, roomId: string, number: number, topic: string, now: number) {
  const round: RoundRow = { id: uid(), room_id: roomId, number, topic, status: 'voting', started_at: now, revealed_at: null, revealed_by: null }
  db.rounds[round.id] = round
  return round
}

function newSession(db: DB, participant: ParticipantRow, now: number) {
  const token = `${uid()}${uid()}`.replace(/-/g, '')
  db.sessions[token] = { token, participant_id: participant.id, room_id: participant.room_id, created_at: now }
  return { roomId: participant.room_id, participantId: participant.id, token }
}

export function createRoom(db: DB, input: CreateRoomInput, now: number) {
  const roomName = clean(input.roomName, 60, 'Название комнаты')
  const ownerName = clean(input.ownerName, 32, 'Ваше имя')
  const settings = validateSettings(input.settings)
  const roomId = uid()
  const owner: ParticipantRow = {
    id: uid(),
    room_id: roomId,
    name: ownerName,
    avatar: pickAvatar([]),
    role: 'owner',
    can_reveal: true,
    joined_at: now,
    last_seen_at: now,
    presence_state: 'active',
    removed_at: null,
  }
  const round = newRound(db, roomId, 1, '', now)
  db.rooms[roomId] = { id: roomId, name: roomName, owner_id: owner.id, settings, current_round_id: round.id, created_at: now }
  db.participants[owner.id] = owner
  const code = inviteCode()
  db.invitations[code] = { code, room_id: roomId, created_by: owner.id, created_at: now, revoked_at: null }
  return { ...newSession(db, owner, now), inviteCode: code }
}

export function joinRoom(db: DB, code: string, name: string, now: number) {
  const room = resolveInvite(db, code)
  if (!room) throw new BackendError('not_found', 'Приглашение недействительно или комната удалена')
  const members = roomMembers(db, room.id)
  if (members.length >= 40) throw new BackendError('invalid', 'В комнате уже максимальное количество участников')
  const participant: ParticipantRow = {
    id: uid(),
    room_id: room.id,
    name: clean(name, 32, 'Имя'),
    avatar: pickAvatar(members.map((m) => m.avatar)),
    role: 'member',
    can_reveal: false,
    joined_at: now,
    last_seen_at: now,
    presence_state: 'active',
    removed_at: null,
  }
  db.participants[participant.id] = participant
  return { ...newSession(db, participant, now), inviteCode: code.trim().toLowerCase() }
}

function reveal(db: DB, round: RoundRow, by: string, now: number) {
  round.status = 'revealed'
  round.revealed_at = now
  round.revealed_by = by
}

/** Reveal automatically once every active voter has voted or passed. */
export function evaluateAutoReveal(db: DB, room: RoomRow, now: number) {
  if (!room.settings.autoReveal) return
  const round = db.rounds[room.current_round_id]
  if (round.status !== 'voting') return
  const voters = roomMembers(db, room.id).filter((p) => p.role !== 'observer' && presenceOf(p, now) !== 'offline')
  if (!voters.length) return
  const voted = new Set(roundVotes(db, round.id).map((v) => v.participant_id))
  if (voters.every((p) => voted.has(p.id))) reveal(db, round, 'auto', now)
}

export function heartbeat(db: DB, token: string, state: PresenceState, now: number) {
  const { participant, room } = authenticate(db, token)
  participant.last_seen_at = now
  participant.presence_state = state
  evaluateAutoReveal(db, room, now)
}

export function castVote(db: DB, token: string, value: string | null, now: number) {
  const { participant, room } = authenticate(db, token)
  ensure(participant.role !== 'observer', 'Наблюдатели не участвуют в голосовании')
  const round = db.rounds[room.current_round_id]
  if (round.status !== 'voting') throw new BackendError('invalid', 'Голосование в этом раунде уже завершено')
  if (value !== null && value !== SKIP && !scaleValues(room.settings.scale, room.settings.customScale).includes(value)) {
    throw new BackendError('invalid', 'Такой карты нет в текущей шкале')
  }
  db.votes[`${round.id}:${participant.id}`] = { round_id: round.id, participant_id: participant.id, value: value === SKIP ? null : value, updated_at: now }
  participant.last_seen_at = now
  evaluateAutoReveal(db, room, now)
}

export function retractVote(db: DB, token: string) {
  const { participant, room } = authenticate(db, token)
  const round = db.rounds[room.current_round_id]
  if (round.status !== 'voting') throw new BackendError('invalid', 'Голосование в этом раунде уже завершено')
  delete db.votes[`${round.id}:${participant.id}`]
}

export function revealRound(db: DB, token: string, now: number) {
  const { participant, room } = authenticate(db, token)
  ensure(permissionsFor(db, room, participant, now).canReveal, 'Открывать карты может только ведущий или участник с разрешением')
  const round = db.rounds[room.current_round_id]
  if (round.status !== 'voting') return
  if (!roundVotes(db, round.id).length) throw new BackendError('invalid', 'Пока никто не проголосовал')
  reveal(db, round, participant.id, now)
}

export function restartRound(db: DB, token: string, topic: string, now: number) {
  const { participant, room } = authenticate(db, token)
  ensure(permissionsFor(db, room, participant, now).canReveal, 'Начать новый раунд может только ведущий или участник с разрешением')
  const current = db.rounds[room.current_round_id]
  if (current.status === 'voting') current.status = 'abandoned'
  const next = newRound(db, room.id, current.number + 1, topic.trim().slice(0, 120), now)
  room.current_round_id = next.id
}

/** Reopens the revealed current round: votes are cleared and the same round is estimated again. */
export function revoteRound(db: DB, token: string, now: number) {
  const { participant, room } = authenticate(db, token)
  ensure(permissionsFor(db, room, participant, now).canReveal, 'Запустить переголосование может только ведущий или участник с разрешением')
  const round = db.rounds[room.current_round_id]
  if (round.status !== 'revealed') return
  for (const v of roundVotes(db, round.id)) delete db.votes[`${v.round_id}:${v.participant_id}`]
  round.status = 'voting'
  round.revealed_at = null
  round.revealed_by = null
}

export function setTopic(db: DB, token: string, topic: string, now: number) {
  const { participant, room } = authenticate(db, token)
  ensure(permissionsFor(db, room, participant, now).canReveal, 'Менять задачу раунда может только ведущий')
  db.rounds[room.current_round_id].topic = topic.trim().slice(0, 120)
}

export function updateRoom(db: DB, token: string, patch: { name?: string; settings?: Partial<RoomSettings> }, now: number) {
  const { participant, room } = authenticate(db, token)
  ensure(permissionsFor(db, room, participant, now).canEditSettings, 'Менять настройки комнаты вам не разрешено')
  if (patch.name !== undefined) room.name = clean(patch.name, 60, 'Название комнаты')
  if (patch.settings) {
    const next = validateSettings({ ...room.settings, ...patch.settings })
    // Only the owner may change who controls the room.
    if (participant.role !== 'owner') {
      next.revealPolicy = room.settings.revealPolicy
      next.settingsPolicy = room.settings.settingsPolicy
    }
    const scaleChanged = next.scale !== room.settings.scale || next.customScale.join() !== room.settings.customScale.join()
    room.settings = next
    const round = db.rounds[room.current_round_id]
    if (scaleChanged && round.status === 'voting') {
      for (const v of roundVotes(db, round.id)) delete db.votes[`${v.round_id}:${v.participant_id}`]
    }
    evaluateAutoReveal(db, room, now)
  }
}

export function regenerateInvite(db: DB, token: string, now: number) {
  const { participant, room } = authenticate(db, token)
  ensure(permissionsFor(db, room, participant, now).canEditSettings)
  for (const inv of Object.values(db.invitations)) if (inv.room_id === room.id && inv.revoked_at === null) inv.revoked_at = now
  const code = inviteCode()
  db.invitations[code] = { code, room_id: room.id, created_by: participant.id, created_at: now, revoked_at: null }
  return code
}

function manageTarget(db: DB, token: string, targetId: string) {
  const { participant, room } = authenticate(db, token)
  const target = db.participants[targetId]
  if (!target || target.room_id !== room.id || target.removed_at !== null) throw new BackendError('not_found', 'Участник не найден')
  ensure(target.id !== participant.id, 'Нельзя изменить собственную роль')
  ensure(target.role !== 'owner', 'Владельца нельзя изменить')
  const isOwner = participant.role === 'owner'
  ensure(isOwner || (participant.role === 'moderator' && target.role !== 'moderator'))
  return { participant, room, target, isOwner }
}

export function updateParticipant(db: DB, token: string, targetId: string, patch: { role?: Exclude<Role, 'owner'>; canReveal?: boolean }) {
  const { target, isOwner } = manageTarget(db, token, targetId)
  if (patch.role) {
    ensure(['moderator', 'member', 'observer'].includes(patch.role), 'Неизвестная роль')
    ensure(isOwner || patch.role !== 'moderator', 'Назначать модераторов может только владелец')
    if (patch.role === 'moderator' && target.role !== 'moderator') target.can_reveal = true
    if (patch.role === 'observer') {
      const room = db.rooms[target.room_id]
      delete db.votes[`${room.current_round_id}:${target.id}`]
    }
    target.role = patch.role
  }
  if (patch.canReveal !== undefined) {
    ensure(isOwner, 'Выдавать разрешение может только владелец')
    target.can_reveal = patch.canReveal
  }
}

export function removeParticipant(db: DB, token: string, targetId: string, now: number) {
  const { room, target } = manageTarget(db, token, targetId)
  target.removed_at = now
  for (const s of Object.values(db.sessions)) if (s.participant_id === target.id) delete db.sessions[s.token]
  const round = db.rounds[room.current_round_id]
  if (round.status === 'voting') delete db.votes[`${round.id}:${target.id}`]
  evaluateAutoReveal(db, room, now)
}

function handOwnership(room: RoomRow, from: ParticipantRow, to: ParticipantRow) {
  from.role = from.removed_at === null ? 'moderator' : from.role
  to.role = 'owner'
  to.can_reveal = true
  room.owner_id = to.id
}

export function transferOwnership(db: DB, token: string, targetId: string) {
  const { participant, room } = authenticate(db, token)
  ensure(participant.role === 'owner', 'Передать владение может только владелец')
  const target = db.participants[targetId]
  if (!target || target.room_id !== room.id || target.removed_at !== null || target.id === participant.id) throw new BackendError('not_found', 'Участник не найден')
  handOwnership(room, participant, target)
}

export function updateProfile(db: DB, token: string, patch: { name?: string; avatar?: string }) {
  const { participant } = authenticate(db, token)
  if (patch.name !== undefined) participant.name = clean(patch.name, 32, 'Имя')
  if (patch.avatar !== undefined) {
    const a = patch.avatar
    const validPreset = a.startsWith('preset:') && PRESET_IDS.includes(a.slice(7))
    const validUpload = (/^https:\/\//.test(a) || /^data:image\/(png|jpeg|webp);base64,/.test(a)) && a.length < MAX_AVATAR_URL
    if (!validPreset && !validUpload) throw new BackendError('invalid', 'Неподдерживаемое изображение')
    participant.avatar = a
  }
}

export function leave(db: DB, token: string, now: number) {
  const { participant, room } = authenticate(db, token)
  participant.removed_at = now
  delete db.sessions[token]
  const round = db.rounds[room.current_round_id]
  if (round.status === 'voting') delete db.votes[`${round.id}:${participant.id}`]
  if (participant.role === 'owner') {
    const rank: Record<Role, number> = { owner: 0, moderator: 1, member: 2, observer: 3 }
    const successor = roomMembers(db, room.id).sort((a, b) => rank[a.role] - rank[b.role] || a.joined_at - b.joined_at)[0]
    if (successor) handOwnership(room, participant, successor)
  }
  evaluateAutoReveal(db, room, now)
}

export function authorizeReaction(db: DB, token: string, emoji: string, now: number): Reaction {
  const { participant, room } = authenticate(db, token)
  if (!(REACTIONS as readonly string[]).includes(emoji)) throw new BackendError('invalid', 'Неизвестная реакция')
  return { id: uid(), roomId: room.id, participantId: participant.id, emoji, sentAt: now }
}
