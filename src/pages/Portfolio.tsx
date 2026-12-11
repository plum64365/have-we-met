import { useEffect, type CSSProperties, type ReactNode } from 'react'
import { Logo } from '../components/ui.tsx'
import { useTheme } from '../hooks/useTheme.ts'
import './Portfolio.css'

// COGS 123 final portfolio. Fully static: no Supabase calls, so it stays up if the backend pauses.
// Images live in public/portfolio/media/. Search this file for "TODO" to find unwritten content.

const MEDIA = '/portfolio/media'

/** A clearly marked placeholder for content the team hasn't written yet. */
function Todo({ children }: { children: ReactNode }) {
  return (
    <div className="pf-todo" role="note">
      <span className="pf-todo-tag">TODO</span>
      <div>{children}</div>
    </div>
  )
}

function Section({
  id,
  kicker,
  title,
  children,
}: {
  id: string
  kicker: string
  title: string
  children: ReactNode
}) {
  return (
    <section id={id} className="pf-section" aria-labelledby={`${id}-title`}>
      <p className="pf-kicker">{kicker}</p>
      <h2 id={`${id}-title`} className="pf-h2">
        {title}
      </h2>
      {children}
    </section>
  )
}

type Shot = { src: string; alt: string; phone?: boolean }

function Figure({ shot, caption }: { shot: Shot; caption?: string }) {
  return (
    <figure className={shot.phone ? 'pf-fig pf-fig-phone' : 'pf-fig'}>
      <img
        src={`${MEDIA}/${shot.src}`}
        alt={shot.alt}
        loading="lazy"
        decoding="async"
        width={shot.phone ? 554 : 1600}
        height={shot.phone ? 1200 : 900}
      />
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  )
}

const NAV = [
  ['problem', 'Problem'],
  ['concept', 'Concept'],
  ['how', 'How it works'],
  ['testing', 'Testing'],
  ['learned', 'Findings'],
  ['iteration', 'Iteration'],
  ['reflection', 'Reflection'],
  ['process', 'Process'],
  ['team', 'Team'],
  ['links', 'Links'],
] as const

const FLOW: { step: string; title: string; body: string; shots: Shot[]; tone: string }[] = [
  {
    step: '1',
    title: 'Join and take a short quiz',
    body: 'One laptop on a projector shows a QR code and a four-letter room code. Two to twelve people join on their own phones, with no app or account, and answer a short quiz about their interests and how they like to play. Answers can be spoken with tap-to-talk or typed.',
    shots: [{ src: 'phone-quiz.jpg', alt: 'Phone screen showing a quiz question with answer choices', phone: true }],
    tone: 'cyan',
  },
  {
    step: '2',
    title: 'See your common ground',
    body: 'The shared screen shows what the group has in common: top shared interests, surprising overlaps, and the three games picked for this group, each themed on something they share.',
    shots: [{ src: 'host-common.jpg', alt: 'Projector screen titled Your common ground, with shared interest bars and three game cards' }],
    tone: 'yellow',
  },
  {
    step: '3',
    title: 'Game 1: Tier List (phones away)',
    body: 'The group ranks eight things together, out loud. One player is the scribe; everyone else puts their phone down. The point is to argue, laugh and look at each other, not at a screen.',
    shots: [{ src: 'host-tier.jpg', alt: 'Projector screen showing a tier list being filled in' }],
    tone: 'pink',
  },
  {
    step: '4',
    title: 'Game 2: a matched middle game',
    body: 'The game scores Habet, Wavelength and Imposter against the quiz answers and the group size, then plays the best match. Habet is a fast word game with lives and peer votes on what "counts". Wavelength is a cooperative guess on a scale. Imposter is a social deduction round.',
    shots: [
      { src: 'host-habet.jpg', alt: 'Projector screen of Habet, a letter-bank word game with player lives' },
      { src: 'host-wavelength-guess.jpg', alt: 'Projector screen of Wavelength with a guess dial on a spectrum' },
      { src: 'phone-habet-turn.jpg', alt: 'Phone screen during Habet: your turn, 59 seconds, answer box', phone: true },
    ],
    tone: 'green',
  },
  {
    step: '5',
    title: 'Game 3: Talk It Out (phones away)',
    body: 'Six questions, two each at Light, Real and Deep, answered out loud one at a time. The game picks who starts each one so quieter players get a turn.',
    shots: [{ src: 'host-real.jpg', alt: 'Projector screen showing a Talk It Out question' }],
    tone: 'lilac',
  },
  {
    step: '6',
    title: 'Hang out again',
    body: 'The session ends with a hangout idea that fits the group, and a shared room page where they can plan a meetup, RSVP, and post photos and updates afterwards.',
    shots: [
      { src: 'host-hangout.jpg', alt: 'Projector screen suggesting a hangout for the group' },
      { src: 'room-member.jpg', alt: 'Phone screen of the room page with plans, RSVPs and posts', phone: true },
    ],
    tone: 'orange',
  },
]

type Round = { when: string; name: string; tone: string; who?: string; tested?: string; method?: string }

const ROUNDS: Round[] = [
  {
    when: 'Weeks 7–8',
    name: 'Round 1',
    tone: 'cyan',
    who: 'Four classmates in one group in class, then a prototype showing for our TA and the class.',
    tested:
      'The first multiplayer build: rooms of up to six, one fixed middle game. Did a whole session hold up, and did it feel worth coming back to?',
    method: 'Watched a full game, noted where it dragged, then collected feedback from testers and the TA.',
  },
  {
    when: 'Week 10',
    name: 'Round 2',
    tone: 'yellow',
    who: 'Classmates and our TA in class.',
    tested:
      'The adaptive build: 12-player rooms, a middle game picked for the group, the community board and stories, and the simpler home screen.',
    method: 'Ran the game end to end with the class, with a focus on how the app works and how hosting it feels.',
  },
  {
    when: 'Between rounds',
    name: 'Playtests',
    tone: 'pink',
    who: 'Friends and roommates, in private sessions each of us ran on our own.',
    tested: 'Each new build before we brought it to class.',
    method: 'Played full sessions, then wrote down design problems and bugs and compared notes as a team.',
  },
]

// Real, dated changes from the commit history, grouped under the testing that prompted them (docs/iterations.md).
const ITERATIONS: { after: string; found: string; changes: { date: string; what: string }[] }[] = [
  {
    after: 'Round 1 · weeks 7–8',
    found: 'With four players we didn’t like our middle game, some parts ran too long, and real groups were bigger than our six-player cap.',
    changes: [
      { date: 'Nov 12', what: 'More quiz variety, better game prompts and hangout matching' },
      { date: 'Nov 15', what: 'Rooms grew to twelve players, with player introductions' },
    ],
  },
  {
    after: 'Prototype showing',
    found: 'Our TA and classmates said people needed a reason to keep coming back after the game ends.',
    changes: [
      { date: 'Nov 15', what: 'A community board that stays up after the game' },
      { date: 'Nov 15', what: 'A campus discovery flow for new-student groups, and stories for groups that return' },
      { date: 'Nov 19', what: 'Stories can be published live and edited by their authors' },
    ],
  },
  {
    after: 'Private playtests',
    found: 'Our own sessions surfaced design problems, and one fixed middle game didn’t suit every group.',
    changes: [
      { date: 'Nov 20', what: 'Adaptive three-game sessions: the middle game is picked from the group’s answers' },
      { date: 'Nov 20', what: 'Unfinished quiz answers survive a refresh or a locked phone' },
      { date: 'Dec 1', what: 'A simpler home screen, and optional music that pauses during discussion' },
    ],
  },
  {
    after: 'Round 2 · week 10',
    found: 'Feedback focused on the app itself and on how hosting it should work.',
    changes: [
      { date: 'Dec 3', what: 'A simpler host lobby that shows who has finished the quiz and counts down to start' },
      { date: 'Dec 3', what: 'Simpler quiz: tap-to-talk, no intro text, always ask preferred game length' },
      { date: 'Dec 3', what: 'Tier List no longer advances automatically; the group decides when it’s done' },
      { date: 'Dec 3', what: 'Habet moved onto phones, with lives and “doesn’t count?” votes; passing removed' },
      { date: 'Dec 3', what: 'Wavelength clue giver types the clue on their phone and drags the guess on the scale' },
    ],
  },
]

const PROCESS: { phase: string; note?: string; todo?: string }[] = [
  { phase: 'Research', todo: 'what we read, who we talked to, the setting we chose' },
  { phase: 'Concept', todo: 'ideas we considered and why this one' },
  { phase: 'First prototype', note: 'Working multiplayer build, Nov 10' },
  { phase: 'Playtest round 1', note: 'Weeks 7–8: four classmates in class, then a prototype showing for our TA' },
  { phase: 'Iterate', note: 'Adaptive game choice, phone-based Habet and Wavelength, simpler quiz' },
  { phase: 'Playtest round 2', note: 'Week 10: classmates and our TA, focused on the app and hosting' },
  { phase: 'Playtests', note: 'Private sessions each of us ran with friends between class tests' },
  { phase: 'Final', note: 'Slides, recorded talk, this page' },
]

const TEAM = ['Zach', 'Felix', 'Alex', 'Erika']

// Each teammate writes their own entry; anyone missing still shows a TODO.
const CONTRIBUTIONS: Record<string, string> = {
  Felix:
    'Built most of the round-1 iteration: quiz variety and better game prompts, 12-player rooms, introductions and the community board, the campus discovery flow, and the adaptive middle-game picker. Tracked down the database bug that blocked quiz saves. For the final: screenshots, the demo clip, the change log, and keeping the live game running.',
}

export default function Portfolio() {
  useTheme('purple')
  useEffect(() => {
    const previous = document.title
    document.title = 'Have We Met? · COGS 123 final portfolio'
    return () => {
      document.title = previous
    }
  }, [])

  return (
    <div className="pf">
      <header className="pf-top">
        <a href="#top" className="pf-top-logo" aria-label="Have We Met? portfolio, back to top">
          <Logo small />
        </a>
        <nav className="pf-nav" aria-label="Sections">
          {NAV.map(([id, label]) => (
            <a key={id} href={`#${id}`}>
              {label}
            </a>
          ))}
        </nav>
      </header>

      <main id="top" className="pf-main">
        {/* Hero */}
        <section className="pf-hero" aria-labelledby="pf-title">
          <p className="pf-eyebrow">COGS 123 · Social Computing · UC San Diego · Final project</p>
          <h1 id="pf-title" className="pf-title">
            Have We <span className="logo-pop">Met?</span>
          </h1>
          <p className="pf-pitch">
            A party game for a room of people who have just met, built from what they turn out to have in common.
          </p>
          <div className="pf-hero-actions">
            <a className="btn btn-cyan" href="/">
              Try the live prototype
            </a>
            <a className="btn btn-white" href="#how">
              See how it works
            </a>
          </div>
          <Figure
            shot={{ src: 'host-common.jpg', alt: 'The shared projector screen showing a group’s common ground and the three games picked for them' }}
          />
        </section>

        <Section id="problem" kicker="01 · Social setting" title="The setting and the problem">
          <div className="pf-card">
            <Todo>
              <p>
                Describe the social setting: who is in the room (e.g. new students at orientation, a club’s first
                meeting), how many people, and what usually happens there.
              </p>
              <p>
                State the problem in one or two sentences: why small talk with strangers stalls, and what is lost when
                it does. Back it with what you observed or read.
              </p>
            </Todo>
          </div>
        </Section>

        <Section id="concept" kicker="02 · Concept" title="The concept and why it’s novel">
          <div className="pf-card">
            <p className="pf-lead">
              A short, shared session that turns a quiz into common ground, then into three games that get people
              talking to each other, then into a plan to meet again.
            </p>
            <ul className="pf-points">
              <li>
                <strong>Built from the group, not a deck.</strong> Every session is generated from what this group shares,
                so the first thing people see is a reason to talk to each other.
              </li>
              <li>
                <strong>Phones away when it counts.</strong> Phones are for joining and quick inputs. Two of the three
                games are played out loud, facing each other.
              </li>
              <li>
                <strong>Adapts to the room.</strong> The middle game is chosen from group size, shared interests and how
                people say they like to play.
              </li>
              <li>
                <strong>Doesn’t end at the last round.</strong> A hangout idea and a shared room page give the group a
                reason and a place to meet again.
              </li>
            </ul>
            <Todo>
              Compare with what exists (icebreaker games, Jackbox-style party games, orientation activities) and say
              precisely what is new here.
            </Todo>
          </div>
        </Section>

        <Section id="how" kicker="03 · How it works" title="One shared screen, a phone each, about 20 minutes">
          <ol className="pf-flow">
            {FLOW.map((item) => (
              <li key={item.step} className="pf-step">
                <div className="pf-step-text">
                  <span className={`pf-step-num pf-bg-${item.tone}`}>{item.step}</span>
                  <h3 className="pf-h3">{item.title}</h3>
                  <p>{item.body}</p>
                </div>
                <div
                  className={item.shots.length > 1 ? 'pf-shots pf-shots-multi' : 'pf-shots'}
                  style={{ '--pf-rows': item.shots.filter((shot) => !shot.phone).length } as CSSProperties}
                >
                  {item.shots.map((shot) => (
                    <Figure key={shot.src} shot={shot} />
                  ))}
                </div>
              </li>
            ))}
          </ol>
          <figure className="pf-video">
            <video
              src={`${MEDIA}/demo.mp4`}
              poster={`${MEDIA}/demo-poster.jpg`}
              controls
              muted
              playsInline
              preload="none"
              width={1920}
              height={1080}
            />
            <figcaption>A one-minute session on the live prototype, from joining to the hangout idea (sped up in places).</figcaption>
          </figure>
          <Todo>Confirm the session length in the heading (“about 20 minutes”) against your playtest timings.</Todo>
        </Section>

        <Section id="testing" kicker="04 · Testing" title="How we tested it">
          <div className="pf-grid3">
            {ROUNDS.map((round) => (
              <article key={round.name} className="pf-card pf-round">
                <span className={`pf-chip pf-bg-${round.tone}`}>{round.when}</span>
                <h3 className="pf-h3">{round.name}</h3>
                <dl className="pf-dl">
                  <dt>Who</dt>
                  <dd className={round.who ? undefined : 'pf-todo-inline'}>
                    {round.who ?? 'TODO: participants, number of groups and group sizes'}
                  </dd>
                  <dt>What we tested</dt>
                  <dd className={round.tested ? undefined : 'pf-todo-inline'}>
                    {round.tested ?? 'TODO: the build and the questions we wanted answered'}
                  </dd>
                  <dt>Method</dt>
                  <dd className={round.method ? undefined : 'pf-todo-inline'}>
                    {round.method ?? 'TODO: observation, timing, think-aloud, interviews, surveys'}
                  </dd>
                </dl>
              </article>
            ))}
          </div>
        </Section>

        <Section id="learned" kicker="05 · Findings" title="What people did vs. what they said">
          <div className="pf-card">
            <div className="pf-table-wrap">
              <table className="pf-table">
                <thead>
                  <tr>
                    <th scope="col">What we saw them do</th>
                    <th scope="col">What they told us</th>
                    <th scope="col">What it meant</th>
                  </tr>
                </thead>
                <tbody>
                  {[1, 2, 3].map((n) => (
                    <tr key={n}>
                      <td data-label="What we saw" className="pf-todo-inline">
                        TODO: observed behavior {n}
                      </td>
                      <td data-label="What they said" className="pf-todo-inline">
                        TODO: what participants reported
                      </td>
                      <td data-label="What it meant" className="pf-todo-inline">
                        TODO: the design implication
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <div className="pf-quotes">
            {['pink', 'cyan', 'yellow'].map((tone, i) => (
              <blockquote key={tone} className={`pf-quote pf-bg-${tone}`}>
                <p>“TODO: a real participant quote.”</p>
                <footer>TODO: participant {i + 1}, round, context</footer>
              </blockquote>
            ))}
          </div>
        </Section>

        <Section id="iteration" kicker="06 · Iteration" title="How we iterated">
          <div className="pf-card">
            <p className="pf-lead">
              After every session we compared what testers and our TA told us with what we saw, then changed the next
              build. Dated from the project history.
            </p>
            {ITERATIONS.map((step) => (
              <div key={step.after} className="pf-iter">
                <h3 className="pf-h3">After {step.after}</h3>
                <p className="pf-iter-found">{step.found}</p>
                <ul className="pf-changes">
                  {step.changes.map((change) => (
                    <li key={change.what}>
                      <span className="pf-chip pf-bg-lilac">{change.date}</span>
                      <span>{change.what}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Section>

        <Section id="reflection" kicker="07 · Reflection" title="Looking back at the social setting">
          <div className="pf-card">
            <Todo>
              <p>
                Reflect on how well the design fits the setting: what it helps with, what it can’t fix, who it might
                leave out, and what you would change. Connect each point to course readings or research, using
                numbered citations like this: [1].
              </p>
            </Todo>
            <h3 className="pf-h3 pf-refs-title">References</h3>
            <ol className="pf-refs">
              <li className="pf-todo-inline">TODO: Author, A. (Year). Title. Venue. Link.</li>
              <li className="pf-todo-inline">TODO: Author, B. (Year). Title. Venue. Link.</li>
              <li className="pf-todo-inline">TODO: Author, C. (Year). Title. Venue. Link.</li>
            </ol>
          </div>
        </Section>

        <Section id="process" kicker="08 · Process" title="Process outline">
          <ol className="pf-timeline">
            {PROCESS.map((item, i) => (
              <li key={item.phase}>
                <span className="pf-timeline-dot">{i + 1}</span>
                <div>
                  <h3 className="pf-h3">{item.phase}</h3>
                  {item.note && <p>{item.note}</p>}
                  {item.todo && <p className="pf-todo-inline">TODO: {item.todo}</p>}
                </div>
              </li>
            ))}
          </ol>
        </Section>

        <Section id="team" kicker="09 · Team" title="Who did what">
          <div className="pf-grid4">
            {TEAM.map((name, i) => (
              <article key={name} className="pf-card pf-member">
                <span className={`pf-avatar pf-bg-${['yellow', 'pink', 'cyan', 'green'][i]}`} aria-hidden="true">
                  {name[0]}
                </span>
                <h3 className="pf-h3">{name}</h3>
                {CONTRIBUTIONS[name] ? (
                  <p>{CONTRIBUTIONS[name]}</p>
                ) : (
                  <p className="pf-todo-inline">TODO: role and main contributions</p>
                )}
              </article>
            ))}
          </div>
        </Section>

        <Section id="links" kicker="10 · Links" title="Slides, talk and prototype">
          <div className="pf-links">
            <span className="btn btn-white pf-link-todo" aria-disabled="true">
              Slides <small>TODO: add link</small>
            </span>
            <span className="btn btn-white pf-link-todo" aria-disabled="true">
              Recorded talk <small>TODO: add link</small>
            </span>
            <a className="btn btn-cyan" href="/">
              Live prototype
            </a>
          </div>
          <p className="pf-note">
            The live prototype needs a shared screen and two or more phones. Multiplayer depends on the project’s
            backend, which may be paused after the quarter; this page does not.
          </p>
        </Section>
      </main>

      <footer className="pf-footer">
        <Logo small />
        <p>COGS 123, UC San Diego · Zach, Felix, Alex and Erika</p>
      </footer>
    </div>
  )
}
