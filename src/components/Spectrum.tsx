import type { PartyState } from '../shared/types.ts'

/** The scale. `reveal` stars the target; `dot` marks it for the clue giver's phone. */
export function Spectrum({
  game,
  reveal = false,
  dot = false,
  guess,
  onGuess,
  disabled = false,
}: {
  game: PartyState
  reveal?: boolean
  dot?: boolean
  /** With `onGuess`, the scale becomes a slider: drag the dot to guess. */
  guess?: number
  onGuess?: (value: number) => void
  disabled?: boolean
}) {
  return (
    <div className="party-spectrum">
      <div className="party-spectrum-labels">
        <strong>{game.left}</strong>
        <strong>{game.right}</strong>
      </div>
      <div className="party-spectrum-track">
        {reveal && (
          <span style={{ left: `${game.target}%` }} aria-label={`Target ${game.target}`}>
            ★
          </span>
        )}
        {onGuess && (
          <input
            type="range"
            className="party-spectrum-range"
            aria-label="Group guess"
            min={0}
            max={100}
            value={guess ?? 50}
            onChange={(event) => onGuess(Number(event.target.value))}
            disabled={disabled}
          />
        )}
        {dot && <i className="party-spectrum-dot" style={{ left: `${game.target}%` }} aria-label="Your target" />}
      </div>
      <div className="party-spectrum-labels">
        <span>0</span>
        <span>100</span>
      </div>
    </div>
  )
}
