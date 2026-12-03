import { useState } from 'react'
import { Blob } from '../components/ui.tsx'
import { Lives } from '../host/Lives.tsx'
import { useCountdown } from '../hooks/useCountdown.ts'
import { mutateHabet } from '../lib/api.ts'
import { serverNow } from '../lib/serverClock.ts'
import {
  HABET_LETTERS,
  challengeHabet,
  currentHabetPlayer,
  habetChallengeCount,
  habetAwards,
  habetChallenged,
  habetProblem,
  habetStandings,
  passHabet,
  submitHabet,
} from '../shared/habet.ts'
import type { HabetState, PlayerRow, RoomRow } from '../shared/types.ts'

interface Props {
  room: RoomRow
  players: PlayerRow[]
  player: PlayerRow
}

const ordinal = (n: number) => {
  const tail = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'
  return `${n}${tail}`
}
const MEDAL = ['gold', 'silver', 'bronze']

const LOSS = { time: 'Time ran out', pass: 'You passed', struck: 'The group said your answer didn’t count' } as const

function LetterBank({ game, lives }: { game: HabetState; lives?: number }) {
  return (
    <div className="habet-phone-bank">
      <p className="habet-phone-topic">
        {game.topic}
        {lives !== undefined && game.status === 'playing' && (
          <>
            {' · '}
            <Lives count={lives} />
          </>
        )}
      </p>
      <ul aria-label="Letters">
        {HABET_LETTERS.map((letter) => {
          const used = game.blocked.includes(letter)
          return (
            <li key={letter} className={used ? 'used' : ''} aria-label={used ? `${letter} used` : `${letter} open`}>
              {letter}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

export function HabetPhone({ room, players, player }: Props) {
  const game = room.phase_data.habet
  const [text, setText] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  /** Answer index whose "doesn't count?" popup this phone closed. */
  const [dismissed, setDismissed] = useState(-1)
  const turnLeft = useCountdown(game?.status === 'playing' && !game.paused ? game.deadline : null)
  if (!game) return null

  const me = player.id
  const name = (id: string) => players.find((p) => p.id === id)
  const lives = game.lives[me] ?? 0
  const out = game.status === 'playing' && lives === 0
  const current = currentHabetPlayer(game)
  const challenged = habetChallenged(game)
  const count = habetChallengeCount(game)
  const myVote = !!game.challenge?.votes.includes(me)
  const clock = game.paused ? 'Paused' : `${turnLeft ?? 0}s`
  const loss = game.last_loss?.player_id === me && game.turn - game.last_loss.turn <= 1 ? game.last_loss : null

  const run = async (change: (g: HabetState) => HabetState, onDone?: () => void) => {
    setSaving(true)
    setError('')
    try {
      await mutateHabet(room.id, change)
      onDone?.()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Try again.')
    } finally {
      setSaving(false)
    }
  }
  const vote = () => run((g) => challengeHabet(g, me))
  const answers = (list: HabetState['answers']) => (
    <ul className="habet-phone-answers">
      {list.map((a, i) => (
        <li key={i} className={a.struck ? 'struck' : ''}>
          <strong>{a.text}</strong> <span>{name(a.player_id)?.name}</span>
        </li>
      ))}
    </ul>
  )

  let body
  if (game.status === 'rules') {
    body = (
      <section className="card pad step habet-phone-card">
        <h1>Habet</h1>
        <ol className="habet-phone-rules">
          <li>On your turn, type something that fits the topic.</li>
          <li>It must start with a letter nobody has used.</li>
          <li>It counts right away. While the next player thinks, everyone else can vote that it doesn’t count.</li>
          <li>If half say it doesn’t, or your time runs out, you lose a life. You have 3.</li>
          <li>Turns get faster as lives run out. Last one standing wins.</li>
        </ol>
        <p className="habet-phone-wait">Waiting for the host to start…</p>
      </section>
    )
  } else if (game.status === 'complete') {
    const standings = habetStandings(game)
    const place = standings.indexOf(me)
    const winner = name(game.winners[0])
    const awards = habetAwards(game)
    const mine = game.answers.filter((a) => a.player_id === me && !a.struck)
    body = (
      <section className="card pad step habet-phone-card habet-phone-done">
        {place === 0 ? (
          <div className="habet-phone-champ">
            <Blob color={player.avatar} size={110} />
            <h1>You won!</h1>
            <p>
              <Lives count={lives} /> to spare
            </p>
          </div>
        ) : (
          <>
            <div className="habet-phone-place">
              <span className={`habet-phone-medal ${MEDAL[place] ?? ''}`}>{place >= 0 ? ordinal(place + 1) : '–'}</span>
              <h1>{place >= 0 ? `You came ${ordinal(place + 1)} of ${standings.length}` : 'Round over'}</h1>
            </div>
            {winner && (
              <p className="habet-phone-winner">
                <Blob color={winner.avatar} size={32} /> {winner.name} won
              </p>
            )}
          </>
        )}
        {awards.length > 0 && (
          <ul className="habet-phone-awards" aria-label="Awards">
            {awards.map((award) => (
              <li key={award.id} className={`habet-award-${award.id} ${award.player_id === me ? 'mine' : ''}`}>
                <span className="habet-phone-award-title">
                  {award.player_id === me ? `You got ${award.title}!` : award.title}
                </span>
                <span>
                  {award.player_id === me ? '' : `${name(award.player_id)?.name ?? 'Someone'} · `}
                  {award.detail}
                </span>
              </li>
            ))}
          </ul>
        )}
        {mine.length > 0 && (
          <div className="habet-phone-mine-list">
            <p className="habet-phone-wait">Your answers</p>
            <ul>
              {mine.map((a) => (
                <li key={a.letter + a.text}>{a.text}</li>
              ))}
            </ul>
          </div>
        )}
        <p className="habet-phone-wait">Look up at the big screen for what's next.</p>
      </section>
    )
  } else if (current === me) {
    const problem = text.trim() ? habetProblem(game, text) : ''
    body = (
      <form
        className="card pad step habet-phone-card habet-phone-mine"
        onSubmit={(e) => {
          e.preventDefault()
          if (!saving && text.trim() && !problem)
            void run(
              (g) => submitHabet(g, me, text, serverNow()),
              () => setText(''),
            )
        }}
      >
        <h1>Your turn!</h1>
        <p className="habet-phone-clock" aria-live="off">
          {clock}
        </p>
        <input
          className="input habet-phone-input"
          autoFocus
          maxLength={60}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Your answer"
          aria-label="Your answer"
          autoCapitalize="sentences"
          autoComplete="off"
        />
        {problem && <p className="habet-phone-hint">{problem}</p>}
        <button className="btn btn-big" type="submit" disabled={saving || !text.trim() || !!problem || !!game.paused}>
          Send
        </button>
        <button
          type="button"
          className="habet-phone-pass"
          disabled={saving || !!game.paused}
          onClick={() => void run((g) => passHabet(g, serverNow(), me))}
        >
          Pass (lose a life)
        </button>
        {challenged && challenged.player_id !== me && (
          <button type="button" className="habet-phone-pass" disabled={saving} onClick={() => void vote()}>
            {myVote ? `Take back my vote on “${challenged.text}”` : `“${challenged.text}” doesn’t count`}
          </button>
        )}
      </form>
    )
  } else {
    const thinker = current ? name(current) : undefined
    body = (
      <section className="card pad step habet-phone-card" role="status">
        {thinker && (
          <div className="habet-phone-thinker">
            <Blob color={thinker.avatar} size={72} />
            <h1>
              {thinker.name} is thinking… {clock}
            </h1>
            <Lives count={game.lives[thinker.id] ?? 0} />
          </div>
        )}
        {challenged?.player_id === me && (
          <p className="habet-phone-hint">
            Your “{challenged.text}” counted. {count.votes} of {count.needed} said it doesn’t.
          </p>
        )}
        {game.answers.length > 0 && answers(game.answers.slice(-4).reverse())}
      </section>
    )
  }

  const popup =
    challenged && current !== me && challenged.player_id !== me && dismissed !== game.challenge?.answer_index

  return (
    <div className="habet-phone">
      {game.status !== 'complete' && <LetterBank game={game} lives={lives} />}
      {out && <p className="habet-phone-out">You’re out, but you can still vote</p>}
      {loss && game.status === 'playing' && (
        <p className="habet-phone-out habet-phone-loss">
          {LOSS[loss.reason]}. {lives ? `${lives} ${lives === 1 ? 'life' : 'lives'} left.` : 'You’re out.'}
        </p>
      )}
      {body}
      {error && (
        <p className="habet-phone-hint" role="alert">
          {error}
        </p>
      )}
      {popup && challenged && (
        <div className="habet-phone-pop" role="dialog" aria-label="Does the last answer count?">
          <p>
            {name(challenged.player_id)?.name} said <strong>“{challenged.text}”</strong>
          </p>
          <h2>Does it not count?</h2>
          <p className="habet-phone-wait">
            {count.votes} of {count.needed} votes needed to take away a life
          </p>
          <div className="habet-phone-votes">
            <button className="btn btn-big btn-cyan" disabled={saving} onClick={() => void vote()}>
              {myVote ? 'Take it back' : 'Doesn’t count'}
            </button>
            <button
              className="btn btn-big btn-white"
              disabled={saving}
              onClick={() => setDismissed(game.challenge?.answer_index ?? -1)}
            >
              {myVote ? 'Close' : 'It counts'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
