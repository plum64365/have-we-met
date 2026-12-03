// DEV ONLY. A step-through gallery of every screen, with fake data, so the design can be
// reviewed without a live game: http://localhost:5173/preview
// It is loaded only by `npm run dev` and is not part of the production build.
//
// - /preview                 index of every screen
// - /preview?s=<id>          one screen inside the review toolbar (← / → to step through)
// - /preview?s=<id>&bare=1   the screen alone, as the toolbar's frame and the screenshot script load it
//
// Supabase is replaced by an in-memory fake (src/preview/mockSupabase.ts), so pages that load
// data render it and nothing clicked here reaches the real project.

import { Suspense, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { Logo, Stage } from '../components/ui.tsx'
import { CommonGround } from '../host/CommonGround.tsx'
import { Habet } from '../host/Habet.tsx'
import { Hangout } from '../host/Hangout.tsx'
import { Building, Lobby } from '../host/Lobby.tsx'
import { PartyGame } from '../host/PartyGame.tsx'
import { RealTalk } from '../host/RealTalk.tsx'
import { TierList } from '../host/TierList.tsx'
import { Transition } from '../host/Transition.tsx'
import type { RoomState } from '../hooks/useRoom.ts'
import { useTheme } from '../hooks/useTheme.ts'
import { writeDraft } from '../lib/drafts.ts'
import { getPlayerId } from '../lib/identity.ts'
import { JoinForm } from '../play/JoinForm.tsx'
import { Message } from '../play/Message.tsx'
import { PhoneGame } from '../play/PhoneGame.tsx'
import { Quiz } from '../play/Quiz.tsx'
import {
  campusContent,
  CODES,
  content,
  habetDone,
  habetPlaying,
  habetRules,
  habetStruck,
  imposterDescribe,
  imposterReveal,
  imposterVote,
  middleHabet,
  middleImposter,
  middleWavelength,
  mockRpc,
  mockTables,
  players,
  STORY_IDS,
  wavelengthClue,
  wavelengthGuess,
  wavelengthReveal,
} from '../preview/fixtures.ts'
import { FAIL_CODE, installMockSupabase, SLOW_CODE } from '../preview/mockSupabase.ts'
import type { Phase, PhaseData, PlayerRow, RoomRow } from '../shared/types.ts'
import Home from './Home.tsx'
import type { HostActions } from './Host.tsx'
import Play from './Play.tsx'
import Room from './Room.tsx'
import { MyStories, Stories, StoryDetail, StoryEdit, StoryEditor } from './Stories.tsx'
import Wizard from './Wizard.tsx'

// ---------------------------------------------------------------------------------------------
// Screen catalogue
// ---------------------------------------------------------------------------------------------

type Device = 'host' | 'phone' | 'desktop'
interface Screen {
  id: string
  group: string
  label: string
  /** How the toolbar frames it: host 1280×720 stage, phone 390×844, or the full window. */
  device: Device
  /** Where to make changes. */
  source: string
  render: () => ReactNode
  /** Serve a fake story-author session (Stories pages that need "your" stories). */
  storyAuthor?: boolean
  /** Runs once before the screen renders, e.g. to seed a local draft. */
  setup?: () => void
  /** Router location for routed pages. Other screens render at "/". */
  path?: string
  state?: unknown
}

const act: HostActions = { busy: false, next() {}, skipGame() {}, start() {}, again() {}, newRoom() {} }

function makeState(
  phase: Phase,
  phase_data: PhaseData,
  opts: { placed?: number; roster?: PlayerRow[]; room?: Partial<RoomRow> } = {},
): RoomState & { room: RoomRow } {
  const roster = opts.roster ?? players
  const room: RoomRow = {
    id: 'r',
    code: 'KRBQ',
    phase,
    phase_data,
    rev: 1,
    content: phase === 'lobby' ? null : content,
    content_source: 'backup',
    build_status: 'ready',
    quick_play: true,
    round: 1,
    created_at: new Date().toISOString(),
    ...opts.room,
  }
  const tiers = ['S', 'A', 'A', 'C', 'B', 'S', 'D', 'B'] as const
  const placements = Array.from({ length: opts.placed ?? 0 }, (_, i) => ({
    room_id: 'r',
    round: 1,
    item_index: i,
    tier: tiers[i],
    placed_at: `2026-11-10T10:01:0${i}Z`,
  }))
  return {
    status: 'ready',
    forCode: 'KRBQ',
    error: null,
    room,
    players: roster,
    placements,
    onlineIds: roster.filter((_, i) => i !== 5).map((p) => p.id),
    connected: true,
    refresh() {},
  }
}

function themeFor(phase: Phase, data: PhaseData) {
  if (data.habet || phase.startsWith('wit_') || data.kind === 'phones_out') return 'pink' as const
  return phase === 'realtalk' ? ('deep' as const) : ('purple' as const)
}

/** A host (shared screen) view, exactly as Host.tsx lays it out. */
function HostView({ state }: { state: RoomState & { room: RoomRow } }) {
  const { room } = state
  useTheme(themeFor(room.phase, room.phase_data))
  const props = { state, room, act }
  const { phase, phase_data } = room
  return (
    <Stage>
      <div className="host-screen">
        {phase === 'lobby' && <Lobby {...props} />}
        {phase === 'building' && <Building />}
        {phase === 'common_ground' && <CommonGround {...props} />}
        {phase === 'transition' && <Transition {...props} />}
        {phase === 'tierlist' && <TierList {...props} />}
        {phase === 'wit_answer' && phase_data.party && <PartyGame {...props} />}
        {phase === 'wit_answer' && phase_data.habet && <Habet {...props} />}
        {phase === 'realtalk' && <RealTalk {...props} />}
        {phase === 'hangout' && <Hangout {...props} />}
      </div>
    </Stage>
  )
}
const host = (phase: Phase, data: PhaseData = {}, opts?: Parameters<typeof makeState>[2]) => () => (
  <HostView state={makeState(phase, data, opts)} />
)

/** A phone view in the middle of a game, exactly as Play.tsx lays it out. */
function PhoneView({ phase, data, player = 0 }: { phase: Phase; data: PhaseData; player?: number }) {
  useTheme(themeFor(phase, data))
  const state = makeState(phase, data)
  return (
    <main className="phone">
      <header className="phone-top">
        <Logo small />
      </header>
      <PhoneGame state={state} room={state.room} player={players[player]} />
    </main>
  )
}
const phone = (phase: Phase, data: PhaseData = {}, player = 0) => () => (
  <PhoneView phase={phase} data={data} player={player} />
)

function PhoneShell({ children, small = true }: { children: ReactNode; small?: boolean }) {
  useTheme('purple')
  return (
    <main className="phone">
      {small ? (
        <header className="phone-top">
          <Logo small />
        </header>
      ) : (
        <Logo />
      )}
      {children}
    </main>
  )
}

/** A real routed page (Home, Play, Room, Stories, Wizard) opened at `path`. */
const page = (path: string, state?: unknown): Pick<Screen, 'path' | 'state' | 'render'> => ({
  path,
  state,
  render: () => (
    <Suspense fallback={null}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/stories" element={<Stories />} />
        <Route path="/stories/write" element={<StoryEditor />} />
        <Route path="/stories/mine" element={<MyStories />} />
        <Route path="/stories/:id" element={<StoryDetail />} />
        <Route path="/stories/:id/edit" element={<StoryEdit />} />
        <Route path="/room/:code" element={<Room />} />
        <Route path="/play" element={<Play />} />
        <Route path="/play/:code" element={<Play />} />
        <Route path="/wizard/:code" element={<Wizard />} />
        <Route
          path="*"
          element={
            <PhoneShell small={false}>
              <Message title="This link leaves the preview" body="Use the toolbar to pick another screen." />
            </PhoneShell>
          }
        />
      </Routes>
    </Suspense>
  ),
})

const middle = (choice: typeof middleWavelength, extra: PhaseData): PhaseData => ({ middle_game: choice, ...extra })
const quizPlayer = (done: boolean) => ({ ...players[0], interests: [], voice_text: null, this_or_that: {}, quiz_done: done })

const SCREENS: Screen[] = [
  // Start
  { id: 'home', group: 'Start', label: 'Home', device: 'phone', source: 'src/pages/Home.tsx', ...page('/') },

  // Joining (phone)
  { id: 'play-entry', group: 'Joining', label: 'Join: enter a code', device: 'phone', source: 'src/pages/Play.tsx · src/play/JoinForm.tsx', ...page('/play') },
  { id: 'play-bad-code', group: 'Joining', label: 'Join: bad code in link', device: 'phone', source: 'src/pages/Play.tsx', ...page('/play/AB') },
  { id: 'phone-join', group: 'Joining', label: 'Join: name and color', device: 'phone', source: 'src/play/JoinForm.tsx',
    render: () => (
      <PhoneShell small={false}>
        <JoinForm initialCode="KRBQ" players={players.slice(0, 2)} />
      </PhoneShell>
    ) },
  { id: 'play-loading', group: 'Joining', label: 'Finding your room…', device: 'phone', source: 'src/pages/Play.tsx', ...page(`/play/${SLOW_CODE}`) },
  { id: 'play-error', group: 'Joining', label: "Can't connect", device: 'phone', source: 'src/pages/Play.tsx', ...page(`/play/${FAIL_CODE}`) },
  { id: 'play-missing', group: 'Joining', label: 'No room with that code', device: 'phone', source: 'src/pages/Play.tsx', ...page(`/play/${CODES.missing}`) },
  { id: 'play-started', group: 'Joining', label: 'Game already started', device: 'phone', source: 'src/pages/Play.tsx', ...page(`/play/${CODES.started}`) },
  { id: 'play-removed', group: 'Joining', label: 'Removed from room', device: 'phone', source: 'src/pages/Play.tsx',
    setup: () => void writeDraft(`hwm.joined.v1.${getPlayerId(CODES.removed)}`, true),
    ...page(`/play/${CODES.removed}`) },

  // Lobby and quiz
  { id: 'host-lobby', group: 'Lobby and quiz', label: 'Host: lobby (12 players)', device: 'host', source: 'src/host/Lobby.tsx', render: host('lobby') },
  { id: 'host-lobby-few', group: 'Lobby and quiz', label: 'Host: lobby (2 players)', device: 'host', source: 'src/host/Lobby.tsx', render: host('lobby', {}, { roster: players.slice(0, 2) }) },
  { id: 'phone-quiz', group: 'Lobby and quiz', label: 'Phone: quiz', device: 'phone', source: 'src/play/Quiz.tsx',
    render: () => (
      <PhoneShell>
        <Quiz player={quizPlayer(false)} round={1} />
      </PhoneShell>
    ) },
  { id: 'phone-done', group: 'Lobby and quiz', label: 'Phone: quiz done', device: 'phone', source: 'src/play/Quiz.tsx',
    render: () => (
      <PhoneShell>
        <Quiz player={quizPlayer(true)} round={1} />
      </PhoneShell>
    ) },
  { id: 'host-building', group: 'Lobby and quiz', label: 'Host: building the game', device: 'host', source: 'src/host/Lobby.tsx (Building)', render: host('building') },
  { id: 'phone-building', group: 'Lobby and quiz', label: 'Phone: building', device: 'phone', source: 'src/play/PhoneGame.tsx', render: phone('building') },

  // Game 1
  { id: 'host-common', group: 'Common Ground', label: 'Host: common ground', device: 'host', source: 'src/host/CommonGround.tsx', render: host('common_ground') },
  { id: 'phone-common', group: 'Common Ground', label: 'Phone: look up', device: 'phone', source: 'src/play/PhoneGame.tsx', render: phone('common_ground') },
  { id: 'host-away', group: 'Tier List', label: 'Host: phones away', device: 'host', source: 'src/host/Transition.tsx', render: host('transition', { kind: 'phones_away', next: 'tierlist' }) },
  { id: 'host-tier', group: 'Tier List', label: 'Host: tier list (in progress)', device: 'host', source: 'src/host/TierList.tsx', render: host('tierlist', { scribeId: 'p0' }, { placed: 5 }) },
  { id: 'host-tierdone', group: 'Tier List', label: 'Host: tier list (done)', device: 'host', source: 'src/host/TierList.tsx', render: host('tierlist', { scribeId: 'p0' }, { placed: 8 }) },
  { id: 'phone-scribe', group: 'Tier List', label: 'Phone: you are the scribe', device: 'phone', source: 'src/play/PhoneGame.tsx', render: phone('tierlist', { scribeId: 'p0' }, 0) },
  { id: 'phone-away', group: 'Tier List', label: 'Phone: phones away', device: 'phone', source: 'src/play/PhoneGame.tsx', render: phone('tierlist', { scribeId: 'p0' }, 2) },

  // Game 2: middle games
  { id: 'host-habet-rules', group: 'Middle game', label: 'Host: Habet (rules)', device: 'host', source: 'src/host/Habet.tsx', render: host('wit_answer', middle(middleHabet, { habet: habetRules })) },
  { id: 'host-habet', group: 'Middle game', label: 'Host: Habet (playing, vote open)', device: 'host', source: 'src/host/Habet.tsx', render: host('wit_answer', middle(middleHabet, { habet: habetPlaying })) },
  { id: 'host-habet-struck', group: 'Middle game', label: 'Host: Habet (answer struck)', device: 'host', source: 'src/host/Habet.tsx', render: host('wit_answer', middle(middleHabet, { habet: habetStruck })) },
  { id: 'host-habet-done', group: 'Middle game', label: 'Host: Habet (finished)', device: 'host', source: 'src/host/Habet.tsx', render: host('wit_answer', middle(middleHabet, { habet: habetDone })) },
  { id: 'phone-habet-rules', group: 'Middle game', label: 'Phone: Habet rules', device: 'phone', source: 'src/play/HabetPhone.tsx', render: phone('wit_answer', { habet: habetRules }, 0) },
  { id: 'phone-habet-turn', group: 'Middle game', label: 'Phone: Habet your turn', device: 'phone', source: 'src/play/HabetPhone.tsx', render: phone('wit_answer', { habet: habetPlaying }, 3) },
  { id: 'phone-habet-vote', group: 'Middle game', label: 'Phone: Habet "doesn\'t count?" popup', device: 'phone', source: 'src/play/HabetPhone.tsx', render: phone('wit_answer', { habet: habetPlaying }, 0) },
  { id: 'phone-habet-voted', group: 'Middle game', label: 'Phone: Habet after voting', device: 'phone', source: 'src/play/HabetPhone.tsx', render: phone('wit_answer', { habet: habetPlaying }, 5) },
  { id: 'phone-habet-answered', group: 'Middle game', label: 'Phone: Habet your answer is up for a vote', device: 'phone', source: 'src/play/HabetPhone.tsx', render: phone('wit_answer', { habet: habetPlaying }, 2) },
  { id: 'phone-habet-struck', group: 'Middle game', label: 'Phone: Habet you lost a life', device: 'phone', source: 'src/play/HabetPhone.tsx', render: phone('wit_answer', { habet: habetStruck }, 2) },
  { id: 'phone-habet-out', group: 'Middle game', label: 'Phone: Habet out (still votes)', device: 'phone', source: 'src/play/HabetPhone.tsx', render: phone('wit_answer', { habet: habetPlaying }, 10) },
  { id: 'phone-habet-done', group: 'Middle game', label: 'Phone: Habet finished (winner)', device: 'phone', source: 'src/play/HabetPhone.tsx', render: phone('wit_answer', { habet: habetDone }, 0) },
  { id: 'phone-habet-done-2nd', group: 'Middle game', label: 'Phone: Habet finished (2nd)', device: 'phone', source: 'src/play/HabetPhone.tsx', render: phone('wit_answer', { habet: habetDone }, 11) },
  { id: 'phone-habet-done-3rd', group: 'Middle game', label: 'Phone: Habet finished (3rd)', device: 'phone', source: 'src/play/HabetPhone.tsx', render: phone('wit_answer', { habet: habetDone }, 10) },
  { id: 'phone-habet-done-later', group: 'Middle game', label: 'Phone: Habet finished (5th, fastest answer)', device: 'phone', source: 'src/play/HabetPhone.tsx', render: phone('wit_answer', { habet: habetDone }, 8) },
  { id: 'host-wavelength-clue', group: 'Middle game', label: 'Host: Wavelength clue', device: 'host', source: 'src/host/PartyGame.tsx', render: host('wit_answer', middle(middleWavelength, { party: wavelengthClue })) },
  { id: 'host-wavelength-guess', group: 'Middle game', label: 'Host: Wavelength guess', device: 'host', source: 'src/host/PartyGame.tsx', render: host('wit_answer', middle(middleWavelength, { party: wavelengthGuess })) },
  { id: 'host-wavelength-reveal', group: 'Middle game', label: 'Host: Wavelength reveal', device: 'host', source: 'src/host/PartyGame.tsx', render: host('wit_answer', middle(middleWavelength, { party: wavelengthReveal })) },
  { id: 'phone-wavelength-giver', group: 'Middle game', label: 'Phone: Wavelength clue giver', device: 'phone', source: 'src/play/PartyCard.tsx', render: phone('wit_answer', { party: wavelengthClue }, 0) },
  { id: 'phone-wavelength-guesser', group: 'Middle game', label: 'Phone: Wavelength guesser', device: 'phone', source: 'src/play/PartyCard.tsx', render: phone('wit_answer', { party: wavelengthGuess }, 2) },
  { id: 'host-imposter-describe', group: 'Middle game', label: 'Host: Imposter clues', device: 'host', source: 'src/host/PartyGame.tsx', render: host('wit_answer', middle(middleImposter, { party: imposterDescribe })) },
  { id: 'host-imposter-vote', group: 'Middle game', label: 'Host: Imposter vote', device: 'host', source: 'src/host/PartyGame.tsx', render: host('wit_answer', middle(middleImposter, { party: imposterVote })) },
  { id: 'host-imposter-reveal', group: 'Middle game', label: 'Host: Imposter reveal', device: 'host', source: 'src/host/PartyGame.tsx', render: host('wit_answer', middle(middleImposter, { party: imposterReveal })) },
  { id: 'phone-imposter-word', group: 'Middle game', label: 'Phone: Imposter shared word', device: 'phone', source: 'src/play/PartyCard.tsx', render: phone('wit_answer', { party: imposterDescribe }, 0) },
  { id: 'phone-imposter-imposter', group: 'Middle game', label: 'Phone: You are the imposter', device: 'phone', source: 'src/play/PartyCard.tsx', render: phone('wit_answer', { party: imposterDescribe }, 1) },
  { id: 'phone-party-reveal', group: 'Middle game', label: 'Phone: round revealed', device: 'phone', source: 'src/play/PartyCard.tsx', render: phone('wit_answer', { party: imposterReveal }, 0) },

  // Game 3
  { id: 'host-real', group: 'Talk It Out', label: 'Host: Talk It Out', device: 'host', source: 'src/host/RealTalk.tsx', render: host('realtalk', { step: 4, question: content.realtalk.real[1], firstPlayerId: 'p3' }) },
  { id: 'phone-waiting', group: 'Talk It Out', label: 'Phone: phones away', device: 'phone', source: 'src/play/PhoneGame.tsx', render: phone('realtalk', {}, 2) },

  // Hangout
  { id: 'host-hangout', group: 'Hangout', label: 'Host: hangout idea', device: 'host', source: 'src/host/Hangout.tsx', render: host('hangout') },
  { id: 'host-hangout-campus', group: 'Hangout', label: 'Host: campus adventure', device: 'host', source: 'src/host/Hangout.tsx', render: host('hangout', {}, { room: { content: campusContent } }) },
  { id: 'phone-hangout', group: 'Hangout', label: 'Phone: plans and updates', device: 'phone', source: 'src/components/RoomCommunity.tsx', ...page(`/play/${CODES.member}`) },

  // Room page (/room/CODE)
  { id: 'room-member', group: 'Room page', label: 'Room: plans, RSVPs, posts', device: 'phone', source: 'src/pages/Room.tsx · src/components/RoomCommunity.tsx', ...page(`/room/${CODES.member}`) },
  { id: 'room-campus', group: 'Room page', label: 'Room: campus task, no plan yet', device: 'phone', source: 'src/components/CampusTask.tsx · RoomCommunity.tsx', ...page(`/room/${CODES.campus}`) },
  { id: 'room-loading', group: 'Room page', label: 'Room: opening…', device: 'phone', source: 'src/pages/Room.tsx', ...page(`/room/${SLOW_CODE}`) },
  { id: 'room-error', group: 'Room page', label: 'Room: connection error', device: 'phone', source: 'src/pages/Room.tsx', ...page(`/room/${FAIL_CODE}`) },
  { id: 'room-missing', group: 'Room page', label: 'Room: unavailable', device: 'phone', source: 'src/pages/Room.tsx', ...page(`/room/${CODES.missing}`) },

  // Stories
  { id: 'stories-feed', group: 'Stories', label: 'Stories: feed', device: 'phone', source: 'src/pages/Stories.tsx (Stories)', ...page('/stories') },
  { id: 'story-detail', group: 'Stories', label: 'Stories: one story', device: 'phone', source: 'src/pages/Stories.tsx (StoryDetail)', ...page(`/stories/${STORY_IDS.ramen}`) },
  { id: 'story-published', group: 'Stories', label: 'Stories: just published (yours)', device: 'phone', source: 'src/pages/Stories.tsx (StoryDetail)', storyAuthor: true, ...page(`/stories/${STORY_IDS.mine}`, { published: true }) },
  { id: 'story-missing', group: 'Stories', label: 'Stories: not found', device: 'phone', source: 'src/pages/Stories.tsx (StoryDetail)', ...page(`/stories/${STORY_IDS.missing}`) },
  { id: 'stories-write', group: 'Stories', label: 'Stories: write a story', device: 'phone', source: 'src/pages/Stories.tsx (StoryEditor)', ...page('/stories/write') },
  { id: 'stories-mine-empty', group: 'Stories', label: 'Your stories: none yet', device: 'phone', source: 'src/pages/Stories.tsx (MyStories)', ...page('/stories/mine') },
  { id: 'stories-mine', group: 'Stories', label: 'Your stories: published + hidden', device: 'phone', source: 'src/pages/Stories.tsx (MyStories)', storyAuthor: true, ...page('/stories/mine') },
  { id: 'story-edit', group: 'Stories', label: 'Stories: edit yours', device: 'phone', source: 'src/pages/Stories.tsx (StoryEdit)', storyAuthor: true, ...page(`/stories/${STORY_IDS.mine}/edit`) },

  // Wizard of Oz console
  { id: 'wizard', group: 'Wizard console', label: 'Wizard: mid-game console', device: 'desktop', source: 'src/pages/Wizard.tsx', ...page(`/wizard/${CODES.started}`) },
  { id: 'wizard-missing', group: 'Wizard console', label: 'Wizard: unknown room', device: 'desktop', source: 'src/pages/Wizard.tsx', ...page(`/wizard/${CODES.missing}`) },
]

const byId = new Map(SCREENS.map((s) => [s.id, s]))

function screenFromUrl(): Screen | undefined {
  const params = new URLSearchParams(window.location.search)
  const s = params.get('s')
  return s ? byId.get(s) : undefined
}

const bare = new URLSearchParams(window.location.search).get('bare') === '1'
const initial = screenFromUrl()

installMockSupabase(mockTables(), mockRpc, { storyAuthor: () => !!(bare && initial?.storyAuthor) })

// ---------------------------------------------------------------------------------------------
// Review shell
// ---------------------------------------------------------------------------------------------

const SHELL_CSS = `
.pv-shell { position: fixed; inset: 0; display: flex; flex-direction: column; background: #1b1530; z-index: 1000; font: 14px/1.3 system-ui, sans-serif; color: #fff; }
.pv-bar { display: flex; align-items: center; gap: 8px; padding: 8px 12px; background: #110c22; border-bottom: 1px solid #ffffff22; flex-wrap: wrap; }
.pv-bar button, .pv-bar select, .pv-bar a { font: inherit; color: #fff; background: #ffffff14; border: 1px solid #ffffff2a; border-radius: 6px; padding: 5px 10px; cursor: pointer; text-decoration: none; }
.pv-bar button:hover, .pv-bar a:hover { background: #ffffff26; }
.pv-bar button[aria-pressed="true"] { background: #4cc9f0; color: #110c22; border-color: #4cc9f0; }
.pv-bar select { max-width: 340px; }
.pv-bar option, .pv-bar optgroup { color: #000; }
.pv-count { opacity: .7; min-width: 56px; text-align: center; }
.pv-source { margin-left: auto; font-family: ui-monospace, monospace; font-size: 12px; opacity: .8; cursor: copy; background: none !important; border: none !important; }
.pv-stage { flex: 1; min-height: 0; display: flex; align-items: center; justify-content: center; overflow: hidden; }
.pv-frame { border: 0; background: #fff; display: block; }
.pv-phone { border-radius: 28px; box-shadow: 0 0 0 10px #000, 0 20px 60px #0008; overflow: hidden; }
.pv-index { max-width: 760px; margin: 0 auto; padding: 24px; overflow: auto; }
.pv-index h2 { margin: 20px 0 6px; font-size: 15px; text-transform: uppercase; letter-spacing: .06em; opacity: .7; }
.pv-index ol { margin: 0; padding-left: 28px; }
.pv-index a { color: #9be7ff; }
.pv-index small { opacity: .55; margin-left: 8px; font-family: ui-monospace, monospace; }
`

const PHONE_W = 390
const PHONE_H = 844

function useWindowSize() {
  const [size, setSize] = useState({ w: window.innerWidth, h: window.innerHeight })
  useEffect(() => {
    const on = () => setSize({ w: window.innerWidth, h: window.innerHeight })
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  return size
}

function Shell() {
  const [screen, setScreen] = useState(initial)
  const [device, setDevice] = useState<Device | null>(null)
  const [reload, setReload] = useState(0)
  const [copied, setCopied] = useState(false)
  const { w, h } = useWindowSize()

  const index = screen ? SCREENS.indexOf(screen) : -1
  const go = (next: Screen | undefined) => {
    setScreen(next)
    setDevice(null)
    const url = next ? `/preview?s=${next.id}` : '/preview'
    window.history.pushState(null, '', url)
  }
  const step = (delta: number) => go(SCREENS[(Math.max(index, 0) + delta + SCREENS.length) % SCREENS.length])

  useEffect(() => {
    const onPop = () => setScreen(screenFromUrl())
    const onKey = (event: KeyboardEvent) => {
      if (isTyping(event)) return
      if (event.key === 'ArrowRight') step(1)
      if (event.key === 'ArrowLeft') step(-1)
    }
    // Arrow keys pressed inside the screen's frame arrive as messages.
    const onMessage = (event: MessageEvent) => {
      if (event.origin === window.location.origin && typeof event.data?.previewStep === 'number')
        step(event.data.previewStep)
    }
    window.addEventListener('popstate', onPop)
    window.addEventListener('keydown', onKey)
    window.addEventListener('message', onMessage)
    return () => {
      window.removeEventListener('popstate', onPop)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('message', onMessage)
    }
  })

  const groups = useMemo(() => {
    const map = new Map<string, Screen[]>()
    for (const s of SCREENS) map.set(s.group, [...(map.get(s.group) ?? []), s])
    return [...map]
  }, [])

  const shown = device ?? screen?.device ?? 'phone'
  const barH = 52
  const phoneScale = Math.min(1, (h - barH - 48) / PHONE_H, (w - 48) / PHONE_W)

  return (
    <div className="pv-shell">
      <style>{SHELL_CSS}</style>
      <div className="pv-bar">
        <button onClick={() => go(undefined)} title="All screens">☰</button>
        <button onClick={() => step(-1)} title="Previous (←)">←</button>
        <span className="pv-count">{index >= 0 ? `${index + 1} / ${SCREENS.length}` : `${SCREENS.length}`}</span>
        <button onClick={() => step(1)} title="Next (→)">→</button>
        <select value={screen?.id ?? ''} onChange={(e) => go(byId.get(e.target.value))} aria-label="Jump to screen">
          <option value="">All screens…</option>
          {groups.map(([group, list]) => (
            <optgroup label={group} key={group}>
              {list.map((s) => (
                <option value={s.id} key={s.id}>
                  {SCREENS.indexOf(s) + 1}. {s.label}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        {screen && (
          <>
            {(['phone', 'host', 'desktop'] as Device[]).map((d) => (
              <button key={d} aria-pressed={shown === d} onClick={() => setDevice(d)}>
                {d === 'phone' ? 'Phone' : d === 'host' ? 'Big screen' : 'Desktop'}
              </button>
            ))}
            <button onClick={() => setReload((n) => n + 1)} title="Reload this screen">↻</button>
            <a href={`/preview?s=${screen.id}&bare=1`} target="_blank" rel="noreferrer" title="Open the screen alone">
              ↗
            </a>
            <button
              className="pv-source"
              title="Copy screen id and file"
              onClick={() => {
                void navigator.clipboard?.writeText(`${screen.id} (${screen.source})`)
                setCopied(true)
                setTimeout(() => setCopied(false), 1200)
              }}
            >
              {copied ? 'copied!' : `${screen.id} · ${screen.source}`}
            </button>
          </>
        )}
      </div>
      {screen ? (
        <div className="pv-stage">
          {shown === 'phone' ? (
            <div style={{ width: PHONE_W * phoneScale, height: PHONE_H * phoneScale }}>
              <iframe
                key={`${screen.id}:${reload}`}
                title={screen.label}
                className="pv-frame pv-phone"
                src={`/preview?s=${screen.id}&bare=1`}
                style={{ width: PHONE_W, height: PHONE_H, transform: `scale(${phoneScale})`, transformOrigin: '0 0' }}
              />
            </div>
          ) : (
            <iframe
              key={`${screen.id}:${reload}`}
              title={screen.label}
              className="pv-frame"
              src={`/preview?s=${screen.id}&bare=1`}
              style={{ width: '100%', height: '100%' }}
            />
          )}
        </div>
      ) : (
        <div className="pv-index">
          <h1>Have We Met · screen review</h1>
          <p>
            {SCREENS.length} screens with fake data. Pick one, then use ← / → to step through. Nothing here
            touches the real database.
          </p>
          {groups.map(([group, list]) => (
            <section key={group}>
              <h2>{group}</h2>
              <ol start={SCREENS.indexOf(list[0]) + 1}>
                {list.map((s) => (
                  <li key={s.id} data-screen={s.id} data-device={s.device}>
                    <a
                      href={`/preview?s=${s.id}`}
                      onClick={(e) => {
                        e.preventDefault()
                        go(s)
                      }}
                    >
                      {s.label}
                    </a>
                    <small>{s.id}</small>
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}

function isTyping(event: KeyboardEvent) {
  const target = event.target as HTMLElement | null
  return !!target?.closest('input, textarea, select, [contenteditable="true"]')
}

/** One screen alone, as the toolbar frame and the screenshot script load it. */
function Bare({ screen }: { screen: Screen }) {
  useState(() => screen.setup?.())
  useEffect(() => {
    if (window.parent === window) return
    const onKey = (event: KeyboardEvent) => {
      if (isTyping(event)) return
      if (event.key === 'ArrowRight' || event.key === 'ArrowLeft')
        window.parent.postMessage({ previewStep: event.key === 'ArrowRight' ? 1 : -1 }, window.location.origin)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  return (
    <MemoryRouter initialEntries={[{ pathname: screen.path ?? '/', state: screen.state }]}>
      {screen.render()}
    </MemoryRouter>
  )
}

export default function Preview() {
  if (bare && initial) return <Bare screen={initial} />
  return <Shell />
}
