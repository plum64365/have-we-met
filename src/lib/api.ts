// Every database write in the app goes through this file.

import { GameSaveError } from '../shared/save-errors.ts'
import { MAX_PLAYERS } from '../shared/quiz.ts'
import type { Step } from '../shared/machine.ts'
import type {
  AvatarColor,
  GameContent,
  HabetState,
  PartyState,
  PlayerRow,
  RoomRow,
  Tier,
  TierPlacementRow,
} from '../shared/types.ts'
import { randomRoomCode } from './roomCode.ts'
import { supabase } from './supabase.ts'

const UNIQUE_VIOLATION = '23505'

export async function createRoom(): Promise<RoomRow> {
  let lastError = 'Could not create a room'
  for (let attempt = 0; attempt < 6; attempt++) {
    const { data, error } = await supabase.from('rooms').insert({ code: randomRoomCode() }).select().single()
    if (data) return data as RoomRow
    lastError = error?.message ?? lastError
    if (error?.code !== UNIQUE_VIOLATION) break // anything but a code collision is a real problem
  }
  throw new Error(lastError)
}

export async function fetchRoomByCode(code: string): Promise<RoomRow | null> {
  const { data, error } = await supabase.from('rooms').select().eq('code', code.toUpperCase()).maybeSingle()
  if (error) throw new GameSaveError(error)
  return (data as RoomRow | null) ?? null
}

export interface RoomTables {
  players: PlayerRow[]
  placements: TierPlacementRow[]
}

export async function fetchRoomTables(roomId: string): Promise<RoomTables> {
  const [players, placements] = await Promise.all([
    supabase.from('players').select().eq('room_id', roomId).order('joined_at'),
    supabase.from('tier_placements').select().eq('room_id', roomId),
  ])
  const failed = [players, placements].find((r) => r.error)
  if (failed?.error) throw new Error(failed.error.message)
  return {
    players: (players.data ?? []) as PlayerRow[],
    placements: (placements.data ?? []) as TierPlacementRow[],
  }
}

export type JoinProblem = 'full' | 'started' | 'name_taken' | 'unknown'

export class JoinError extends Error {
  problem: JoinProblem
  constructor(problem: JoinProblem, message: string) {
    super(message)
    this.problem = problem
  }
}

/** Adds this phone to the room. The 12-player cap and lobby-only rule are enforced by the database. */
export async function joinRoom(roomId: string, playerId: string, name: string, avatar: AvatarColor): Promise<void> {
  const { error } = await supabase.from('players').insert({ id: playerId, room_id: roomId, name: name.trim(), avatar })
  if (!error) return
  if (error.message.includes('ROOM_FULL')) {
    throw new JoinError('full', `This room already has ${MAX_PLAYERS} players. Catch the next game!`)
  }
  if (error.message.includes('GAME_STARTED')) {
    throw new JoinError('started', 'This game already started. Catch the next round!')
  }
  if (error.code === UNIQUE_VIOLATION && error.message.includes('players_room_name_idx')) {
    throw new JoinError('name_taken', 'Someone already took that name. Try another one.')
  }
  if (error.code === UNIQUE_VIOLATION) return // same player id already in: a double tap, treat as joined
  throw new JoinError('unknown', `Could not join: ${error.message}`)
}

export async function updatePlayer(playerId: string, patch: Partial<PlayerRow>): Promise<void> {
  const { error } = await supabase.from('players').update(patch).eq('id', playerId)
  if (error) throw new GameSaveError(error)
}

/** A delayed save from an earlier game must never overwrite the new round's quiz. */
export async function updateQuizPlayer(playerId: string, round: number, patch: Partial<PlayerRow>): Promise<void> {
  const { data, error } = await supabase.from('players').update(patch)
    .eq('id', playerId).eq('quiz_round', round).select('id')
  if (error) throw new GameSaveError(error)
  if (!data?.length) throw new Error('Your quiz did not save. The room may have moved on or the server refused the update. Your draft is kept; refresh or ask the host.')
}

export async function removePlayer(playerId: string, roomId?: string): Promise<void> {
  let query = supabase.from('players').delete().eq('id', playerId)
  if (roomId) query = query.eq('room_id', roomId)
  const { data, error } = await query.select('id')
  if (error) throw new GameSaveError(error)
  if (!data?.length) throw new Error('This player was not removed. Refresh the room and try again.')
}

/** Stores a rounded location (or clears it with nulls). Nobody can read it back from the browser. */
export async function setPlayerLocation(playerId: string, lat: number | null, lng: number | null): Promise<void> {
  const { error } = await supabase.rpc('set_player_location', { p_player_id: playerId, p_lat: lat, p_lng: lng })
  if (error) throw new GameSaveError(error)
}

export function touchPlayer(playerId: string) {
  void supabase.from('players').update({ last_seen: new Date().toISOString() }).eq('id', playerId).then(() => {})
}

/**
 * Moves the room to a new phase. Guarded by `rev`: if someone else (host vs wizard)
 * already changed the room since `room` was read, nothing is written and this returns false.
 * The database bumps `rev` by itself on every update to a room (see the migration).
 */
export async function applyStep(room: RoomRow, step: Step, extra: Partial<RoomRow> = {}): Promise<boolean> {
  const { data, error } = await supabase
    .from('rooms')
    .update({ ...extra, phase: step.phase, phase_data: step.phase_data })
    .eq('id', room.id)
    .eq('rev', room.rev)
    .select('id')
  if (error) throw new GameSaveError(error)
  return (data ?? []).length > 0
}

/**
 * Changes the Habet game from any device. Reads the latest room, applies the pure `change`,
 * and writes it back guarded by `rev`. Several phones vote at once, so a conflict rereads and
 * tries again. `change` may throw to refuse (for example, an answer with a used letter).
 */
export function mutateHabet(roomId: string, change: (game: HabetState) => HabetState): Promise<HabetState> {
  return mutateMiddle(roomId, 'habet', 'Habet has ended.', change)
}

/** Changes Wavelength or Imposter from a phone, such as the clue giver typing their clue. */
export function mutateParty(roomId: string, change: (game: PartyState) => PartyState): Promise<PartyState> {
  return mutateMiddle(roomId, 'party', 'This round has ended.', change)
}

async function mutateMiddle<K extends 'habet' | 'party', G extends NonNullable<RoomRow['phase_data'][K]>>(
  roomId: string,
  key: K,
  ended: string,
  change: (game: G) => G,
): Promise<G> {
  for (let attempt = 0; attempt < 8; attempt++) {
    const { data: room, error } = await supabase.from('rooms').select().eq('id', roomId).maybeSingle()
    if (error) throw new GameSaveError(error)
    const current = (room as RoomRow | null)?.phase_data[key] as G | undefined
    if (!room || room.phase !== 'wit_answer' || !current) throw new Error(ended)
    const next = change(current)
    if (next === current) return current
    const saved = await applyStep(room as RoomRow, { phase: 'wit_answer', phase_data: { ...room.phase_data, [key]: next } })
    if (saved) return next
    await new Promise((resolve) => setTimeout(resolve, 60 + Math.random() * 180 * (attempt + 1)))
  }
  throw new Error('Too many people tapped at once. Try again.')
}

/** Changes room fields other than the phase (content, quick play, phase_data tweaks). */
export async function patchRoom(room: RoomRow, patch: Partial<RoomRow>): Promise<void> {
  const { data, error } = await supabase.from('rooms').update(patch).eq('id', room.id).select('id')
  if (error) throw new GameSaveError(error)
  if (!data?.length) throw new Error('The room could not be saved. It may have closed or the server denied permission.')
}

export async function saveContent(room: RoomRow, content: GameContent, source: RoomRow['content_source']): Promise<void> {
  await patchRoom(room, { content, content_source: source, build_status: 'ready' })
}

/** "Play again": same room and players, a new round, back to the lobby. */
export async function playAgain(room: RoomRow): Promise<boolean> {
  return applyStep(
    room,
    { phase: 'lobby', phase_data: {} },
    { round: room.round + 1, content: null, content_source: null, build_status: 'idle' },
  )
}

export async function placeTier(room: RoomRow, itemIndex: number, tier: Tier): Promise<void> {
  const { error } = await supabase.from('tier_placements').upsert(
    { room_id: room.id, round: room.round, item_index: itemIndex, tier, placed_at: new Date().toISOString() },
    { onConflict: 'room_id,round,item_index' },
  )
  if (error) throw new GameSaveError(error)
}

export async function removeTier(room: RoomRow, itemIndex: number): Promise<void> {
  const { error } = await supabase
    .from('tier_placements')
    .delete()
    .eq('room_id', room.id)
    .eq('round', room.round)
    .eq('item_index', itemIndex)
  if (error) throw new GameSaveError(error)
}
