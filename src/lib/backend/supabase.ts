/**
 * Supabase adapter: Postgres tables + RLS + SECURITY DEFINER RPCs from
 * supabase/migrations, Realtime postgres_changes for room state and a private
 * broadcast channel for reactions. Identity = Supabase anonymous auth.
 *
 * Rows arrive already filtered by RLS (others' votes are absent until reveal);
 * they are mapped onto the shared in-memory shape so the same view logic as
 * the local adapter builds the snapshot.
 */
import { createClient, type PostgrestError, type SupabaseClient } from '@supabase/supabase-js'
import { SKIP } from '../scales'
import type { Reaction, Role, RoomPreview, ScaleKind } from '../types'
import * as server from './server'
import { BackendError, type Backend, type PresenceState } from './types'

interface RoomRow {
  id: string
  name: string
  owner_participant_id: string
  current_round_id: string
  reveal_policy: 'owner' | 'permitted'
  settings_policy: 'owner' | 'moderators'
  scale: ScaleKind
  custom_scale: string[]
  auto_reveal: boolean
  task_titles?: boolean
  created_at: string
}
interface ParticipantRow {
  id: string
  room_id: string
  user_id: string
  name: string
  avatar: string
  role: Role
  can_reveal: boolean
  presence: PresenceState
  last_seen_at: string
  joined_at: string
  removed_at: string | null
}
interface RoundRow {
  id: string
  room_id: string
  number: number
  topic: string
  status: 'voting' | 'revealed' | 'abandoned'
  started_at: string
  revealed_at: string | null
  revealed_by: string | null
  revealed_automatically: boolean
}
interface MarkerRow {
  round_id: string
  participant_id: string
  skipped: boolean
}
interface VoteRow {
  round_id: string
  participant_id: string
  value: string | null
}

const REACTION_TTL_MS = 4000
const TOKEN = 'supabase-session'
const ms = (iso: string | null) => (iso ? Date.parse(iso) : null)

export class SetupError extends Error {
  reason: 'auth' | 'schema' | 'network'
  constructor(reason: 'auth' | 'schema' | 'network', message: string) {
    super(message)
    this.reason = reason
  }
}

function toBackendError(error: PostgrestError | Error | unknown): BackendError {
  if (error instanceof BackendError) return error
  const e = error as Partial<PostgrestError> & { message?: string }
  const message = e.message ?? 'Неизвестная ошибка'
  if (e.code === '42501') return new BackendError('forbidden', message)
  if (e.code === 'P0002') return new BackendError('not_found', message)
  if (e.code === '23514' || e.code === '22001') return new BackendError('invalid', 'Проверьте введённые данные')
  if (!e.code || /fetch|network|Failed to/i.test(message)) return new BackendError('network', 'Нет соединения с сервером')
  return new BackendError('invalid', message)
}

function withTimeout<T>(promise: PromiseLike<T>, msTimeout: number): Promise<T> {
  return Promise.race([Promise.resolve(promise), new Promise<T>((_, reject) => setTimeout(() => reject(new Error('timeout')), msTimeout))])
}

export async function createSupabaseBackend(url: string, anonKey: string): Promise<Backend> {
  const client: SupabaseClient = createClient(url, anonKey, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: 'octopus-poker:auth' },
  })

  // ---- Identity: anonymous guest session, persisted for reconnects ----
  let { data: authData } = await withTimeout(client.auth.getSession(), 8000).catch(() => ({ data: { session: null } }))
  if (!authData.session) {
    const { data, error } = await withTimeout(client.auth.signInAnonymously(), 8000).catch((e: Error) => ({ data: { session: null }, error: e }))
    if (error || !data.session) throw new SetupError('auth', 'Включите Anonymous Sign-ins в Supabase → Authentication → Providers')
    authData = { session: data.session }
  }
  let accessToken = authData.session!.access_token
  await client.realtime.setAuth(accessToken)
  client.auth.onAuthStateChange((_event, session) => {
    if (!session) return
    accessToken = session.access_token
    void client.realtime.setAuth(session.access_token)
  })

  // ---- Schema probe: the migration must be applied ----
  const probe = await withTimeout(client.rpc('preview_room', { p_code: 'probe000' }), 8000).catch(() => ({ error: { code: 'network', message: 'timeout' } }))
  if (probe.error) {
    const code = (probe.error as { code?: string }).code
    if (code === 'PGRST202' || code === '42883' || code === 'PGRST205') throw new SetupError('schema', 'Примените SQL-миграцию supabase/migrations')
    if (code === 'network') throw new SetupError('network', 'Supabase недоступен')
  }

  let skew = 0
  const serverNow = () => Date.now() + skew
  const refreshers = new Map<string, Set<() => void>>()
  const refreshRoom = (roomId: string) => refreshers.get(roomId)?.forEach((r) => r())

  async function rpc<T>(fn: string, args: Record<string, unknown>, roomId?: string): Promise<T> {
    const { data, error } = await client.rpc(fn, args)
    if (error) throw toBackendError(error)
    if (roomId) refreshRoom(roomId)
    return data as T
  }

  async function select<T>(query: PromiseLike<{ data: T | null; error: PostgrestError | null }>): Promise<T> {
    const { data, error } = await query
    if (error) throw toBackendError(error)
    return data as T
  }

  async function fetchDB(roomId: string): Promise<server.DB> {
    const membership = await rpc<string>('my_membership', { p_room: roomId })
    if (membership === 'removed') throw new BackendError('removed', 'Вы больше не участник этой комнаты')
    if (membership === 'none') throw new BackendError('session', 'Сессия не найдена. Присоединитесь к комнате заново.')
    if (membership !== 'member') throw new BackendError('not_found', 'Комната не найдена')

    const [room, participants, rounds, markers, invites] = await Promise.all([
      select<RoomRow>(client.from('rooms').select('*').eq('id', roomId).single()),
      select<ParticipantRow[]>(client.from('participants').select('*').eq('room_id', roomId)),
      select<RoundRow[]>(client.from('rounds').select('*').eq('room_id', roomId).order('number', { ascending: false }).limit(200)),
      select<MarkerRow[]>(client.from('vote_markers').select('round_id, participant_id, skipped').eq('room_id', roomId)),
      select<{ code: string }[]>(client.from('room_invitations').select('code').eq('room_id', roomId).is('revoked_at', null)),
    ])
    const votes = rounds.length
      ? await select<VoteRow[]>(client.from('votes').select('round_id, participant_id, value').in('round_id', rounds.map((r) => r.id)))
      : []

    const uid = (await client.auth.getSession()).data.session?.user.id
    const meRow = participants.find((p) => p.user_id === uid && p.removed_at === null)
    if (!meRow) throw new BackendError('session', 'Сессия не найдена')

    const db = server.emptyDB()
    db.rooms[room.id] = {
      id: room.id,
      name: room.name,
      owner_id: room.owner_participant_id,
      current_round_id: room.current_round_id,
      created_at: ms(room.created_at)!,
      settings: { revealPolicy: room.reveal_policy, settingsPolicy: room.settings_policy, scale: room.scale, customScale: room.custom_scale, autoReveal: room.auto_reveal, taskTitles: room.task_titles ?? false },
    }
    for (const p of participants) {
      db.participants[p.id] = {
        id: p.id,
        room_id: p.room_id,
        name: p.name,
        avatar: p.avatar,
        role: p.role,
        can_reveal: p.can_reveal,
        joined_at: ms(p.joined_at)!,
        last_seen_at: ms(p.last_seen_at)!,
        presence_state: p.presence,
        removed_at: ms(p.removed_at),
      }
    }
    for (const r of rounds) {
      db.rounds[r.id] = {
        id: r.id,
        room_id: r.room_id,
        number: r.number,
        topic: r.topic,
        status: r.status,
        started_at: ms(r.started_at)!,
        revealed_at: ms(r.revealed_at),
        revealed_by: r.revealed_automatically ? 'auto' : r.revealed_by,
      }
    }
    // Markers say who voted; values exist only where RLS allowed them (own vote or revealed round).
    const values = new Map(votes.map((v) => [`${v.round_id}:${v.participant_id}`, v.value]))
    for (const m of markers) {
      const key = `${m.round_id}:${m.participant_id}`
      db.votes[key] = { round_id: m.round_id, participant_id: m.participant_id, value: m.skipped ? null : (values.get(key) ?? ''), updated_at: 0 }
    }
    for (const inv of invites) db.invitations[inv.code] = { code: inv.code, room_id: roomId, created_by: '', created_at: 0, revoked_at: null }
    db.sessions[TOKEN] = { token: TOKEN, participant_id: meRow.id, room_id: roomId, created_at: 0 }
    return db
  }

  return {
    kind: 'supabase',

    async createRoom(input) {
      const s = input.settings
      const args = {
        p_name: input.roomName.trim(),
        p_owner_name: input.ownerName.trim(),
        p_scale: s.scale,
        p_custom_scale: s.customScale,
        p_reveal_policy: s.revealPolicy,
        p_settings_policy: s.settingsPolicy,
        p_auto_reveal: s.autoReveal,
      }
      type Created = { room_id: string; participant_id: string; invite_code: string }
      let result = await client.rpc('create_room', { ...args, p_task_titles: s.taskTitles })
      // Database without the 20250102 migration: create the room without the task-titles flag.
      if (result.error?.code === 'PGRST202') result = await client.rpc('create_room', args)
      if (result.error) throw toBackendError(result.error)
      const data = result.data as Created
      return { roomId: data.room_id, participantId: data.participant_id, token: TOKEN, inviteCode: data.invite_code }
    },

    async previewRoom(code) {
      const rows = await rpc<{ room_id: string; name: string; participant_count: number; owner_name: string | null }[]>('preview_room', { p_code: code })
      const row = rows?.[0]
      return row ? ({ id: row.room_id, name: row.name, participantCount: row.participant_count, ownerName: row.owner_name ?? '' } satisfies RoomPreview) : null
    },

    async joinRoom(code, name) {
      if (!name.trim()) throw new BackendError('invalid', 'Заполните поле «Имя»')
      const data = await rpc<{ room_id: string; participant_id: string }>('join_room', { p_code: code, p_name: name.trim() })
      return { roomId: data.room_id, participantId: data.participant_id, token: TOKEN, inviteCode: code.trim().toLowerCase() }
    },

    subscribe(session, onSnapshot, onError) {
      const roomId = session.roomId
      let db: server.DB | null = null
      let last = ''
      let stopped = false
      let inflight = false
      let queued = false
      let debounce = 0

      const emit = () => {
        if (!db || stopped) return
        try {
          const snapshot = server.buildSnapshot(db, TOKEN, serverNow())
          const json = JSON.stringify(snapshot)
          if (json !== last) {
            last = json
            onSnapshot(snapshot)
          }
        } catch (error) {
          onError(toBackendError(error))
        }
      }
      const refresh = async () => {
        if (stopped) return
        if (inflight) return void (queued = true)
        inflight = true
        try {
          db = await fetchDB(roomId)
          emit()
        } catch (error) {
          if (!stopped) onError(toBackendError(error))
        } finally {
          inflight = false
          if (queued) {
            queued = false
            void refresh()
          }
        }
      }
      const schedule = () => {
        window.clearTimeout(debounce)
        debounce = window.setTimeout(refresh, 120)
      }

      const set = refreshers.get(roomId) ?? new Set()
      set.add(schedule)
      refreshers.set(roomId, set)

      const channel = client.channel(`db:${roomId}:${crypto.randomUUID().slice(0, 8)}`)
      channel.on('postgres_changes', { event: '*', schema: 'public', table: 'rooms', filter: `id=eq.${roomId}` }, schedule)
      for (const table of ['participants', 'rounds', 'vote_markers', 'room_invitations']) {
        channel.on('postgres_changes', { event: '*', schema: 'public', table, filter: `room_id=eq.${roomId}` }, schedule)
      }
      channel.subscribe((status) => {
        if (status === 'SUBSCRIBED') schedule()
      })

      void refresh()
      const tick = window.setInterval(emit, 3000) // presence is time-based
      const poll = window.setInterval(refresh, 15000) // safety net for missed events
      const onFocus = () => schedule()
      window.addEventListener('online', onFocus)

      return () => {
        stopped = true
        set.delete(schedule)
        window.clearInterval(tick)
        window.clearInterval(poll)
        window.clearTimeout(debounce)
        window.removeEventListener('online', onFocus)
        void client.removeChannel(channel)
      }
    },

    async heartbeat(s, state) {
      if (state === 'offline') {
        // Sent while the page unloads: keepalive lets the browser finish the request after the tab closes.
        await fetch(`${url}/rest/v1/rpc/heartbeat`, {
          method: 'POST',
          keepalive: true,
          headers: { apikey: anonKey, Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ p_room: s.roomId, p_state: 'offline' }),
        }).catch(() => undefined)
        return
      }
      const now = await rpc<string>('heartbeat', { p_room: s.roomId, p_state: state })
      if (now) skew = Date.parse(now) - Date.now()
    },
    castVote: (s, value) =>
      rpc('cast_vote', { p_room: s.roomId, p_value: value === SKIP ? null : value, p_skip: value === null || value === SKIP }, s.roomId),
    retractVote: (s) => rpc('retract_vote', { p_room: s.roomId }, s.roomId),
    reveal: (s) => rpc('reveal_round', { p_room: s.roomId }, s.roomId),
    restartRound: (s, topic) => rpc('restart_round', { p_room: s.roomId, p_topic: topic }, s.roomId),
    revote: (s) => rpc('revote_round', { p_room: s.roomId }, s.roomId),
    setTopic: (s, topic) => rpc('set_topic', { p_room: s.roomId, p_topic: topic }, s.roomId),
    updateRoom: (s, patch) => rpc('update_room', { p_room: s.roomId, p_name: patch.name ?? null, p_settings: patch.settings ?? {} }, s.roomId),
    regenerateInvite: (s) => rpc<string>('regenerate_invite', { p_room: s.roomId }, s.roomId),
    updateParticipant: (s, id, patch) => rpc('update_participant', { p_target: id, p_role: patch.role ?? null, p_can_reveal: patch.canReveal ?? null }, s.roomId),
    removeParticipant: (s, id) => rpc('remove_participant', { p_target: id }, s.roomId),
    transferOwnership: (s, id) => rpc('transfer_ownership', { p_target: id }, s.roomId),
    updateProfile: (s, patch) => rpc('update_profile', { p_room: s.roomId, p_name: patch.name ?? null, p_avatar: patch.avatar ?? null }, s.roomId),

    async uploadAvatar(_s, file) {
      const uid = (await client.auth.getSession()).data.session?.user.id
      if (!uid) throw new BackendError('session', 'Сессия не найдена')
      const path = `${uid}/${Date.now()}.webp`
      const { error } = await client.storage.from('avatars').upload(path, file, { contentType: file.type || 'image/webp', cacheControl: '31536000', upsert: false })
      if (error) throw new BackendError('invalid', `Не удалось загрузить изображение: ${error.message}`)
      return client.storage.from('avatars').getPublicUrl(path).data.publicUrl
    },

    leave: (s) => rpc('leave_room', { p_room: s.roomId }, s.roomId),
    sendReaction: (s, emoji) => rpc('send_reaction', { p_room: s.roomId, p_emoji: emoji }),

    onReaction(session, listener) {
      const subscribedAt = Date.now()
      const channel = client.channel(`room:${session.roomId}`, { config: { private: true } })
      channel.on('broadcast', { event: 'reaction' }, ({ payload }) => {
        const r = payload as Reaction
        // Ephemeral: drop anything sent before subscribing or delivered late (no replay on reconnect).
        if (r.roomId !== session.roomId || r.sentAt - skew < subscribedAt - 1000 || serverNow() - r.sentAt > REACTION_TTL_MS) return
        listener(r)
      })
      channel.subscribe()
      return () => void client.removeChannel(channel)
    },
  }
}
