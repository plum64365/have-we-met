import { useEffect, useRef, useState } from 'react'
import { Blob, IconArrow } from '../components/ui.tsx'
import { useCountdown } from '../hooks/useCountdown.ts'
import { mutateHabet } from '../lib/api.ts'
import { serverNow } from '../lib/serverClock.ts'
import { Lives } from './Lives.tsx'
import type { HostScreenProps } from '../pages/Host.tsx'
import {
  HABET_GRACE_MS,
  HABET_LETTERS,
  beginHabet,
  currentHabetPlayer,
  expireHabet,
  habetChallengeCount,
  habetChallenged,
} from '../shared/habet.ts'
import type { HabetState } from '../shared/types.ts'

const RULES = [
  <>
    On your turn, type <strong>something that fits the topic</strong> on your phone.
  </>,
  <>
    It must start with a <strong>letter nobody has used</strong>.
  </>,
  <>
    It <strong>counts straight away</strong>. While the next player thinks, everyone else can{' '}
    <strong>vote that it doesn’t count</strong>.
  </>,
  <>
    If <strong>half say it doesn’t</strong>, or <strong>your time runs out</strong>, you{' '}
    <strong>lose one of your 3 lives</strong>. Turns get <strong>faster</strong> as lives run out.
  </>,
]
const rosterColumns = (n: number) => (n <= 4 ? 1 : n <= 12 ? 3 : n <= 20 ? 4 : 5)
const LOSS = { time: 'ran out of time', pass: 'passed', struck: 'had an answer voted out' } as const

export function Habet(props: HostScreenProps) {
  const game = props.room.phase_data.habet
  return game ? <HabetRound {...props} game={game} /> : null
}
function HabetRound({ room, state, act, game }: HostScreenProps & { game: HabetState }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const working = useRef(false)
  const attempted = useRef('')
  const live = game.status === 'playing'
  const seconds = useCountdown(live && !game.paused ? game.deadline : null)
  const person = (id?: string) => state.players.find((p) => p.id === id)
  const name = (id?: string) => person(id)?.name ?? 'Someone'
  const playerId = currentHabetPlayer(game)
  const player = person(playerId)
  const complete = game.status === 'complete'
  const winners = game.winners.map((id) => person(id)?.name).filter(Boolean).join(' + ')
  const update = async (make: (g: HabetState) => HabetState) => {
    if (working.current) return
    working.current = true
    setBusy(true)
    setError('')
    try {
      await mutateHabet(room.id, make)
      state.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That did not save. Try again.')
    } finally {
      working.current = false
      setBusy(false)
    }
  }
  // The host ends a turn once the grace period after the deadline has passed, so an answer sent
  // at the last moment still lands. Each saved revision gets at most one automatic expiry attempt.
  const timed = live && !game.paused
  useEffect(() => {
    if (!timed || busy) return
    const key = `${room.rev}:${game.turn}`
    if (attempted.current === key) return
    const wait = Date.parse(game.deadline) + HABET_GRACE_MS - serverNow()
    const timer = setTimeout(() => {
      attempted.current = key
      void update((g) => expireHabet(g, serverNow()))
    }, Math.max(0, wait))
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timed, busy, room.rev, game.turn, game.deadline])

  const challenged = habetChallenged(game)
  const count = habetChallengeCount(game)
  const loss = game.last_loss && game.turn - game.last_loss.turn <= 1 ? game.last_loss : null
  const everyone = [...game.remaining, ...game.eliminated]

  return (
    <div className="habet">
      <header className="host-head">
        <div>
          <p className="kicker">
            Game 2 · Habet · Play on your phones
          </p>
          <h1 className="host-h1">{complete ? 'That’s a round!' : game.topic}</h1>
        </div>
        <button className="btn btn-white" disabled={busy || act.busy} onClick={act.skipGame}>
          Skip to next game <IconArrow />
        </button>
      </header>
      {game.status === 'rules' ? (
        <div className="habet-rules">
          <section className="card pad" aria-label="How to play">
            <h2>How to play</h2>
            <ol className="habet-steps">
              {RULES.map((rule, i) => (
                <li key={i}>
                  <span>{rule}</span>
                </li>
              ))}
            </ol>
          </section>
          <section className="card pad habet-start" aria-label="Players">
            <h2>{everyone.length} players</h2>
            <ul
              className={`habet-roster${everyone.length > 20 ? ' tiny' : everyone.length > 12 ? ' compact' : ''}`}
              style={{ gridTemplateColumns: `repeat(${rosterColumns(everyone.length)}, auto)` }}
            >
              {everyone.map((id) => {
                const person = state.players.find((p) => p.id === id)
                return (
                  person && (
                    <li key={id}>
                      <Blob color={person.avatar} size={everyone.length > 20 ? 32 : everyone.length > 12 ? 40 : 52} />
                      <span>{person.name}</span>
                    </li>
                  )
                )
              })}
            </ul>
            <button
              className="btn btn-cyan habet-go"
              disabled={busy || act.busy}
              onClick={() => void update((g) => beginHabet(g, serverNow()))}
            >
              Start <IconArrow />
            </button>
            <p className="hint">The clock starts when you press Start.</p>
            {error && <p role="alert">{error}</p>}
          </section>
        </div>
      ) : (
        <div className="habet-layout">
          <section className="card pad habet-turn" aria-label="Habet turn">
          {complete ? (
            <>
              <p className="kicker kicker-ink">
                {game.winners.length > 1 ? 'Still standing together' : 'Last player standing'}
              </p>
              <h2>
                {game.winners.length > 3
                  ? `${game.winners.length} players finished together`
                  : winners || 'Great round, everyone!'}
              </h2>
              {game.winners.length > 3 && <p className="habet-winners">{winners}</p>}
              <p>{game.answers.length} answers, plenty to ask each other about.</p>
              <p>Pick one answer you would like to hear more about after the game.</p>
              <button className="btn btn-cyan" disabled={act.busy} onClick={act.next}>
                Continue to Talk It Out <IconArrow />
              </button>
            </>
          ) : (
            <>
              <div className="habet-person">
                {player && <Blob color={player.avatar} size={72} />}
                <div>
                  <h2>{player?.name ?? 'Next player'} is thinking…</h2>
                  {playerId && <Lives count={game.lives[playerId] ?? 0} />}
                </div>
                <strong className="habet-clock" role="timer" aria-label="Seconds left">
                  {game.paused ? 'Ⅱ' : seconds}
                </strong>
              </div>
              {loss && (
                <p className="habet-loss" role="status">
                  {name(loss.player_id)} {LOSS[loss.reason]} and lost a life
                  {(game.lives[loss.player_id] ?? 0) === 0 ? ', and is out.' : '.'}
                </p>
              )}
              {challenged ? (
                <div className="habet-judging" aria-label="Previous answer">
                  <div className="habet-judging-head">
                    <span className="habet-judging-label">Previous answer</span>
                    <span className="chip habet-by">
                      {person(challenged.player_id) && <Blob color={person(challenged.player_id)!.avatar} size={28} />}
                      {name(challenged.player_id)}
                    </span>
                  </div>
                  <p className="habet-said">
                    <span className="habet-letter">{challenged.letter}</span>
                    {challenged.text}
                  </p>
                  <div className="habet-vote">
                    <p className="habet-tally">Doesn’t count?</p>
                    <div className="habet-meter" aria-hidden="true">
                      <span style={{ width: `${Math.min(100, (count.votes / Math.max(1, count.needed)) * 100)}%` }} />
                    </div>
                    <p className="habet-tally">
                      {count.votes} of {count.needed} votes
                    </p>
                  </div>
                </div>
              ) : (
                <p className="habet-wait">Fresh letter, fresh answer. Type it on your phone.</p>
              )}
              {error && <p role="alert">{error}</p>}
            </>
          )}
        </section>
        <section className="habet-side" aria-label="Habet letters and players">
          <div className="card pad">
            <div className="habet-alphabet" aria-label="Letters">
              {HABET_LETTERS.map((letter) => (
                <span
                  key={letter}
                  className={game.blocked.includes(letter) ? 'blocked' : ''}
                  aria-label={`${letter} ${game.blocked.includes(letter) ? 'used' : 'open'}`}
                >
                  {letter}
                </span>
              ))}
            </div>
            <ul className="habet-players" aria-label="Lives">
              {everyone.map((id) => (
                <li key={id} className={[id === playerId ? 'current' : '', game.lives[id] ? '' : 'out'].join(' ')}>
                  <span>{name(id)}</span>
                  <Lives count={game.lives[id] ?? 0} />
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>
      )}
    </div>
  )
}
