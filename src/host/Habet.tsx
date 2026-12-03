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
  habetAwards,
  habetChallengeCount,
  habetChallenged,
  habetStandings,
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
const LOSS_TITLE = { time: 'Out of time', pass: 'Passed', struck: 'Voted out' } as const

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
  const champion = person(game.winners[0])
  const standings = habetStandings(game)
  const awards = complete ? habetAwards(game) : []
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
  const who = (id: string) => (
    <span className="chip habet-by">
      {person(id) && <Blob color={person(id)!.avatar} size={36} />}
      {name(id)}
    </span>
  )

  return (
    <div className="habet">
      <header className="host-head">
        <div>
          <p className="kicker">
            Game 2 · Habet · Play on your phones
          </p>
          <h1 className="host-h1">{complete ? 'That’s a round!' : game.topic}</h1>
        </div>
        {complete ? (
          <button className="btn btn-cyan" disabled={act.busy} onClick={act.next}>
            Continue to Talk It Out <IconArrow />
          </button>
        ) : (
          <button className="btn btn-white" disabled={busy || act.busy} onClick={act.skipGame}>
            Skip to next game <IconArrow />
          </button>
        )}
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
          <section className="habet-turn habet-stack" aria-label="Habet turn">
          {complete ? (
            <>
              <div className="card pad habet-winner">
                <p className="kicker kicker-ink">Last player standing</p>
                <div className="habet-champ">
                  {champion && <Blob color={champion.avatar} size={150} />}
                  <div>
                    <h2>{champion?.name ?? 'Great round, everyone!'}</h2>
                    {champion && (
                      <p className="habet-champ-lives">
                        <Lives count={game.lives[champion.id] ?? 0} /> to spare
                      </p>
                    )}
                  </div>
                </div>
              </div>
              {awards.length > 0 && (
                <div className="card pad habet-awards-card">
                  <p className="kicker kicker-ink">Awards</p>
                  <ul className="habet-awards" aria-label="Awards">
                    {awards.map((award) => (
                      <li key={award.id} className={`habet-award habet-award-${award.id}`}>
                        <span className="habet-judging-label">{award.title}</span>
                        <span className="habet-award-who">
                          {person(award.player_id) && <Blob color={person(award.player_id)!.avatar} size={30} />}
                          {name(award.player_id)}
                        </span>
                        <span className="habet-award-detail">{award.detail}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          ) : (
            <>
              <div className="card pad habet-person">
                {player && <Blob color={player.avatar} size={84} />}
                <div>
                  <h2>{player?.name ?? 'Next player'} is thinking…</h2>
                  {playerId && <Lives count={game.lives[playerId] ?? 0} />}
                </div>
                <strong className="habet-clock" role="timer" aria-label="Seconds left">
                  {game.paused ? 'Ⅱ' : seconds}
                </strong>
              </div>
              {challenged ? (
                <div className="card habet-judging" aria-label="Previous answer">
                  <div className="habet-judging-head">
                    <span className="habet-judging-label">Previous answer</span>
                    {who(challenged.player_id)}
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
                  {loss && (
                    <p className="habet-tally" role="status">
                      {name(loss.player_id)} {LOSS[loss.reason]} and lost a life
                      {(game.lives[loss.player_id] ?? 0) === 0 ? ', and is out.' : '.'}
                    </p>
                  )}
                </div>
              ) : loss ? (
                <div className="card habet-judging habet-judging-loss" role="status" aria-label="Life lost">
                  <div className="habet-judging-head">
                    <span className="habet-judging-label">Life lost</span>
                    {who(loss.player_id)}
                  </div>
                  <p className="habet-said">
                    <span className="habet-letter">♡</span>
                    {LOSS_TITLE[loss.reason]}
                  </p>
                  <div className="habet-vote">
                    <p className="habet-tally">
                      {(game.lives[loss.player_id] ?? 0) === 0
                        ? `${name(loss.player_id)} is out.`
                        : `${name(loss.player_id)} has ${game.lives[loss.player_id]} ${game.lives[loss.player_id] === 1 ? 'life' : 'lives'} left.`}
                    </p>
                    <Lives count={game.lives[loss.player_id] ?? 0} />
                  </div>
                </div>
              ) : (
                <div className="card habet-judging" aria-label="New turn">
                  <div className="habet-judging-head">
                    <span className="habet-judging-label">Fresh start</span>
                  </div>
                  <p className="habet-said">
                    <span className="habet-letter">?</span>
                    Any open letter
                  </p>
                  <div className="habet-vote">
                    <p className="habet-tally">Type your answer on your phone.</p>
                  </div>
                </div>
              )}
              {error && <p role="alert">{error}</p>}
            </>
          )}
        </section>
        <section className="habet-side" aria-label="Habet letters and players">
          {complete ? (
            <div className="card pad habet-final">
              <h2>Final standings</h2>
              <ol className="habet-standings">
                {standings.map((id, i) => (
                  <li key={id} className={['first', 'second', 'third'][i] ?? ''}>
                    <span className="habet-place">{i + 1}</span>
                    {person(id) && <Blob color={person(id)!.avatar} size={i === 0 ? 44 : 32} />}
                    <span>{name(id)}</span>
                  </li>
                ))}
              </ol>
            </div>
          ) : (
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
          )}
        </section>
      </div>
      )}
    </div>
  )
}
