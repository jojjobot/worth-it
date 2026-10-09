# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Repository Overview

A collection of self-contained browser games. Each game is a **single HTML file** with all CSS and JS inline — no build tools, no dependencies, no package manager.

To play any game: open the `.html` file directly in a browser.

## Conventions

- **One file per game** — HTML, CSS, and JS all inline in a single `.html` file.
- **No external libraries** — Canvas API, vanilla JS, and standard DOM only.
- **Dark background, neon color palette** — consistent visual style across games.
- **All game state lives in JS variables** — no localStorage, no backend.

## Current Games

| File | Description |
|------|-------------|
| `tictactoe.html` | 2-player Tic Tac Toe with score tracking. Dark/neon theme (`#1a1a2e` bg, `#e94560` X, `#a8dadc` O). |
| `shooter_game.html` | 2D side-scrolling Canvas shooter (800×450px). Player: cyan. 3 enemy types. Physics with gravity, 6 platforms, particle effects. Game states: start → playing → gameover. |
| `hoops/index.html` | 3D basketball quick match (Three.js, NBA-2K-style). 3v3 full court; you control one MyPlayer. Timing-based shot meter, dunking, AI teammates/opponents, 3:00 + 24s shot clock. Block-primitive models. |
| `fortnite-org-sim/` | **Exception to the single-file rule** — a React + Vite + TypeScript + Tailwind app (esports org management **DUOS** sim). Run with `START.bat` or `npm start`. See its own README.md / TUNING.md / MATCH-SIM.md. |
| `ranking-maker/` | **Exception to the single-file rule** — Vite + React + TypeScript page and a small Express engine that shells out to system ffmpeg. Makes vertical ranking-countdown MP4s (1080x1920) for YouTube Shorts — the whole ranking PASTED IN as one block of text, music bed, a SPOKEN read-out, cut stingers, per-word title colours, push-in, breaks between clips, saved looks, a per-clip patch over burned-in subtitles, taking a finished video APART into the clips it was made from, and FINDING TikToks to use (keyword search, best five). Opens on a MY VIDEOS list — every video saved on its own — with take-apart and Find TikToks as places of their own along the top. Run with `Start Ranking Maker.bat` or `npm run dev`. See its own README.md. |
| `tiktok-saver/` | **Exception to the single-file rule** — but zero dependencies: plain `node:http` serving one HTML page, shelling out to yt-dlp + ffmpeg. Paste a link, save it as MP4, MP3 or both. Run with `Start TikTok Saver.bat` or `node start.mjs`. See its own README.md. |
| `fortnite-drop-index/index.html` | Not a game — a reference page. Every named Fortnite POI from C1 S1 to C7 S4 (220 across 40 seasons), tier-ranked S–D on the loot-rarity palette. Board view (tier rows) + Dossier view (by season), filters, click-through detail drawer. Open via `Fortnite Drop Index.url`. |
| `scale-maker/` | **Exception to the single-file rule** — Vite + React + TypeScript page (5194) and an Express engine (5193), same shape as ranking-maker. Makes vertical SCALE-COMPARISON Shorts: objects side by side on one ground line at true relative size, one camera pull-back. All six planned stages built 2026-09-26 (paste box, true-scale picture, pull-back, labels, narration + music, export) and replaced by an arrive/hold/travel TOUR the same day; Remotion draws, system ffmpeg adds the sound. 2026-10-04: storm shapes, a `@zoomfrom` dive-in opening, and a Punch/Natural Style (Punch default). 2026-10-05: `ring` systems (a tilted band with a hole, optional body in the middle). Run with `Start Scale Maker.bat`. See its own README.md. |

## fortnite-org-sim (APEX ORG)

One of the two projects here with a build step (see also `ranking-maker`), because
the user asked for React + Vite + TypeScript + Tailwind explicitly. Key rule: **all balance numbers live in
`src/data/*.json`** (commented with `__`-prefixed keys) so a non-developer can
tune the game without touching code. Never hard-code balance in `src/engine/`.

- The game mode is **DUOS** (two players per team), not trios.
- Players are rated on **7 categories / 29 sub-stats** defined in
  `src/data/attributes.json`. Category scores are DISPLAY ONLY — the engine must
  always read individual sub-stats. Every player carries two full rating sets:
  `current` (shown, used by the sim) and `peak` (hidden ceiling).
- **Big Stage Nerve** applies only at LAN / Grand Finals, cannot be trained, and
  is earned per LAN appearance. It is the headline progression mechanic.
- `src/data/real_players.json` holds 32 real reference players and 16 real orgs
  fielding 16 duos. An org carries a LIST of duos (`orgs[].duos[]`, each with a
  stable `id`), because real orgs field more than one — Twisted Minds run
  boltz/Acorn and Cold/Rapid. A duo can also span two orgs (JannisZ at CGN
  Esports + Cheatiin at AIGHT): those live in top-level `crossOrgDuos`, and an
  org page finds its duos by which org each PLAYER belongs to, never by the
  duo's label. **A duo names exactly TWO players who are
  really in the file — never invent a partner to fill a seat.** A real player
  whose partner is unknown is left in NO duo (Clix, Queasy and Merstach are all
  signed to an org and unpaired), or is a free agent in none (`org: null`). An
  org fielding no duo is normal, and since an org can field more than one duo,
  a busy org is never a reason to make somebody up. A one-player duo THROWS in
  `buildRealScene`. The one legitimate generated seat-filler is a real seat
  whose player YOU signed — the org cannot have them back.
  Ratings there are ESTIMATES; ages, orgs, duos and real names are SOURCED
  (see `__SOURCES`). Real players never get an `ego`; under-18s have no real
  name. Those rules are enforced in `src/engine/realPlayers.ts`. An entry with
  `org: null` is a FREE AGENT — no buyout, no contract, in no rival duo, but
  still behind the reputation gate. **Potential is `peak_overall` and nothing
  else** — it is set off verified age on the ladder in `__POTENTIAL`, and each
  player carries a `potential_note` arguing their number. `npm run verify`
  checks all of it.
- **The real roster is read only at `createNewGame`**, so adding a player to
  `real_players.json` does NOT reach a save that already exists. `syncRealScene()`
  (game.ts, called from `loadFromLocal`) re-reads the file into an old save on
  every load — new names onto the market, new orgs get a rival duo, everyone
  else brought back in line — instead of a SAVE_VERSION bump that would throw
  the save away. It never touches a player you have signed. `npm run verify:sync`
  proves it against a faked 12-player save.
- `src/engine/` — rng (seeded mulberry32, state serialises into the save),
  players (generation, current/peak, scouting fog, progression), realPlayers
  (the real roster + rival orgs), sim (5-phase match engine), tournament
  (calendar + modelled field + named real-org standings), training,
  game (state + advanceWeek), save (localStorage + JSON export/import).
- **The match engine is sub-stat native.** sim.ts reads the 29 sub-stats
  directly; `legacyAttrs`/`legacyBridge` survive ONLY for training.json's
  program list (build step 6) and must die with it.
- **A match carries real per-player state** (step 4): hp, shield, mats, loot
  tier, height, piece advantage, in-fight, damage taken, zones survived — all
  carried phase to phase and put on the modifier context. Damage eats shield
  then HP, and a player who runs out is knocked. Healing is only paid in a zone
  with no fight in it, so a W-key duo reaches the endgame hurt (78 HP) and a
  zone duo full (94). Running short of mats in the closing circles is a ramp,
  not a cliff at zero: `npm run verify:state` measures that entering under 100
  mats means median placement 11 vs 8. Tune it all in `balance.json` →
  `simulation.health`, `loot.tiers` and `endGame.matsPressure`.
- **No phase computes an outcome inline.** Every probability, penalty and cost
  goes through `resolve(key, base, ctx)` in `src/engine/modifiers.ts`; the 23
  keys live in `src/data/modifiers.json` with a clamp shape and the build step
  that wires each one in. Badges and playstyles are ONLY ever modifiers on a
  key — never a flat stat boost. They do not stack: strongest applicable wins.
  `npm run verify:modifiers` runs 2160 matches and fails if a key claiming to
  be live is never reached. `npm run verify:sim` diffs the whole engine against
  a committed 270-session baseline — **after a DELIBERATE sim change, re-run
  `npm run snapshot:sim`** so the new baseline lands in that same commit.
- A lobby is **50 duos** (`balance.json` → simulation.lobby). Placements come
  from a tracked survivor curve, not random bands, and the scoring table in
  tournaments.json is written for 50 teams.
- Fighting is a MULTIPLIER on raw power, not an additive stat. Big Stage Nerve
  applies only at events flagged `"lan": true`. Clutch is read only in a real
  1v2. Each player is simulated separately (own mats/shield/form), so one can
  be knocked and rebooted while the other plays the 1v2.
- `src/ui/` — one file per screen. The shell is a **season calendar home page**
  plus a bottom-left **hub menu** (`Hub.tsx`) for every other screen; there is
  no tab bar. `Season.tsx` is the home page and also handles tournament entry.
  `PlayerSheet.tsx` is the click-any-player profile, opened through a
  context provider so any screen can trigger it. It is a TABBED page (design
  brief Part 7): a header that never shows peak, then eight tabs of which only
  the open one renders. Tab 1 (Attributes, with the hand-drawn SVG radar in
  `Radar.tsx`) is live; tabs 2-8 name the build step that delivers them.
  Profile colour bands and the radar scale are in `attributes.json` ->
  `displayBands` / `radar`. `OrgSheet.tsx` is the same
  pattern for ORGS — click an org mark (Scene rows, results standings, the org
  line on a player sheet) for their roster, every duo they field, and every
  lobby you have shared with them. There are no image assets, so `OrgMark`
  draws a logo from the org's brand colour and initials.
- The look is broadcast-sports: near-black ground, one electric accent, hard
  edges, wide-tracked uppercase labels, tabular numbers. All tokens live at the
  top of `src/index.css` as CSS variables — restyle there, not per component.
- `npm run calibrate` runs thousands of simulated sessions and prints balance
  stats. Run it after touching the engine or `balance.json`.
- `lobbyRating` in `tournaments.json` is on the TEAM POWER scale, not the
  individual rating scale. Team power ≈ 1.45 × player OVR − 8, so a DUO of
  50-OVR players is ~65 and a duo of real players (~90 OVR) is ~126.

## ranking-maker (Ranking Video Maker)

A local Top 5 countdown video maker for YouTube Shorts. Second project here with a
build step, because it needs a backend to drive ffmpeg. Written for a
non-technical user: one command (`npm run dev`), plain-English labels, plain-English
errors, no jargon on screen.

- `scripts/dev.mjs` is the single entry point — installs dependencies on first run,
  checks for ffmpeg (printing per-OS install instructions if missing), then starts
  the Express engine on **5190** and Vite on **5191**. Both ports are pinned so
  `Start Ranking Maker.bat` / `Ranking Maker.url` in the main folder always work.
- **Real system ffmpeg, never ffmpeg.wasm.** `server/ffmpeg.js` finds it on PATH and
  also inside the winget package folder, so a fresh `winget install Gyan.FFmpeg`
  works without restarting the shell.
- **It is a multi-project app.** Every video is ONE file under `data/projects`
  (`server/projects.js`), holding its clips, its wording AND its style — so an old
  video reopens exactly as it was left. `data/style.json` is no longer "the" look,
  only the look a BRAND NEW video starts from (the last one used). The shell has
  three places (`App.tsx` → `Where`): the **My videos** list (`Library.tsx`, the home
  screen), the open video (the seven steps), and **Take a video apart**, which is now a
  place of its own reachable with or without a video open — its clips either join the
  open video or start a new one. The page holds no video until one is picked; the
  autosave writes to the open video's own file and is FLUSHED before switching or
  closing, or the last keystrokes would go with the screen. The pre-existing single
  `data/project.json` is READ once (`bringOldProjectAcross`) and becomes the first
  video in the list — never written, never deleted, marker file stops a second import.
  Deleting a video removes only clip/music files no OTHER video uses (duplicating
  shares clip files rather than copying them). `npm run verify:projects` proves the
  lot and cleans up after itself.
- **The cold open (`style.intro`) is a segment in FRONT of the clips**, not a mode of clip
  one: the picture scrambled, the title sharp over it, the hook spoken and written up as it
  is said, then the video starts again from frame one (so the opening is seen twice). The
  mosaic is `scale=...:flags=area` DOWN then `flags=neighbor` UP - sampling both ways leaves
  detail readable - and the sum lives in `overlay.ts` (`mosaicSize`) AND `server/render.js`.
  It is built from the same two layers as everything else: one still PNG (the title) plus a
  run of PNGs for what moves (words + mark), `-framerate` before the `-i`. Its own audio is
  silence. `introSeconds()` in playback.ts sets the length from the SPOKEN hook, so the
  length is fed back from `useSpokenLines` into `buildTimeline` in ProjectContext; the hook
  then moves into the intro and clip one gets its number line back. The opening mark belongs
  to the intro whenever there is one (`markLife()`). `npm run verify:intro` for the clock and
  the subtitle timings, `verify:render` for what the picture actually comes out like.
  **WHICH moment it shows is the user's pick**: `Project.introFrom` = `{ clipId, at }`, on the
  PROJECT and keyed by clip id (a look must not carry somebody else's footage; re-ordering
  must not move the choice). `introShows` in ProjectContext resolves it once - a removed clip
  quietly means "the opening" - and the preview, the export and the picker all read that one
  answer. The page sends `from: { file, at, end }`; the engine only basenames it.
  **Or the opening gets a CLIP OF ITS OWN** - `Project.introClip`, a whole `Clip` that lives
  OUTSIDE `clips`: no number, no card, no rail row, no spoken line, and not counted towards
  MAX_CLIPS. A top five with one is five clips plus an opening, never six, and that rule is
  the whole design. It beats `introFrom` outright (`introShows.own`), its own trim IS the
  choice of moment, and it is why the engine is sent `end` - that file is in no countdown,
  so there is nothing there to look a trim up in. A `from` naming a file that has gone falls
  back to clip one rather than failing the render. The preview gives it a `<video>` of its
  own, for the same reason the export gives it its own input. `style.intro.scramble` can
  switch the mosaic OFF (footage seen only here has nothing to give away); on is the default,
  so an older page and an older save behave exactly as before. Its controls live
  on the VOICE step, with the hook they are built round; the Title step only points at them.
  `verify:render` proves it with a brightness ramp: picked 2s in reads 134 bright while the
  video's own start reads 27.
- **The words come from ONE PASTE, not a box per clip** (step 1 *Rankings*,
  `src/lib/rankparse.ts` + `RankPaste.tsx` / `RankCards.tsx`). A whole ranking is pasted in
  at once - `#5 - TITLE` with the fact on the line under it, entries split on blank lines -
  and the app makes a card per entry with an empty slot for its clip. **Entries own the
  words and the numbers; clips own the picture.** A `RankEntry` (`types.ts`) carries rank,
  `order` (where it came in the paste, so "the order I pasted them" survives inline edits),
  title, fact and `clipId | null`, and lives on the project beside the clips. Three
  functions in ProjectContext are the ONLY place the two meet: `writeWords` (entry ->
  clip's `label`/`caption`/`rank`), `inCardOrder`/`placed` (cards -> play order; `placed`
  moves only the one clip, so a deliberate `mixUpOrder` scramble survives filling in a card
  later) and `unclash` (no two clips may wear the same number - a clip whose card is
  deleted keeps its own number and waits in the "on no card" tray). Everything downstream
  reads clips exactly as before, which is why this cost the export nothing.
  Parsing is stepwise, not one regex, and a number is a header only after a hash,
  punctuation or a space - so `2026 was a bad year` stays a fact instead of becoming entry
  202. **A paste is all-or-nothing**: `parseRankings` returns problems carrying the 1-based
  LINE NUMBER and the line quoted back, and nothing is applied while one stands. Re-pasting
  keeps each clip on its NUMBER, not on its card. `npm run verify:paste`.
  `TITLE_COMFORT` (22) is the point past which the rail CUTS a name short - MEASURED off a
  rendered frame on the proven look ("ASTEROID IMPACT" whole, "A PANDEMIC WE CAN'T STOP" cut
  at 22), not guessed. It warns, on the card and on the paste; it never refuses.
- **Nothing fitted is stored: `fitStyle()` runs inside `drawOverlay`.** The title's size,
  the black band's height and the whole side list are worked out from the room left on
  screen every time the overlay is drawn, by the file that draws it - so the preview and
  the export cannot hold different numbers, and a longer title costs the user nothing.
  The title only ever SHRINKS (switching the fitting on can never make a look bigger than
  was asked for); the caption is allowed for at two lines whatever a clip says, or the
  list would shuffle between clips; room is given up in a fixed order - row spacing, then
  name size, then the numbers, and the numbers by no more than `WIDTH_GIVES`; the rank
  badge is stepped around VERTICALLY when it leaves a tall enough piece of screen and
  squeezed past on width only when it does not. `proven.ts` calls the same
  `fitTitleSize` / `fitRailIntoRoom` and switches both fittings on. `npm run verify:fit`
  bundles overlay.ts with esbuild against a stand-in canvas and proves the lot.
- **All overlay drawing lives in `src/lib/overlay.ts` and nowhere else.** The preview
  draws it to an on-screen canvas; the export draws the identical thing to an
  off-screen 1080x1920 canvas per clip and posts it as a transparent PNG, which
  ffmpeg composites with `overlay`. This is why the preview matches the export
  exactly, and why per-word highlight colours are possible at all — `drawtext`
  cannot measure text, so it cannot colour individual words.
- Render: per clip `trim` -> `scale=…:force_original_aspect_ratio=increase` -> `crop`
  -> `overlay`; audio `atrim` -> `loudnorm` -> `apad`/`atrim` to an exact length
  (so concat can never drift), with an `anullsrc` input standing in for a clip that
  has no sound. One `concat`, then H.264 High / yuv420p / 30fps / AAC 48k /
  `+faststart`. Progress comes from ffmpeg's own `-progress pipe:1`.
- The overlay has six parts, all in `overlay.ts`: the title (with `titleBox`, a solid
  block drawn behind it, and **a colour per WORD** via `titleColors` — the old single
  `highlightedWords` list is migrated on load), the **subtitle** (the curiosity teaser),
  the **strap line** along the bottom, the rank badge, the caption, and **the side rail** — the
  1-2-3-4-5 list down the edge. The rail gets every entry for the whole video and the
  rank playing right now, so a name reveals beside its number as its clip starts; it
  measures ALL names up front so the strip never changes width mid-video. Per-clip rail
  names are `Clip.label`, seeded from the caption and only then the file name.
  **The rail reveals by PLAY ORDER, never by rank** (`RailEntry.order` vs the playing
  index) — that is what lets `mixUpOrder()` scramble the countdown (4, 2, 5, 3, 1) for
  suspense while still lighting the right row. That action pins each number to its clip
  (`rankMode: 'clip'`) first, or scrambling would only renumber the clips.
- **The opening mark** (`style.opener`) is a hand-drawn ring or a tapered arrow over the
  first second, to stop the scroll. It is the ONLY overlay part that is not on screen for a
  whole clip, so it is NOT in the clip's overlay PNG: the page draws it alone and
  `render.js` lays it over clip 0 with `overlay=...:enable='lt(t,SECONDS)'`, under the
  writing. It **SPRINGS in** (`opener.pop`, on by default) — blob, overshoot, breath, duck
  out — all of it worked out by `openerBeat()` in overlay.ts and nowhere else. A moving mark
  cannot be one still, so the page sends a RUN of pictures (one per frame) and the engine
  takes them as an image sequence: **`-framerate 30` must come BEFORE the `-i`** or ffmpeg
  reads them at 25, and the overlay needs **`eof_action=pass`** (a still wants `repeat`; a
  sequence told to repeat would stick its last frame for the rest of the clip). Spring off
  still sends one still. In the preview the mark has **its own canvas** under the writing,
  for the same reason the export gives it its own input — otherwise every word of the title
  would be redrawn 30x a second; paused, it is drawn SETTLED or you could not place it. It
  also lands on a sound (`opener.sound`), generated like the cut stingers, and **each sound's
  file is named after a hash of its recipe** so changing a recipe cannot leave a stale wav
  cached. `openerSeconds()` in playback.ts clamps it to the first clip's length and
  render.js mirrors that. Drawn by hand on purpose (the ring overshoots and wobbles, the
  arrow tapers into a proportional head) - a stamped circle reads as a watermark. Positioned
  by TAPPING a little 9:16 pad in the Title step, not by two sliders, and every change jumps
  the preview back to the opening so you see what you are setting.
- The caption and the badge each have their own `show` switch, because the rail can
  already be saying the same thing twice. The caption is the **per-clip "what is happening
  here"** line (step 4, labelled *Describe*): optional per clip, up to 200 characters, and it
  wraps by itself. Because `provenLook` used to switch it off unconditionally, a user could
  write descriptions that silently never appeared - so **proven now KEEPS the caption
  whenever any clip has one written**, fits it to the longest one (`fitCaption`, 54-34 on two
  lines) along the bottom safe area, and fits the rail into the room ABOVE it; the Describe
  step also warns, with a one-click fix, if writing exists while the switch is off.
- Style settings live in `data/style.json` and the working video in
  `data/project.json`, both written atomically. `loadStyle` merges section by section, so
  a style file saved before a new option existed still comes back with that option's
  default rather than `undefined`. `media/`, `data/` and `output/` are
  git-ignored — a user's clips must never reach the public repo.
- **All timing lives in `src/lib/playback.ts`** — clip lengths, the break after each clip,
  and the ending. The preview and `server/render.js` both read it, so a break can never
  land in one place on screen and somewhere else in the MP4.
- The **push into a clip** is `zoompan` on the base picture only (after a 1.5× prescale, or
  it judders), so the overlay stays ONE still PNG per clip. Amount 0 skips the filter.
- **Breaks between clips are `tpad`**, not `xfade` — `stop_mode=clone` holds the frame,
  `stop_mode=add:color=black` goes black — which keeps the single `concat` intact. The
  overlay is composited AFTER the pad, so the title and rail stay solid while only the
  picture sinks. The preview reproduces that by drawing its black UNDERNEATH the overlay
  (`OverlayInput.dim`); the export must never pass `dim` or the writing would darken twice.
- The two **zoom breaks** (`zoomin` / `zoomout`) are a second `zoompan` laid over the padded
  tail, so they stack with the clip's own push. `zoompan` cannot zoom below 1, so zooming OUT
  first pads the picture onto a black canvas big enough for the travel and eases back from
  that canvas' own zoom. `zoomin` is a slow creep; **`zoomout` is a CapCut-style whip and is
  three things at once** - a SQUARED magnification of the held frame (so it opens on the frame
  it cut from and is fastest at the join), a SETTLE on the next clip (it opens `from` wider and
  swooshes back out, which is the half people actually watch), and a `gblur` SMEAR stepped by
  `sendcmd` (gblur takes no expression), which is why the sendcmd/gblur pair must sit at the END
  of a clip's chain where the break's frames carry the clock. **Neither zoom ever goes below 1
  - a zoom-out that SHRINKS the picture and leaves black down the sides was tried and rejected**
  (the user wants the CapCut move: full-frame, rushing outward, going soft). Zoom out is also
  deliberately NOT prescaled - magnifying the frame itself is what makes it go soft. The numbers
  are `GAP_ZOOM` / `ZOOM_OUT` in `playback.ts` AND copied into `render.js` - change both.
- **The app does NOT speak; every line is BROUGHT IN** (step 6, *Voice*). Two ways of making
  it speak were built and then deleted on 2026-09-20 at the user's request: five presets
  recreated from Windows' own voices (`voice.ps1`, the 12 kHz band + compression trick) and
  ElevenLabs Snap via the user's key (`eleven.js`, the key store, the recipe-hash cache).
  The Windows ones still sounded like Windows; the online one meant a key, an account and a
  bill for what the user can download themselves in better quality. **Do not rebuild
  either.** The step is now three parts: WRITE the lines (hook, outro, and the countdown
  lines generated from the pasted list), COPY the script out to elevenlabs.io, BRING the
  files back. `bringInOwnLine` re-makes each import at the app's own `loudnorm` into
  `data/voice/own-<uuid>.wav`, so the render sees one kind of line, not two, and a file's
  length is known as it lands - every timing exact with nothing spoken and no network.
  `npm run verify:voice` measures the levelling and the ducking in dB.
- **`src/lib/voice.ts` decides every line and every timing; the engine only renders them** —
  the same discipline as `playback.ts`, so a line cannot land in one place in the preview and
  somewhere else in the MP4. A written hook OWNS the first clip (no competing "number five"),
  digits are spelled out (`numberWord`), lines never overlap (`BREATH`), and the outro is
  aimed to finish on the last frame (`OUTRO_ROOM`). The ducking numbers live in
  `src/lib/voice.ts` AND `server/render.js` — change both. `npm run verify:voice` brings a
  real file in, measures in dB that it is levelled on the way in and that its length is
  known with nothing spoken, then that the line reaches the mix, that the music ducks for it
  and comes back up, and that a line whose FILE HAS GONE still yields a full-length video.
- **The meme stingers are one of TWO things that come off the internet** (Find TikToks is the other) (`server/memes.js`,
  step 8 *Memes*, `MemePanel.tsx`): **60 sounds** (40 on 2026-09-22, 20 more on 2026-09-25) from myinstants.com - vine boom, dun dun
  dunnnn, metal pipe, emotional damage, sheeesh, wrong buzzer, to be continued... - fetched
  ONCE on a press (five at a time: 40 one after another is most of a minute, five at a time
  is ~3s, and forty at once is how a site decides it is being scraped), checked with ffprobe
  before being kept, and cached in `data/memes` (git-ignored, because somebody else's audio
  must never reach the public repo). **Every entry was fetched, measured and its source page
  checked before it was written down** - a `from` page that does not itself play that `url`
  is a wrong entry, and `scripts/` has no net access so that check is a manual one.
  Each carries a `use` naming one of the six `MEME_GROUPS` (build / hit / react / bad / good
  / end) and the group's LABEL travels with the sound out of `listMemes`, so the page joins
  nothing up; `groupMemeSounds` in `src/lib/memes.ts` gathers them in the engine's order, not
  the alphabet. Forty buttons in one grid is a wall - hence the headings and the search box,
  which reads `what` as well as `label` so "wrong" finds the buzzer AND the clang. Lengths
  are measured once and remembered against size+mtime (forty ffprobes per page load
  otherwise), and are SHOWN, because a stinger is never trimmed: the 10s riser on a 4s clip
  plays over the next one. **It has to be curl**: Cloudflare fingerprints the TLS
  handshake, so node's `fetch` and ffmpeg's http reader both get 403 with byte-identical
  browser headers. Nothing is fetched on page load and a render never waits on the network
  (`readyMemes` drops a hit whose file is missing). WHERE each one lands is `placeMemes()`
  in `src/lib/memes.ts`, read by the preview AND handed to the export - the `voice.ts`
  discipline. A hit is kept by CLIP ID, so re-ordering carries it along, and one whose clip
  has gone is dropped rather than slid onto its neighbour. They are mixed with `adelay` +
  `volume` and neither duck nor are ducked: a stinger lands ON TOP, which is what makes it
  read as an edit. `npm run verify:memes`, plus a `verify:render` check that a boom put
  2.5s in measures -91 dB before it and -7.8 dB on it. The step sits after *Sound* and
  BEFORE *Save video* (which is now 9) - a step past the save button is one nobody reaches.
- **Find TikToks** (`server/tiktok.js`, `FindTikToks.tsx`, a top-level place like take-apart)
  type what you want, get the five best TikToks. **It is the only thing here that can cost
  money**: TikTok has no search a program may use and every FREE route was tried on
  2026-09-25 and is shut (tiktok.com 403s all but its own signed web app; yt-dlp has no
  TikTok search and `tiktok:tag` is marked broken; tikwm is behind a Cloudflare challenge;
  DuckDuckGo "anomaly", Bing one result) - **do not reverse-engineer TikTok's signing**. So it
  is ScrapeCreators `GET /v1/tiktok/search/keyword` (`x-api-key`, one credit a call, 100 free,
  no card), via plain Node `fetch`. Key = env `SCRAPECREATORS_API_KEY`, else
  `data/scrapecreators.json` pasted in from the page; only `last4` ever reaches the page.
  Searches happen on a PRESS only; answers are kept 6h under their own words (not longer -
  thumbnails are signed links that expire). The engine CHOOSES, the page only shows:
  `rankVideos()` mixes relevance 0.55 / log-views 0.30 / recency 0.10 / likes-per-view 0.05,
  gates out videos whose caption is about something else (a 90M cat video never shows for
  "funny football"), caps two per creator, and returns FEWER than five rather than padding.
  `video.duration` arrives in MILLISECONDS; `origin_cover` is often HEIC. The docs' example is
  the flat "trim" shape while items are really `{ aweme_info }` - `normalise()` reads both.
  `npm run verify:tiktok` runs against a stand-in server (no credit spent); the page can be
  pointed at one too with `SCRAPECREATORS_URL`. **Never tested against the live API** - there
  was no key on 2026-09-25.
- **The cut sounds are generated by ffmpeg, not shipped** (`server/sfx.js`, cached in
  `data/sfx`), and `/api/sfx/<name>.wav` serves that same file to the page — so what you
  hear when choosing is what lands in the video. Music is a `-stream_loop -1` input; it and
  the stingers meet the clip audio at one `amix` with **`normalize=0`**, without which a
  quiet stinger would duck the whole video.
- **One press puts every setting onto the proven format** (`src/lib/proven.ts`, shown by
  `ProvenLook.tsx` at the top of the Title step). The format itself is fixed - black band,
  block capitals, the side rail, caption and badge OFF so nothing is said twice, freeze +
  whoosh on each cut, loop ending - but every SIZE and POSITION is measured, not guessed:
  `measureTextLines` / `measureRail` are exported from `overlay.ts` (the drawing file) so a
  fit and the drawing can never disagree. The title is the biggest size that stays on two
  lines, the title box is fitted to it, and the rail is fitted into the room left between
  the box and the bottom safe area. It returns `changed` and `notes` (the wording, the
  music, the length - what it cannot do for the user) and the panel keeps the previous
  style for a one-click undo.
- **Saved looks** (`data/templates.json`) hold every setting plus the wording, never the
  clips. `loadTemplates` runs each through `withDefaults`, so an old look does not blank
  out settings added since.
- **Writing burned into somebody else's clip** is hidden per clip (`Clip.subs`): **`clean`
  (the default) TAKES THE LETTERS OUT** rather than smearing the strip — a top-hat/bottom-hat
  letter mask (erosion/dilation opening and closing, `lighten`, threshold, grow, feather),
  then `boxblur` → `alphamerge` → `overlay` five times over, so the picture creeps into the
  letters and everything between them is left untouched. Measured against a known-clean
  original: blur 20 dB, this 26 dB, and 50+ dB everywhere outside the band (`verify:clean`).
  **Every picture branch is pinned `format=yuv420p`** — a `split` gives all its outputs one
  format and the mask asks for `gray`, so without the pins the whole clip comes out black and
  white. Normalised filling (divide by the blurred mask) is sharper but blows the band out to
  white where letters cover most of it — tried and rejected. A browser can run none of this,
  so `coverPreview()` renders a real before/after still and `measureCover()` says what share
  of the band is being painted over. Also `blur`
  (split → crop → boxblur power 2 → overlay back), `cut` (crop that end off, then re-fill
  the frame) or `block` (`drawbox=t=fill`). The band is in shares of the FINISHED
  1080x1920 frame, so the patch goes on AFTER framing and BEFORE the push — that is what
  makes it travel with the writing instead of sliding off it, and what lets the preview
  match by putting the picture and the patch in one moving `.stage`. The sums live in
  `server/subtitles.js` AND `src/lib/subtitles.ts` — change both. A loop-back ending
  re-renders clip 0, so it must get the same patch. `findBand()` (the "Find the writing for
  me" button, `POST /api/clips/:id/subtitles`) scores rows by THIN STROKE — pixels
  brighter, or darker, than what is on BOTH sides of them — which catches unoutlined text
  and ignores the edge of a tree; a row must also leave both side margins alone; the bar is
  set from the clip's own busyness; and it returns null rather than guessing.
- **Taking a finished video APART** (`server/takeapart.js` + `src/lib/takeapart.ts`,
  `TakeApart.tsx`, its own top-level place) gives back the clips a downloaded ranking Short
  was made from. Two answers: WHICH PART OF THE SCREEN IS PICTURE — overlays do not move, so
  each cell of a 27x48 grid is scored for change across 48 sampled frames plus letter-stroke
  density, both relative to that video, and the biggest all-clean rectangle is the crop (a
  full-width alternative is offered too) — and WHERE THE CUTS ARE. **The ffmpeg measurements
  must run in SEPARATE `split` BRANCHES**: with blackdetect/freezedetect in the same chain, a
  cut scoring 0.29 comes out at 0.02 and vanishes.
- **Cuts are scored TWICE, and the screen map decides both**, so `lookThrough` maps the
  screen BEFORE it scans. The PICTURE is scored inside the crop — scoring the whole screen
  lets the never-changing overlay damp every real cut (0.23-0.32 whole-screen vs 0.33-0.42
  inside, against a 0.25 bar: three real cuts missed). The WRITING is scored through a 27x48
  PGM mask of the painted-on cells, because a rank badge/side list changes ONLY at a clip
  boundary — the one signal that separates a ranking video's own cuts from cuts already
  inside somebody's stock footage. Weighted x3 (`WRITING_COUNTS`); evidence, not proof.
  ffmpeg runs with the scan folder as its **cwd** so `metadata=print:file=` takes a bare name
  (a path in a filter graph must escape `:` `\` `,` — and this repo's folder is
  `claude code !!!!!!!!!!!!!!!!!!` on `C:`).
- **No detector can be right here** — a stock clip contains its own cuts, which look exactly
  like clip boundaries. So the page offers three ways: SAY HOW MANY CLIPS (a top 5 is five —
  takes the strongest, best-spread joins), the bar, and BY HAND (join/split, which wins).
  Candidates are taken STRONGEST-FIRST, not in time order (the first of a swoosh/flash/join
  burst is usually the swoosh), and with a count given the picking relaxes one rung at a
  time: confident+spread, confident anywhere, anything.
  Black/frozen break frames are trimmed off a piece ONLY when it begins or ends inside one
  (slow footage holds still all the time). **Scene detection is about movement, not colour**
  — two flat colours cut together score zero, which is why `verify:takeapart` uses a panning
  test pattern. `npm run verify:takeapart` builds a finished video of known clips and takes
  it apart again, checking the count, the joins and both measurements.
- Every failure is mapped to a sentence in `server/errors.js`. A raw ffmpeg/ffprobe
  error must never reach the screen.
- `npm run verify:render` renders every combination the page can ask for against throwaway
  clips and checks the length, that a black break IS black, that a push really zooms, and
  that music and stingers reach the mix. Run it after touching `server/render.js`.
- `npm run verify:clean` burns subtitles into a clip it kept a clean copy of, then measures
  in dB how close each way of hiding them gets back to that copy — so "better" is a number,
  not an opinion. Run it after touching `server/subtitles.js`. **Build the fixture over
  MOVING, DETAILED picture**: over a flat or out-of-focus band a blur costs nothing and the
  test agrees with anything.

## scale-maker (Scale Maker)

Scale-comparison Shorts for the same non-technical user as ranking-maker. The brief says
**ONE visual metaphor only** (side by side on a ground line + a camera pull-back) - no
layout library, no plugin system, until this one is proven. Built in six stages the user
tests one by one: parsing, still picture, pull-back, labels, audio, export.

- **`src/lib/parse.ts` is the ONLY place pasted text is read.** Pipe, comma or tab;
  commas are tried left to right so a name OR a size may hold one ("Washington, D.C.
  Monument, 169", "8,849"); a lone comma not followed by exactly three digits is a
  DECIMAL comma (German user: "1,8") and a note says so. Units are CONVERTED (km, cm, ft,
  mi), never stripped - "8.8 km" as 8.8 m would be wrong a thousandfold - and an unknown
  unit is a problem. Every bad line comes back with its 1-based line number and is never
  skipped quietly. The 2-12 limit counts broken lines too, so fixing one cannot tip the
  list over. Plain TS with no enums so node runs it directly: `npm run verify:parse`.
- The number is the object's BIGGEST dimension (a whale's length), agreed with the user.
- **A line can end in a shape and a colour**: `Name | size | shape | colour` (either order,
  both optional; shape rect/circle/image, colour hex or any CSS colour name). They are peeled
  off the RIGHT before the old name/size reading runs, so every older rule still holds; with
  commas a trailing field only counts if it IS a shape or colour, and a bare 6-hex needs a
  letter or `123456` would be a colour. Labels say km from 10 km up.
- **Three ways to draw** (`Draw` in layout.ts): `circle` = a SPHERE (CSS gradients in
  `src/lib/sphere.ts`, shared by the scene and the list's icon; lit upper-left, dark rim
  lower-right only, no outline), diameter = the size. `image` = a picture from
  `assets/objects` drawn in its OWN colours with Remotion `<Img>` (which the export waits
  for), PNG tried before SVG, sized by its LONGEST side like everything else (user agreed;
  their brief said height). A missing picture falls back to what `rect` does and the list
  names the files it looked for. `rect` is unchanged - including the automatic silhouette
  from `assets/silhouettes`, which is a one-colour MASK, a different thing from `image`.
  "Load planets example" fills in the eight planets in km.
- **`sphere3d` = a real textured 3D planet** (`src/video/Planets3D.tsx`, three.js via
  `@remotion/three` 4.0.529 + **`@react-three/fiber` pinned to 8.18 - v9 needs React 19**).
  ONE WebGL canvas over the whole frame with an ORTHOGRAPHIC camera in screen pixels, so a
  globe sits exactly where layout.ts put the flat circle. Textures live in
  `assets/textures` (git-ignored: CC BY, Solar System Scope's 2K set, named `2k_jupiter.jpg`,
  `2k_earth_daymap.jpg`, `2k_venus_atmosphere.jpg`...); a line may name the file, else
  `2k_<name>.jpg` then `<name>.jpg` is tried. Missing -> flat circle + a note naming the
  files. Lit from the upper left (terminator lower right), ambient 0.1, one turn per 30 s
  from the FRAME number. The draw worker asks for `gl: 'angle'` ONLY when a sphere3d is in
  the video, so flat videos render exactly as before.
  **Two traps that cost the export its opening frames**: the texture hold must be taken
  while the component is MADE (an effect runs after the first frame is captured), and while
  exporting ThreeCanvas redraws ONLY on a frame change - textures that arrive mid-frame never
  reach the picture, so `<DrawNow>` calls R3F's `advance()` and only then releases the hold.
  A full-frame brightness scan (750 frames, no jumps) is how that was proved.
- **Saturn's rings** (`saturn-ring.png` or `2k_saturn_ring_alpha.png`): a RingGeometry whose
  UVs are REMAPPED by radius (the picture is a strip inner->outer; the default mapping lays
  it across the disc), 1.24-2.27 x the radius, tipped 27 degrees towards the viewer, a
  little emissive or the grazing light leaves them grey. layout.ts keeps `pad` room each
  side so they never cut into a neighbour; the label still says the planet's size.
- **The preview is FLAT by default** (the texture's average colour, from ffmpeg scaled to
  1x1 in `server/textures.js`) and 3D only with the "3D preview" tick - the one deliberate
  place where preview != export, because the user asked for fast scrubbing. The export
  always forces `threeD: true`.
- **The render-time estimate** (`server/timings.js` -> `data/timings.json`): prep seconds +
  seconds per frame, flat and 3D kept apart, blended half-and-half with each real render.
  Measured 2026-09-26: 3D ~10 s prep + ~0.09 s/frame (a 25 s planets video ~55 s all told);
  the FIRST 3D render after an install spent ~57 s packaging (cold cache).
- **Glow** (`settings.glow`, 0-100, 0 = off and the default; Look step slider): halo round
  every object and a text-shadow on labels and caption, drawn in ScaleScene.tsx so preview ==
  export. Object glow is a `drop-shadow` filter on a WRAPPER div (on the object itself a
  silhouette's mask would cut it away); a 3D planet gets a `box-shadow` disc UNDER the
  transparent WebGL canvas. Colour = the object's own (a texture's average) mixed 35% towards
  white, or Earth's navy barely glows. Radius 6-80 px scaled by size, skipped on objects over
  3 screens tall (off screen anyway, and a filter that size is slow).
- **`npm run fetch-textures`** (`scripts/fetch-textures.mjs`, zero deps) pulls the Solar System
  Scope set from Wikimedia Commons via the API (category listing + one imageinfo call), saves
  SHORT names (`venus.jpg` = the ATMOSPHERE one, `venus-surface.jpg`, `saturn-ring.png`,
  `milkyway.jpg` = the 8K one, 1.9 MB), skips what is there unless `--force`, and writes
  `ATTRIBUTION.txt`. Commons' file server **429s after ~12 quick downloads**, hence a gap
  between files and a Retry-After wait. `--into <dir>` and `WIKIMEDIA_API` are for testing.
  Lookup (`textureCandidates` in layout.ts) finds a picture under EITHER naming - short or the
  set's own `2k_...` - via `SAME_PICTURE`, so hand-downloaded folders keep working.
  `npm run verify:textures`.
- **Moon textures are MADE, not just downloaded** (`scripts/moon-textures.mjs`, run by
  `npm run fetch-textures`, needs ffmpeg; 2026-09-30): pluto, triton, europa, io, callisto,
  ganymede, titan .jpg (2048x1024) from real NASA/USGS/LPI maps on Commons (Ganymede = Björn
  Jónsson, needs credit). Never-photographed black (Pluto 31% south, Triton 39% north) = black
  joined to the map edge, filled by a push-pull pyramid + surface borrowed from the mirrored
  latitude turned half a globe round (a 6 px grain was a visible smear; 24 px carries real
  features). Triton: legend cropped by "mostly not white" rows/cols, printed grid removed by a
  median before scaling, Voyager's greenish filters recoloured pinkish-grey. Europa/Callisto are
  black-and-white maps coloured on a 3-colour ramp; Titan's infrared SURFACE map is kept faint
  (contrast 0.3) under orange haze - the Titan people know. Pixel work is plain JS on raw RGB.
  2026-10-02: + rhea (Cassini's ENHANCED colour map put through a grey ramp), oberon, titania
  (Voyager 2 saw only their south: ~63% filled). Past half missing, the mirrored latitude is
  missing too, so `search` SUMS every photographed candidate (uneven turns per row, / sqrt n) -
  taking the first found copied one crater in a lattice. The grain's blur now runs over the
  FILLED picture (blurring the black in gave a bright halo), `grow` eats the ragged terminator,
  `cropRight` drops the USGS maps' dark last column (a seam where the globe wraps).
  2026-10-03: + ASTEROIDS vesta, ceres, phobos, eros, bennu, ryugu (same MOONS list; ramps
  centred on the user's own colours). Their maps are lit photo mosaics darker at the poles, so
  `darkRows` treats edge rows under a share of the middle brightness as unseen and `flatten`
  evens every row's brightness (the app lights the globe; a lit map is lit twice). Ceres' map
  is colourised with false green/yellow where Dawn had no colour: `colourful` masks it, whole
  rows too (grey islands inside left streaks). `inward` borrows cap grain from nearer the
  equator when BOTH poles are missing. apophis.jpg + chicxulub.jpg were never photographed:
  `borrow` = Eros' / Bennu's surface flipped and turned. Eros and Ryugu maps are Askaniy's,
  CC BY-SA 3.0 (credit). Known flaw: a faint starburst at Vesta's filled north pole.
- **`settings.backdrop`** = `plain` | `stars` | `milkyway` (`BACKDROP_FILES`) replaced the old
  `stars` tick (an old save is migrated in `loadSettings`, a ticked one at 100%). One still
  `<Img>` covering the frame - it does NOT move with the camera (stars would not).
  `backdropBrightness` (0-100, new default 35) is a black layer OVER the sky and its streak,
  UNDER the objects. **The pictures are dark already**: measured mean luma (of 255) Milky Way
  1.5 at 100%, 0.29 at 35%; the starfield at 35% only 0.09 - at 35% it barely shows.
- **Plain `circle` surface** (2026-10-07, `src/lib/mottle.ts`, `SphereSurface` in ScaleScene.tsx): fBm
  value-noise mottling seeded by the NAME, normalised by its own spread (raw fBm's contrast varied 2x
  between names), as a 384 px CANVAS (7 octaves) stretched over the disc with soft-light at 0.45 - a bitmap, so it
  costs the same at any size (an SVG feTurbulence is worked out at the drawn size, and a circle passing
  the camera can be a million px). Painted in the ref callback (commit phase), not an effect, not a
  CSS background picture (Remotion does not wait for those to decode). Rim light = ONE radial gradient
  centred at 70%/72% so only the upper-left edge is far enough out to brighten - a `mask-image`
  crescent did NOT apply in the export browser (a ring all round). `npm run verify:mottle`.
  Octaves keep 0.68 of the one before (`MOTTLE.keep`; 0.5 read as fog).
- **Everyday-ball textures are MADE** (`scripts/ball-textures.mjs`, run by `npm run fetch-textures`,
  2026-10-07): `basketball.jpg` (pebbled orange via Worley bumps, seams x=0, y=0 and two bent curves
  round the left/right axis - they cross the horizontal seam, never the vertical) and `fast-dish.jpg`
  (FAST is a spherical surface of ~4,450 panels: spherical Voronoi on 1,800 Fibonacci points, thin
  dark gaps). Equirectangular 2048x1024, fixed seeds, ~1 s each, no credit needed. Used with
  `Basketball | 24 cm | sphere3d` (found by name) / `... | sphere3d | fast-dish.jpg`.
- **Micro glow is capped at 60 screen px** (2026-10-07): it faded over a share of the body, so in the
  slide a virus parked off the left edge at 235,000 px laid a pink wash over the atom's hold.
- **`star3d` = a self-lit star** (`Name | size | star3d | 3500K`; `star` also works; no
  temperature = the Sun's 5778K plus a note; a colour or texture on a star3d is a problem).
  **Every star wears sun.jpg, RECOLOURED by temperature** (`src/lib/stars.ts` + the shader in
  `src/video/starShader.ts`): each texel's brightness (sun.jpg's own luma, measured lo 78 /
  mid 149 / hi 244) picks a colour on a three-colour ramp (`STAR_PALETTE`, dark/mid/light rows
  blended on log T). The 5778K row IS the texture's own darkest/middle/lightest colour, so the
  Sun looks exactly like its texture. Cool rows are deep crimson and fully mottled; hot rows
  bright white-blue with `contrast` 0.45 (the full texture on a grey-blue ramp read as icy
  moons). `starVariety(seed)`: its own longitude, flips, 40-80 s a turn - no two show the same
  face. A faint 4D-noise wobble of the UVs makes it seethe. **This replaced (the user's call,
  2026-09-29: "super unnatural", "all the same", "make it look like we found actual textures")**
  a Voronoi granulation and the TRUE blackbody colours (pale - 3500K is light orange); those are
  gone apart from `kelvinToLinear`, kept for reference. `verify:stars` checks the ramp stays in
  order - it caught a 4800K row yellower than the Sun. No sun.jpg = plain discs + a note
  (`starsWithoutSurface`). Limb darkening `1 - 0.6(1 - mu)` in linear light; the ShaderMaterial
  writes sRGB itself (the canvas is `flat`; three decodes the sRGB texture to linear, so the
  shader re-encodes before measuring luma). Measured: exports draw on the RX 7600 via
  ANGLE/D3D11; the 10-star render ~51 s, same as any 3D video.
  **Glow (step 3)**: `GLOW` / `haloShape` / `glowAt` in stars.ts - a corona (4% of the radius)
  plus a halo whose reach (50% at 3000K -> 30% at 25000K) and falloff (exponential ->
  Gaussian) follow the temperature on a log scale. In 3D it is a camera-facing square through
  the star's centre (`makeGlowMaterial`, premultiplied, the star's front half hides the
  middle); flat, a CSS gradient sampled from the same `glowAt`. **Capped on screen**
  (`maxPx`: 240 halo, 24 corona) - uncapped, Rigel (79x the Sun) just off the edge washed its
  glow over the Sun's whole shot. Culling in ballsAt / the flat loop allows for the glow's
  reach so it does not pop in. Measured at ~436 px radius, glow down to 5%: Rigel 30%,
  Betelgeuse 35%, Sun 36% of the radius; the 10-star render 49.3 s - no measurable cost.
  **Starspots (step 4)**: `settings.starspots` (Look step tick, OFF by default) -> `look` ->
  Planets3D -> `hasSpots(kelvin, on)`: only under `SPOTS.maxKelvin` (4500K). One low-frequency
  4D noise, 25% darker on screen, soft-edged; first try (size 1.6) gave cell-sized dirt, so
  0.9 - a few big patches. 3D only: the flat preview shows no spots (nor the texture).
- **Rings on any sphere3d (step 5)**: `rings:<file.png> [inner-outer] [tilt deg]` on the line
  (`readRings` in parse.ts; a pipe line may now have 5 fields). Refused on star3d ("stars do
  not get rings") and on circle/rect (a ring must pass BEHIND the planet; a flat CSS shape
  cannot). `ringOf()` in layout.ts -> `RingDraw {url, inner, outer, tilt}`: a named ring
  takes `RING_DEFAULTS` (1.2-2.3, 27deg) for what it leaves out; Saturn with NO rings: field
  still finds saturn-ring.png itself with its measured `RING` (1.24-2.27) - old lists unchanged.
  Layout room (`pad`) and camera depth use each planet's own `outer`. `missingRings` names the
  file wanted in the list. **Shadow band = worked out in the shaders, not a shadow map**
  (onBeforeCompile on three's own MeshStandardMaterial, `Globe` in Planets3D.tsx): planet
  point -> ray to the sun -> ring plane -> the ring picture's alpha at that radius; ring point ->
  does the sun-ray pass through the planet. A shadow map would let big planets shade their
  NEIGHBOURS. Measured with a shadows-off render: the planet's shadow on the back of the rings
  shows (up to 31 levels darker); the rings' shadow on the planet mostly falls BEHIND the front
  of the rings with this light (upper left, in front) - geometry, not a bug. No measurable cost.
- **`generic-ring.png` (step 6)** is MADE by `npm run fetch-textures` (`scripts/generic-ring.mjs`,
  PNG written by hand with node's zlib, fixed seed = the same file every time; before any
  download, so it is made offline too). 1024x64 strip like Saturn's: ~12 soft bands, ringlets,
  two clear gaps, faded edges, dusty grey-brown. **Max alpha 0.35**: at 0.7 the rings read as
  bright as Saturn's, and the real ones of Jupiter/Uranus/Neptune are faint. ATTRIBUTION.txt
  says it needs no credit. Checks in `verify:textures` and `verify:parse`.
- `settings.attribution` ("Planet textures by Solar System Scope, CC BY 4.0") is shown with
  a Copy button for the video DESCRIPTION and is never drawn into the video.
- **`src/lib/layout.ts` decides every position, the camera and every label; `ScaleScene.tsx`
  only draws** - and the SAME scene runs in the page's Remotion `<Player>` and in the
  export, so preview == export. **The camera is a TOUR** (`planTour` / `tourCamera`),
  replacing the old single pull-back on 2026-09-26 because by its end even Jupiter was a
  dot: ARRIVE on each object (70% of the height, or 80% of the width when round/wide - a
  1080-wide frame cannot fit a 1344 px planet), HOLD (`holdSeconds`), TRAVEL to the next
  with cubic ease-in-out. During a travel the zoom moves in LOG space and the object being
  LEFT glides in a straight line on screen from where it was to where it will be - so it
  is seen to shrink and never leaves early. Travel = 0.8 s + 1.2 s per doubling, clamped
  0.8-7 s (7, not 4: ant->Everest at 4 s was a 42%-a-frame blur), / `travelSpeed`. Alone
  (Close-up, keep 0) an object arrives DEAD CENTRE over the caption, and `placeRow(...,
  { opts, fontSize })` widens each gap until no neighbour is in that arrival shot
  (`aloneScale`, +6% of the screen) - 2026-09-30: lifting the caption shrank the objects,
  and the old 3/4-of-the-spare-to-the-left then put two planets on screen with the caption
  between them. The one left is still seen to shrink for ~70% of the travel. Otherwise gaps
  are 0.35 x the SMALLER neighbour. Optional last shot
  (`finalShot`): 2.2 s pull-back + 0.8 s still to the whole ROW, ALWAYS kept when ticked -
  even when the smallest shrinks under 3 px (`finalTiny`, a note on the page, never a skip:
  the user wants the viewer to SEE how big the difference is). The length is COMPUTED - no slider;
  a longer narration stretches every hold equally (`planTour(..., stretchTo)`), never the
  travels. The big caption lives in the ground band under the line: name, size counting up
  in the FINAL unit (`formatLike`), and `compareLine` ("5% bigger than Venus" under 1.5x,
  one decimal under 10x, whole numbers above). The "see the whole line-up" still is the
  wide shot. **Camera styles** (`src/lib/cameraLooks.ts`, `TourControls.tsx`): three
  built-in - Close-up (default, keep 0), Side by side (keep 1), Everyone in view (keep all,
  fill 0.85) - plus the user's own in `settings.cameraLooks`; a style is ONLY the five camera
  numbers, copied into the settings when picked, so every slider still works after. `keep`
  (`keepInView`, 99 = all) makes `arrivalCamera` also fit the last N objects (centred, 94%
  of the width), which makes the new one SMALLER than `fill` (`arriveFill`) whenever they do
  not all fit - with all eight planets Jupiter arrives at 27% of the width. With keep 1-98 the new one is NOT shrunk
  just to fit them all (similar planets side by side were under half the width each): the
  camera goes in up to 85% of the close-up (`KEEP_MAX_SIZE`) and lets older ones run off the
  LEFT, but the one just before keeps 40% of itself in view (`KEEP_PREV_SHOWN`); keep-all is
  exempt. A ringed planet is FRAMED as if its rings reached 1.3 radii (`RING_FRAMED`; really
  2.27), so Saturn arrives big with its ring tips off the sides - counted in full it filled
  7% of the picture. During a travel
  the OLDEST kept one may leave; `verify:camera` checks the rest stay wholly in the picture
  at every frame. **Two layouts** (`settings.layout`, Look step, 2026-09-27): `centred` (the
  DEFAULT) puts every object's CENTRE on a line `centreLine` (25-60%, default 42% since 2026-09-30) down the
  frame, so a big one surrounds a small one; `grounded` is the old bottoms-on-the-ground-line
  with the ground drawn. ONE function, `topFor(height, stage)`, answers where a thing's top
  is - objects, 3D globes, glow, labels and `onScreen` all read it. The big caption is fixed
  to the SCREEN (`captionTop`) in both. Centred, an arriving object is held inside
  `centredRoom` (2 x the smaller of: centre-line-to-top, centre-line-to-caption, 40 px margins),
  so tall things arrive at 833 px (43% of the height) at 42%, and everything shrinks
  as the line goes lower. Labels (`labelsAt`) fade in over 0.5 s from
  the frame their object is first >= 6 px and on screen, then FOLLOW HOW BIG THE OBJECT LOOKS
  (`LABEL` in layout.ts, bigger side in px, log-scale): full strength and size from 25% of the
  width up, down to 30% opacity at 60% text size at 2.5x the font size, gone under ~0.3-0.55x
  the font size (planets' last shot: Jupiter full, Earth faint, Mercury none), and give way to a BIGGER object's label they overlap (weighted x3 so two are
  never half-and-half). Label width is ESTIMATED from the character count - layout.ts is
  pure and runs under node. Known limit: six similar sizes leave some unnamed at the end.
  `npm run verify:camera` proves the move and "no two readable labels overlap at any frame".
- Silhouettes are a CSS MASK filled with the object colour (so they need transparency);
  aspect read from the PNG header / SVG viewBox in `server/silhouettes.js`. A mask image is
  not waited for by Remotion, hence the delayRender preload; and it is CORS-fetched, hence
  `Access-Control-Allow-Origin: *` on `/api/silhouettes/file`.
- **Webpack refuses any path containing "!"** (loader syntax), and this repo's folder is
  `claude code !!!!!!!!!!!!!!!!!!`. So `render.js` makes a JUNCTION
  `%LOCALAPPDATA%\ScaleMaker\app` -> the project (no admin needed) and runs
  `server/draw-worker.mjs` THROUGH it with `--preserve-symlinks --preserve-symlinks-main`,
  plus `resolve.symlinks: false` in the webpack override - otherwise Node and Remotion's own
  `require.resolve` lookups resolve back to the real "!" path. The engine itself never
  imports `@remotion/*`. The worker reports JSON lines on stdout.
- Render: worker draws SILENT h264 (crf 18); `mux()` then copies the video and adds sound:
  both files `loudnorm`ed to -16 LUFS first (so "-18 dB under the voice" means the same for
  any files), music `-stream_loop -1` at `musicDb` (0 dB when there is no narration), `amix
  normalize=0`, 1.5 s `afade` out, cut to the exact length; no sound at all still gets a
  silent AAC track. Narration sets the length. Measured 2026-09-26: voice band -18 dB,
  music band -35 dB, last 0.2 s -41 dB; a 12 s video renders in ~19 s after the one-time
  Chrome Headless Shell download. Output is `yuvj420p` (Remotion's) - the colours were
  measured exact (#3ec5ff in, 62/197/255 out), so the range flag is consistent.
- **Saturn moves** (2026-10-08, `src/video/saturnLife.ts`, the user: "give the saturn texture some movement"):
  turning showed NOTHING (bands go all the way round, the ring picture is the same at every angle), so on a
  globe whose texture is Saturn's (`isSaturn`) ONLY: ring clumps carried round at the Kepler rate (r^-1.5, so
  they shear), dark B-ring spokes riding round and fading in/out, and cloud eddies flowing along the bands,
  neighbours opposite ways. The rings' change goes on the FINAL colour (`lifeShade`) - they mostly glow from an
  emissive copy of the picture, so a diffuse change did not show. Both materials set customProgramCacheKey
  (three keys programs by onBeforeCompile's TEXT). A RINGED globe is now tipped with its rings (bands parallel
  to them), which shows saturn.jpg's north-pole hexagon. Measured: 0.5 s apart the picture changes 7.5 levels
  (was 2 with the first, subtler numbers), 0.9 a frame. Numbers in `LIFE`.
- **`icy` shape** (2026-10-08; `src/lib/icy.ts`, `server/icy.js` + `icy-worker.js`, `/api/icy/draw`):
  `Name | size | icy | <colour> | cratered|cracked|rubble|hazy` (a variant alone means icy), generated in code,
  the CRATER route: the engine draws each recipe once into git-ignored `data/icy`, page and export `<Img>` the
  same file. A height field on the sphere of DIRECTIONS (3D noise, craters in a lat/long cell grid) -> normals
  from neighbouring points -> Lunar-Lambert under CRATER_SUN; night from the BASE shape's normal, relief faded
  towards the limb (it drew a dark crescent on the sunlit edge). Craters on a power law (N(>r) ~ r^-2).
  **Rubble is NOT round**: `axes:137x81x56.2` (size's unit unless one is given), a lumpy ellipsoid seen down its
  short axis, ray-marched; its box = long x middle axis in METRES (`icyBox`), so Prometheus is drawn 137 km long
  - the user's call: the geometric mean of the real axes IS the size typed, so true proportions stay exact. A
  note when the axes' mean is >3% off the size, or none are given (RUBBLE_DEFAULT potato). The resample makes
  the outline fill the box exactly. Hazy: no relief, wrap lighting, soft limb, glow to ICY_REACH 1.16 (not
  counted in spacing). ~3 s a round moon, 13-17 s a rubble one. `node scripts/icy-test.mjs <dir> ["Name|km|#hex|variant|AxBxC" ...]`.
  Bump `ICY_VERSION` when the drawing changes. Rhea/Titan have REAL maps (sphere3d rhea.jpg/titan.jpg) - prefer them.
- **`| note:TEXT`** (2026-10-08, always the LAST field, any separator): small print under the caption's
  size line, AS TYPED (never uppercased), gold at 62%, CSS line-clamped to two lines. Cut off the line
  BEFORE any other field is read (`NOTE_FIELD` in parse.ts), so commas and "×" inside it are safe; empty
  or over `NOTE_MAX` 120 characters is a problem. `Thing.caption`. For hedges ("Mean - long axis 137 km").
- **Small units + labels in the unit TYPED** (2026-10-02): mm, µm (um, micron), nm, pm; `Thing.unit`
  carries the typed short unit and `formatMetres(m, unit)` / `formatLike(v, final, unit)` write it;
  plain metres auto-pick km/m/cm/mm/µm/nm/pm. The "8.8 km read as 8,800 m" notes are gone.
- **Biggest to smallest** (`settings.direction`, `TourOptions.direction`, 2026-10-02): placeRow
  sorts biggest first, so everything indexed by row order follows. It lays the row out from the
  RIGHT with the smallest at x = 0 (`Row.start`, no longer assumed 0): built from the left an atom
  after sand shimmered at 10^12 and was misplaced at 10^14; now exact to 10^19. travelSeconds uses
  the ABS log. The travel ANCHORS THE ONE ARRIVED AT (going up: the one left) - otherwise seconds
  of empty sky per move; now the same "nothing over 6 px" frames as going up, frame for frame.
  `keptInView()` = 0 going down (kept, Everest covered 75% beside the ant). Slides: the bigger one
  leaves first (`DOWN_LEAVE` 0.35, never parked), then a SMOOTHSTEP push-in (the ease-out jumped
  11x/frame). compareLine says "smaller". Peek = smallest. `finalShotDown` (default OFF) is going
  down's own wide-shot tick. Ascending is byte-identical (`scripts/snapshot-tour.mjs`).
  Keep-in-view (and camera styles with keep > 0) are DISABLED on the page going down, not silent
  (the user's call). Slides going down cap the empty-sky run at `DOWN_DARK.most` 0.15 s: `darkRush`
  works out exactly when the leaving one's BODY is gone (`leftAt` - a black hole's left at 29%,
  not 35%) and rushes the zoom to 7 px in 0.1 s, then a speed-matched ease-out (power 1.5-12).
  Ant from Everest: 3 empty frames instead of 13, but the ant grows to near size in ~0.15 s -
  abrupt, accepted by the user over an empty frame.
  `npm run verify:direction`.
- **`micro` shape** (2026-10-02; `src/lib/micro.ts`, `src/video/microShader.ts`): `Name | size | micro |
  <kind> | <colour>`, kinds cell / bacterium / virus / helix / atom / mineral (a kind alone means micro;
  none = guessed from the name + a note; `Thing.micro`). ONE camera-facing square per object like
  the black hole, one ShaderMaterial per object with `#define KIND` so each program holds only its
  kind. cell + atom are 2D; bacterium (capsule), virus (icosahedron as max |dot| over 10 face
  normals + ~100 spikes on latitude bands), helix (approx. helix SDF, step 0.6, rungs in 4 colours)
  are RAY-MARCHED from where the ray enters the radius-1 bounding sphere; the mineral is solved
  EXACTLY (ray vs 18 half-spaces) - marched it took 77 s / 180 frames. Box = MICRO_ASPECT (bacterium
  1.8 lying, helix 0.36 standing); square = MICRO_SQUARE x half the bigger side (room for the glow
  and flagella; not counted in spacing). Traps found by rendering: GLSL vec4(vec3, a, b) is a
  COMPILE ERROR that just draws nothing; the tumble rotation must be built ONCE per pixel (global
  R), not in map() (4x slower); a hit pixel is fully covered (graded by distance it left rings);
  the glow distance must be one measure everywhere - `map(q, 0)` - or it jumps (a dark disc).
  `mineralPlanes` scales every chunk to reach MINERAL_REACH 0.96 (sampled in 2000 directions).
  Measured per 180 frames: circle 9.5 s, atom 18, cell 21, helix 30, bacterium 34, virus 41,
  mineral 42. **Microscope grid** (`settings.microGrid`, off): screen-fixed grid + live scale bar
  (`scaleBar`, 1/2/5 x 10^n, 88-220 px) faded by `microShare()` (layout.ts). `npm run verify:micro`;
  `node scripts/render-micro-test.mjs [--brief] [--grid] [--down]`.
- **The first object SLIDES IN FROM THE RIGHT over 2 s** (first built from the left, turned round the same day at the user's request) (2026-10-01, the user's call - the
  fade-and-grow read as "appearing from the back"): `ENTRANCE = { frames: 60, power: 4 }`, its own
  shot moved from wholly off the right edge (`enteringCam`), quartic ease-out, never past its place,
  no effects set off (motionAt stays 0 in the opening). Same side as the slide style now. The opening notes below describe the old fade-and-grow.
- **Opening: Static (default) / Fly in** (`hook.opening`, 2026-10-06; the user's swipe-away rate was 50-55%):
  Static = frame 0 IS the first object's arrival shot (full size, centred, caption written in full with
  the final number), and nothing moves - no drift, punch, shake or zoom - until its hold is over. It is
  the ordinary path with a ZERO-LENGTH entrance leg (still an arrival at 0 for beats) and hold 0 at t=0;
  peek / Instant start / punch-in are greyed with a reason. `TourOptions.opening` left out = Fly in, so
  every verify script and `snapshot-tour.mjs` are byte-identical; the APP default lives in DEFAULT_HOOK.
  A @zoomfrom line beats both. 2026-10-07: the white bars (title box + hook question) are ALREADY
  HANGING at frame 0 under Static (`still` on `titleBoxAt`/`hookTextAt`, fed `Tour.still`) and leave
  on the same frames as before; Fly in keeps the drop. Checked descending too (a descending row is
  stored biggest-first, so the first shown is always item 0). `npm run verify:opening`; `node scripts/render-opening-test.mjs [--flyin]`.
- **The opening** (rebuilt 2026-09-30; the fly-in from the left is GONE - its slide,
  settle-back and the blur/streak it set off read as messy): legs `empty` (only with Instant
  start off, `openingHold` s), `peek` (optional) and `entrance`. The entrance never moves the
  camera: the first object fades 0->1 and grows 85%->100% over 14 frames, ease-out, never past
  100% (`openingAt()`, drawn as ONE opacity+scale on the objects layer so flat, glow and 3D
  all follow). Instant start begins 2 frames into it so frame 1 is never empty. **The
  entrance is an ORDINARY ARRIVAL** (an arrival = the end of an `entrance` or `travel` leg):
  beat-sync stage 3 must snap it like any other - the user refused a special timing path.
  The first object arrives at >= 80% width (`FIRST_FILL`) and dead centre whatever the size
  slider says. Its caption waits 0.12 s, then fades in rising 36 px. `motionAt` is zero in the
  opening, so the peek->entrance cut does not smear the sky.
- **The hook** (`src/lib/hook.ts` + `src/video/hook/*`, `HookPanel.tsx`, `settings.hook`,
  2026-09-30): seven switches - instant start, hook text (upper third, 2.5 s, empty = "How
  small is <first> really?"), sneak peek (the BIGGEST object 0.7 s, then the entrance), "n / N"
  counter (top-left, goes up on each arrival, hidden in the peek), size number (the caption's
  count-up), punch-in (5% in 0.12 s at the first hold, kept - `held()` so the travel after
  starts from it; whoosh = `settings.whoosh`, laid in by `mux` at `whooshAt` with adelay, -3 dB,
  no levelling) and tease (1.5 s at halfway, never over the hook text). Camera switches live
  in the tour; writing switches only draw. Writing stays below YouTube's top bar (`safe.ts`).
  "Test the first 3 seconds" renders 90 frames with `scene.planSeconds` = the whole length so
  the tour plans as in the full video; the preview can loop 0-89 with Player in/outFrame.
  `node scripts/render-hook-tests.mjs [--first]` renders the saved list twice (default hook /
  all on) through the running engine. `npm run verify:hook` (whoosh measured: -91 / -26 / -91 dB).
- **Slide style** (`tour.style: 'slide'`, settings `moveStyle`/`slideSeconds`/`slideHold`/
  `slideEase`/`keepPrevious`, 2026-10-01; the travelling camera stays the DEFAULT): 0.2 s empty
  (`SLIDE.empty`), each object slides in from off the RIGHT on `1-(1-u)^p` (p = slideEase, 4) and
  stops dead centre at its alone-arrival size; the one before goes LEFT on the same clock - parked
  `SLIDE.gap` px left of the new one on the SAME ease-out (an ease-in into a dead stop reads as
  hitting a wall), or, untick, gone on the mirror ease-in (in practice the new one catches it within
  a frame and pushes it - `slideCameras` never lets two overlap). ONE zoom for all (`slideZoom`, log):
  20% of each arrival-to-arrival change during the hold (u^2, capped at 25%), the rest on the slide's
  own ease-out, so a big next object enters OVERSIZED and shrinks into place - accepted. Final shot =
  everyone slides back into the row (gone ones from the left, queued in order) to `wideCamera`.
  **Every object has its OWN camera** (`camerasAt`, `camOf`): travelling = one camera repeated, so
  onScreen/labels/3D/glow are unchanged; legs are the ordinary kinds (empty/entrance/hold/travel/
  final) so captions, counter, shake, punch and beat-sync see slide arrivals as arrivals. placeRow
  skips Close-up spacing when sliding. Motion blur/streak read the sliding object (`slideMotion`).
  The refactor was proved by a 11,619-frame travelling-camera snapshot diffing byte-identical.
  `npm run verify:slide` (also runs your own saved list); `node scripts/render-slide-test.mjs
  [--planets] [--leave]` renders through the running engine. **Beat sync (stage 5) NOT built yet.**
- **2026-10-09 black holes, the user's calls**: the BLACK DISC on screen is EXACTLY the typed size
  (holeBox w = metres; the traced picture is shrunk by SHADOW 2.598, disc and lensing in proportion) -
  the old drawing showed the physical shadow at 2.6x the label. The shadow fact lives in a line's note.
  Sharp photon ring (`RING` 1.5% of the radius, own alpha - light with no alpha was dropped when the
  canvas composited - and BEHIND the disc's near side); the black disc's edge is decided by the impact
  parameter, not by where the stepping lost the ray. Black holes sit on their OWN 3D layer when Punch is
  on (`holesApart` in ScaleScene): Punch's rim lit a grey crescent INSIDE the black disc. Looks: `LOOKS`
  in turn (colour, tilt, roll, spin, jets) but `HOLE.disc` the SAME for all, so no look reads as size.
  (Same day the user first asked for one uniform look, then for every hole visibly different.)
- **`blackhole` shape** (2026-10-01; `src/lib/blackholes.ts`, `src/video/blackHoleShader.ts`): the
  size = EVENT HORIZON diameter (label); footprint w = SHADOW (2.598) x that, h = TALL (1.75) x w for
  the bent light, pad = disc edge. Drawn by a fragment shader on a camera-facing square that RAY
  TRACES every pixel (a = -1.5 h^2 r/|r|^5, horizon radii, 320 steps): shadow, lifted far-side disc,
  photon ring, Doppler beaming, redshift, Kepler-wound noise streaks, optional jets - all from the
  bending, nothing painted. Variety: k-th hole in the list = k-th of 5 PALETTES and TILTS/DISCS, the
  rest jittered from its name. A dark colour (luma < 0.2, e.g. #1a1a1a) is dropped with a note.
  Traps found by rendering: a hole waiting off-screen at a huge zoom laid the rim of its disc over the
  whole picture (cull by DISC, not by the square), never-ending jets hazed everything (fade by
  JET_REACH, feather the square, floor faint light at 0.002 before sRGB). A 1,610x jump (Sgr A* ->
  M87*) floods the screen with the incoming disc for ~0.2 s in slide mode - the shared scale, left
  as is. In the slide, a hole beside a neighbour only keeps its FRAMED room.
  2026-10-07 (the user: "make it spin"): the disc turns 2.5x faster (`SPIN` 6.0, inner edge ~1.2
  rad/s) with its winding BOUNDED like the storms' (whole disc at the mid-radius speed, the Kepler
  difference over `WINDOW` 4 s in two cross-faded copies), the gas churns (`CHURN`), and dark lanes
  between streaks (0.12 + 1.9 n s^2) - on the near-white disc the turn did not show. Measured on an
  8 s hold: change per frame steady 0.57-0.65, no pulse at the hand-overs. Still "not enough", so
  the same day: `HOTSPOTS` 3 white-hot clumps orbiting mid-disc (where it is orange, not white;
  2.2/3.1/4.0 s a lap, sharp head, long tail, lensed over the top) - Sgr A*'s real flares - and a
  `PULSE` 1.8 s breath: disc x(1 + 0.22 p) plus an ADDED glow hugging the shadow (alpha untouched,
  premultiplied, so it hides nothing). Measured: change per frame median 1.56, max 3.37 (no
  flashes), brightness breathing 114-142. `npm run verify:holes`;
  `render-slide-test.mjs --holes`. The flat (no 3D preview) stand-in `FlatHole` is a CSS sketch.
- **The hook QUESTION is a white box too** (2026-10-01): smaller (46 px) than the title box,
  a FULL-WIDTH square-cornered white bar (the title box too, the question's bar stacked straight
  under it - `hookBoxTop`), dropping in over 1.3 s from frame 1, leaving at 2.5 s over 1.1 s (`HOOK_TEXT`,
  `TITLE_BOX`). **Hung at `hook.barTop` px (default 190 = SAFE.top, the Hook panel slider 0-700, `barTopOf` clamps) since 2026-10-05**, not flush with the top
  edge: on YouTube the phone camera and top bar covered it (the user's call). The white box-shadow that
  filled 160 px above the flush bar is gone with it. The "n / N" counter hangs 24 px under the bars
  (`barsBottom`) whenever either is switched on, or it would sit on them. Both boxes share
  `droppedAt` / `boxHeight` in hook.ts. The old big outlined text that grew and faded is gone.
- **Title box** (hook switch `titleBox` + `titleText`, 2026-10-01): a small white box, dark 64 px
  writing, hanging 200 px down; drops in from above over 0.45 s with a back-out bounce, still 2 s,
  lifts out on an ease-in over 0.4 s (`TITLE_BOX`, `titleBoxAt` in hook.ts, drawn by
  `video/hook/TitleBox.tsx`). Switch ON by default but EMPTY text = no box, so old videos are
  unchanged. With words in it the hook question moves down under it (`belowTitleBox`, height
  estimated from the character count). `render-slide-test.mjs --title "..."` tries it.
- Name tags beside the objects are OFF by default (`planetLabels`): they could name an object
  before it was on screen; the bottom caption names it.
- **The caption keeps clear of YouTube's own writing** (2026-09-30): `GROUND_Y` moved 80% ->
  64%, which lifts the caption (hung 34 px under it) so its last line ends ~78% down (1490 px
  at label size 42) instead of 96% - the title/channel/music lines cover about the bottom
  fifth. It also lifts the grounded layout's ground line. Less room under the centre line, so
  the centre-line default went 45% -> 42% to keep the first object near 80% width (77%);
  at 49% objects are held to 52%.
- **Idle drift** (`tour.drift`, 0-100, default 20): each hold pushes in 0.25%/s around its
  object and slides 2 px/s (alternating sides); `tour.leaving[i]` is where hold i ended, and
  the next move starts THERE, so nothing jumps. The last still drifts too.
- **Movement effects** (`src/lib/effects.ts` + `EffectsPanel.tsx`, `settings.effects`): each
  `{ on, amount }` times `master` (0-150). All come from the CAMERA PATH (`motionAt`: sideways
  slide of the screen centre + zoom at the edge, px/frame), never drawn from anything else.
  Motion blur = ONE sideways SVG gaussian over objects + 3D layer, never the writing (sideways
  only - agreed; a row of tall buildings is almost all zoom, so it barely fires there). Star
  streak = one more starfield copy, blurred sideways + brightened, `screen`-blended (stepped
  copies came out dotted). Speed lines = seeded, top/bottom bands. Shake = 0.18 s damped
  wobble after each landing, objects and ground only (stars are too far away to move).
  Depth blur = focus pulled with the camera's ease; on 3D it needs THREE WebGL layers
  (rest / one left / in focus). Defaults: blur + streak on at 30, the rest off. **Measured on
  the full 3D planets render (966 frames): none 25.5 s, blur <2%, streak +4%, depth blur
  +2-3%, everything high +3%** - far below the +15% / +50-100% first estimated, because the
  frame capture, not the drawing, is the cost. `npm run verify:effects`.
- **Beats** (`src/lib/beats.ts` + `BeatPanel.tsx`, under Sound once music is in; stages 1-2
  of the beat-sync brief, 2026-09-26): `settings.beats` (seconds) belong to the music FILE
  named in `beatsFor` - another track starts with none. `web-audio-beat-detector` runs in
  the PAGE (it needs Web Audio, not Node) and gives ONE tempo + first-beat offset, turned
  into a steady grid by `gridFrom` - it cannot find "the drop", and is often x2/÷2 or on the
  off-beat, hence those buttons. Tap-along (Space, Esc cancels) replaces the list. The
  waveform is `server/waveform.js` (ffmpeg, mono 4 kHz, peaks per slice, cached). Proven
  headless on a synthetic 120 BPM kick (first beat 0.25 s): detected 120 BPM, 0.26 s,
  every gap 0.500. `npm run verify:beats`. NOT yet wired to the camera (stages 3-6 to come).
- The preview's `<Audio>` (scene prop `audio`) is PREVIEW ONLY and approximates the
  levelling with a plain volume; the page strips it before posting a render.
- **`storm` shape** (2026-10-04; `src/lib/storm.ts`, `src/video/stormShader.ts`): `Name | size | storm |
  <kind> | <colour> [| bands]`, kinds hurricane / oval / hexagon / funnel (a kind alone means storm;
  none = guessed from the name + a note). The size is the WIDTH for every kind (agreed): a tornado
  stands `FUNNEL_TALL` 2.5x it, the oval is 0.65 tall. ONE camera-facing RECTANGLE per storm, all 2D
  noise, always moving, every shade from the one colour. **The shear (inner cloud turning faster)
  is bounded**: two copies of the pattern, each sheared only over `SHEAR_WINDOW` 7 s and restarted,
  faded into each other by a triangle weight (`blend2` gives back the lost contrast) - unbounded it
  winds into hairlines like the black hole's disc. Measured: frame-to-frame change steady 0.42-0.50,
  no pulse at the hand-overs; four storms 17 s vs four circles 15 s for 405 frames. `| bands` (oval
  only) = the planet's belts behind it in a rounded rectangle INSIDE the oval's own width
  (`BANDS_TALL` 1.9 half-heights up/down - nothing stands above or below). Angles must be sampled
  at the POINT (rho x direction), not the angle - by angle drew a star at the centre.
  **A funnel smaller than the @zoomfrom body is seen FROM ABOVE** (`StormLook.topDown`, round box,
  still as wide as the number; user, 2026-10-04: side-on it lay on Earth's ground like a sticker): the
  hurricane's code as shader KIND 4 - spinning faster, wound tighter, small dark core, the ground
  showing between its bands, a ragged dust ring. Without a body, or bigger than it: side-on as before.
  `npm run verify:storm`; `node scripts/render-storm-test.mjs [--brief] [--only hurricane] [--circle]`.
- **`ring` shape** (2026-10-05; `src/lib/ring.ts`, `src/video/ringShader.ts`): `Name | size | ring | 0.43 |
  <colour> [| body:saturn.jpg 116460 km] [| tilt:40] [| faint] [| busy]` (pipe lines may now have 9 fields).
  0.43 = the hole as a share of the outer width (0.05-0.95; "0,43" and "43%" work; in the comma form a
  bare number counts as the hole ONLY straight after the word ring). **The size is the OUTER diameter and
  is the ring's WIDTH at every tilt**: the tilt (default 25, 5-80) turns it about the left-right axis, so
  only its height changes (sin(tilt) of the width). `ringBox` is the one place that says how much room a
  ring takes, pad 0; `verify:ring` proves width == size at 5-80 deg, with and without a body, and that the
  row is laid out exactly as for a circle of the same number. The body is drawn at its TRUE size (the
  user's call: Saturn at two sizes in a video about sizes is the error they get comments about); no size =
  90% of the hole (`BODY_FILL`) plus a note saying it is NOT its true size; as big as the ring = a problem;
  >2% wider than the hole = a note. Drawn on a real tilted RingGeometry (shared with planet rings) with a
  ShaderMaterial whose **depthTest is ON** (unlike the other shaders) so the body hides the far half. Bands/
  gaps/see-through = a 1024-sample PROFILE from the name (`ringProfile`, a DataTexture strip, also the
  body's ring-shadow map); the shader adds arc-long clumps (what makes the 150 s turn visible - round
  bands look the same turned), the edge lines, and the body's shadow. `faint` = 0.24 solid and the noise used
  as a MASK (wisps, nothing between) and Punch does NOT solidify it (it undid the wispiness); `busy` = 22-40
  ringlets with dark lanes. Trap found by rendering: the noise function is `snoise`, `simplex4` is only the
  name of the code block - calling it failed the compile and the ring drew NOTHING. Measured: the brief's
  four rings 26 s / 717 frames, the same as four textured planets (plain circles go down the flat path,
  ~155 s, and are no yardstick). No CSS glow halo (a round halo behind a flat band looked wrong); flat
  preview = `FlatRing`, the same strip as a radial gradient. `npm run verify:ring`;
  `node scripts/render-ring-test.mjs [--globe] [--natural]`.
- **`crater` shape** (2026-10-06; `src/lib/crater.ts`, `server/craters.js`): `Name | size | crater | <colour> | <style>`,
  styles fresh (default) / eroded / flooded / multiring; an unknown word on a crater line names itself and the four.
  Size = the RIM's width. Each crater is a HEIGHT MAP lit by the planets' own sun (upper left, 24 deg up) with a
  shadow marched towards it - never painted shading, which is how a bowl ends up reading as a dome. Fresh: bowl,
  crisp rim, central peak over PEAK_KM 25, rays to ~2x the radius on ground darkened to 36% (28 wide rays covered
  every angle and showed nothing), secondaries. Eroded: shallow, gapped rim kept NEAR the edge (spread over the floor
  it drew radial streaks). Flooded: dark flat lava, 2-3 broken ring ridges. Multiring: bright middle, 8-15 rings.
  Bowl depth is exaggerated (~2x) or nothing shows from above. Seeded by name. **The ENGINE makes each picture once**
  (worker thread, two at a time, ~4-15 s each; 11 in 39 s) into git-ignored `data/craters/<sha1 of recipe>.png`
  and `/api/craters/draw?<craterQuery>` serves it; the page and the export `<Img>` the SAME file (the export gets
  `scene.engine` for the address). The page asks for all of them 1.5 s after the list stops changing. Bump
  `CRATER_VERSION` when the drawing changes. Rays/ground reach past the box (CRATER_REACH), not counted in spacing,
  no glow halo. `node scripts/crater-test.mjs <out.png> [size] ["Name|km|#colour|style" ...]`.
  **Since v2 (same day, the user's call: "put them on actual planets") every crater sits on a BALL**
  `CRATER_BALL` 1.5 rim radii across its radius - the rim is still the size typed, the ball is `pad` in the
  row like a planet's rings. The surface is laid out flat to a quarter of the way round (arc length), shadows
  marched there, then wrapped on the ball (relief tips the ball's normal x `BALL_RELIEF` 0.7) and lit by the
  planets' sun so the lower right is night. Ground = a REAL map's brightness (`GROUND_MAP`: moon / mercury /
  callisto, decoded by ffmpeg in `server/ground.js`) tinted by the crater's colour; the map file is part of the
  saved picture's name. Known trade-off: Valhalla's ball (5,700 km) is nearly Mars-sized next to Mars.
- **`@zoomfrom` opening** (2026-10-04): `@zoomfrom Earth | 12742 km | sphere3d | earth.jpg` anywhere in
  the paste - read by parse.ts as an ordinary line, kept in `ParseResult.zoomFrom`, NOT counted in
  the 2-12, must be sphere3d/circle and bigger than the smallest. `Row.zoom` = the body at its TRUE
  size centred on the first object (so the dive goes into its FACE and lands on it) but NOT in
  `items` - counter, captions, beats, labels, slides never see it. **One timing path**: the hold on
  it is an `empty` leg and the dive IS the `entrance` leg, so its end is an ordinary arrival. Dive
  length from the distance, `ZOOM` 0.6 s + 0.14 s/doubling, 1.2-8 s, x `zoomPace`; cubic ease in
  log space. **The body stays behind every object that FITS on it** (user, 2026-10-04: "display the
  tornadoes on it until they are too big to fit"; `bodyWindow`): the dive lands the first object on
  its surface, it stays through the tour, through the hold of the first object at least as big as it
  (seen beside it), and fades over the first 60% of the move after; if all fit, it never goes. During
  the tour it sits on the line the dive landed on (`to`), so it never jumps. At true scale a 4 km
  tornado is a speck only when Earth is ~18,000 px across - so it stands on GROUND, and Earth's face
  opens up on the pull-back to the next one. The globe turns until the dive and is FROZEN while
  anything is on it (`zoomSpin`), turned and tilted (`facing`) so the dive lands on `diveTarget`:
  Tornado Alley (35.5N 97.5W), a hurricane/oval over the Gulf (26N 88W). **A mesh sphere cannot do the dive**: the canvas's camera depth is fixed at creation
  (`Planets3D deepest`), and past ~2000 px radius the sphere swallowed the camera and vanished. So
  the body is drawn PER PIXEL at every size (`faceShader.ts`; a ringed body keeps the mesh until it
  covers the picture). Earth wears `earth-8k.jpg`, `earth-clouds.jpg` (thinning as the camera comes
  down through them), `earth-night.jpg` city lights, an ocean glint (oceans found by colour), a blue
  atmosphere haze + limb glow, and past the map's resolution 6 octaves of noise fixed to the ground
  (normalised by the root of the summed squares - averaged they cancelled to one flat colour; never
  `mod` the coordinates - it drew a cross). fetch-textures brings the three Earth files. (Originally three's SphereGeometry UVs
  undone by hand, the same Lambert lamp, `GAIN` 1.3 measured to meet the mesh: 37-38 bright straight
  through the hand-over). A flat wash of the texture's average was tried and REJECTED - Earth's
  average has land in it, the ocean under the dive does not (39 -> 61 in five frames). Comes back
  in the last shot (`zoomBack`, default on; `wideCamera` widened to take it in). Settings (+ `zoomCaption`, its name+size, default on)
  zoomHold/zoomPace/zoomBack in the Hook panel, which greys Instant start and Sneak peek with it.
  Going biggest-first past the body = no zoom, said on the page. **The opening is ALWAYS framed
  centred, whatever the layout** (user, 2026-10-04: it must look the same every time): `openingStage`
  centres on a line that moves from 42% (`from`) to where the first object's centre is on its own
  arrival (`to`), so grounded still lands standing on the ground; the ground fades in over the dive.
  `npm run verify:zoom`;
  `node scripts/render-zoom-test.mjs [--ant] [--slide] [--planets] [--natural]`.
- **Style: Punch (default) / Natural** (2026-10-04, `src/lib/punch.ts`; the user's call: eye-catching
  beats realistic, the NUMBERS stay exact). ONE pass over the objects layer in ScaleScene: CSS
  `saturate() contrast()` then the SVG `#scale-punch` filter - unsharp mask (crater rims), RIM = the
  object's alpha less itself moved towards the light (so the lower-right, night-side edge) - 18 px,
  feathered 9 and CLIPPED to the object so it fades inwards (7 px read as an outline, a drawing, on a
  phone; the user wants light on a curved surface) - white + its own blurred colour, and GLOW = the picture blurred under itself. It reaches every shape alike
  because it works on what was drawn; the filter region reaches 10% past the frame or the rim would
  draw along the frame's edge. The zoom-from body gets colour/contrast only (covering the frame, a
  rim would outline the screen). What a pass cannot know is in each drawer: `PUNCH_LIGHT` (harder
  lamp, less fill = a confident terminator, the face shader too), `PUNCH_TINTS` by texture name
  (Mars redder, ice giants cyan; a multiply, never above 1), `PUNCH_RINGS` (brighter, cleaner gaps -
  `customProgramCacheKey`, or three reuses the other look's program since both share
  onBeforeCompile's text), storms' base colour pushed off grey and a hurricane eye 1.45x, darker,
  crisper (`uPunch`). Sky and writing are untouched. Measured: Punch and Natural both 27 s for the
  same 749 frames. Sliders in the Look step (greyed in Natural). `npm run verify:punch`.
- **Presets** (2026-10-09, `src/lib/presets.ts` + `PresetPanel.tsx`, top of the page): readable JSON in
  `scale-maker/presets/` (NOT git-ignored, meant to be edited in Notepad), listed and saved by the engine
  (`GET/POST /api/presets`, read fresh each time), READ only by presets.ts. Words the user wrote (`hold`,
  `firstObjectExtra`, `lastObjectHold`, `backgroundColour`...) mapped onto settings; all or nothing like the
  paste box; unknown keys are problems, `_` keys are notes. `lightDirection` / `resolution` / `fps` are FIXED
  in this app - checked, shown as "matches", any other value refused. `premiseBanner` (= hook.titleText) and
  `hookLine` (= hook.question) are per video: "" clears them and the summary says to type them. Saving puts
  the rest under `more` (never the list, sounds, beats or camera styles). `rankly-default` is the user's.
  The first/last holds are `firstHoldExtra` / `lastHold` (null = same) -> TourOptions `firstExtra` /
  `lastHold` in BOTH styles; left out, both snapshots diff byte-identical. `npm run verify:presets`.
  The last shot's pull-back length is `finalMoveSeconds` (null = FINAL.move 2.2 s) -> TourOptions
  `finalMove` -> stored on the Tour (`moveOf(tour)`), read by every place that used FINAL.move.
- Settings live in `data/settings.json` via the engine (git-ignored), written atomically
  and merged over DEFAULTS so an older file gains new options. `assets/silhouettes/` is
  git-ignored except its README.txt.
- `scripts/dev.mjs` is ranking-maker's launcher plus two changes: it reinstalls when
  package.json is newer than `node_modules/.package-lock.json` (so a stage that adds a
  package installs it), and it looks for leftovers with `netstat -ano`, not `-p TCP` -
  that flag lists IPv4 only and Vite often listens on [::1] alone, so a leftover page was
  never found. **ranking-maker's dev.mjs still has that bug.**

## tiktok-saver (TikTok Saver)

Paste a link, get an MP4, an MP3, or both, saved on this machine. Built for the same
non-technical user as `ranking-maker`, so: plain-English labels, plain-English
errors, one double-click to start.

- **Zero dependencies on purpose.** Plain `node:http` serving `public/index.html`,
  no npm install, no build. `node start.mjs` is the whole thing. Pinned to port
  **5192**; a second launch detects the first and just reopens the browser.
- It shells out to **yt-dlp** (fetching) and **ffmpeg** (converting). `tools.js`
  finds both, including inside the winget Packages folder, so a fresh
  `winget install` works without restarting the shell. **They disagree about the
  version flag — ffmpeg wants `-version`, yt-dlp wants `--version`** — which broke
  detection when one shared helper used a single flag for both.
- **yt-dlp's stable channel could not parse TikTok at all** (`2026.07.04`:
  "Unexpected response from webpage request"); nightly `2026.08.30` handled the
  same link fine. This will recur, so the page has an **Update the downloader**
  button (`/api/update` runs `--update-to nightly`) and the error message for that
  class of failure points straight at it. The user must never need a terminal.
- **Every job downloads into its own folder under `.working/`** and only the
  finished file is moved into `downloads/`, with a `(2)` suffix if the name is
  taken. Not fussiness: yt-dlp deletes the intermediate video after extracting
  audio, so a shared output folder meant asking for the MP3 of a link you had
  already saved as MP4 **silently deleted that MP4**.
- `/api/file/<name>` streams with range support for the in-page players;
  `?save=1` sends `Content-Disposition: attachment` with an ASCII-safe filename.
  Captions yield names with full-width quotes that browsers save badly, so
  `tidyName()` cleans them as the file is moved into place.
- **Getting the sound of a video ALREADY saved** (`POST /api/sound`) runs ffmpeg on the
  MP4 in `downloads/` — no link, no yt-dlp, no network. It is an ordinary `mp3` job, so it
  shows in the same list. A video counts as having its sound when an MP3 shares its
  `[tiktok id]`.
- **Downloading a saved file again** (`POST /api/again`) rebuilds its link as
  `https://www.tiktok.com/@/video/<id>` from the `[id]` in the name — yt-dlp needs only
  the number, not the handle (tested) — and starts an mp4 AND an mp3 job.
- **`find()` in tools.js returns a FULL path even for a program on the PATH.** yt-dlp is
  given `path.dirname(ffmpeg)`; for a bare `ffmpeg` that is `.`, and every MP3/Both job
  failed with "ffprobe and ffmpeg not found" — which `explain()` showed as "not there
  any more" because the text contains "not found".
  That same bug left YouTube downloads as PICTURE ONLY (`.f137.mp4`: the video-only half,
  never merged). The list now flags an MP4 with no audio stream (ffprobe, cached per
  size+mtime), and `/api/again` with `fix: true` fetches it again and deletes the silent
  copy ONLY once the new one has sound. `linkFor()` rebuilds TikTok (all digits) and
  YouTube (11-char) links from the `[id]`.
- **The saved-files list redraws ONLY when the files change.** It used to rebuild every
  800 ms poll, which reset any video the user had just pressed play on.
- `downloads/` and `.working/` are git-ignored — the repo is public and a user's
  saved videos must never be committed.

## shooter_game.html Architecture

The shooter is driven by a single `requestAnimationFrame` loop calling `update(now)` then `draw()`.

- **Game state machine:** `state` variable — `'start'`, `'playing'`, `'gameover'`
- **Physics:** `applyPlatformCollisions(obj)` handles gravity landing, head bumps, and world bounds — shared by player and ground-based enemies; flyers skip this and clamp to screen bounds manually
- **Collision:** AABB for player↔enemy body contact; circle-AABB (`circleAABB`) for bullet↔enemy and enemy bullet↔player
- **Difficulty scaling:** spawn interval and enemy speed both derived from `score` at runtime
- **Input:** `keys` object (keydown/keyup), `mouse` position (mousemove), `mousedown` fires bullets and transitions state; `keys['Shift']` triggers dash

### Enemy types

| Type | Color | AI | Score |
|------|-------|----|-------|
| `grunt` | Red | Walks toward player, jumps when player is above | 10 |
| `flyer` | Purple | Flies (no gravity/platforms), sine-wave vertical movement, tracks player altitude | 15 |
| `shooter` | Orange | Maintains ~220px distance, fires projectiles at player every ~2s | 20 |

Enemy types unlock by score: grunts only (<30), grunts+flyers (<80), all three (≥80).

### Player mechanics

- **Weapon cooldown:** `player.shootCooldown` — 18 frames between shots. Enforced in `mousedown`. Green `GUN` bar in HUD.
- **Dash:** `Shift` key. 10-frame burst at speed 14 in facing direction. Invincible during dash (`dashActive` keeps `invincibleTimer` alive). 90-frame cooldown. Blue `DASH` bar in HUD. Cyan particle trail.
- **Invincibility:** 120-frame window after any hit (blink effect). Dash also grants brief invincibility.

### Projectiles

- `bullets` — player shots (yellow), speed 12, aimed at mouse cursor
- `enemyBullets` — shooter enemy shots (orange), speed 5, aimed at player position at fire time

## Git & GitHub

- Remote: `https://github.com/jojjobot/worth-it` (renamed from `neon-shooter` 2026-05-22; worth-it/ is deployed at https://jojjobot.github.io/worth-it/)
- Commit and push after every meaningful change.
