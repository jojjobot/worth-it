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
| `video-analyser/` | **Exception to the single-file rule** — but zero npm dependencies: a Node command-line tool driving system ffmpeg. Drop a video in `input/`, run `npm run analyse -- input/x.mp4`, get `output/x/`: the exact first frame, cuts with statistics, a contact sheet, a waveform with the cuts drawn on, audio measurements, OCR'd on-screen text and a report — so someone else's Short can be studied by an AI. Built in 7 stages (see its README.md). Replaced ranking-maker on 2026-10-09. `Analyse Video.bat` in the main folder: drag videos onto it (copied into input/, analysed, results folder opens) or double-click to analyse every new video in input/. |
| `tiktok-saver/` | **Exception to the single-file rule** — but zero dependencies: plain `node:http` serving one HTML page, shelling out to yt-dlp + ffmpeg. Paste a link, save it as MP4, MP3 or both. Run with `Start TikTok Saver.bat` or `node start.mjs`. See its own README.md. |
| `fortnite-drop-index/index.html` | Not a game — a reference page. Every named Fortnite POI from C1 S1 to C7 S4 (220 across 40 seasons), tier-ranked S–D on the loot-rarity palette. Board view (tier rows) + Dossier view (by season), filters, click-through detail drawer. Open via `Fortnite Drop Index.url`. |
| `workout-tracker/index.html` | Not a game — a phone-first home-workout tracker ("Reps"). Log reps/seconds per exercise each day; streak, best day, 7-day total, 7/30/90-day bar chart with a 7-day average, history with records. Data lives in the phone's localStorage (the one deliberate exception to the no-localStorage rule) with Save/Load backup as a JSON file. |
| `scale-maker/` | **Exception to the single-file rule** — Vite + React + TypeScript page (5194) and an Express engine (5193), Makes vertical SCALE-COMPARISON Shorts: objects side by side on one ground line at true relative size, one camera pull-back. All six planned stages built 2026-09-26 (paste box, true-scale picture, pull-back, labels, narration + music, export) and replaced by an arrive/hold/travel TOUR the same day; Remotion draws, system ffmpeg adds the sound. 2026-10-04: storm shapes, a `@zoomfrom` dive-in opening, and a Punch/Natural Style (Punch default). 2026-10-05: `ring` systems (a tilted band with a hole, optional body in the middle). Run with `Start Scale Maker.bat`. See its own README.md. |

## fortnite-org-sim (APEX ORG)

One of the projects here with a build step, because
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


## scale-maker (Scale Maker)

Scale-comparison Shorts for a non-technical user. The brief says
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
- **`backdrop: 'snow'`** (2026-10-12, `src/video/Snow.tsx`, Look step "Snowfall"): 150 soft flakes drawn in an SVG
  from the FRAME number (seeded, so preview == export), fixed to the screen like the stars, three depths (far small/slow,
  near big/quick), each swaying. `settings.snowWind` -100..100 (default -35 = from the upper right drifting left).
  Under the brightness layer like the pictures. Presets accept `"background": "snow"`. Not a picture: backdropIn = null.
  **Faster while the camera moves** (same day; a warp-streak version was tried and REVERTED at the user's request): the
  snow falls up to `SNOW.rushTimes` 6x as fast while the camera zooms (`rushSeconds` adds up the zoom speed per frame
  once per video, so the fall distance never jumps). No measurable render cost (45 s for 26.8 s).
- **Plain `circle` surface** (2026-10-07, `src/lib/mottle.ts`, `SphereSurface` in ScaleScene.tsx): fBm
  value-noise mottling seeded by the NAME, normalised by its own spread (raw fBm's contrast varied 2x
  between names), as a 384 px CANVAS (7 octaves) stretched over the disc with soft-light at 0.45 - a bitmap, so it
  costs the same at any size (an SVG feTurbulence is worked out at the drawn size, and a circle passing
  the camera can be a million px). Painted in the ref callback (commit phase), not an effect, not a
  CSS background picture (Remotion does not wait for those to decode). Rim light = ONE radial gradient
  centred at 70%/72% so only the upper-left edge is far enough out to brighten - a `mask-image`
  crescent did NOT apply in the export browser (a ring all round). `npm run verify:mottle`.
  Octaves keep 0.68 of the one before (`MOTTLE.keep`; 0.5 read as fog).
  **2026-10-10 (the user: "everything looks the exact same just with different colours"): SIX surfaces** -
  marble, banded, cratered, swirl, cells, spotted - the k-th plain sphere in the ROW wears the k-th
  (`surfaceOf`, like the black holes' palettes), so neighbours never match. Each is worked out on the
  BALL (pixel -> point on the front of a sphere, tipped/turned by the name, 3D value noise) so features
  crowd at the edge. Cratered = a height field lit by `emboss` (upper-left light) and levelled on 1-99%
  (5-95% clipped its walls into flat blotches). A ridged-mountain surface was tried and dropped: lit
  value noise showed its grid. Brightness only - the colour typed is the colour shown; near-white
  colours show the pattern faintest. 0.1-0.3 s each, once per circle. `npm run verify:mottle`.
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
  **Characters** (2026-10-17, the user: "make the textures vary more and more interesting" - Antares and RW Cephei
  looked the same): `starCharacter(k, seed)` in stars.ts, k = the star's place among the STARS of the row (`STAR_NO` in ScaleScene.tsx, `Ball3D.star`; by line number, Sun and Antares with a hole between wore the same one - 2026-10-21; the distance scene still goes by line), in turn cells (huge
  convection cells) / granules / filaments (ridged veins) / swirl (sheared latitude bands), 3D noise on the sphere mixed
  over the texture (`mix` 0.45-0.7), churning with time (`boil`). Cell edges are BENT by fbm first - straight-edged
  cells read as the rejected Voronoi tiles. Never name a GLSL variable `active` (reserved: the stars drew black).
  **2026-10-26 tints + two more characters** (the user: "more variety, change some colours around"): + marble (folded fbm
  ribbons) and flares (dark surface, flickering hot plumes) = six characters; `STAR_TINTS` (five, by the same k) turn the ramp's hue
  (+16 amber, -20 rose, +7 deep, -9 icy), lift saturation and mix an accent into the light end - `starLook(kelvin, k)`, also used by
  the glow and the flat stand-in (STAR_NO). Three red supergiants now come out crimson-rose / orange / pure red.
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
- **`flyleft` opening** (2026-10-13, the ring video): a third `hook.opening` value - the Fly in entrance mirrored, the first
  object starts wholly off the LEFT edge (`Tour.fromLeft`, `enteringCam`). Fly in / Static unchanged (snapshot-tour identical).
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
- **`| nojets`** on a blackhole line (2026-10-15, `NO_JETS` in parse.ts -> `Thing.noJets` -> look.jets 0 in `drawFor`): the looks hand out jets in turn (quasar 1, ember 0.7) and a jet reads as size. Refused on any other shape. **`| jets`** (2026-10-24, the user: bring back "the light coming out of the black hole" from the ~50k-view black hole video) is the opposite: jets at full strength (1) whichever look it gets; refused with nojets or on another shape. Same day the jets were made VISIBLE: their light had no alpha, so the page's canvas compositing dropped it (the photon ring's old trap) - now gathered in `jetGlow` and given its own alpha after the march; JET_GAIN 1.1 (was 0.3) + a thin bright core (JET_CORE 1.6). The first render showed the far jet DOTTED (march steps longer than the core is wide): core and sheath are never drawn thinner than 0.7 x the step, dimmed by as much (unverified by a render).
- **Cinematic black holes** (2026-12-14, the user: "absolutely crazy textures ... way more detailed", Gargantua / artist's-impression
  references): Look tick "Detailed black hole discs" (`settings.holeDetail`, preset `anki-lineup-blackholes` = crimson's centred big-card
  layout on the violet nebula, hold 1.783 = 41.27 s, Punch glow 40) now sends uDetail **2** (ranking/defeat keep 1 = filaments only). In
  blackHoleShader.ts `cine`: concentric ringlets (noise along log r only, ~38/105 per log unit - finer than that is sub-pixel and vanished),
  flame knots, two spiral arms, dust lanes, contrast pow 1.6, ragged outer edge, see-through gaps; glowing HAZE above/below the disc gathered
  along the bent ray (own alpha; x0.08 over the shadow so it stays black - first try fogged it); twisting two-strand jets (a tube POSITION -
  the angle round the axis is noise on the axis and drew beads); a hue-keeping tone map by the brightest channel + 1.3 saturation (per-channel
  ran everything grey-white); rim glow x0.25 (grey smudge). Every look seen at least `CINE_TILT` 84 deg from face-on (Planets3D).
  Same day, round 2 (the user: "bigger so there is more to see, background simpler but with movement"): preset arriveFill 1.15 (the
  engine now allows up to 1.3 - over 1 a black hole's faint outer disc runs off the sides; with the info-box/bigCard look a hole is
  framed by its WHOLE disc, which made them small), plain `stars` at brightness 100, and **`settings.skyMove`** (Look tick "Moving
  sky", off by default): the sky picture turns `SKY_MOVE.turn` 7 deg and pushes in 12% per 30 s, from 1.32x so no corner shows.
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
  **A crater line with NO colour wears a WORLD** (2026-10-19, `CRATER_WORLDS`, the user: eight grey Moon balls
  "the same thing every time"): the k-th crater by SIZE (`craterLookIn`, so page, runner and row agree in either
  direction) gets the k-th map + colour - Moon grey, Mars rust, Callisto icy blue, Ganymede-ground sulphur yellow,
  Triton pink, Mercury tan, Europa pale ice, Pluto peach. `look.ground` is in the recipe. A typed colour keeps its
  style's map. io.jpg is NOT used: its seam drew a hard line down the ball.
- **Orbits in distance videos** (2026-10-30, today.txt `ORBIT: yes`, setting `distanceOrbit`, page tick; no line = off; the user: "the planets actually
  orbit the sun ... and it also shows the line of orbit"): `spotsAt` in distance.ts turns every spot round the hub, at its fan angle the moment
  its line connects, anticlockwise, already turning while it flies in (spirals in); lap `DISTANCE.orbit` 16 s for the first, x line length ^1 after
  (inner faster, NOT real speeds). The camera fits where things are NOW, and there is NO last pull-back (eight orbits never fit; Neptune went half off
  the edge) - it stays on hub + newest. Each orbit = a faint ring round the hub at the object's on-screen radius (ladder included), fading in with
  its line. Distance labels flip when a line points left. The hub's name now goes under/beside the hub when a line runs through it (all distance
  videos). `--stills` now works for distance videos too.
- **`galaxy` shape in SIZE videos + the `ly` unit** (2026-10-24, the galaxies-to-scale video): `Name | 152000 ly | galaxy |
  spiral|barred|elliptical|irregular [| colour]` - galaxy.ts's painted picture (the distance videos' own), `FlatGalaxy` in ScaleScene.tsx,
  flat path (no WebGL). The size is the WIDTH: tipped by `tiltOf`'s inclination (box height = cos(incl) x width) but NEVER turned in
  the picture's plane, so it stays as wide as the number; it spins in its own plane (28-42 s a turn). `GALAXY_KINDS` now live in parse.ts
  (distance.ts re-exports). "irregular" is also an icy look (rubble): on a line with the word galaxy it is the galaxy's kind.
  `ly` = 9,460,730,472,580,800 m, shown as typed ("18,900 ly"). The painted disc fades out from 62% of its radius, so what reads as
  the edge is a little inside the box - the same for every galaxy, so proportions stay exact.
- **`structure` shape** (2026-10-26, `src/lib/structure.ts`, `FlatStructure` in ScaleScene.tsx; the universe-zoom brief): `Name | 500000000 ly | structure |  cluster|supercluster|wall|sphere [| colour]`. Painted from POINTS (galaxies) + faint gas, light on transparent, flat path like the  galaxy shape, never shaded like a body: cluster = Plummer swarm with a few big members; supercluster = 16 nodes joined to their 3  nearest by filaments; wall = the same web in a plane seen ~70 deg from face-on and leaned (box `WALL_ASPECT` 2.6x as wide as tall,  never turned); sphere = a HORIZON - see-through ridged-noise web, brighter towards the rim, a glowing shell, no lamp (so not a  planet). Size = WIDTH (a wall's length). k-th structure = k-th `STRUCTURE_PALETTES` (+ variety). parse.ts reads the kind BEFORE  shapes: "sphere" alone is a circle. `verify:parse` covers it.
- **Every video looks different by itself** (2026-10-24, the user: "change the textures around a bit so we don't have the same ones every vid"): `TourOptions.variety` = a hash of the BANNER (`varietyOf` in scene.ts, 0-839; no banner = 0 = as before, snapshots identical). Every look handed out in turn starts that many steps along: black holes, cosmic, galaxy palettes + shapes (layout.ts), star characters + plain-sphere surfaces (ScaleScene.tsx). Craters and real planet textures are NOT shuffled. Galaxy shapes per kind: irregular clouds / starburst, spiral flocculent / ringed, barred four-arm / stretched, elliptical shells (0) / jet (2) - radio LOBES (1) only when the line's note says lobes (else they read as size).
- **Layout 'Mirror floor'** (`settings.layout: 'mirror'`, 2026-10-18, copied from An-Ki's exoplanet Short): grounded
  (tourOf maps it to stage 'grounded'; `look.mirror`), no ground line drawn. ScaleScene cuts the objects layers at GROUND_Y and
  reflects them with Chrome's `-webkit-box-reflect` (the FINAL pixels, so 3D, holes and Punch's rim all mirror with no second
  drawing), mask fading from `MIRROR.top` 0.5 to nothing `reach` 620 px down, then a `backdrop-filter` blur (12 px) over the floor.
  Glued captions stand ABOVE their objects on it (anchored by `bottom`). Measured: 7-planet 33.5 s video rendered in 109 s.
  It also sets `TourOptions.firstSame`: the first object arrives at `fill` like the rest, not FIRST_FILL 0.8 (an 80%-wide Moon put
  its label under the white bars). Preset `anki-rings-copy-10`: 10 objects, 2.5 s slide + 1.5 s hold = 4.0 s = 8 beats at 120 BPM, fill 0.6, 45.3 s.
  `boxHeight` (hook.ts) wraps the bars' words with per-letter widths (`letterEm`, erring wide) - letters x 0.58 counted a
  two-line title as one and the hook line hung hidden behind it.
- **A colour on a sphere3d line TINTS its texture** (2026-10-18, `Ball3D.colour`, `tintOf` in ScaleScene): normalised so the
  brightest channel is 1, multiplied into the material colour with Punch's tint - the bands stay, in that colour
  (`HAT-P-67b | ... | sphere3d | jupiter.jpg | #ff6a3d` = a red-brown Jupiter). No colour = unchanged.
- **`hook.instantCaption`** (2026-10-15, Hook panel "Caption already there", default off): the caption belongs to the newest object to have SHOWN UP (`seen`/firstSeen), in full - final number, no fade, no count-up - from its first frame on screen, like An-Ki's labels. Off = captionAt as before.
- **`hook.followCaption`** (2026-10-15, Hook panel "Caption moves with its object", default off, implies instantCaption): EVERY object that has shown up carries its own caption (`captionLines`), hung JUST UNDER the object's bottom edge (the arrival gap x the scale), centred on it, scaled by its on-screen width / arrival width (`FOLLOW.most` 1.6, hidden when the name < 10 px) - so a huge object sliding in has its label in the bottom-right corner, cut off, never on the object ('Satur...'), and it shrinks with it when parked; at arrival exactly where the fixed caption is. Scaling round the object's CENTRE with the cap put the label on the planet in big jumps (first try, same day). The FIRST object's label appears, in place, the moment its object has slid in (its hold start) and only moves once its hold ends (`firstHoldEnd`). Like An-Ki's labels. Quiet look (same day, the user: "the viewer should focus on the object, not the text"): `captionLines(..., quiet)` = every line WHITE, `FOLLOW.text` 0.5 of the fixed caption's size, a soft dark shadow instead of the glow, hung `FOLLOW.gap` 18 px under the object's box (a black hole's lensed glow can still reach under it).
- **Rocky worlds (moon/mars/mercury textures) get more to look at** (2026-10-16, `ROCKY` in Planets3D.tsx; the user: the Moon/Mars opening was "kinda boring"): bump relief from their own map (0.7-0.8 - at 2.2 the night side lit up and the Moon read flat), one turn per 14 s instead of 30, and Mars a thin orange atmosphere shell (fresnel, sunlit side only). Glued captions are 0.6 (was 0.5) of the fixed size, heavier weights, a crisper shadow.
- **A huge step UP in the slide style slides the new one's EDGE in** (2026-10-16, `SLIDE.revealOver` 20x in slideCameras): centred on its own giant size, UY Scuti (909x the Sun) started hundreds of screens off the right, the Sun was shoved off the left and the screen was BLACK ~1.1 s. Now its edge comes in from just off the right as a curved wall and the one before glides to its parked spot in front of it, shrinking. Steps under 20x unchanged; verify:slide passes.
- **2026-10-17 wider text**: `TRACK` (em) on every caption line in ScaleScene.tsx, counted by `textWidth` so fitCaption still keeps lines in the frame; `BAR_TRACK` 0.04em on both white bars, counted in `boxHeight`. The FIRST glued caption now comes in WITH its object (seen frame, scaled), held back only for @zoomfrom.
- **2026-10-17 first slide grows** from `SLIDE.entryFrom` 0.3 of its size on the slide curve (one size all the way read as "a screenshot"; fly-in only, not Static or @zoomfrom).
- **2026-10-17 slide fixes** (the user: big jumps "teleport", the first planet "just sits there", textures need OBVIOUS movement): the edge-first slide (>20x) measured a black hole with its whole disc (`pad`) where the hold uses `framedPad`, so M87*/Sgr A* ended 616 px off centre and snapped - both now use `halfAt` in slideCameras, and the slide starts where the hole waited. `settings.slideEmpty` (0-2 s, default 0.2 = SLIDE.empty; Camera step slider) - anki-rings-copy sets 0 + Fly in, so the first object is sliding at frame 0 and every move is on the song beat with the song at 0:00. Turns: globes 10 s (was 30), rocky 10 (14), stars 10-16 s (40-80), Earth 16 (60), rings 30 (150).
- **Every Earth is drawn in detail** (2026-10-15, `withEarth` / `EARTH_MAP` / `EARTH_SIDE` in ScaleScene.tsx): a sphere3d wearing earth.jpg (or 2k_earth_daymap.jpg), no rings, goes through the @zoomfrom body's per-pixel `faceShader` - 8k day map, its own clouds, city lights, ocean glint, blue limb - turned so Africa/Europe (10N 20E) face the camera mid-hold, one turn per 60 s. Needs earth-clouds.jpg; without it, the plain ball as before.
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
- **Beat sync, stage 3** (2026-10-12, `settings.beatSync` {on, bpm, offset, arrivals, end}, `BeatSyncPanel.tsx` under
  the camera): one beat NUMBER per object in arrival order -> `TourOptions.arriveAt` seconds (`beatTimes` in scene.ts).
  ONE timing path: arrivals are the ordinary ends of the entrance / travels, only leg lengths change (`beatHolds`): a travel
  keeps its own length where the gap allows, the hold before it takes the rest, never under `BEAT_HOLD_SHARE` 0.4 of the
  gap. With @zoomfrom the DIVE is stretched to the first beat (zoomHold kept). `end` = last second: the pull-back shrinks
  first (to 1 s), the last hold takes the rest; stretch goes on the last hold only. Travel style only (greyed in slide).
  No music file needed - the user adds the song at upload. **`zoomKeep`** (Hook panel, off): the @zoomfrom body never
  fades (bodyWindow = never, implies zoomBack); with Everyone in view the arrival shots of things too big to sit on it
  also frame the body whole (`arrivalCamera`). Both off = snapshot-tour byte-identical.
  Short holds: the caption's count-up finishes within `COUNT_SHARE` 0.6 of the hold (a 0.83 s beat hold showed
  7,767,392,712 for 9,000,000,000 at full strength); holds of 1.5 s and more are unchanged.
- **Beat-placed last pull-back** (2026-10-12): `beatSync.pullAt` (beat) + `pullBeats` -> TourOptions `pullAt` (s) +
  `finalMove`: the last object holds until pullAt, the pull-back lands on a beat, the still runs to `end`. Both left out = as before.
- **`beatSync.holdBeats`** (2026-10-13, the universe video): every hold is that many beats and each travel takes the REST of its gap
  (never under `BEAT_TRAVEL_SHARE` 0.3), so beats given out by orders of magnitude make big jumps visibly longer. Left out = as before (snapshot-tour identical).
- **`body:<file> small`** on a ring (2026-10-12, orbit rings): the planet in the middle drawn at `BODY_SMALL` 0.1 of the
  outer width, deliberately NOT to scale (true size in an orbit is far under a pixel); no parser note, instead the
  caption gets "· <Planet> not to scale" after the typed note (`smallBodyCaption`, name from the file by `bodyName`).
- **Layout 'One inside the next'** (`settings.layout: 'nested'`, 2026-10-14, the user: "like the video i showed u ... in the
  middle and then zoom out into each other"): every object on ONE centre (placeRow returns x = -w/2), so a move is a pure
  zoom. `nestedAlpha` (layout.ts, numbers in `NESTED`): only the held object shows; on a move the one left dissolves (late
  in the travel, or once it is a dot under 20 px) and the next comes in (early in the travel, but only once it is under
  2.6 screen heights, or it floods the frame). Bigger drawn first, so the shrinking one stays on top. The 3D layer is one
  picture, so it takes the strongest fade of its globes. Travel style only; scene.ts maps it to stage 'centred' + `nested`.
  Off = snapshot-tour byte-identical. Measured on the 12-object universe video: longest empty screen 0.43 s.
- **`settings.turn`** (Look step tick "Plain spheres turn", default off, 2026-10-14): every plain `circle` sphere's
  surface turns on the spot, one turn in `TURN_SECONDS` 24 s, every other one the other way - a CSS rotate of the
  SphereSurface canvas; the shading and rim light stay put, so the light stays upper left. From the frame number.
- **`cosmic` shape** (2026-10-14, `src/lib/cosmic.ts`, `src/video/cosmicShader.ts`; the user: "not a solid sphere ... vibrating
  colours, doesn't have to be realistic, just as catching as possible", after An-Ki's universe Short): `Name | size | cosmic |
  <colour>` (also `neon`). Neon line-work on one camera-facing square, the k-th cosmic object in the row wearing the k-th of
  burst / wire / web / rings, hue shimmering either side of the colour and PULSING ON THE BEAT (`look.beat` from beatSync's bpm
  + offset; measured 18 ms after each song beat). Size = the shape's diameter; glow reaches COSMIC_REACH 1.35. Fades one by
  one in its own shader (`uAlpha`) for one-inside-the-next. Dimmed while flying in screen-sized (a near-white one flooded the
  frame). **draw-worker.mjs must list it among the GPU shapes** - without `gl: 'angle'` the shaders ran on the CPU (>10 min
  instead of 59 s for 56 s of video).
- **The caption fits itself** (2026-10-14, `fitCaption` in ScaleScene.tsx): the size line never wraps and shrinks to the
  frame's width (a 23-digit km number ran off the right edge, so the number on screen was WRONG), and the name shrinks
  (to 60% at most) when name + size + note + comparison would run past 24 px from the bottom. Measured with a canvas
  during render, so preview == export. `npm run today -- --first` renders 1 s planned as the whole video + frame 0 PNG.
- **`npm run today`** (2026-10-10, `scripts/today.mjs` + `src/lib/today.ts`): makes the day's video from
  `scale-maker/today.txt` (`BANNER:` / `HOOK:` / `PRESET:` then `OBJECTS:` and ordinary lines). Checks
  everything first and STOPS naming the today.txt line (parse problems, any parser NOTE - a note is
  the app guessing - a size with no unit, a missing texture, 8-12 objects (the user's rule; the parser also
  caps at 12). Then asks (or `--accept-steps` / `--accept-rounding`) about steps under 1.35x and sizes
  the caption would ROUND (it drops decimals from 100 up: 304.8 m shows as 305 m). Loads the preset,
  writes preset + banner + hook + paste into the saved settings through the engine, renders with the
  SAME tour/look as the page (`src/lib/scene.ts`, shared with App.tsx), then reports the MP4's
  ffprobe length and, per object at mid-hold, its box, caption, white-bar overlap and how much of the
  box is really drawn in a frame pulled from the MP4 (saved in `output/<video>-check/`). It never
  writes today.txt and never fetches anything. Needs the engine running.
- **`npm run log`** (2026-10-15, `scripts/log.mjs`): the results log `results.csv` (git-ignored - their view
  counts; the repo is public). `--new --topic ... --demand N` adds a row for the NEWEST MP4 in output/ (slug = its
  name less date/time, title = first line under TITLE in `output/<BANNER> - title and description.txt`, objects =
  today.txt's object lines less @zoomfrom, duration = ffprobe); `--slug s --views-48h ...` fills given columns only,
  refuses blanks, no match or several matches; `--report` = table + median + Spearman (8-row minimum), no advice.
  Untouched rows are written back byte for byte; a `.bak` of the previous file is kept. Every figure comes from the
  command line or a file on disk - never invent one.
- **DISTANCE videos** (2026-10-19, copied from ZENITH SPACE's "How far is our nearest galaxy" Short; `src/lib/distance.ts`,
  `src/video/DistanceScene.tsx`, `src/lib/galaxy.ts`, `scripts/today-distance.mjs`): a paste with a `@from Earth | sphere3d | earth.jpg`
  line is a distance video - `Name | 384,400 km | sphere3d | moon.jpg`, distances in km / AU / ly with million/billion words,
  SHOWN AS TYPED ("ly" written out). Hub left, each object flies in, a yellow line draws out to it, the distance fades in along
  the line (bigger on longer lines, never over 60% of it), the camera pulls back to fit everything shown, fade to black at the end.
  **Lines and objects are NOT to scale** (the user's call: "like theirs"): line i = 300 x 1.55^i world px (the user: "farther away from each other ... for dramatic effect"; on screen a ladder keeps the near ones off the hub, objects never under 62 px); angles spread evenly over
  +-62 deg, each new line in the free slot farthest from the taken ones (`fanAngles`; a fixed list put a label over a star).
  ScaleScene hands any scene with `distance` to DistanceView. Globes/stars/holes are the size videos' Planets3D (holes: whole disc
  = the drawn size, jets off - a jet ran over the title); `galaxy | spiral|barred|elliptical|irregular` = painted from noise in a
  canvas (name-seeded, tilted/turned by CSS); `spacecraft` = an SVG probe. today.txt: optional FOOTER: and STEP: (s per object, default
  3.2), PRESET ignored; settings `distanceFooter` / `distanceStep`. **CONNECT: + END:** (settings `distanceAt` / `distanceEnd`) give the second
  each line connects + the length, so the lines land on a soundtrack's own sounds: ZENITH's track has a high sweep at every connection
  (found by a 6 kHz high-pass peak search: 2.22 5.07 10.03 12.84 16.44 22.87 26.41 31.35, END 35.69); their 8 = our 8. Measured: 8 objects, 31.4 s, rendered in 49 s.
  **`| note:...`** works on distance lines too (2026-10-20; it was silently dropped, and refused on galaxies): cut off first like a
  size line's, drawn small in yellow while that object is the newest (fades as the next flies in), on the side AWAY from the hub. A name
  now goes UNDER an object that is below the hub - its line comes from above and ran through the name ("4.2465 light-years" over Proxima).
  **Bigger, readable** (2026-10-20, the user: "farther apart but bigger so u can actually read the names"; "keep them spaced out"): eight
  readable objects never fit one frame, so `cameraAt` frames the hub + the newest `keep` 2 only, and `finalAt` 2.9 s after the last one
  starts pulls back (`finalMove` 2 s) to everything. `fit()` counts what is DRAWN (MIN_PX 92, the ladder, names) - it did not, and the ladder
  pushed Sagittarius A* into the title. drift 0.006 -> 0.002 (it shrank the end shot 22%). fan 85, grow 1.32, names >= 27 px. Each name takes
  above/below, whichever is clear of objects and names already placed.
  **2026-10-23 (galaxies, the user: "bigger", "distances between them bigger", "the camera should actually change ... like in the vid"):**
  each shot frames the hub + ONLY the newest (`keep` 1), so it zooms out a little and swings to every arrival; galaxies 400 world px,
  never under `GALAXY_MIN_PX` 150. Same day, "a clearer difference between them": the end shot is ALL ladder (it never fits), and
  the ladder now GROWS - `ladderFrom` 300 px x `ladderGrow` 1.14^i (an even ring drew every line the same length) - and `fanAngles`
  goes up/down in pairs, the NEAREST pair steepest (`fan` 85) to the farthest flattest (`fanFlat` 14), so long lines get the frame's
  width. fit() falls back to the scale where the farthest one is just on the ladder, NOT 0.001 (the centre is divided by it - the
  pull-back swept everything off screen). Names and notes take the first of several spots, slid sideways, clear of objects, names and
  every LINE (`pick`; outward from the hub first); writing that drifts under the title fades (`clearOfTitle`). Galaxies turn every 28-42 s (was 90-150). Check script idea: positions
  and edge gaps per second from distance.ts alone.
- **Two-part videos** (`settings.secondPart`, 2026-10-25, copied from An-Ki's "How Big is the Outerverse"): the first
  `first` objects play with every other setting (e.g. Mirror-floor slides), then the video CUTS (at the first part's tour
  end) to a second part that opens on the first part's LAST object (hold 0, same arrival size) and zooms out one inside
  the next (`secondPartOf` in scene.ts; `part2` in SceneProps -> `TwoParts` in ScaleScene.tsx = two Remotion Sequences, the
  preview's sound outside both). `arrivals`/`end` are WHOLE-video seconds; every part-2 hold is `hold`. `snap` = An-Ki's
  move (`snapEase`: two ease-outs - the old one whips away, the middle passes in black, the next brakes in); with x1e6 size
  steps it measured gone +0.30 s / black 1.0 s / in view +1.30 s of a 1.95 s move (An-Ki 0.15 / 0.85 / 1.0). Look step
  "Two parts" tick. Off = one part, unchanged. LEFTOVER TRAP: it stays on for the next video until unticked.
- **The snap move, frame by frame** (2026-10-25 2nd round, An-Ki's 31.0 s jump at 10 fps): `snapPhases` in layout.ts - the old
  level shrinks to a 6 px dot by 13% of the move, the dot lingers to 2 px until 28%, gone by 33%; black; the next APPEARS at 56%
  ~2.2 screens wide (faded in by 64%) and brakes into place, with `snapBlur` (up to 26 px, only on the arriving one) clearing as
  it settles; the caption leaves within 0.07 s of the move starting. Measured: gone T+0.57, black to T+1.13, settled T+1.95
  (An-Ki ~0.6 / ~1.1 / 1.9). The music has NO hit at the jumps (strongest onset scattered -0.1..+2 s) - the tie is the steady 4 s.
- **Pairs** (`settings.pairs` {on, seconds, titles, times}, 2026-11-05, today.txt `PAIRS: ASTEROID, MOON, ...` + optional `PAIRTIMES: 0 6.04 ... end`; copied frame by frame from An-Ki's "Smallest Vs Largest!" V4DmNPQT2yE, 830k views): every two lines AS TYPED = one ordinary short TRAVEL tour on its own scale, a CUT to the next (`pairsOf` in scene.ts, `PairParts`/`PairPart` in ScaleScene.tsx). Small one pops 73%->100% in 1 s and holds, then each object follows its OWN camera on curves measured off their star pair (`pairCameras` in layout.ts): the small one zooms round one fixed point 29.5% across, the giant's edge comes in with its curve showing for ~2 s - NOT one scale during the move, exact once landed (the user's copy; a true-scale edge is a flat wall until the last moment), yellow SMALLEST x: swaps to LARGEST x: + name + size at the top at 42% of the move. Black, no bars, no notes on screen. Their pairs start on the song's strong hits (6.04 11.56 17.10 22.53 27.98). Off = unchanged.
- **Pairs text** (2026-11-12, the user): BOTH names + sizes are written at the TOP under the yellow SMALLEST/LARGEST line (`PairPart` in ScaleScene.tsx) - the small one's until `swapAt`, then the big one's replaces it; nothing is glued under the objects (`pairCaption` hides the follow captions). A pair with no size record (neutron stars, all ~20-25 km) is typed in solar masses (LIGHTEST/HEAVIEST).
- **Presets `anki-rings-copy-short`** (finalMoveSeconds 2.2 -> 41.27 s; the 4.24 s pull-back looked frozen for its last ~3 s, the user) and **`anki-smallest-largest-milkyway`** (2026-11-12). A render re-applies the today.txt preset, so a sky set by hand in a slot is lost - put it in a preset.
- **`PAIRHOLD: 1.4`** (2026-11-06, today.txt -> `settings.pairs.hold` -> TourOptions `pairDelay`): the small one holds that long and the measured move starts later; left out = 1 s as before.
- **A hex colour on a star3d line** (2026-11-06, `Name | size | star3d | 31400K | #ff5fa8`, `starLook`'s third argument): the whole ramp comes from it, illustrative, not the temperature's. Without one, unchanged.
- **Weights** (2026-11-06, `kg` / `tons` (metric) / `solar masses` in parse.ts, `isMass`, `formatMass`): a mass drives the drawing exactly as a length does, so the heavier thing is drawn bigger in proportion - NOT its true width. Labels in words ("148.19 sextillion kg"; `formatMass` keeps 6 figures). The two units are not converted to each other: only compare like with like, as a pair does. In PAIRS, a pair typed in a weight says LIGHTEST x: / HEAVIEST x: and drops "(Diameter)".
- **Split screen** (`settings.split` {on, first}, 2026-10-30, copied from An-Ki's "Evolution of Life vs Cosmic History vs End
  of Time"; today.txt `SPLIT: same` or `SPLIT: 6`, no SPLIT line switches a leftover one OFF): two ordinary videos on ONE
  screen and clock, cut by a 4 px WHITE LINE (`SPLIT` / `splitPanes` / `paneShift` in layout.ts, panes 958 px). The user's call
  (same day, after a version with topic bars): "treat both these like normal vids just on the same screen" - so NO topic bars;
  each half has its OWN hook line, the normal white bar that drops in and leaves: BANNER = the TOP half's hook line, HOOK = the
  BOTTOM half's (hung at the hook panel's barTop / just under the line). `first` 0 = the same list in both halves, the bottom
  one the other way; 2-10 = the first N LINES AS TYPED on top, the rest underneath; the bottom half always goes the OTHER way (biggest first) (parse.ts sorts the whole list by size, so
  splitOf goes by `order`); today --setup checks each half's steps on its own. Each half is a WHOLE-FRAME SizeScene with its
  centre line at 50%, moved so that line lands on `objectY` and clipped to its pane; objects held to 480 px tall via
  TourOptions.bottom (`splitOf` in scene.ts). Title box/counter/peek/tease off; caption = An-Ki's left block (`paneCaption`,
  PANE_CAPTION) next to the line - above it on top, under the hook bar below. Both halves get the same last shot.
  The 2-12 object limit counts both lists (6 + 6).
  Beats Two parts (ignored while on). Off = snapshot-tour byte-identical. Preset `anki-split-105bpm`: 3 s slide + 1.5716 s
  hold = 8 beats of An-Ki's song (105 BPM), with the cut `data/audio/frownies-lovely-bastards-from-9.505s.wav` object 7
  starts sliding on the beat's entry.
- **`| face:<monster>` on a `circle`** (2026-10-30, the Halloween planets, the user: "put a face of the creature on the planet"):
  goblin / skeleton / zombie / witch / werewolf / vampire / ghost / pumpkin, drawn by `src/video/MonsterFace.tsx` as a 100x100 SVG
  over the ball, clipped to it, shaded upper-left by a dark wash masked to the features. Moves from the frame time: eyes look about
  and blink every 3.4 s, skeleton pupils pulse, vampire blood drips, pumpkin flickers. Refused on any other shape. sphere3d + a bare
  hex FAILS (a colour only tints a texture) - for a plain colour use `circle`.
- **MAGNITUDE videos** (2026-11-03, `src/lib/magnitude.ts`, `MagnitudeScene.tsx`, `HillView.tsx`, `Narrator.tsx`; composition "MagnitudeVideo"): a copy of OutwardAnimates' "Earthquake Magnitude 18" with meteors - energy as an earthquake magnitude on a gauge (left), 12 rungs whose ROLES are fixed by place (`STEP_KINDS`: 4 small ground hits watched by our astronaut from a hill over a city, the 5th flattens the city, space impacts, ocean-boiler, 2 giants melt Earth, Earth breaks). Everything that changes per video is a story file `scale-maker/stories/<name>.json` (`node scripts/impact.mjs --story X --check | --stills a,b | (render)`). **Use the project skill `/magnitude-video`** - it holds the workflow and every trap (17-degree tall frame, camera.up flips, Vite stale files, hidden valley floor).
- **IMPACT videos** (2026-11-03, `src/lib/impact.ts` + `src/video/ImpactScene.tsx`, composition "ImpactVideo"; NOT a size row): "What if X hit Earth?" - Earth (8k map, clouds, city lights on the night side, atmosphere rim) seen from ~13 camera shots cut like Space Journey's white-dwarf Short, small rocks raining in with fiery trails, impacts ON THE SONG'S HITS (`IMPACT_SONG`, 19.67 s cut of that Short), the giant one at 11.10 s (white flash, bar 'WHAT IF:' -> 'Pov:', melt spreading from the impact point, glowing debris cloud). `IMPACTORS`: rock / moon / mars / ceres / vesta at TRUE diameter over Earth's 12,742 km (from memory, unverified). `node scripts/impact.mjs [--impactor moon] [--stills a,b]` (~30 s render, song levelled to -14 LUFS, into output/); page preview at http://localhost:5194/?impact. Traps found: fireballs need depthTest off + a hand-made far-side fade (a depth-tested square cut the dome in a straight line); weld an icosphere (mergeVertices) before displacing it or it draws facets; a body seen from behind needs its map as a faint emissiveMap or it reads as a brown ball.
- **RANKING videos** (2026-11-08, `src/lib/ranking.ts` + `src/video/RankingScene.tsx`, composition "RankingVideo", 1080x1080; preview http://localhost:5194/?ranking, render `node scripts/impact.mjs --ranking [--stills a,b]`): "TOP 11 BIGGEST BLACK HOLES", copied cut for cut from Terminator Kiyotaka's "Top 11 Strongest Domains In JJK" (fanh6kLFUXY): its own 75 cut frames (a cut every beat of VAI SENTAR - NEAR DEATH (slowed), 87.43 BPM), 16-beat title intro, 5 beats per entry (name at the first cut, second line two cuts later), an 8-beat TOP 3 title, a 3-frame white flash (1, 0.66, 0.33) on every block start; Impact writing with a black edge at their measured sizes. Every shot = the entry's black hole (blackHoleShader, uniforms set per frame) from another ANGLE (`ANGLES`: tilt, roll, distance, framing, a move inside the shot), star sky turning with the camera. Masses CHECKED 2026-11-08 against Wikipedia's List of most massive black holes (Holmberg 15A was 40 from memory - really 21.6; APM 08279+5255 disputed, swapped for NGC 6166 28.4). The shader's `uSky` (the whole sky drawn IN the shader, stars + nebula seen along the bent ray on a backdrop plane L = 50 away, so an Einstein ring forms just round the shadow) and `uDetail` (fine filaments in the disc) are on ONLY here - 0 in size videos. Song = the Short's own audio as WAV in data/audio (Content ID risk).
- **`orbiter:<file>` on a ring + the measuring grid** (2026-11-20, the user: "put the planet into the orbit" + "a scale with a z and x axis in the background ... so each planet is actually being measured"): `orbiter:mercury.jpg` puts a planet ON the ring (mid-band), `ORBITER.share` 0.06 of the width, NOT to scale, one lap per 26 s from the front lower right (`orbiterAt` in ring.ts, shared by Planets3D and FlatRing); the caption gets "<Body> and <Planet> not to scale". `settings.measureGrid` (Look tick, off by default; `MeasureGrid.tsx`): a perspective X/Z floor through the measured object's centre line, under the objects, origin at its LEFT edge, X axis pink, Z axis cyan, lines at 1/10/100 x 10^n m cross-fading with the zoom (exact scale along z = 0), numbers in the typed unit, never negative. Fixed the same day: a sun/star `body:` was never self-lit (the test read the URL, not the file name - `isStarFile`).
- **Ruler look + preset `anki-venus-to-sun`** (2026-11-20, copied from An-Ki's "Planet Size Comparison: Venus to the Sun" UqKB1mFbOmM, 110k views; song = its own audio in data/audio/anki-venus-to-sun.wav, 25.09 s, no beat): `settings.measureRuler` (`MeasureRuler.tsx`) = a STILL ruler at x 82 (10 sections, half + tenth marks, 736 px tall) on a white ground line at GROUND_Y, drawn OVER the objects, and the caption as a yellow 72 px NAME + white 44 px size standing on the held object's top edge (captionAt fades). `hook.barStays` = the title bar stays all video, 46 px writing, black above it (TITLE_STAYS). Preset: mirror floor, travel, keep 1, static opening, even light, beat sync at 60 BPM so arrivals are SECONDS (0,3,...,21), pull-back 22.29 -> end 25.10. A preset that leaves out `hookLine` and sets more.hook.hookText false = ONE bar (today.mjs keeps it off).
- **2026-11-21 ruler-look polish** (the user: smoother moves, a banner animation, better textures): `hook.barStays` banner ANIMATES in (`StayingBanner` / `BANNER_IN` in TitleBox.tsx: bar opens from the middle 0.05-0.6 s, words settle from wide tracking 0.3-0.95 s, yellow underline draws in 0.55-1.25 s); `settings.softLight` (Look tick; `SOFT_LIGHT` strength 2.3, ambient 0.75 - a dim, never-black night side; evenly lit washed Europa to white); preset anki-venus-to-sun holds 1.1 s so each move takes 1.9 s of its 3 s. App.tsx's preview memo now also watches evenLight / softLight / turn / holeDetail / layout (they were missing - ticking them did not redraw the preview). eros.jpg shows a polar swirl on a sphere - use mimas.jpg tinted.
- **`| surface:<marble|banded|cratered|swirl|cells|spotted>` on a `circle`** (2026-11-03, Saturn's/Jupiter's small moons): picks the ball's surface instead of the one handed out in turn (in turn gave a rock gas-giant BANDS and another TILES). Refused on other shapes.
- **`| norings` on a `sphere3d`** (2026-11-03): no rings even where the NAME finds a ring picture (any object called Saturn gets saturn-ring.png). For Saturn "without its rings" next to a bigger planet - the rings (2.27x) would read as a size.
- **`backdrop: 'halloween'`** (2026-10-30, `src/video/Halloween.tsx`, Look step "Halloween night", presets `"background": "halloween"`):
  purple night sky, full moon (a witch on a broom crosses it every 12 s), 7 flapping bats, fog, a graveyard with a crooked tree and
  a black cat whose tail swishes - all SVG from the frame number, fixed to the screen, NOT dimmed by backdropBrightness. With Size
  number off, a glued caption's note is drawn bigger (54 instead of 36) since it is all there is under the name.
  It also spells HAPPY HALLOWEEN in the sky ONE LETTER AT A TIME (`HALLOWEEN.words`): first at 3 s, last 1.2 s before the end
  (from useVideoConfig's length), evenly between - ~2.9 s a letter in a 42 s video - each popping in with a glow flash.
- **Stills, never a video** (2026-10-30): `npm run today -- --setup --stills 0,100,515` draws those FRAMES as PNGs into
  git-ignored `data/stills/<stamp>/` (`POST /api/stills` -> `makeStills` in render.js -> `server/still-worker.mjs`, through the
  same junction as the export). Writes nothing to output/. This is how a drawing change is checked.
- **`scripts/verse-pictures.mjs`** paints assets/objects/megaverse, gigaverse, hyperverse, omniverse, the-box, outerverse.png -
  An-Ki's later levels are FLAT illustrated discs with glowing rims (and a wire cube), so they use the `image` shape. Pictures
  get no object-colour CSS halo any more (it was cyan round everything); Punch's glow pass smears fine dots - keep it ~45.
- **`hook.captionPlace: 'topLeft'`** (Hook panel "Caption top-left"): An-Ki's left-aligned block (name bold, note thin,
  3 lines, `TOP_LEFT` in ScaleScene.tsx). With "Size number" off the comparison line is hidden too (it is a size).
- **"Evenly lit"** (`settings.evenLight`, Look step, off by default; 2026-10-25, the user: "glowier, more vibrant, like the video"):
  3D globes get EVEN_LIGHT (fill 3.5, lamp 1.6 - measured: An-Ki's pale CMB sphere averages 226/234/203, ours 212/229/207; at fill 1.15 it was a grey 136/144/134) instead of the hard Punch lamp - no dark night side - and ring shadows
  drop to EVEN_SHADE 0.25 (uniform `uShade`; at 0.85 the band went pitch black on an evenly lit globe). With the caption
  top-left, centred objects may grow down to BOTTOM_CLEAR (84% of the height, `Stage.bottom`) instead of stopping above
  the under-caption.
- Slides may now be up to 5 s (`slideSeconds`; was 3). `micro` is now in the export's GPU-shape list (draw-worker.mjs).
- **`scripts/verse-textures.mjs`** makes cmb.jpg (HIGH-KEY like the Planck map An-Ki uses: mostly white, pastel gold/sky-blue worm blobs), cmb-blue.jpg (leaning blue-white), cmb-dark.jpg (royal blue, orange blobs with a thin DARK outline), megaverse/hyperverse/omniverse/outerverse.jpg and
  verse-ring-blue/orange.png (fixed seeds, no credit) into assets/textures. Not part of fetch-textures yet.
- **`settings.skyTint`** (2026-11-25, presets `more.skyTint`, hex or null): the layer that dims a picture sky (`backdropBrightness`) is that colour as a radial glow round the middle instead of black - a faint coloured sky. Only shows when brightness < 100. Presets anki-rings-copy-card-milkyway (Milky Way 80 + violet #6a2ab8), -ember (#8a2a0c), -deepblue (#2a34a8). The Milky Way at 60 reads as plain black.
- Settings live in `data/settings.json` via the engine (git-ignored), written atomically
  and merged over DEFAULTS so an older file gains new options. `assets/silhouettes/` is
  git-ignored except its README.txt.
- `scripts/dev.mjs` is the old ranking-maker launcher plus two changes: it reinstalls when
  package.json is newer than `node_modules/.package-lock.json` (so a stage that adds a
  package installs it), and it looks for leftovers with `netstat -ano`, not `-p TCP` -
  that flag lists IPv4 only and Vite often listens on [::1] alone, so a leftover page was
  never found.

- **An-Ki look + lineup** (2026-12-04, after BS3yJwKma4g, 5.1M): `settings.ankiLook` (Look tick "An-Ki look") lights every globe from
  the VIEWER (`FACE_LIGHT`, the detailed Earth `FACE_EARTH`) so the whole map shows with a soft edge, drops the atmosphere shell
  (it outlined every planet), and gives stars a bright rim, +30% saturation, glow x2.2 and no near-black veins (`ANKI_STAR` in
  starShader.ts, `floor` 0.4). Preset `anki-lineup` + today.txt `INFOBOX: yes` = the whole An-Ki layout: the info box now works on
  the MIRROR floor (scene.ts keeps it grounded), ruler, one staying title bar, `LINEUP_CARD` (card 1.2x, from 65.5% across, 345 px,
  level with its object, fades on the last pull-back) and `LINEUP_BAR` (white bar with end ticks under the title, longest round
  length up to 330 px, in the held object's unit). Off = unchanged. Known: the first card shows while its object slides in.

## video-analyser (Video Analyser)

Studies OTHER people's Shorts so their structure can be rebuilt with our own visuals (for
scale-maker ideas). A command, not an app: `npm run analyse -- input/whatever.mp4`. All 7
stages built 2026-10-09; ~8 s for a 105 s Short.

- **Reads only `input/`, writes only `output/<name>/`.** `pickInput` refuses a file outside
  `input/`. Never downloads, never deletes from `input/`, and never makes reusable media (no
  clip/segment/audio export) - descriptions and measurements only. input/, output/, models/
  are git-ignored.
- **ffmpeg is the only hard requirement**; missing = Windows install steps and stop
  (`FFMPEG_HELP`). OPTIONAL: tesseract (text.txt) and a whisper model file in `models/`
  (speech.txt - ffmpeg 9's built-in `whisper` filter, no Python). Missing = everything else still
  made, report.md names it with the one command. **Both optional paths were never run for real**
  (nothing installed on 2026-10-09). Tempo needs NO librosa - the beat tracker is in lib/audio.mjs.
- Each stage is `lib/stages/<name>.mjs`, returns `{ summary, ... }`, collected into
  `analysis.json`; the report reads that and never re-measures.
- **frame-0000.png is the first DECODED frame**, stored size, careful colour (`colourFilter`:
  `accurate_rnd+full_chroma_int`; untagged HD decoded as BT.709, not ffmpeg's BT.601 default).
- **Cuts** (`cuts.mjs`): ffmpeg scene score, a cut = a local peak over 0.3, or over 0.1 while
  2.5x the STRONGEST other frame within 12 - against the median, low-frame-rate footage stretched
  to 30 fps (picture changes every 5th frame) gave 81 false cuts. **Dissolves** have no spike:
  found on 64-px greyscale frames as "middle frame = 50/50 blend of the ends" (blend error / nearer
  end < 0.28, windows 0.25/0.5/1 s). Both shots moving defeats that; 4x4-averaged frames < 0.26
  are listed as POSSIBLE only (a desert shadow sweep scores 0.19 there). **Flashes**: shapes
  survive (correlation >= 0.35 on 2x2-averaged frames) with a >= 1.6x brightness change - listed,
  not counted (only ONE lightning video measured). All transition kinds count in the stats.
- **Contact sheet**: first frame at/after each multiple of the interval, labelled with that
  frame's own time; interval widens in 0.25 s steps past 120 tiles; contact-pages/ (6x4) because
  the whole sheet is unreadable once shrunk for an AI.
- **Sound hits** (`lib/audio.mjs`): librosa-style mel-band flux PLUS plain loudness jumps (dB vs
  the quietest of the previous ~46 ms) - flux alone let hiss drown a low thump. STRONG = 8 dB
  jump within ~50 ms (relative-to-loudest gave a quiet intro none). Hits under -50 dBFS dropped.
  Tempo from the mel flux ALONE by autocorrelation with a 120 BPM prior; reported only at repeat
  strength >= 5 (beats 6.4-8.4, none 1.4-3.4). Cut alignment is judged against STRONG hits and
  always against chance (binomial) - under a voice ~6 hits/s put half of all moments near a hit.
- A per-second voice/music guess (syllable modulation) was built and DELETED: it scored music and
  voice alike. Speech comes only from whisper.

## tiktok-saver (TikTok Saver)

Paste a link, get an MP4, an MP3, or both, saved on this machine. Built for the same
non-technical user as `scale-maker`, so: plain-English labels, plain-English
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
- **Title card + info-box split** (2026-11-21, the Jupiter vs Saturn split): today.txt `TITLE: JUPITER vs SATURN` = settings.intro - a
  card BEFORE the video (`src/video/hook/IntroCard.tsx`: white bar flies in blurred from 12%, overshoots, pushes in, zooms past the
  camera; " vs " in red), `WithIntro` in ScaleScene.tsx puts the whole video after it in a Sequence planned over its own length;
  the length grows by `intro.seconds` (1.8) in App.tsx and today.mjs (and the whoosh moves with it). No TITLE line = off.
  `INFOBOX: yes` (split only, settings.split.info) = An-Ki's "Largest vs Smallest" (BS3yJwKma4g) look: TourOptions `aimX`
  parks each held object 37% across (slide cameras only; the last wide shot stays centred), bigger (`INFO_SPLIT` in layout.ts),
  and the caption becomes a side box from 70.5% across: thin white line, name, size (counting up), the jump from the one
  before, the note. aimX left out = byte-identical.
  Same day, the user: "scratch the banner, keep the small ones up the entire way, faster acceleration and stop, planets inside
  rings bigger": with split.info both hook bars STAY (hook.barStays now also holds the hook-text bar, hookTextAt); `body:<file> big`
  = drawn at BODY_BIG 0.3 of the ring's width, not to scale (caption says so, like `small`); preset anki-rings-copy-pop = 1.6 s
  quartic slide + 3.183 s hold (same 4.783 s cadence).
  2026-11-21 (FROM THE UNIVERSE TO AN ATOM): `INFOBOX: yes` WITHOUT a SPLIT line = the same info-box look on a single
  full-screen video (split.info with split.on false -> tourOf adds aimX, centre 0.5, centred layout; slides only).
  ScaleScene shows the box whenever the tour has an aimX; there a black hole is framed by its WHOLE disc (aloneScale).
  Preset universe-down (Space Song slowed, 0.8 s slide + 0.673 s hold = 3 beats per object, 23 objects).
  2026-11-22 `slideCap` (setting, preset more.slideCap; 0 = off): slides going DOWN are SEEN to zoom at most that many times - the
  one leaving grows by it on its own camera, the new one comes in that much smaller and grows into place (`capped` in layout.ts);
  landings and the last pull-back stay true; no darkRush. universe-down uses 6 (the user: not every jump a crazy zoom).
  2026-11-22 `hook.bannerBig` (with barStays): the banner opens 1.1x in the MIDDLE (40% down), glides up into place 1.35-2.05 s,
  yellow line by 2.55 s (BANNER_BIG in TitleBox.tsx) - the first hold must outlast that (universe-down: first hold 2.76 s).
  Same day: MAX_THINGS 12 -> 30 and today.ts TODAY_COUNT.max 12 -> 30 (the user: "add a bunch more objects"); splits stay at 24.
- **Showcase look** (`settings.showcase`, Look tick, default off; ON in preset `anki-rings-copy-hq` = anki-rings-copy-stars + showcase,
  stars 60, centreLine 0.42 (objects ~25% bigger), Punch rim 35, glow 25; 2026-11-22, the user: "better looking, higher quality").
  Planets3D: `SHOWCASE_LIGHT` (Punch lamp, ambient 0.16 - at Punch's 0.035 the night side was black and the rim drew a grey ring
  round nothing; 0.3 lost the terminator), `SHOWCASE_RELIEF` (bump 0.6 from the map on every rocky/icy texture by name), `SHOWCASE_AIR`
  (fresnel shell: Venus, Pluto faint, Titan, Uranus, Neptune, Jupiter - NOT Saturn: on a ringed globe the untipped shell drew an
  outline). Results cached per texture (`SHOWCASE_CACHE`) or Globe rebuilds its material every frame. ScaleScene: glued captions at
  `SHOWCASE.text` 0.72, note 42 px at 0.95, and the "x% bigger" line dropped when the note already says a ratio (`saysRatio`); in a
  split (not info) the bottom half's caption rises to the pane top as its hook bar lifts out (it sat over every big planet).
- **Drop hit** (`DROP: 17.0` in today.txt, several allowed; `settings.dropHit` {on, at}; no DROP line switches a leftover off;
  `src/video/DropHit.tsx`, 2026-11-22, the user on Kordhell's "Murder In My Mind": "some kind of line flying vertically over the
  screen which shoots it forward, to highlight the big drop"): over the WHOLE picture (wraps ScaleScene, so split halves too), at
  each time: a white-hot line with a cyan glow flies DOWN the screen (`lead` 0.12 s before the hit, crossing the middle on it,
  `sweep` 0.24 s), the picture is pushed to 1.09x in 0.07 s and settles over 0.6 s, a 0.38 flash, 34 zoom streaks rushing out.
  Times are VIDEO seconds (the song starts at 0). That song's drop measured at 17.00 s (bass -48 -> -10 dB after a short silence).
- **`| orbit` / `| moon:<file>` on a sphere3d** (2026-11-22, the user: "put the planets into orbits"): a thin glowing orbit round the
  planet with a moon riding it (its picture, or a small glowing dot for `orbit`). Drawn as a RING of `orbit-line.png`
  (`scripts/orbit-line.mjs`, made by fetch-textures too) via `ORBIT_DECO` in layout.ts (1.4-1.8 radii, tilt 16 - at 72 it read as a
  white frame and its bottom ran through the name), so it is laid out, framed and passes behind the planet like rings; the planet is
  NOT tipped with it (`orbitDeco` in Globe). `OrbitMoon` in Planets3D: one lap in 9 s. NOT to scale - the caption appends "Orbit not to
  scale" (`orbitCaption` in parse.ts). Refused with rings: or on other shapes.
- **Showcase text, 2nd round** (same day, "all white, bigger name, smaller fun fact"): `SHOWCASE_TEXT` in ScaleScene.tsx - glued labels
  name 0.95 / size 0.6 of the fixed caption, note + comparison 30 px; the split's block name 62 px, size 30 white (was gold), note 25.
  **2nd version, same day** (the user sent YouTube Short 9cgjm24xoZ4 - "kinda like in this one", measured frame by frame at its Europa ->
  Moon switch, 4.6-5.4 s): the line is a VERTICAL beam that appears at the LEFT edge `lead` 0.45 s before the switch, swells, then
  SWEEPS left to right across the frame in `sweep` 0.4 s (speeding up), white core + soft glow ~30% wide. The drop keeps the push
  forward (1.08), a 0.3 flash and streaks. `DROP: 17.0 every` = the beam (no push) also at the start of every travel/slide leg after
  the drop - worked out in SizeScene from its own tour (`hits`), so it follows the camera. A split wraps at the top level instead.
- **Split with the travelling camera** (2026-11-22, the Ice Giants 2-in-1, the user: "the 2 videos dont have to wait for each other",
  "i dont want it to go right and then zoom ... do that at the same time so it looks cleaner, which would also make the video shorter"):
  preset `anki-split-travel-hq` = anki-rings-copy-hq with moveStyle travel, travelSpeed 1.6, hold 1.4, pull-back 2.5 s. Each half's
  moves take as long as its own size jumps, so they move at different moments (43.3 s -> 31.9 s). TRAP fixed: the halves inherited
  `hook.instantCaption` (names the newest object SEEN) - with travel the small ones are dots beside the big one long before they
  arrive, so the bottom half said "Larissa" from 18 s. `hookFor` in SplitPanes now turns it off. Uranus: use `uranus-bands.jpg`
  (uranus.jpg is a featureless cyan ball); Showcase's air matches both.
  **3rd round** (the user: "the song doesn't need to stop for the switch thing ... cleaner and less laggy"): DropHit now renders the
  SAME element tree at every frame - the first versions returned the bare picture between hits and a wrapper during them, so React
  remounted the whole scene (the preview's <Audio> restarted, the WebGL canvas reloaded) at every hit. Never make a wrapper that
  appears/disappears round the picture over time. Also: no streaks, no mix-blend-mode, flash 0.12, push 1.05.
  **4th round** (the user: "you don't need to force a line at 17 sec - make it so there is a switch every time you want a line ... not
  every one the same time but the lines consistent"): a DROP now also MOVES a switch onto it - TourOptions `switchAt` (scene.ts sets it
  from dropHit.at), `switchHolds` in planSlide: the last object arrived by then (with at least SWITCH_MIN_HOLD 0.8 s) is held until
  that moment. Slide style only. Gravity video: Pluto held 4.4 s, Titan slides in on 17.0. anki-rings-copy-hq's pull-back now 2.2 s.
  **5th round** (the user: "use a bit smaller beat drops so it doesn't wait on one planet too long ... after the first big one make the
  others come faster"): today.txt `SWITCHES: 6 11.5 20.68 ...` (more switch moments, needs DROP; the last can be the pull-back) and
  `DROP: 17.0 every slide:1.4` (slides from the drop on take 1.4 s) -> dropHit.switches / .slide -> TourOptions switchAt +
  `slideAfter` {at, seconds}; switchHolds walks per-slide lengths and may set the LAST hold (pull-back) too. Kordhell "Murder In My
  Mind" = 120 BPM; bass hits after the drop at 17, 19, 20.68, 23, 27, 28.68, 31.02, 33, 35, 36.68, 39 (accents before it: 4.06 8.06
  13.06). Gravity video: 38.0 s.
