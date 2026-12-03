import { HABET_LIVES } from '../shared/types.ts'

export function Lives({ count }: { count: number }) {
  return (
    <span className="habet-lives" aria-label={`${count} of ${HABET_LIVES} lives`}>
      {Array.from({ length: HABET_LIVES }, (_, i) => (i < count ? '♥' : '♡')).join('')}
    </span>
  )
}
