import type { Reaction, Role, RoomPreview, RoomSettings, RoomSnapshot, Session } from '../types'

export type ErrorCode = 'not_found' | 'forbidden' | 'invalid' | 'session' | 'removed' | 'network'

export class BackendError extends Error {
  code: ErrorCode
  constructor(code: ErrorCode, message: string) {
    super(message)
    this.code = code
  }
}

export interface CreateRoomInput {
  roomName: string
  ownerName: string
  settings: RoomSettings
}

export type PresenceState = 'active' | 'away' | 'offline'

/**
 * Transport-agnostic contract between UI and backend.
 * Every mutation is authorized on the server side using the session token;
 * the UI never decides permissions on its own.
 */
export interface Backend {
  readonly kind: 'local' | 'supabase'
  createRoom(input: CreateRoomInput): Promise<Session & { inviteCode: string }>
  previewRoom(inviteCode: string): Promise<RoomPreview | null>
  joinRoom(inviteCode: string, name: string): Promise<Session & { inviteCode: string }>
  subscribe(session: Session, onSnapshot: (snapshot: RoomSnapshot) => void, onError: (error: BackendError) => void): () => void
  heartbeat(session: Session, state: PresenceState): Promise<void>
  castVote(session: Session, value: string | null): Promise<void>
  retractVote(session: Session): Promise<void>
  reveal(session: Session): Promise<void>
  restartRound(session: Session, topic: string): Promise<void>
  /** Reopens the revealed current round for another vote; it stays the same round in history. */
  revote(session: Session): Promise<void>
  setTopic(session: Session, topic: string): Promise<void>
  updateRoom(session: Session, patch: { name?: string; settings?: Partial<RoomSettings> }): Promise<void>
  regenerateInvite(session: Session): Promise<string>
  updateParticipant(session: Session, targetId: string, patch: { role?: Exclude<Role, 'owner'>; canReveal?: boolean }): Promise<void>
  removeParticipant(session: Session, targetId: string): Promise<void>
  transferOwnership(session: Session, targetId: string): Promise<void>
  updateProfile(session: Session, patch: { name?: string; avatar?: string }): Promise<void>
  uploadAvatar(session: Session, file: Blob): Promise<string>
  leave(session: Session): Promise<void>
  sendReaction(session: Session, emoji: string): Promise<void>
  onReaction(session: Session, listener: (reaction: Reaction) => void): () => void
}
