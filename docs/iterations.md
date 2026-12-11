# How the prototype changed

Have We Met? · COGS 123 Team 16 · built from the git history (45 commits, Nov 10 – Dec 10, 2026).

Quarter weeks (UCSD Fall 2026, instruction began Thu Sep 24): week 7 = Nov 9–13, week 8 = Nov 16–20,
week 9 = Nov 23–27 (Thanksgiving), week 10 = Nov 30 – Dec 4.

**How we tested:** an in-class playtest in weeks 7–8 (4 players), a prototype showing with feedback from the TA
and classmates, private playtests each of us ran between sessions, and a second in-class playtest in week 10.
After each one we compared what testers and the TA told us with what we saw ourselves, then changed the build.

---

## 1. What we brought to the first class test (weeks 7–8)

First working build, **Mon Nov 10** (Zach):

- One host screen (projector) plus phones joining with a 4-letter room code; no accounts.
- A short quiz on each phone; answers go to an AI "build-game" function that writes the session, with a
  built-in backup set of content if the AI is unavailable.
- A common-ground screen showing what the group shares, then the games, then a hangout suggestion.
- Setup wizard, phone player screens, a test script and setup guide.

## 2. Round 1 test (weeks 7–8): 4 players

**What we saw:** rooms then held at most 6 players; we didn't like the middle game; some parts of the game ran
too long.

**Nov 12 (Felix):** Improved quiz variety, the prompts the AI uses to write games, and how hangouts are matched
to the group, so sessions felt less samey.

**Nov 15 (Felix):** Rooms went up to twelve players after repeated advice that real groups are bigger; added
player introductions.

## 3. Prototype showing (TA and classmates)

**What we heard:** the game needed a reason for people to keep coming back after it ends.

**Nov 15 (Felix):** Added a community board that stays after the game ends.

**Nov 15 (Felix):** Added a campus-discovery flow for groups of new students (questions and a final task aimed at
exploring campus) and "stories" screens (a community blog) for groups that return.

**Nov 19 (Zach):** Stories can be published live, edited by their authors, and are protected by database rules.

## 4. Private playtests (each of us, between sessions)

**What we saw:** design problems we didn't like, and the single fixed middle game still didn't suit every group.

**Nov 20 (Felix):** Sessions became adaptive: the middle game (Habet, Wavelength or Imposter) is picked from
group size, shared interests and how people said they like to play; Tier List and Talk It Out stay fixed.
Unfinished quiz answers, join details and room edits are now kept on the phone, so a refresh or a locked phone
doesn't wipe them.

**Dec 1 (Felix):** Home screen cut down to three choices (Host a game, Join a game, Community stories). Added
optional game music that pauses during discussion. Clearer error messages when a phone can't save its quiz
(this traced the "Start button stays disabled" bug to missing database columns on the live server).

## 5. Round 2 test (week 10)

**What we heard:** feedback on the app itself and on how hosting it should work; parts still ran long.

**Dec 3 (Zach), hosting, quiz and lobby:**

- Simpler quiz: tap-to-talk answers, no intro text, game length always asked.
- Host lobby: removed the room-details editor; shows how many players have finished the quiz; confirms before
  making a new room code; the Start button shows the auto-start countdown.
- `/preview` became a step-through gallery of every screen (used for these screenshots).
- Game deadlines are timed by the database's clock, so phones with wrong clocks stay in sync.

**Dec 3 (Zach), games:**

- Tier List no longer jumps to the next game on its own; the group decides when it's done.
- Habet moved onto phones: three lives each, a timer per answer, the group votes on whether the last answer
  counts (the player answering can't vote), passing removed, and a results screen with a winner, awards and
  placings.
- Wavelength: the clue giver types the clue on their phone and the group drags the guess on the scale.
- Visual polish: restyled common-ground cards, animated phone badges.

**Dec 10 (Zach):** Added this portfolio page at `/portfolio`.

---

## Live check, Thu Dec 10, ~7 pm

Tested on https://have-we-met-two.vercel.app with one host tab and two phone tabs (room GLXD):

- Supabase project `fbwgxruwrhfqvsthhshn` is awake (not paused).
- The database columns that were missing on Dec 1 (`players.quiz_round`, `players.voice_answers`, `rooms.title`,
  `rooms.description`) and the community tables (`room_plans`, `room_posts`, `room_rsvps`) all exist now.
- Both phones joined, finished the quiz and saved. The host showed "Finished 2/2" and auto-started.
- The AI build-game function answered in about 4.6 s and saved AI-written content (`content_source = ai`, not the
  backup): Tier List "Late-Night College Food Options", Habet "Foods you could share", Talk It Out.
- Not checked: playing all three games through to the hangout, replay, or joining mid-game. Do these in the
  real 2–3 phone demo recording.
- Note for testing: two tabs in the same browser share one player id, so use separate phones (or a private
  window) for each player.

---

## Ready to paste into the portfolio (for Zach, `src/pages/Portfolio.tsx`)

**06 · How we iterated:** each "What we saw / heard" line above leads into the changes under it ("In round 1,
we didn't like the middle game, so we …"). Good candidates for before/after screenshots: Habet on the projector
only → Habet on phones (Dec 3), and the old Home → three-button Home (Dec 1).

**04 · Testing, "What we tested":**

- Round 1 (weeks 7–8): the Nov 10 first build, 4 players, rooms capped at 6, one fixed middle game.
- Round 2 (week 10): the adaptive three-game build (Nov 20) with 12-player rooms, the community board and
  stories, and the Dec 1 simpler Home and music.
- DCo playtests: *ask Alex for the date and format.*

**09 · Team, Felix:** Built most of the round-1 iteration: quiz variety and better AI game prompts, 12-player
rooms, introductions and the community board, the campus-discovery flow for new students, the adaptive
three-game picker and quiz-recovery fix, and the simplified Home with game music; tracked down the live-database
bug blocking quiz saves. For the final: screenshots, the demo clip, this change log, and checking the live game.
