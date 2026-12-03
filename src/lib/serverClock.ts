import { supabase } from './supabase.ts'

/**
 * Device clocks drift seconds apart (phones especially), so game deadlines are written and
 * read against the database's clock. `offset` is how far that clock is ahead of this device's.
 */
let offset = 0
let syncedAt = 0
let syncing: Promise<void> | null = null
const RESYNC_MS = 60_000
const SAMPLES = 5

/** This device's best estimate of the database's clock, in ms since the epoch. */
export const serverNow = () => Date.now() + offset

async function measure() {
  let fastest = Infinity
  for (let i = 0; i < SAMPLES; i++) {
    const sent = Date.now()
    const { data, error } = await supabase.rpc('server_now')
    const received = Date.now()
    if (error || typeof data !== 'number') continue
    // The fastest round trip has the least room for uneven up/down latency.
    if (received - sent < fastest) {
      fastest = received - sent
      offset = data - (sent + received) / 2
    }
  }
  // Retry soon after a failed sync rather than waiting the full minute.
  syncedAt = fastest < Infinity ? Date.now() : Date.now() - RESYNC_MS + 5_000
}

/** Measures the offset if it has not been measured in the last minute. Never throws. */
export function syncClock(): Promise<void> {
  if (syncing) return syncing
  if (Date.now() - syncedAt < RESYNC_MS) return Promise.resolve()
  syncing = measure()
    .catch(() => {})
    .finally(() => {
      syncing = null
    })
  return syncing
}
