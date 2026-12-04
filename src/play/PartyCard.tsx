import { useState } from 'react'
import { IconEyes } from '../components/ui.tsx'
import { Spectrum } from '../components/Spectrum.tsx'
import { mutateParty } from '../lib/api.ts'
import { partyClue, privatePartyCard } from '../shared/middle-games.ts'
import type { PartyState } from '../shared/types.ts'
import { Message } from './Message.tsx'

export function PartyCard({ roomId, game, playerId }: { roomId: string; game: PartyState; playerId: string }) {
  const [shown, setShown] = useState(false)
  const card = privatePartyCard(game, playerId)
  const givingClue = game.kind === 'wavelength' && game.stage === 'clue' && game.clue_giver_id === playerId
  // Wavelength guessers have nothing secret to read: the whole round plays out on the big screen.
  if (game.kind === 'wavelength' && !givingClue)
    return (
      <Message
        icon={<IconEyes size={84} />}
        iconClass="message-icon-lookup"
        title={game.stage === 'clue' ? 'Waiting for the clue…' : 'Look up!'}
        body={
          game.stage === 'clue'
            ? 'The clue will pop up on the big screen. Everything happens there.'
            : game.clue_giver_id === playerId
              ? 'Your clue is on the big screen. Stay quiet while the group guesses.'
              : 'Guess together on the big screen.'
        }
      />
    )
  return (
    <section className="card pad step party-phone">
      <h1>{game.kind === 'wavelength' ? 'Wavelength' : 'Imposter'}</h1>
      <p>Keep your phone facing you. Look up when you have read your card.</p>
      {card ? (
        <>
          {shown || game.stage === 'reveal' ? (
            <>
              <h2>{card.title}</h2>
              <p>{card.body}</p>
              {givingClue && <Spectrum game={game} dot />}
            </>
          ) : (
            <p>Your card is face down.</p>
          )}
          {game.stage !== 'reveal' && (
            <button className="btn" aria-pressed={shown} onClick={() => setShown(!shown)}>
              {shown ? 'Hide my card' : 'Show my card'}
            </button>
          )}
          {givingClue && <ClueForm roomId={roomId} />}
        </>
      ) : (
        <p>Watch the shared screen for this round.</p>
      )}
    </section>
  )
}

function ClueForm({ roomId }: { roomId: string }) {
  const [clue, setClue] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return (
    <form
      className="step"
      onSubmit={(event) => {
        event.preventDefault()
        if (busy) return
        setBusy(true)
        setError('')
        mutateParty(roomId, (game) => partyClue(game, clue))
          .catch((failure: unknown) => setError(failure instanceof Error ? failure.message : 'Your clue did not send. Try again.'))
          .finally(() => setBusy(false))
      }}
    >
      <label className="field">
        Your clue
        <input
          className="input"
          maxLength={120}
          value={clue}
          onChange={(event) => setClue(event.target.value)}
          disabled={busy}
          placeholder="No numbers!"
        />
      </label>
      <button className="btn" disabled={busy || !clue.trim()}>
        Send to the big screen
      </button>
      {error && <p role="alert">{error}</p>}
    </form>
  )
}
