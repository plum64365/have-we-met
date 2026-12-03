import { IconArrow, IconEyes } from '../components/ui.tsx'
import type { HostScreenProps } from '../pages/Host.tsx'
import { realTalkSequence } from '../shared/machine.ts'
import { GAME_CATALOG, middleChoice, habetOrPartyTopic } from '../shared/middle-games.ts'
import { interestCounts } from '../shared/profile.ts'

export function CommonGround({ state, room, act }: HostScreenProps) {
  const content = room.content
  const total = state.players.length
  const middle = middleChoice(room, state.players)
  const top = interestCounts(state.players).slice(0, 4)
  if (!content) return null

  return (
    <div className="cg">
      <header className="host-head">
        <h1 className="host-h1">Your common ground</h1>
        <button className="btn btn-big" disabled={act.busy} onClick={act.next}>
          Let's play <IconArrow size={30} />
        </button>
      </header>

      <div className="cg-top">
        <section className="card pad cg-bars" aria-label="Top shared interests">
          <h2>Top shared interests</h2>
          {top.length === 0 && <p>No interests picked yet. A mystery group!</p>}
          {top.map((t, i) => (
            <div className="bar-row" key={t.interest}>
              <span className="bar-label">{t.interest}</span>
              <span className="bar-track">
                <span
                  className={`bar-fill bar-${i}`}
                  style={{ width: `${Math.max(8, (t.count / total) * 100)}%` }}
                />
              </span>
              <span className="bar-count">
                {t.count}/{total}
              </span>
            </div>
          ))}
        </section>

        <section className="cg-facts" aria-label="Fun overlaps">
          {content.fun_facts.slice(0, 3).map((fact, i) => (
            <p key={fact} className={`card fact fact-${i}`}>
              {fact}
            </p>
          ))}
        </section>
      </div>

      <section className="cg-games" aria-label="Tonight's games">
        <article className="card game-card game-tier">
          <p className="game-kicker">Game 1 · Tier List</p>
          <h3>{content.tierlist.topic}</h3>
          <p className="game-blurb">Rank each pick together, from best to worst.</p>
          <p className="phones-badge away">
            <IconEyes size={22} /> Phones away
          </p>
        </article>
        <article className="card game-card game-habet">
          <p className="game-kicker">Game 2 · {middle.name}</p>
          <h3>{habetOrPartyTopic(middle, state.players, room)}</h3>
          <p className="game-blurb">{GAME_CATALOG.find((game) => game.id === middle.id)?.description}</p>
          <p className="phones-badge away">
            <IconEyes size={22} /> {middle.id === 'habet' ? 'Say it out loud' : 'Check your phone'}
          </p>
        </article>
        <article className="card game-card game-real">
          <p className="game-kicker">Game 3 · Talk It Out</p>
          <h3>{realTalkSequence(content).length} questions, light to deep</h3>
          <p className="game-blurb">Answer out loud, one question at a time, getting more personal as you go.</p>
          <p className="phones-badge away">
            <IconEyes size={22} /> Phones away
          </p>
        </article>
      </section>
    </div>
  )
}
