import { useEffect, useState } from 'react'
import { serverNow, syncClock } from '../lib/serverClock.ts'

/**
 * Whole seconds left until an ISO deadline (0 once it has passed, null with no deadline).
 * Counts against the database's clock, so every device in the room shows the same number.
 */
export function useCountdown(deadline: string | undefined | null): number | null {
  const [now, setNow] = useState(() => serverNow())
  useEffect(() => {
    if (!deadline) return
    void syncClock().then(() => setNow(serverNow()))
    setNow(serverNow())
    const tick = setInterval(() => setNow(serverNow()), 250)
    return () => clearInterval(tick)
  }, [deadline])
  if (!deadline) return null
  return Math.max(0, Math.ceil((new Date(deadline).getTime() - now) / 1000))
}
