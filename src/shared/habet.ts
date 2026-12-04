import { interestCounts } from './profile.ts'
import { exploresCampus } from './experience.ts'
import type { EventContext } from './experience.ts'
import { HABET_LIVES } from './types.ts'
import type { HabetState, PlayerRow } from './types.ts'

const TOPICS: Record<string, string> = {
  Food: 'Foods you could share',
  Cooking: 'Foods you could share',
  Music: 'Songs, artists, or instruments',
  Books: 'Things you might find in a library',
  Tech: 'Apps, websites, or gadgets',
  Gaming: 'Games or things you find in games',
  Anime: 'Characters from movies, TV, or anime',
  Sports: 'Sports, activities, or equipment',
  Fitness: 'Sports, activities, or equipment',
  Outdoors: 'Things you might see outdoors',
  Travel: 'Places you could visit',
  'Movies & TV': 'Movies, TV shows, or characters',
  'Art & design': 'Things you could draw',
}
export function habetTopic(players: PlayerRow[], room?: EventContext): string {
  if (exploresCampus(room)) return 'Things you might find on campus'
  return TOPICS[interestCounts(players)[0]?.interest] ?? 'Things you could bring to a picnic'
}
export const HABET_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')
const MOST_SECONDS = 15
const FEWEST_SECONDS = 4

/** Everyone who started the round, in or out. */
export const habetPlayers = (game: HabetState) => Object.keys(game.lives)
export function habetLivesLeft(game: HabetState) {
  return Object.values(game.lives).reduce((sum, lives) => sum + lives, 0)
}
/** Turn length shrinks in step with the lives left in the whole game: 15 s at the start, down to 4 s. */
export function habetSeconds(game: HabetState) {
  const total = habetPlayers(game).length * HABET_LIVES
  const share = total ? habetLivesLeft(game) / total : 1
  return Math.round(FEWEST_SECONDS + (MOST_SECONDS - FEWEST_SECONDS) * share)
}
/**
 * How long after the deadline an answer is still accepted. It covers the trip from a phone to
 * the database, and the host waits this long before ending the turn, so an answer sent as the
 * clock reads 0 still counts.
 */
export const HABET_GRACE_MS = 500
const overdue = (game: HabetState, now: number) => now >= Date.parse(game.deadline) + HABET_GRACE_MS
/** Starts a turn's clock: when it ends and how long it is. */
function startTurn(game: HabetState, now: number): HabetState {
  const turn_ms = habetSeconds(game) * 1000
  return { ...game, turn_ms, deadline: new Date(now + turn_ms).toISOString() }
}

/** Opens on the rules. The clock is a placeholder until the host presses Start. */
export function startHabet(players: PlayerRow[], now: number, room?: EventContext): HabetState {
  const remaining = players.map((player) => player.id)
  const game: HabetState = {
    status: remaining.length > 1 ? 'rules' : 'complete',
    topic: habetTopic(players, room),
    remaining,
    currentIndex: 0,
    eliminated: [],
    lives: Object.fromEntries(remaining.map((id) => [id, HABET_LIVES])),
    blocked: [],
    answers: [],
    turn: 0,
    deadline: new Date(now).toISOString(),
    winners: remaining.length > 1 ? [] : remaining,
  }
  return startTurn(game, now)
}
/** The host's Start button: the first turn begins now. */
export function beginHabet(game: HabetState, now: number): HabetState {
  if (game.status !== 'rules') return game
  return startTurn({ ...game, status: 'playing' }, now)
}
export const currentHabetPlayer = (game: HabetState): string | undefined =>
  game.status === 'playing' ? game.remaining[game.currentIndex] : undefined

/** The answer open to "doesn't count" votes right now, if any. */
export function habetChallenged(game: HabetState) {
  if (game.status !== 'playing' || !game.challenge) return undefined
  return game.answers[game.challenge.answer_index]
}
/** Who may vote on the answer under challenge: everyone but its player and whoever is answering now. */
const habetJudges = (game: HabetState, answerer: string) =>
  habetPlayers(game).filter((id) => id !== answerer && id !== currentHabetPlayer(game))
/** The answer is struck once half of its judges vote that it doesn't count. */
export function habetChallengeCount(game: HabetState) {
  const answer = habetChallenged(game)
  const judges = answer ? habetJudges(game, answer.player_id).length : 0
  return { votes: game.challenge?.votes.length ?? 0, judges, needed: Math.max(1, Math.ceil(judges / 2)) }
}

const finish = (game: HabetState): HabetState => ({
  ...game,
  status: 'complete',
  winners: game.remaining,
  paused: undefined,
  challenge: undefined,
})
/**
 * The round ends only when one player has lives left. Once every letter is used the board
 * clears and play goes on; lives carry over.
 */
function settle(game: HabetState): HabetState {
  if (game.remaining.length <= 1) return finish(game)
  return game.blocked.length >= HABET_LETTERS.length ? { ...game, blocked: [] } : game
}

/** Takes one life. A player with none left leaves the turn order without skipping anyone. */
function loseLife(game: HabetState, id: string, reason: 'time' | 'pass' | 'struck'): HabetState {
  const lives = Math.max(0, (game.lives[id] ?? 1) - 1)
  const next = { ...game, lives: { ...game.lives, [id]: lives }, last_loss: { player_id: id, reason, turn: game.turn } }
  if (lives > 0) return next
  const at = game.remaining.indexOf(id)
  const remaining = game.remaining.filter((other) => other !== id)
  let currentIndex = at >= 0 && at < game.currentIndex ? game.currentIndex - 1 : game.currentIndex
  if (remaining.length) currentIndex %= remaining.length
  return { ...next, remaining, currentIndex, eliminated: [...game.eliminated, id] }
}
/** Moves to the next player in order. `stay` is true when the current player just went out. */
function nextTurn(game: HabetState, now: number, stay: boolean): HabetState {
  const count = game.remaining.length
  const next: HabetState = {
    ...game,
    currentIndex: count ? (stay ? game.currentIndex : game.currentIndex + 1) % count : 0,
    turn: game.turn + 1,
    paused: undefined,
  }
  return settle(startTurn(next, now))
}

const fold = (value: string) => value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
/** First letter of an answer, A–Z, accents removed. Empty when it does not start with a letter. */
export function habetLetter(answer: string): string {
  const letter = fold(answer.trim()).charAt(0).toUpperCase()
  return /^[A-Z]$/.test(letter) ? letter : ''
}
/** Checks an answer before it is sent. Returns the problem, or '' when it can be sent. */
export function habetProblem(game: HabetState, answer: string): string {
  const text = answer.replace(/\s+/g, ' ').trim()
  if (!text || text.length > 60) return 'Use an answer of 1–60 characters.'
  const letter = habetLetter(text)
  if (!letter) return 'Start your answer with a letter from A to Z.'
  if (game.blocked.includes(letter)) return `${letter} is already used. Try a different first letter.`
  const normalize = (value: string) =>
    fold(value)
      .replace(/[^a-z0-9]/gi, '')
      .toLowerCase()
  if (game.answers.some((item) => !item.struck && normalize(item.text) === normalize(text)))
    return 'That answer was already used.'
  return ''
}

/**
 * The current player's phone sends an answer. It counts straight away and the next player's
 * turn starts; everyone else can vote that it doesn't count while that turn runs.
 */
export function submitHabet(game: HabetState, playerId: string, answer: string, now: number): HabetState {
  if (game.status !== 'playing') throw new Error('The round is not running.')
  if (game.paused) throw new Error('The clock is paused. Wait for the host to resume.')
  if (currentHabetPlayer(game) !== playerId) throw new Error('It is not your turn any more.')
  if (overdue(game, now)) throw new Error('Time is up.')
  const problem = habetProblem(game, answer)
  if (problem) throw new Error(problem)
  const text = answer.replace(/\s+/g, ' ').trim()
  const letter = habetLetter(text)
  const ms = game.turn_ms === undefined ? undefined : Math.max(0, game.turn_ms - (Date.parse(game.deadline) - now))
  const left_ms = Math.max(0, Date.parse(game.deadline) - now)
  const answers = [...game.answers, { player_id: playerId, text, letter, ms, left_ms }]
  return nextTurn(
    { ...game, blocked: [...game.blocked, letter], answers, challenge: { answer_index: answers.length - 1, votes: [] } },
    now,
    false,
  )
}
/**
 * A vote that the previous answer doesn't count (voting again takes it back). At half the
 * other players the answer is struck: its player loses a life and the letter is free again.
 */
export function challengeHabet(game: HabetState, voterId: string): HabetState {
  const answer = habetChallenged(game)
  const challenge = game.challenge
  if (!answer || !challenge || !habetJudges(game, answer.player_id).includes(voterId)) return game
  const votes = challenge.votes.includes(voterId)
    ? challenge.votes.filter((id) => id !== voterId)
    : [...challenge.votes, voterId]
  const next = { ...game, challenge: { ...challenge, votes } }
  return votes.length < habetChallengeCount(next).needed ? next : strikeHabet(next)
}
/** Strikes the answer under vote: its player loses a life and the letter is free again. The host can do this directly. */
export function strikeHabet(game: HabetState): HabetState {
  const answer = habetChallenged(game)
  const challenge = game.challenge
  if (!answer || !challenge) return game
  const struck = {
    ...game,
    challenge: undefined,
    blocked: game.blocked.filter((letter) => letter !== answer.letter),
    answers: game.answers.map((item, index) => (index === challenge.answer_index ? { ...item, struck: true } : item)),
  }
  return settle(loseLife(struck, answer.player_id, 'struck'))
}
/** Run by the host screen on a timer: a player whose time (and grace period) ran out loses a life. */
export function expireHabet(game: HabetState, now: number): HabetState {
  if (game.status !== 'playing' || game.paused || !overdue(game, now)) return game
  return passHabet(game, now, undefined, 'time')
}
/** The current player gives up their turn (or the host skips someone who is away) and loses a life. */
export function passHabet(
  game: HabetState,
  now: number,
  playerId?: string,
  reason: 'time' | 'pass' = 'pass',
): HabetState {
  if (game.status !== 'playing' || game.paused) return game
  const id = game.remaining[game.currentIndex]
  if (!id || (playerId && playerId !== id)) return game
  const after = loseLife({ ...game, challenge: undefined }, id, reason)
  return nextTurn(after, now, !after.remaining.includes(id))
}
export function pauseHabet(game: HabetState, now: number): HabetState {
  if (game.status !== 'playing') return game
  if (game.paused)
    return { ...game, paused: undefined, deadline: new Date(now + game.paused.turn_ms).toISOString() }
  if (overdue(game, now)) return expireHabet(game, now)
  return { ...game, paused: { turn_ms: Math.max(0, Date.parse(game.deadline) - now) } }
}

/** Everyone in finishing order: the winner, then the last one out down to the first. */
export const habetStandings = (game: HabetState) => [...game.winners, ...[...game.eliminated].reverse()]

export type HabetAwardId = 'fastest' | 'most' | 'closest'
export interface HabetAward {
  id: HabetAwardId
  title: string
  player_id: string
  detail: string
}
/**
 * End-of-round awards, from answers that counted. Ties go to whoever finished higher.
 * An award nobody earned is left out.
 */
export function habetAwards(game: HabetState): HabetAward[] {
  const counted = game.answers.filter((item) => !item.struck)
  const place = habetStandings(game)
  const rank = (id: string) => (place.includes(id) ? place.indexOf(id) : place.length)
  const awards: HabetAward[] = []

  const timed = counted.filter((item) => item.ms !== undefined)
  const fastest = timed.reduce<(typeof timed)[number] | undefined>(
    (best, item) =>
      !best || item.ms! < best.ms! || (item.ms === best.ms && rank(item.player_id) < rank(best.player_id)) ? item : best,
    undefined,
  )
  if (fastest)
    awards.push({
      id: 'fastest',
      title: 'Fastest answer',
      player_id: fastest.player_id,
      detail: `“${fastest.text}” in ${(fastest.ms! / 1000).toFixed(1)}s`,
    })

  const clocked = counted.filter((item) => item.left_ms !== undefined)
  const closest = clocked.reduce<(typeof clocked)[number] | undefined>(
    (best, item) =>
      !best ||
      item.left_ms! < best.left_ms! ||
      (item.left_ms === best.left_ms && rank(item.player_id) < rank(best.player_id))
        ? item
        : best,
    undefined,
  )
  if (closest)
    awards.push({
      id: 'closest',
      title: 'Closest call',
      player_id: closest.player_id,
      detail: `“${closest.text}” with ${(closest.left_ms! / 1000).toFixed(1)}s left`,
    })

  const counts = new Map<string, number>()
  for (const item of counted) counts.set(item.player_id, (counts.get(item.player_id) ?? 0) + 1)
  const most = [...counts].sort((a, b) => b[1] - a[1] || rank(a[0]) - rank(b[0]))[0]
  if (most) awards.push({ id: 'most', title: 'Most answers', player_id: most[0], detail: most[1] === 1 ? '1 answer' : `${most[1]} answers` })
  return awards
}
