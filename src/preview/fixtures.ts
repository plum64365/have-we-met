// DEV ONLY. Fake data for the /preview gallery. Nothing here is ever sent to Supabase.

import { BACKUP, SPOTS } from '../lib/game.ts'
import { getPlayerId } from '../lib/identity.ts'
import type { MyStory, Story } from '../lib/stories.ts'
import { buildBackupContent } from '../shared/backup.ts'
import { AVATARS, INTERESTS } from '../shared/quiz.ts'
import type {
  GameContent,
  HabetState,
  MiddleChoice,
  PartyState,
  Phase,
  PhaseData,
  PlayerRow,
  RoomPlan,
  RoomPost,
  RoomRow,
  RoomRsvp,
} from '../shared/types.ts'
import type { MockTables } from './mockSupabase.ts'

// --- Players and content (unchanged from the original preview) ------------------------------

const NAMES = ['Maya', 'Dev', 'Sam', 'Priya', 'Leo', 'Anastasia', 'Alex', 'Jordan', 'Riley', 'Casey', 'Morgan', 'Quinn']
export const players: PlayerRow[] = NAMES.map((name, i) => ({
  id: `p${i}`,
  room_id: 'r',
  name,
  avatar: AVATARS[i % AVATARS.length],
  interests: ['Food', INTERESTS[(i % 4) + 1], INTERESTS[(i % 3) + 5], 'Anime'].slice(0, i === 2 ? 3 : 4),
  quiz_round: 1,
  voice_answers: [],
  voice_text: 'Rewatching Haikyuu and trying every ramen place on Convoy',
  this_or_that: { sleep: i < 4 ? 'b' : 'a', social: i % 2 ? 'a' : 'b', taste: 'b', place: 'a', plan: i % 3 ? 'b' : 'a' },
  shared_location: i < 4,
  quiz_done: i !== 4,
  joined_at: `2026-11-10T10:00:0${i}Z`,
  last_seen: '2026-11-10T10:00:00Z',
}))

export const content: GameContent = {
  ...buildBackupContent(players, BACKUP, SPOTS, {}),
  computed: { minutes_away: 15 },
}

const CAMPUS_CONTEXT = { title: 'Welcome week mixer', description: 'Meet other new students and explore campus.' }
export const campusContent: GameContent = {
  ...buildBackupContent(players, BACKUP, SPOTS, { room: CAMPUS_CONTEXT, seed: 0 }),
  computed: { minutes_away: null },
}

// --- Middle games -----------------------------------------------------------------------------
// Computed once per page load. Each preview screen is its own page, so clocks start fresh.

const now = Date.now()
const ids = players.map((p) => p.id)

export const habetPlaying: HabetState = {
  status: 'playing',
  topic: 'Foods you could share',
  remaining: ids.slice(0, 9),
  currentIndex: 3,
  eliminated: ids.slice(9),
  lives: Object.fromEntries(ids.map((id, i) => [id, i >= 9 ? 0 : [3, 2, 3, 1, 3, 2, 3, 1, 2][i]])),
  blocked: ['B', 'D', 'M', 'P', 'R', 'S', 'T'],
  answers: [
    { player_id: 'p4', text: 'Dumplings', letter: 'D', ms: 6200, left_ms: 5800 },
    { player_id: 'p5', text: 'Mochi', letter: 'M', ms: 3100, left_ms: 8900 },
    { player_id: 'p6', text: 'Pizza', letter: 'P', ms: 2400, left_ms: 9600 },
    { player_id: 'p7', text: 'Lasagna but cold', letter: 'L', ms: 9800, left_ms: 2200, struck: true },
    { player_id: 'p8', text: 'Boba', letter: 'B', ms: 1900, left_ms: 10100 },
    { player_id: 'p0', text: 'Ramen', letter: 'R', ms: 4300, left_ms: 7700 },
    { player_id: 'p1', text: 'Sushi', letter: 'S', ms: 5200, left_ms: 6800 },
    { player_id: 'p2', text: 'Tacos', letter: 'T', ms: 7000, left_ms: 5000 },
  ],
  turn: 12,
  // Longer than a real turn so there is time to look at the screen.
  deadline: new Date(now + 60_000).toISOString(),
  winners: [],
  // p2's Tacos is open to "doesn't count" votes during p3's turn. p5 has voted.
  challenge: { answer_index: 7, votes: ['p5'] },
}
export const habetRules: HabetState = {
  ...habetPlaying,
  status: 'rules',
  remaining: ids,
  eliminated: [],
  lives: Object.fromEntries(ids.map((id) => [id, 3])),
  currentIndex: 0,
  blocked: [],
  answers: [],
  turn: 0,
  challenge: undefined,
}
/** The group struck p2's Tacos: p2 lost a life and T is free again. */
export const habetStruck: HabetState = {
  ...habetPlaying,
  blocked: habetPlaying.blocked.filter((letter) => letter !== 'T'),
  answers: habetPlaying.answers.map((item, i) => (i === 7 ? { ...item, struck: true } : item)),
  lives: { ...habetPlaying.lives, p2: 2 },
  challenge: undefined,
  last_loss: { player_id: 'p2', reason: 'struck', turn: 12 },
}
/** p0 outlasted everyone; the rest went out in id order. */
export const habetDone: HabetState = {
  ...habetPlaying,
  status: 'complete',
  remaining: ['p0'],
  eliminated: ids.slice(1),
  lives: Object.fromEntries(ids.map((id) => [id, id === 'p0' ? 2 : 0])),
  answers: [...habetPlaying.answers, { player_id: 'p0', text: 'Kimchi', letter: 'K', ms: 3600, left_ms: 6400 }, { player_id: 'p0', text: 'Arepas', letter: 'A', ms: 5100, left_ms: 400 }],
  winners: ['p0'],
  challenge: undefined,
}

export const middleWavelength: MiddleChoice = {
  id: 'wavelength',
  name: 'Wavelength',
  topic: 'Food',
  reason: '9 of 12 picked Food. A starting point for comparing opinions.',
}
export const middleImposter: MiddleChoice = {
  id: 'imposter',
  name: 'Imposter',
  topic: 'Food',
  reason: '9 of 12 picked Food. A shared topic for a guessing game.',
}
export const middleHabet: MiddleChoice = {
  id: 'habet',
  name: 'Habet',
  topic: 'Food',
  reason: '9 of 12 picked Food. A category for a fast round.',
}

const party: PartyState = {
  kind: 'wavelength',
  stage: 'clue',
  round: 0,
  roster: ids,
  turn: 0,
  clue_giver_id: 'p0',
  target: 72,
  left: 'Quick and simple',
  right: 'A whole adventure',
  clue: '',
  guess: 50,
  word: 'Pizza',
  imposter_id: 'p1',
  score: 0,
}
export const wavelengthClue = party
export const wavelengthGuess: PartyState = { ...party, stage: 'guess', clue: 'Late-night Convoy food crawl' }
export const wavelengthReveal: PartyState = { ...wavelengthGuess, stage: 'reveal', guess: 64, score: 3 }
export const imposterDescribe: PartyState = { ...party, kind: 'imposter', stage: 'describe', turn: 4 }
export const imposterVote: PartyState = { ...imposterDescribe, stage: 'vote', turn: ids.length }
export const imposterReveal: PartyState = { ...imposterVote, stage: 'reveal', suspect_id: 'p1' }

// --- Rooms served by the fake Supabase ------------------------------------------------------

/** Codes the routed preview pages open. */
export const CODES = {
  member: 'KRBQ', // hangout room where this browser is a player (Maya)
  campus: 'CMPS', // hangout room with a campus discovery task
  started: 'STRT', // mid-game room this browser never joined
  removed: 'GONE', // lobby room this browser was removed from
  missing: 'ZZZZ', // no such room
} as const

export function roomRow(id: string, code: string, phase: Phase, phase_data: PhaseData = {}, extra: Partial<RoomRow> = {}): RoomRow {
  return {
    id,
    code,
    phase,
    phase_data,
    rev: 1,
    content: phase === 'lobby' ? null : content,
    content_source: 'backup',
    build_status: phase === 'lobby' ? 'idle' : 'ready',
    quick_play: true,
    round: 1,
    created_at: '2026-11-10T10:00:00Z',
    ...extra,
  }
}

const day = 24 * 60 * 60 * 1000
const nextSaturday = new Date(now + 4 * day)
nextSaturday.setHours(18, 30, 0, 0)

function seedTables(): MockTables {
  // The Room and Play pages look up "my" player id for a code; make Maya that player.
  const viewer = getPlayerId(CODES.member)
  const memberPlayers = players.map((p, i) => ({ ...p, id: i === 0 ? viewer : p.id }))
  const inRoom = (roomId: string, list: PlayerRow[]) => list.map((p) => ({ ...p, room_id: roomId }))

  const plan: RoomPlan = {
    room_id: 'r',
    activity: content.hangout.activity,
    location: 'Convoy Street, Kearny Mesa',
    starts_at: nextSaturday.toISOString(),
    duration_minutes: 120,
    chat_url: 'https://example.com/group-chat',
    rev: 1,
  }
  const rsvps: RoomRsvp[] = [
    { room_id: 'r', player_id: 'p1', status: 'going', plan_rev: 1 },
    { room_id: 'r', player_id: 'p2', status: 'going', plan_rev: 1 },
    { room_id: 'r', player_id: 'p3', status: 'maybe', plan_rev: 1 },
    { room_id: 'r', player_id: 'p5', status: 'cant', plan_rev: 1 },
  ]
  const posts: RoomPost[] = [
    { id: 'post-3', room_id: 'r', player_id: 'p3', body: 'Found a place that does ramen AND boba. We have to go.', photo: null, created_at: new Date(now - 2 * 60 * 60 * 1000).toISOString() },
    { id: 'post-2', room_id: 'r', player_id: 'p1', body: 'Saturday works for me! Who is driving?', photo: null, created_at: new Date(now - 26 * 60 * 60 * 1000).toISOString() },
    { id: 'post-1', room_id: 'r', player_id: viewer, body: 'That was so fun. Same time next week?', photo: null, created_at: new Date(now - 3 * day).toISOString() },
  ]

  return {
    rooms: [
      roomRow('r', CODES.member, 'hangout', {}, { title: 'Thursday ramen crew', description: 'Met at the COGS 123 mixer.' }),
      roomRow('r3', CODES.campus, 'hangout', {}, { ...CAMPUS_CONTEXT, content: campusContent }),
      roomRow('r4', CODES.started, 'realtalk', { step: 2, question: content.realtalk.real[0], firstPlayerId: 'p3' }),
      roomRow('r6', CODES.removed, 'lobby'),
    ],
    players: [
      ...inRoom('r', memberPlayers),
      ...inRoom('r3', memberPlayers),
      ...inRoom('r4', players),
      ...inRoom('r6', players.slice(1, 4)),
    ],
    tier_placements: [],
    room_plans: [plan],
    room_rsvps: rsvps,
    room_posts: posts,
    stories: stories.map((s) => ({ ...s })),
  }
}

// --- Stories ----------------------------------------------------------------------------------

export const STORY_IDS = {
  ramen: '6f1c2a7e-1b8d-4c55-9a51-0c6e2f9a1001',
  hike: '6f1c2a7e-1b8d-4c55-9a51-0c6e2f9a1002',
  board: '6f1c2a7e-1b8d-4c55-9a51-0c6e2f9a1003',
  library: '6f1c2a7e-1b8d-4c55-9a51-0c6e2f9a1004',
  mine: '6f1c2a7e-1b8d-4c55-9a51-0c6e2f9a1005',
  hidden: '6f1c2a7e-1b8d-4c55-9a51-0c6e2f9a1006',
  missing: '6f1c2a7e-1b8d-4c55-9a51-0c6e2f9a1fff',
}

function story(id: string, daysAgo: number, fields: Partial<Story>): Story {
  const at = new Date(now - daysAgo * day).toISOString()
  return {
    id,
    title: '',
    group_name: '',
    body: '',
    place: '',
    next_plan: '',
    outcome: 'first_hangout',
    photo: null,
    status: 'published',
    revision: 1,
    updated_at: at,
    published_at: at,
    ...fields,
  }
}

const stories: Story[] = [
  story(STORY_IDS.ramen, 1, {
    title: 'Six strangers, one very long ramen line',
    group_name: 'Thursday ramen crew',
    body: 'We matched on "Food" and "Anime" and the hangout screen sent us to Convoy. The line was 40 minutes, which turned out to be the best part. By the time we sat down we had a group chat and a plan for next week.',
    place: 'Convoy Street',
    next_plan: 'Trying the dumpling place next door on Saturday.',
    outcome: 'first_hangout',
  }),
  story(STORY_IDS.hike, 4, {
    title: 'Sunrise at Torrey Pines',
    group_name: 'Early birds',
    body: 'Tier List settled it: beach beats mountains. Four of us went for a sunrise hike the next weekend and we have gone three more times since.',
    place: 'Torrey Pines State Reserve',
    next_plan: 'Bringing breakfast burritos next time.',
    outcome: 'still_meeting',
  }),
  story(STORY_IDS.board, 9, {
    title: 'The Imposter was in our study group all along',
    group_name: 'Geisel 2nd floor',
    body: 'Imposter got heated in the best way. We now play board games every Friday after our section.',
    place: 'Geisel Library',
    next_plan: '',
    outcome: 'became_friends',
  }),
  story(STORY_IDS.library, 15, {
    title: 'A campus walk that turned into dinner',
    group_name: 'Welcome week walkers',
    body: 'The campus task had us find the Sun God statue. We got lost, found the bear instead, and ended up getting dinner together.',
    place: 'Stuart Collection',
    next_plan: 'Finding all the Stuart Collection pieces.',
    outcome: 'first_hangout',
  }),
  story(STORY_IDS.mine, 2, {
    title: 'Our first game night',
    group_name: 'COGS 123 crew',
    body: 'We played Have We Met in class and kept talking long after it ended. This is the story we wrote from this browser.',
    place: 'Price Center',
    next_plan: 'Movie night next Friday.',
    outcome: 'first_hangout',
  }),
  story(STORY_IDS.hidden, 6, {
    title: 'Draft we took down',
    group_name: 'COGS 123 crew',
    body: 'An unpublished story, only visible to its author.',
    status: 'unpublished',
    published_at: null,
  }),
]

const mine = (s: Story): MyStory => ({
  id: s.id,
  title: s.title,
  group_name: s.group_name,
  outcome: s.outcome,
  status: s.status,
  revision: s.revision,
  has_photo: !!s.photo,
  updated_at: s.updated_at,
  published_at: s.published_at,
})

export const mockRpc = {
  my_stories: stories.filter((s) => s.id === STORY_IDS.mine || s.id === STORY_IDS.hidden).map(mine),
  set_player_location: null,
}

export const mockTables = seedTables
