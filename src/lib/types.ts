export type Role = 'owner' | 'moderator' | 'member' | 'observer'
export type ScaleKind = 'fibonacci' | 'modified' | 'tshirt' | 'powers' | 'custom'
export type RevealPolicy = 'owner' | 'permitted'
export type SettingsPolicy = 'owner' | 'moderators'
export type Presence = 'online' | 'away' | 'offline'
export type RoundStatus = 'voting' | 'revealed' | 'abandoned'

export interface RoomSettings {
  revealPolicy: RevealPolicy
  settingsPolicy: SettingsPolicy
  scale: ScaleKind
  customScale: string[]
  autoReveal: boolean
  /** Ask for a task title per round; when off, rounds are just numbered. */
  taskTitles: boolean
}

export interface Room {
  id: string
  name: string
  ownerId: string
  inviteCode: string
  settings: RoomSettings
  currentRoundId: string
  createdAt: number
}

export interface Participant {
  id: string
  roomId: string
  name: string
  avatar: string
  role: Role
  canReveal: boolean
  joinedAt: number
  lastSeenAt: number
  presence: Presence
}

export interface Round {
  id: string
  roomId: string
  number: number
  topic: string
  status: RoundStatus
  startedAt: number
  revealedAt: number | null
  revealedBy: 'auto' | string | null
}

/** Vote as seen by the current viewer. `value` is only present for own votes or revealed rounds. */
export interface VoteView {
  participantId: string
  skipped: boolean
  value?: string
}

export interface RoundSummary {
  round: Round
  votes: { participantId: string; value: string | null }[]
  /** Number of participants who voted in an abandoned round (values stay hidden). */
  participation: number
}

export interface Permissions {
  canReveal: boolean
  canEditSettings: boolean
  canManageParticipants: boolean
  isActingHost: boolean
}

export interface RoomSnapshot {
  room: Room
  me: Participant
  participants: Participant[]
  /** Archived participants that still appear in history. */
  formerParticipants: Pick<Participant, 'id' | 'name' | 'avatar'>[]
  round: Round
  votes: VoteView[]
  history: RoundSummary[]
  hostId: string
  permissions: Permissions
}

export interface Session {
  roomId: string
  participantId: string
  token: string
}

export interface RoomPreview {
  id: string
  name: string
  participantCount: number
  ownerName: string
}

export interface Reaction {
  id: string
  roomId: string
  participantId: string
  emoji: string
  sentAt: number
}

export const REACTIONS = ['👍', '👎', '❤️', '🔥', '😂', '🤔', '👀', '🎉', '🚀', '🫠', '🫡', '🐙'] as const

export const ROLE_LABEL: Record<Role, string> = {
  owner: 'Владелец',
  moderator: 'Модератор',
  member: 'Участник',
  observer: 'Наблюдатель',
}
