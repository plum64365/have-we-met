import type { RoomRow } from './types.ts'

/** Result and discussion screens stay quiet, even when the host has music enabled. */
export function gameMusicActive(room: Pick<RoomRow, 'phase' | 'phase_data'>): boolean {
  if (room.phase === 'tierlist') return true
  if (room.phase !== 'wit_answer') return false
  const { habet, party } = room.phase_data
  if (habet) return habet.status === 'playing' && !habet.paused
  if (party) return party.stage !== 'reveal' && party.stage !== 'guess' && party.stage !== 'vote'
  return false
}
