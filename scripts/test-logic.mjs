// Checks the pure game logic with fake players, with no browser and no Supabase.
// Run with: npm run test:logic   (needs Node 22.18+ or 24, which can import .ts files)

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { buildBackupContent } from '../src/shared/backup.ts'
import { averageLocation, estimateMinutes, rankSpots } from '../src/shared/geo.ts'
import { jumpTo, nextStep, realTalkSequence, skipGameStep } from '../src/shared/machine.ts'
import { aiNames, funFacts, groupProfile, interestCounts, strongestPairs } from '../src/shared/profile.ts'
import { hangoutForSpot, matchingPlayers, rankHangoutSpots } from '../src/shared/hangout.ts'
import { userPrompt } from '../src/shared/prompts.ts'
import { VOICE_QUESTIONS } from '../src/shared/question-bank.ts'
import { INTERESTS, MAX_PLAYERS, canStartGame, REALTALK_QUESTIONS_PER_LEVEL, quizComplete, quizForRound, voiceAnswersFor } from '../src/shared/quiz.ts'
import { calendarForPlan, inviteUrl } from '../src/shared/community.ts'
import { contextualRoom } from '../src/shared/contextual.ts'
import { CAMPUS_QUESTIONS, exploresCampus, INTRODUCTION_PREFIX, answerThemes, quizForContext } from '../src/shared/experience.ts'
import { GAME_CATALOG, middleChoice, middleSeed, partyClue, partyGuess, partyNextClue, partyVote, privatePartyCard, selectMiddleGame, startParty } from '../src/shared/middle-games.ts'
import { HABET_GRACE_MS, beginHabet, challengeHabet, expireHabet, habetAwards, habetChallengeCount, habetSeconds, habetStandings, pauseHabet, startHabet, submitHabet } from '../src/shared/habet.ts'
import { gameMusicActive } from '../src/shared/music.ts'
import { GameSaveError, saveError } from '../src/shared/save-errors.ts'
import { validateContent } from '../src/shared/validate.ts'
import { feedCursorFilter, mergeFeed, sameContent, storyErrorMessage, StoryNotice, storyProblems } from '../src/lib/storyRules.ts'

const load = (file) => JSON.parse(readFileSync(new URL(`../src/data/${file}`, import.meta.url), 'utf8'))
const BACKUP = load('backup-content.json')
const SPOTS = load('spots.json')

let passed = 0
function test(name, fn) {
  fn()
  passed++
  console.log(`  ok  ${name}`)
}

const NAMES = ['Maya', 'Dev', 'Sam', 'Priya', 'Leo', 'Ana', 'Alex', 'Riley', 'Jordan', 'Casey', 'Morgan', 'Quinn']
function makePlayers(n) {
  return NAMES.slice(0, n).map((name, i) => ({
    id: `p${i}`,
    room_id: 'r1',
    name,
    avatar: 'yellow',
    interests: ['Food', INTERESTS[(i % 5) + 1], INTERESTS[(i % 3) + 6]],
    voice_text: i % 2 ? 'I have been baking bread every weekend' : '',
    this_or_that: { sleep: i < 4 ? 'b' : 'a', social: 'a', taste: i % 2 ? 'a' : 'b', place: 'a', plan: 'b' },
    shared_location: false,
    quiz_done: true,
    joined_at: `2026-11-10T10:00:${String(i).padStart(2, '0')}Z`,
    last_seen: '2026-11-10T10:00:00Z',
  }))
}

function makeRoom(players, quick = true) {
  return {
    id: 'r1',
    code: 'KRBQ',
    phase: 'common_ground',
    phase_data: {},
    rev: 0,
    content: buildBackupContent(players, BACKUP, SPOTS, {}),
    content_source: 'backup',
    build_status: 'ready',
    quick_play: quick,
    round: 1,
    created_at: '2026-11-10T10:00:00Z',
  }
}

const ctxFor = (players) => ({ playerNames: players.map((p) => p.name), spotIds: SPOTS.map((s) => s.id), questionsPerLevel: REALTALK_QUESTIONS_PER_LEVEL })

console.log('Static content')
test('every interest has a complete backup category', () => {
  for (const interest of INTERESTS) {
    const cat = BACKUP.categories[interest]
    assert.ok(cat, `missing category ${interest}`)
    assert.equal(cat.tierlist.items.length, 8, `${interest} tier items`)
    assert.equal(new Set(cat.tierlist.items).size, 8, `${interest} duplicate tier items`)
    for (const level of ['light', 'real', 'deep']) assert.ok(cat.realtalk[level].length >= 1, `${interest} ${level}`)
    assert.ok(SPOTS.some((s) => s.good_for.includes(interest) || cat.hangout.spot_categories.includes(s.category)))
  }
})
test('spots are well formed, unique and marked as placeholders', () => {
  assert.ok(SPOTS.length >= 15)
  assert.equal(new Set(SPOTS.map((s) => s.id)).size, SPOTS.length)
  for (const s of SPOTS) {
    assert.ok(s.name && s.category && typeof s.lat === 'number' && typeof s.lng === 'number' && s.minutes > 0)
    assert.equal(s.placeholder, true)
  }
})
test('no banned words in the backup content', () => {
  assert.doesNotMatch(JSON.stringify(BACKUP), /quiplash|jackbox/i)
})

console.log('Backup builder + validator')
for (const n of [2, 3, 6, 10, 12]) {
  test(`${n} players receive a valid three-game session`, () => {
    const players = makePlayers(n)
    const content = buildBackupContent(players, BACKUP, SPOTS)
    const result = validateContent(content, ctxFor(players))
    assert.ok(result.ok, result.error)
    assert.deepEqual(content.wit, [])
    assert.equal(realTalkSequence(content).length, REALTALK_QUESTIONS_PER_LEVEL * 3)
    assert.ok(content.fun_facts.length >= 2)
  })
}
test('players who skipped the whole quiz still get a valid game', () => {
  const players = makePlayers(3).map((p) => ({ ...p, interests: [], this_or_that: {}, voice_text: null }))
  const content = buildBackupContent(players, BACKUP, SPOTS, {})
  assert.ok(validateContent(content, ctxFor(players)).ok)
})
test('a different seed gives different prompts ("Play again")', () => {
  const players = makePlayers(4)
  const a = buildBackupContent(players, BACKUP, SPOTS, { seed: 0 })
  const b = buildBackupContent(players, BACKUP, SPOTS, { seed: 1 })
  assert.notDeepEqual(a.realtalk, b.realtalk)
})
test('validator rejects broken AI output with a clear message', () => {
  const players = makePlayers(3)
  const good = buildBackupContent(players, BACKUP, SPOTS, {})
  const ctx = ctxFor(players)
  assert.equal(validateContent('nope', ctx).ok, false)
  assert.equal(validateContent({ ...good, tierlist: { ...good.tierlist, items: ['a', 'b'] } }, ctx).ok, false)
  assert.equal(validateContent({ ...good, realtalk: { ...good.realtalk, deep: ['only one'] } }, ctx).ok, false)
  assert.equal(validateContent({ ...good, wit: undefined }, ctx).ok, true)
  assert.match(validateContent({ ...good, hangout: undefined }, ctx).error, /hangout/)
})
test('legacy Wit content is ignored and invalid spots are repaired', () => {
  const players = makePlayers(3)
  const content = buildBackupContent(players, BACKUP, SPOTS)
  const result = validateContent({ ...content, wit: [{ prompt: 'Old prompt', players: ['A', 'B'] }], hangout: { ...content.hangout, spot_id: 'unknown' } }, ctxFor(players))
  assert.ok(result.ok)
  assert.deepEqual(result.content.wit, [])
  assert.equal(result.content.hangout.spot_id, SPOTS[0].id)
})

console.log('Profile + geo')
test('interest counts, fun facts and pairs', () => {
  const players = makePlayers(6)
  assert.deepEqual(interestCounts(players)[0], { interest: 'Food', count: 6 })
  const facts = funFacts(players)
  assert.ok(facts.length >= 2 && facts.length <= 3)
  assert.ok(strongestPairs(players).length === 2)
  assert.ok(strongestPairs(players)[0].score >= strongestPairs(players)[1].score)
})
test('the AI profile has first names and no location', () => {
  const players = makePlayers(2).map((p, i) => ({ ...p, name: i ? 'Dev Patel' : 'Maya Lin' }))
  const { nameOf, aliases } = aiNames(players)
  const profile = JSON.stringify(groupProfile(players, nameOf))
  assert.ok(profile.includes('"Maya"') && !profile.includes('Lin'))
  assert.doesNotMatch(profile, /"lat"|"lng"|location/)
  assert.equal(aliases.dev, 'Dev Patel')
})
test('location: needs half the players, ranks nearest first', () => {
  const shores = { lat: 32.86, lng: -117.26 }
  assert.equal(averageLocation([shores], 3), null)
  assert.deepEqual(averageLocation([shores], 2), shores)
  const ranked = rankSpots(SPOTS, shores)
  assert.equal(ranked[0].id, 'la-jolla-shores')
  assert.equal(estimateMinutes(shores, ranked[0]) % 5, 0)
  assert.deepEqual(rankSpots(SPOTS, null).map((s) => s.minutes), SPOTS.map((s) => s.minutes).sort((a, b) => a - b))
})

console.log('Quiz variety and grounded generation')
test('all players get stable questions and six rounds exhaust each speaking pool before repeating', () => {
  const rounds = Array.from({ length: 6 }, (_, i) => quizForRound('same-room', i + 1))
  assert.deepEqual(rounds[0], quizForRound('same-room', 1))
  for (let category = 0; category < 3; category++) {
    assert.equal(new Set(rounds.map((q) => q.voice[category].id)).size, 6)
  }
  assert.equal(new Set(rounds.slice(0, 4).flatMap((q) => q.thisOrThat.map((t) => t.key))).size, 15)
  for (const round of rounds) {
    assert.equal(round.thisOrThat.length, 5)
    assert.equal(new Set(round.thisOrThat.map((t) => t.key)).size, 5)
    assert.ok(round.thisOrThat.some((t) => t.key === 'games'))
  }
  assert.equal(new Set(VOICE_QUESTIONS.map((q) => q.id)).size, VOICE_QUESTIONS.length)
})
test('legacy voice answers keep their question and passes differ from unanswered questions', () => {
  assert.equal(voiceAnswersFor({ voice_text: null }).length, 0)
  assert.equal(voiceAnswersFor({ voice_text: '' })[0].answer, '')
  const player = makePlayers(2)[1]
  const profile = groupProfile([player])
  assert.match(profile.players[0].voice_answers[0].question, /into lately/)
  assert.equal(profile.players[0].voice_answers[0].answer, player.voice_text)
  assert.equal(quizComplete({ ...player, quiz_round: 1 }, 2), false)
})
test('hypothetical voice answers reach the generator with their original question', () => {
  const player = { ...makePlayers(2)[0], voice_answers: [
    { question_id: 'free-trip', question: 'Where would you go on a free trip?', answer: 'Japan, to learn about food' },
    { question_id: 'into-lately', question: 'What are you into?', answer: '' },
  ] }
  const profile = groupProfile([player])
  assert.equal(profile.players[0].voice_answers.length, 1)
  assert.equal(profile.players[0].voice_answers[0].question_id, 'free-trip')
  assert.equal('into_lately' in profile.players[0], false)
  const prompt = userPrompt([player], SPOTS, (p) => p.name)
  assert.match(prompt, /Where would you go on a free trip/)
  assert.match(prompt, /good_for/)
  assert.match(prompt, /preferred_hangout/)
  assert.doesNotMatch(prompt, /"lat"|"lng"/)
})
test('hangout ranking counts distinct people and uses proximity to break ties', () => {
  const players = makePlayers(3).map((p, i) => ({ ...p, interests: i === 0 ? ['Food', 'Cooking', 'Anime'] : ['Tech'] }))
  const nearby = rankSpots(SPOTS, null)
  const ranked = rankHangoutSpots(players, nearby)
  const convoy = SPOTS.find((s) => s.id === 'convoy-street')
  assert.equal(matchingPlayers(players, convoy), 1)
  assert.equal(ranked[0].id, 'campus-game-lounge')
  assert.equal(matchingPlayers(players, ranked[0]), 2)
  assert.deepEqual(rankHangoutSpots(players.map((p) => ({ ...p, interests: [] })), SPOTS), SPOTS)
})
test('AI repairs replace mismatched activities and chips with the preferred recommendation', () => {
  const players = makePlayers(3)
  const ranked = rankHangoutSpots(players, SPOTS)
  const preferred = hangoutForSpot(players, ranked[0])
  const content = buildBackupContent(players, BACKUP, SPOTS, {})
  for (const spotId of ['made-up-place', SPOTS.find((s) => s.id !== preferred.spot_id).id]) {
    const checked = validateContent({ ...content, hangout: { activity: 'Cook in this cafe kitchen', spot_id: spotId, why: ['Invented trait', 'Invented price'] } }, { ...ctxFor(players), preferredHangout: preferred })
    assert.equal(checked.ok, true)
    assert.deepEqual(checked.content.hangout, preferred)
  }
  assert.deepEqual(content.hangout, preferred)
  for (const spot of SPOTS) {
    assert.ok(spot.activity.length <= 140, `${spot.id} activity is too long`)
    for (const chip of hangoutForSpot(players, spot).why) assert.ok(chip.split(/\s+/).length <= 5, chip)
  }
})
test('the validator rejects duplicate Real Talk questions and overly long tier items', () => {
  const players = makePlayers(3)
  const content = buildBackupContent(players, BACKUP, SPOTS, {})
  assert.equal(validateContent({ ...content, realtalk: { ...content.realtalk, deep: content.realtalk.light } }, ctxFor(players)).ok, false)
  assert.equal(validateContent({ ...content, tierlist: { ...content.tierlist, items: ['one two three four', ...content.tierlist.items.slice(1)] } }, ctxFor(players)).ok, false)
})

test('the host cannot start while a joined player is still taking or retrying the quiz', () => {
  const players = makePlayers(3).map((player) => ({ ...player, quiz_round: 2, voice_answers: [] }))
  assert.equal(canStartGame(players, 2), true)
  assert.equal(canStartGame([{ ...players[0], quiz_done: false }, ...players.slice(1)], 2), false)
  assert.equal(canStartGame(players, 3), false)
  assert.equal(canStartGame(players.slice(0, 1), 2), false)
})

test('missing quiz columns cannot be mistaken for a completed current quiz', () => {
  const players = makePlayers(3).map((player) => ({ ...player, quiz_round: 1, voice_answers: [] }))
  assert.equal(canStartGame(players, 1), true)
  assert.equal(canStartGame(players.map((player) => ({ ...player, quiz_round: undefined })), 1), false)
  assert.equal(canStartGame(players.map((player) => ({ ...player, voice_answers: undefined })), 1), false)
})
test('save diagnostics retain backend codes and name only the required upgrade', () => {
  const error = new GameSaveError({ code: '42703', message: 'column players.quiz_round does not exist', hint: 'Perhaps quiz_done' })
  assert.equal(error.code, '42703')
  assert.equal(error.hint, 'Perhaps quiz_done')
  assert.match(saveError(error), /20261113012216_quiz_variety.sql/)
  assert.match(saveError({ code: 'PGRST204', message: "Could not find the 'voice_answers' column of 'players' in the schema cache" }), /players.voice_answers/)
  assert.match(saveError({ code: '42703', message: 'column rooms.title does not exist' }), /20261116004911_room_community.sql/)
  assert.doesNotMatch(saveError({ code: '42501', message: 'permission denied for column voice_answers' }), /quiz migration/)
  assert.match(saveError({ code: '42501', message: 'permission denied for column voice_answers' }), /permissions/)
  assert.doesNotMatch(saveError(new Error('An unrelated column value is invalid')), /migration/)
})
test('music plays only in active games and stays silent during discussion and results', () => {
  for (const phase of ['lobby','building','common_ground','transition','realtalk','hangout']) assert.equal(gameMusicActive({ phase, phase_data: {} }), false)
  assert.equal(gameMusicActive({ phase: 'tierlist', phase_data: {} }), true)
  assert.equal(gameMusicActive({ phase: 'wit_answer', phase_data: {} }), false)
  assert.equal(gameMusicActive({ phase: 'wit_answer', phase_data: { habet: { status: 'rules' } } }), false)
  assert.equal(gameMusicActive({ phase: 'wit_answer', phase_data: { habet: { status: 'playing' } } }), true)
  assert.equal(gameMusicActive({ phase: 'wit_answer', phase_data: { habet: { status: 'playing', paused: {} } } }), false)
  for (const stage of ['reveal','guess','vote']) assert.equal(gameMusicActive({ phase: 'wit_answer', phase_data: { party: { stage } } }), false)
})

console.log('Three-game flow')
for (const n of [2, 6, 10, 12]) {
  test(`${n} players reach hangout with a turn to start Real Talk`, () => {
    const players = makePlayers(n)
    let room = makeRoom(players)
    const seen = []
    const starters = new Set()
    const snap = () => ({ room, players, onlineIds: players.map((p) => p.id), now: Date.now() })
    for (let i = 0; i < 30; i++) {
      seen.push(room.phase)
      if (room.phase === 'realtalk') (room.phase_data.firstPlayerIds ?? [room.phase_data.firstPlayerId]).forEach((id) => starters.add(id))
      const next = nextStep(snap())
      if (!next) break
      room = { ...room, ...next }
    }
    assert.equal(room.phase, 'hangout')
    assert.equal(starters.size, n)
    assert.ok(seen.includes('wit_answer'))
    assert.ok(!seen.includes('wit_vote') && !seen.includes('wit_reveal'))
    assert.equal(realTalkSequence(room.content).length, 6)
  })
}
test('sleeping phones stay in the twelve-person discussion roster', () => {
  const players = makePlayers(12)
  const room = makeRoom(players)
  const next = nextStep({ room, players, onlineIds: ['p0', 'p1'], now: 0 })
  assert.equal(next.phase_data.roster.length, 12)
})
test('old Wit phases and transitions resume into Real Talk', () => {
  const players = makePlayers(3)
  for (const phase of ['wit_answer', 'wit_vote', 'wit_reveal', 'transition']) {
    const room = { ...makeRoom(players), phase, phase_data: { next: 'wit_answer' } }
    const s = { room, players, onlineIds: players.map((p) => p.id), now: 0 }
    let next = nextStep(s)
    if (next.phase === 'transition') next = nextStep({ ...s, room: { ...room, ...next } })
    assert.equal(next.phase, 'realtalk')
    assert.equal(jumpTo(s, phase === 'transition' ? 'realtalk' : phase).phase, phase === 'wit_answer' ? 'wit_answer' : 'realtalk')
  }
})
test('skip and offline roster work for the three-game flow', () => {
  const players = makePlayers(12)
  const room = { ...makeRoom(players), phase: 'tierlist', phase_data: { roster: players.map((p) => p.id) } }
  const s = { room, players, onlineIds: [], now: 0 }
  assert.equal(skipGameStep(s).phase, 'wit_answer')
  assert.ok(skipGameStep(s).phase_data.habet || skipGameStep(s).phase_data.party)
  const talk = jumpTo(s, 'realtalk')
  assert.equal(talk.phase_data.roster.length, 12)
  assert.equal(skipGameStep({ ...s, room: { ...room, ...talk } }).phase, 'hangout')
  assert.equal(MAX_PLAYERS, 12)
})
console.log('Campus context')
test('the group introduction selects campus discovery without inventing student backgrounds', () => {
  for (const description of ['We are new students at UC San Diego', 'First-year meetup', 'We want to explore the campus', 'New to campus']) assert.equal(exploresCampus({ description }), true)
  for (const description of ['', 'Board games with classmates', 'We are not all new students', 'We are not new to campus']) assert.equal(exploresCampus({ description }), false)
})
test('campus speaking questions rotate through six rounds and preserve three voice answers', () => {
  const context = { description: 'New students exploring campus' }
  const sets = Array.from({ length: 6 }, (_, index) => quizForContext('room-1', index + 1, context))
  for (let index = 0; index < 3; index++) assert.equal(new Set(sets.map((set) => set.voice[index].id)).size, 6)
  assert.equal(sets[0].thisOrThat.length, 5)
  assert.deepEqual(quizForContext('room-1', 1, {}), quizForRound('room-1', 1))
})
const answered = (answer) => ({ voice_text: INTRODUCTION_PREFIX, voice_answers: [{ question_id: 'q', question: 'What would you try?', answer }] })
test('voice answers set discussion themes and the interests marker is not an answer', () => {
  const player = { ...makePlayers(1)[0], ...answered('I hope to learn coding and find a reading group.') }
  assert.deepEqual(answerThemes([player]), ['Books', 'Tech'])
  assert.deepEqual(voiceAnswersFor({ ...player, voice_answers: [] }), [])
  assert.equal('introduction' in groupProfile([player]).players[0], false)
  assert.equal(answerThemes([player], { description: 'A group for music' })[0], 'Music')
})
test('new-student sessions tailor every level and choose a three-step on-campus task', () => {
  const players = makePlayers(12).map((player) => ({ ...player, ...answered('I would like to find a music group') }))
  const room = { ...makeRoom(players), description: 'We are first-year students exploring campus', round: 2 }
  const tailored = contextualRoom(room, players, BACKUP, SPOTS)
  assert.equal(room.content.campus_task, undefined, 'the stored game was not mutated')
  assert.ok(SPOTS.find((spot) => spot.id === tailored.content.hangout.spot_id).on_campus)
  assert.equal(tailored.content.campus_task.steps.length, 3)
  assert.equal(tailored.content.computed.minutes_away, null)
  assert.match(tailored.content.tierlist.topic, /campus/i)
  for (const level of ['light', 'real', 'deep']) {
    assert.equal(tailored.content.realtalk[level].length, 2)
    assert.ok(tailored.content.realtalk[level].some((question) => /music/i.test(question)))
    assert.ok(tailored.content.realtalk[level].some((question) => CAMPUS_QUESTIONS[level].includes(question)))
  }
  assert.equal(validateContent(tailored.content, ctxFor(players)).ok, true)
  assert.deepEqual(contextualRoom(tailored, players, BACKUP, SPOTS).content, tailored.content)
})
test('general groups keep generated content while voice answers inform their discussion', () => {
  const players = makePlayers(3).map((player) => ({ ...player, ...answered('I am curious about photography.') }))
  const room = makeRoom(players)
  const tailored = contextualRoom(room, players, BACKUP, SPOTS)
  assert.deepEqual(tailored.content.tierlist, room.content.tierlist)
  assert.equal(tailored.content.campus_task, undefined)
  assert.match(tailored.content.realtalk.light[0], /art & design/i)
  assert.equal(validateContent(tailored.content, ctxFor(players)).ok, true)
})

test('campus tier topics rotate and manual content edits remain authoritative', () => {
  const players = makePlayers(3)
  const room = { ...makeRoom(players), description: 'New students exploring campus' }
  const topics = Array.from({ length: 6 }, (_, seed) => buildBackupContent(players, BACKUP, SPOTS, { seed, room }).tierlist.topic)
  assert.equal(new Set(topics).size, 6)
  const edited = { ...room, content_source: 'wizard' }
  assert.deepEqual(contextualRoom(edited, players, BACKUP, SPOTS), edited)
})

console.log('Habet')
test('Habet opens on the rules and only starts the clock when the host begins', () => {
  const game = startHabet(makePlayers(3), 0)
  assert.equal(game.status, 'rules')
  assert.deepEqual(Object.values(game.lives), [3, 3, 3])
  assert.equal(expireHabet(game, 999999), game)
  assert.throws(() => submitHabet(game, 'p0', 'Apple', 10), /not running/)
  const live = beginHabet(game, 50000)
  assert.equal(live.status, 'playing')
  assert.equal(Date.parse(live.deadline), 65000, 'a full game gets 15 seconds a turn')
  assert.equal(beginHabet(live, 60000), live)
})
const playing = (n) => beginHabet(startHabet(makePlayers(n), 0), 0)
test('Habet answers count at once and the next player starts straight away', () => {
  const game = playing(4)
  assert.throws(() => submitHabet(game, 'p1', 'Apple', 100), /not your turn/)
  assert.throws(() => submitHabet(game, 'p0', '123', 100), /letter/)
  const sent = submitHabet(game, 'p0', 'Éclair', 2000)
  assert.deepEqual(sent.blocked, ['E'])
  assert.equal(sent.remaining[sent.currentIndex], 'p1')
  assert.equal(Date.parse(sent.deadline), 17000)
  assert.deepEqual(sent.challenge, { answer_index: 0, votes: [] })
  assert.throws(() => submitHabet(sent, 'p1', 'Eggs', 2100), /already used/)
  assert.equal(game.answers.length, 0, 'the saved game is not mutated')
})
test('Habet: half the others saying it does not count costs a life and frees the letter', () => {
  const sent = submitHabet(playing(5), 'p0', 'Apple', 1000)
  assert.equal(habetChallengeCount(sent).needed, 2)
  assert.equal(challengeHabet(sent, 'p0'), sent, 'the answerer cannot vote')
  assert.equal(challengeHabet(sent, 'p1'), sent, 'the player answering now cannot vote')
  const one = challengeHabet(sent, 'p2')
  assert.deepEqual(one.challenge.votes, ['p2'])
  assert.deepEqual(challengeHabet(one, 'p2').challenge.votes, [], 'voting again takes it back')
  const struck = challengeHabet(one, 'p3')
  assert.equal(struck.challenge, undefined)
  assert.equal(struck.lives.p0, 2)
  assert.deepEqual(struck.blocked, [])
  assert.equal(struck.answers[0].struck, true)
  assert.equal(struck.remaining[struck.currentIndex], 'p1', 'the next turn carries on')
  assert.equal(struck.deadline, sent.deadline)
  const again = submitHabet(struck, 'p1', 'Apple', 2000)
  assert.equal(again.challenge.answer_index, 1)
  const closed = expireHabet(again, 99999)
  assert.equal(closed.challenge, undefined, 'the vote closes when the turn moves on')
})
test('Habet: using every letter clears the board, keeps lives, and play goes on', () => {
  let game = playing(3)
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')
  letters.forEach((letter, i) => {
    game = submitHabet(game, game.remaining[game.currentIndex], `${letter}thing`, i)
  })
  assert.equal(game.status, 'playing')
  assert.deepEqual(game.blocked, [])
  assert.equal(game.answers.length, 26)
  assert.deepEqual(game.lives, { p0: 3, p1: 3, p2: 3 })
  assert.equal(submitHabet(game, game.remaining[game.currentIndex], 'Apple', 30).blocked[0], 'A')
})
test('Habet times answers without paused time and hands out awards', () => {
  let game = playing(3) // turns are 15 s
  game = submitHabet(game, 'p0', 'Apple', 4000)
  assert.equal(game.answers[0].ms, 4000)
  game = pauseHabet(game, 5000) // p1 had 1 s gone
  game = pauseHabet(game, 60000)
  game = submitHabet(game, 'p1', 'Bagel', 61500)
  assert.equal(game.answers[1].ms, 2500, 'the pause does not count')
  game = submitHabet(game, 'p2', 'Churro', 70000)
  game = submitHabet(game, 'p0', 'Donut', 75000)
  const awards = habetAwards(game)
  assert.deepEqual(awards.map((a) => [a.id, a.player_id]), [['fastest', 'p1'], ['closest', 'p2'], ['most', 'p0']])
  assert.match(awards[1].detail, /Churro.*6\.5s left/)
  assert.match(awards[0].detail, /Bagel.*2\.5s/)
  const late = submitHabet(playing(2), 'p0', 'Apple', 15000 + HABET_GRACE_MS - 1)
  assert.equal(late.answers[0].left_ms, 0, 'an answer in the grace period had no time left')
  assert.deepEqual(habetAwards(playing(2)), [], 'no answers, no awards')
})
test('Habet standings list the winner, then the last one out first', () => {
  assert.deepEqual(habetStandings({ winners: ['p2'], eliminated: ['p0', 'p1'] }), ['p2', 'p1', 'p0'])
})
test('Habet: three lost lives put a player out and turns get shorter as lives run out', () => {
  let game = playing(3)
  assert.equal(expireHabet(game, 15000), game, "the turn waits out the grace period")
  game = expireHabet(game, 15000 + HABET_GRACE_MS)
  assert.equal(game.lives.p0, 2)
  assert.equal(game.remaining[game.currentIndex], 'p1')
  assert.ok(habetSeconds(game) < 15)
  const timeOut = (g) => expireHabet(g, Date.parse(g.deadline) + HABET_GRACE_MS)
  let out = playing(2)
  out = timeOut(out) // p0: 2
  out = timeOut(out) // p1: 2
  out = timeOut(out) // p0: 1
  out = timeOut(out) // p1: 1
  out = timeOut(out) // p0: out
  assert.equal(out.status, 'complete')
  assert.deepEqual(out.winners, ['p1'])
  assert.deepEqual(out.eliminated, ['p0'])
  assert.equal(expireHabet(out, 999999), out)
  assert.ok(habetSeconds(out) >= 4)
})
test('Habet: a struck answer that takes a last life keeps the turn order right', () => {
  let game = playing(4)
  game = { ...game, lives: { ...game.lives, p1: 1 }, currentIndex: 1 }
  game = submitHabet(game, 'p1', 'Bread', 0)
  assert.equal(game.remaining[game.currentIndex], 'p2')
  assert.equal(habetChallengeCount(game).needed, 1, 'p0 and p3 judge; p2 is answering')
  game = challengeHabet(game, 'p0')
  assert.deepEqual(game.remaining, ['p0', 'p2', 'p3'])
  assert.equal(game.remaining[game.currentIndex], 'p2')
  assert.deepEqual(game.eliminated, ['p1'])
  assert.equal(game.last_loss.reason, 'struck')
})
test('Habet accepts an answer sent just after the deadline, within the grace period', () => {
  const game = playing(3)
  const late = submitHabet(game, 'p0', 'Apple', 15000 + HABET_GRACE_MS - 1)
  assert.equal(late.answers.length, 1)
  assert.throws(() => submitHabet(game, 'p0', 'Apple', 15000 + HABET_GRACE_MS), /Time is up/)
  const paused = pauseHabet(game, 15000 + 100)
  assert.equal(paused.paused.turn_ms, 0, 'pausing in the grace period keeps the turn, with no time left')
})
test('Habet resumes after pause', () => {
  const game = beginHabet(startHabet(makePlayers(12), 0, { description: 'New students exploring campus' }), 0)
  assert.match(game.topic, /campus/)
  const paused = pauseHabet(game, 5000)
  assert.equal(expireHabet(paused, 999999), paused)
  const resumed = pauseHabet(paused, 20000)
  assert.equal(Date.parse(resumed.deadline), 30000)
})
test('legacy generator replies are limited to six discussion questions', () => {
  const players = makePlayers(12)
  const room = makeRoom(players)
  for (const level of ['light', 'real', 'deep']) room.content.realtalk[level].push('Extra one '+level, 'Extra two '+level)
  assert.equal(realTalkSequence(room.content).length, 6)
  const adapted = contextualRoom(room, players, BACKUP, SPOTS)
  assert.equal(realTalkSequence(adapted.content).length, 6)
})

console.log('Adaptive middle games')
test('the catalog selects Habet, Wavelength, or Imposter using actual group answers', () => {
  const group = (interests, picks) => makePlayers(6).map((player) => ({ ...player, interests, this_or_that: picks }))
  const room = { round: 1 }
  assert.deepEqual(GAME_CATALOG.map((game) => game.id), ['habet', 'wavelength', 'imposter'])
  assert.equal(selectMiddleGame(group(['Food', 'Sports', 'Outdoors'], { games: 'b' }), room).id, 'habet')
  assert.equal(selectMiddleGame(group(['Music', 'Fashion', 'Art & design'], { learning: 'a' }), room).id, 'wavelength')
  assert.equal(selectMiddleGame(group(['Gaming', 'Anime', 'Tech'], {}), room).id, 'imposter')
  assert.notEqual(selectMiddleGame(group(['Gaming', 'Anime', 'Tech'], {}).slice(0, 2), room).id, 'imposter')
  assert.equal(selectMiddleGame(group([], {}), room).id, 'wavelength')
  assert.equal(selectMiddleGame(group(['Travel', 'Books'], { learning: 'a' }), room).id, 'wavelength')
  assert.equal(selectMiddleGame(group(['Travel', 'Books'], { learning: 'a', games: 'a' }), room).id, 'imposter')
})
test('game catalog and choice are saved in existing room state and survive later profile changes', () => {
  const players = makePlayers(6)
  const room = { ...makeRoom(players), phase: 'building', phase_data: {} }
  const next = nextStep({ room, players, onlineIds: [], now: 0 })
  assert.equal(next.phase_data.game_catalog.length, 3)
  const saved = { ...room, ...next }
  assert.deepEqual(middleChoice(saved, []), next.phase_data.middle_game)
  assert.match(next.phase_data.middle_game.reason, /picked|everyday/)
})
test('Wavelength gives only the clue giver a target card, then scores a group guess', () => {
  const game = startParty({ id: 'wavelength', topic: 'Music' }, ['a', 'b', 'c'], 0)
  assert.match(privatePartyCard(game, 'a').title, /target/)
  assert.doesNotMatch(privatePartyCard(game, 'b').title, /target/)
  assert.equal(privatePartyCard(game, 'outsider'), null)
  const guessed = partyClue(game, 'A library playlist')
  assert.equal(guessed.stage, 'guess')
  assert.equal(partyGuess(guessed, game.target).score, 4)
  assert.throws(() => partyGuess(guessed, 101))
  assert.throws(() => partyClue(game, ''))
})
test('wavelength uses a different scale each round', () => {
  for (const topic of ['Music', 'Food', 'Fashion']) {
    for (const seed of [0, 7, 123456]) {
      const a = startParty({ id: 'wavelength', topic }, ['a', 'b'], seed, 0)
      const b = startParty({ id: 'wavelength', topic }, ['a', 'b'], seed, 1)
      assert.notDeepEqual([a.left, a.right], [b.left, b.right])
    }
  }
})
test('middle-game secrets vary by room and seven-player groups do not always pick the same role', () => {
  const roster = ['a','b','c','d','e','f','g']
  const choice = { id: 'imposter', topic: 'Gaming' }
  assert.notEqual(middleSeed({ id: 'room-a', round: 1 }), middleSeed({ id: 'room-b', round: 1 }))
  assert.notEqual(startParty(choice, roster, 0).imposter_id, startParty(choice, roster, 1).imposter_id)
})
test('Imposter uses a shared word, one clue per person, and a group vote', () => {
  const game = startParty({ id: 'imposter', topic: 'Gaming' }, ['a', 'b', 'c'], 0)
  assert.equal(game.imposter_id, 'b')
  assert.match(privatePartyCard(game, 'b').title, /imposter/)
  assert.ok(!privatePartyCard(game, 'b').body.includes(game.word))
  assert.ok(privatePartyCard(game, 'a').body.includes(game.word))
  assert.throws(() => partyVote(game, 'b'))
  let current = game
  for (let i = 0; i < 3; i++) current = partyNextClue(current)
  assert.equal(current.stage, 'vote')
  assert.throws(() => partyVote(current, 'outsider'))
  assert.equal(partyVote(current, 'b').stage, 'reveal')
})

console.log('Community planner')
test('chat invites accept HTTPS and reject executable URLs and embedded credentials', () => {
  assert.equal(inviteUrl(' https://example.com/invite '), 'https://example.com/invite')
  assert.equal(inviteUrl(''), '')
  for (const value of ['javascript:alert(1)', 'http://example.com', 'https://user:password@example.com']) assert.throws(() => inviteUrl(value))
})
test('calendar files preserve UTC, chosen duration and escaped text', () => {
  const plan = { activity: 'Snacks, games; together', location: 'Campus\nTable 2', starts_at: '2026-11-20T18:30:00-08:00', duration_minutes: 90 }
  const room = { id: 'room-id', title: 'Meetup' }
  const calendar = calendarForPlan(plan, room, 'https://example.com/room/TEST')
  assert.match(calendar, /DTSTART:20261121T023000Z/)
  assert.match(calendar, /DTEND:20261121T040000Z/)
  assert.ok(calendar.includes('SUMMARY:Snacks\\, games\\; together'))
  assert.ok(calendar.includes('LOCATION:Campus\\nTable 2'))
  assert.equal(calendarForPlan({ ...plan, starts_at: null }, room, ''), null)
})
const STORY = {
  title: 'Sunset walk',
  group_name: 'Lunch Crew',
  body: 'We met in the game and walked to the cliffs.',
  place: 'Torrey Pines',
  next_plan: '',
  outcome: 'first_hangout',
  photo: null,
  consent_confirmed: true,
}
test('stories need content and explicit permission before publishing', () => {
  assert.deepEqual(storyProblems(STORY), [])
  assert.ok(storyProblems({ ...STORY, consent_confirmed: false }).some((p) => /agreed/.test(p)))
  assert.ok(storyProblems({ ...STORY, title: '   ' }).some((p) => /title/.test(p)))
  assert.ok(storyProblems({ ...STORY, body: 'x'.repeat(1801) }).some((p) => /1800/.test(p)))
  assert.ok(storyProblems({ ...STORY, photo: 'data:image/png;base64,AAAA' }).length)
  assert.ok(storyProblems({ ...STORY, outcome: 'famous' }).length)
})
test('story retries recognise identical content after trimming', () => {
  assert.ok(sameContent(STORY, { ...STORY, title: ' Sunset walk  ' }))
  assert.ok(!sameContent(STORY, { ...STORY, place: 'Price Center' }))
})
test('story feed pages are keyset ordered and never duplicate', () => {
  const at = '2026-11-17T20:00:00.123456+00:00'
  const a = { id: 'aaaaaaaa-0000-4000-8000-000000000001', published_at: at }
  const b = { id: 'bbbbbbbb-0000-4000-8000-000000000001', published_at: at }
  const c = { id: 'cccccccc-0000-4000-8000-000000000001', published_at: '2026-11-17T21:00:00+00:00' }
  assert.deepEqual(mergeFeed([c, b], [b, a]).map((s) => s.id[0]), ['c', 'b', 'a'])
  assert.equal(feedCursorFilter(b), `published_at.lt."${at}",and(published_at.eq."${at}",id.lt.${b.id})`)
  assert.throws(() => feedCursorFilter({ id: 'x),or(true', published_at: at }))
})
test('story errors become author-facing messages', () => {
  assert.match(storyErrorMessage(new Error('anonymous_provider_disabled')), /not switched on/)
  assert.match(storyErrorMessage(new Error('STORY_LIMIT')), /30 stories/)
  assert.match(storyErrorMessage(new TypeError('Failed to fetch')), /connection/)
  assert.equal(storyErrorMessage(new StoryNotice('Custom.', 'CONFLICT')), 'Custom.')
})
console.log(`\n${passed} checks passed`)
