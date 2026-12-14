# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

# Scalecraft

Space size-comparison Shorts, 41.27 seconds (anki-rings-copy-card, 8 objects, no DROP/SWITCHES), rendered from today.txt.
6,630 subscribers, 4.58M lifetime views, 153 videos as of 24 Nov 2026.

## Render rules

- PRESET: anki-rings-copy-card (star sky at 60, showcase look, fact-card captions,
  2.2 s final pull-back = 41.27 s). Never edit anki-rings-copy - older videos use it.
  anki-rings-copy-stars has a 4.24 s final pull-back that reads as frozen for about
  3 s, and lacks the showcase look and fact-card captions. Do not use it.
  anki-rings-copy-short has the 2.2 s pull-back but a PLAIN black sky and no showcase
  or fact cards.
- 2026-12-04, the user: "make our videos more like [An-Ki Scale] from now on" - the look to use is PRESET: anki-lineup
  with INFOBOX: yes (same 41.27 s timing and arrivals as anki-rings-copy-card; mirror floor, ruler, scale bar, info card,
  front-lit planets). Keep black holes off the mirror floor.
- Normal video: exactly 8 objects. SPLIT: a split takes 2-10 on top and up to 24
  lines in total - the number after SPLIT: is how many go on top, the rest go
  underneath.
- Arrival times are 3.00, 7.78, 12.57, 17.35, 22.13, 26.91, 31.70, 36.48 ONLY
  when there are no DROP or SWITCHES lines. Those lines move the arrivals, so the
  standing format uses neither.
- Every step between objects at least 1.35x. First step under about 15x - this is
  my rule and is not enforced anywhere (the loader only asks about steps under 1.35x).
- Ring syntax gives every parameter its own pipe:
    ring | 0.95 | #6bd4e8 | tilt:80 | faint | body:uranus.jpg 50724 km
  tilt must be 5 to 80. 85 is rejected.
- sphere3d takes a texture filename, and may also take a hex which tints the
  texture - mars.jpg | #ff4422. Use the tint when two neighbouring objects would
  otherwise look alike. circle takes a bare hex.
- Notes are the last field, max about 44 characters. That is a STYLE rule, not a
  parser limit: the parser accepts up to 120 and will not warn at 44.
- SPLIT: 8 puts the first 8 objects on top, the rest underneath. The bottom half
  plays BIGGEST FIRST. There is no shared scale between the halves.
- Audio: the music is BAKED INTO THE RENDER (reversed on 24 Nov 2026). The Shorts
  sound picker is mobile only and the user uploads from a PC, so the old "render
  silent, add music at upload" route does not exist for them. Load the brief's song
  into the window before any render and confirm it is the intended track.
  REVISIT NOTE: the day the channel is accepted into YPP, a Content ID claim starts
  redirecting real revenue - reopen this decision then.
- Do not render. Load into a Scale Maker window and open it.

## Hard rules, every time

- Never alter a number, a name or a note in any today.txt. If a line is rejected, stop and report that line.
- Never supply a figure you weren't given without saying plainly it's unverified.
- Never fetch anything from the web, including textures, images and music.
- Never substitute or invent a texture.
- Every object must render as a distinct, vibrant, bright colour. If two
  neighbouring objects look alike, stop and say so - do not fix it yourself.
- Commit locally. Don't push.

## WHAT COUNTS - qualified views, not views

YouTube Partner Program by the Shorts path = 1,000 subscribers + 10,000,000 QUALIFIED Shorts
views in a rolling 90 days. Scalecraft has ~7,000 subscribers, so views are the constraint. A
qualified view is an ENGAGED view on a public Short - loops do not count. Studio's raw "views"
counts from the first frame (since 24 Aug 2026), runs about 2x higher and decides nothing. The
title rules this replaced were ranked on raw views.

Measured on 50 videos, 1-25 November 2026:
    r(average view percentage, qualified ratio) = -0.559
    r(duration, qualified ratio)                = +0.618
    "Everything at Jupiter, to Scale", same title and subject at two lengths:
        44 s -> 73,262 views, 58.8% qualified,  75.5% retention
        26 s -> 14,617 views, 45.4% qualified, 107.2% retention
    Title shape moves the qualified ratio by only 4.5 points across every format.

1. LENGTH. Target 41-44 seconds. Never cut below 36 seconds, and never propose trimming a
   video to "improve retention". If a brief specifies a length, keep it.
2. NEVER optimise or report retention as a success metric. When reporting on a video,
   report engagedViews - not views, not averageViewPercentage. Retention above ~89% on a
   Short is a warning sign that it is looping, not a success.

## HOW TO WRITE THE TITLE

Priority order, for views:

a) THE HYBRID - the channel's best performer by a wide margin: a familiar class of object
   plus a claim that could be wrong.
   "Every Galaxy Has One. Ours Is the Smallest Here." - 722,326 views, 395,853 qualified.
b) VERSUS, "X vs Y" - the highest median views (63,087) but the WORST subscriber converter
   (0.99 per 1,000, against 1.88 for catalogue titles). Use it for reach.
c) A plain claim sentence, or "Size Comparison:" with a surprise after the colon.
   "Space Size Comparison: A Magnetar to a Void" did 160,976;
   "Planet Size Comparison: Haumea to J1407b" did 29,019 - same prefix, 5.5x apart.

Catalogue titles ("Everything at X, to Scale") are NOT banned: on qualified views they are
mid-pack, and they convert subscribers best.

Always: under 60 characters, Title Case, no emojis, no all-caps words, no "Shocking" or
"You Won't Believe". Every title a sentence that could be wrong, never a label, and true to
what the video actually shows.

Sentences that could be wrong, from the channel's winners: Ours Is the Smallest Here / The
Star That Shouldn't Exist / Where the Solar System Actually Ends / Rings Don't Only Go
Around Planets / Saturn's Famous Rings Are Only the Fourth Biggest / UY Scuti Isn't the
Biggest / Our Black Hole Fits Inside Mercury's Orbit / The Black Hole Is Smaller Than Its
Shadow

**The title check** (`src/lib/titleCheck.ts`) prints a WEAK / STRONG / NEUTRAL verdict on the BANNER (and TITLE, and
`--title "..."`) every time `scripts/today.mjs` loads a today.txt. It only warns - it never blocks and never edits
anything. STRONG = " vs ", a "Top N" listicle, or a claim word (isn't, aren't, doesn't, don't, shouldn't, is not, only,
actually, smaller/bigger/wider than, came from, fits inside, smallest here, biggest here). WEAK = only a plain range
("<Something> to <Something>") between familiar objects; an exotic endpoint (magnetar, void, quasar, hypergiant, proplyd -
the `EXOTIC` list) makes it STRONG. Since 2026-11-26 "to Scale" / "Everything at" no longer count as weak.
On its own: `npm run title-check -- --last 5` or `npm run title-check -- videos/x/today.txt --title "My Title"`.

## HOW TO WRITE THE DESCRIPTION

**The template is the user's four best videos (2026-12-14): 1.8M (black holes of eight galaxies),
204k (magnetar to Bootes Void), 194k (quasi-star), 110k (where the solar system ends). EVERY
description from now on follows this order.** Plain, confident sentences, exact numbers with
commas, em dashes, no emojis, no hype words, no "subscribe". 150-450 words.

1. **Opening line** - one sentence: "<N> <things> at true relative scale, from <first> to <last>
   - about <ratio> times wider / bigger / a range of about <ratio> times." (Name the range in the
   video's own terms: "the black hole at the centre of eight galaxies", "eight boundaries".)
2. **The ruler** - what exactly is measured and drawn, so one ruler runs through the whole video
   ("What is drawn here is the event horizon...", "Everything here is a diameter..."), with the
   formula if there is one (5.906 km per solar mass). Say which parts are NOT to scale here.
3. **The objects, in video order** - one short paragraph (or one line) each, or grouped when they
   share a source. Each gets its number and ONE specific, picturable fact ("the most magnetic
   object ever found, and only about 20 km wide - the size of a city"). Tie to something familiar
   ("would fit inside Mercury's orbit").
4. **The headline fact, worked through** - the single most surprising thing, with the arithmetic
   shown ("Here is the ratio that is hard to hold in your head... 169,000 to one").
5. **Uncertainty, named plainly** - any disputed, model-based or loose figure with its range and
   why; any famous candidate left OUT and why (Phoenix A: model-based, only 1.02x IC 1101). A
   hypothetical object is said to be hypothetical up front.
6. **Honesty line about the look** - "The black discs are to scale. The colours ... are only there
   to tell them apart." / "the look of the glowing shells is illustrative".
7. **Credits** - `Music: "<SONG>" by <Artist>` (only what is actually baked in), then the texture
   credit line from `npm run credit` (never the blanket line, see below), no blank line between.
8. **One short question**, on its own line ("Which jump surprised you most?", "Would you count it
   as a star?", "Where did you think it ended?").
9. **Hashtags** - 40-58, NEVER over 60 (YouTube then ignores all of them): every object's name
   first, then the topic's terms, then generic (#astronomy #space #science #sizecomparison
   #toscale), then #shorts #youtubeshorts last. Count them.

Facts in it are CHECKED, not from memory - the same numbers as the video's captions.

- ALWAYS run `npm run credit -- videos/<x>/today.txt` per video. Never write the blanket
  "Planet textures by Solar System Scope, CC BY 4.0" - it is a false attribution and has already
  gone out on dozens of descriptions. Enceladus and the Milky Way face-on picture are NASA;
  ganymede.jpg is Björn Jónsson and asks for credit; eros / ryugu / apophis are Askaniy
  Anpilogov, CC BY-SA 3.0.
- Never write a blanket texture credit. Build the credit line from the textures the
  video actually uses. A wrong CC BY attribution is a licence problem, not a typo.
  `npm run credit` lists every picture the video uses (sky, every star's sun.jpg, the
  detailed Earth's three maps, rings, moons, ring bodies, crater ground) with its
  source from `src/lib/textureSources.ts`, and STOPS with no credit line if any
  source is unknown. A new texture goes into textureSources.ts the day it is made.
- Never credit an artist or track that was not actually attached.

# Scale Maker - the code (kept from the earlier CLAUDE.md)

Scale Maker makes vertical (1080x1920, 30 fps) scale-comparison Shorts. The "scale-maker" section of the
repo-root `../CLAUDE.md` is the detailed record of every shape, camera rule and measured trap - read the
part about whatever you are touching there. This file is the map and the commands.

## Commands

Node 24 is installed; Node 22.6+ runs `.ts` files directly (types stripped), which is why `src/lib/*.ts`
is plain TS with no enums - the verify scripts import the real code under plain `node`.

| Command | What it does |
|---|---|
| `Start Scale Maker.bat` (repo root) / `npm run dev` | engine on **5193** + Vite page on **5194** (`scripts/dev.mjs`: reinstalls when package.json is newer, kills leftovers via `netstat -ano`) |
| `node scripts/today.mjs --setup --file videos/x/today.txt --slot x` | load a list into its OWN window, `http://localhost:5194/?slot=x` (`data/settings-x.json`; first use copies the main settings). No slot = the main window, unchanged. **No render.** |
| `npm run check` | `tsc --noEmit` - the only type check / lint |
| `npm run verify:<area>` | one test file, e.g. `npm run verify:parse`. Areas: parse camera slide holes beats effects textures stars hook direction micro storm zoom punch ring opening mottle presets |
| `node scripts/snapshot-tour.mjs > a.txt` | hash of every camera/caption/label per frame for fixed lists - diff before/after a change that must not alter existing videos |
| `npm run credit -- videos/x/today.txt` | the texture credit line for that video, from the pictures it really uses (`src/lib/textureSources.ts`); stops if a source is unknown |
| `npm run title-check -- --last 5` | the title check on its own: WEAK / STRONG / NEUTRAL for each BANNER (+ `--title "..."`), two stronger lines when WEAK. Warns only |
| `npm run today -- --setup` | read `today.txt`, check it, load preset + banner + hook + objects into the running app, print arrival times. **No render.** |
| `npm run today -- --setup --stills 0,100,515` | the same, then draws just those FRAMES as PNGs into `data/stills/` - the way to look at a change. **No video.** |
| `npm run audio-start -- --drop <s>` | where to start a song so its drop lands on each object slot |
| `npm run textures [-- --sheet]` | inventory of `assets/textures` (+ contact sheet) |
| `npm run fetch-textures` | download/make textures (Wikimedia + the generator scripts) |
| `npm run log -- ...` | results log `results.csv` (git-ignored: real view counts) |

**Never render on your own initiative** - no plain `npm run today`, no `--first`, no `scripts/render-*-test.mjs`
(they write MP4s). The user previews and exports in the page. To check drawing code, make a still in the
scratchpad. `today.txt` is the user's: never change a name, number or note in it without saying so.

**After changing anything under `server/` or `src/lib/` that the engine imports, restart the engine** -
otherwise it runs half old code (worker threads load fresh files, the main thread does not) and new settings
silently reset. Then tell the user to reload the page (F5), or their open page saves stale settings back.

## Architecture

```
today.txt / paste box ──> src/lib/parse.ts ──> Thing[] ──> src/lib/layout.ts (placeRow, planTour, camerasAt,
                                                           captionAt, labelsAt) ──> pure numbers per frame
src/lib/scene.ts  (settings -> TourOptions + look; shared by App.tsx and scripts/today.mjs)
src/video/ScaleScene.tsx  only DRAWS what layout.ts decided; the SAME component runs in the page's
                          Remotion <Player> and in the export, so preview == export
server/index.js (Express 5193) ── /api/render ──> render.js ──> draw-worker.mjs (Remotion, silent h264)
                                                            └─> mux() in ffmpeg.js (sound, loudnorm)
```

- **`parse.ts` is the only place pasted text is read**; `layout.ts` decides every position, the camera and
  every label and is pure (runs under node - label widths are estimated from character counts). Never put
  layout decisions in a `.tsx`.
- **One timing path**: every new moment (opening, beat sync, @zoomfrom dive, slides) is an ordinary leg
  (`empty` / `entrance` / `hold` / `travel` / `final`) of the same tour, so captions, counter and beats
  see it like any arrival. Don't add a special timing branch.
- Options left out of `TourOptions` must leave `snapshot-tour.mjs` byte-identical - that is how new features
  stay off for old videos.
- Drawing: flat shapes are CSS/SVG in ScaleScene; `sphere3d`, `star3d`, `blackhole`, `ring`, `storm`,
  `micro`, `cosmic` share ONE WebGL canvas (`Planets3D.tsx`, orthographic camera in screen pixels) with a
  shader file each in `src/video/`. A GLSL compile error draws NOTHING, silently. A new GPU shape must
  also be added to the list in `server/draw-worker.mjs`, or the export runs its shader on the CPU.
  `galaxy` / `structure` are painted canvases on the flat path (slow exports, ~1.8 s/frame).
- Craters and `icy` moons are drawn by the ENGINE in worker threads into git-ignored `data/craters` /
  `data/icy` (keyed by a hash of the recipe + a `*_VERSION` constant - bump it when the drawing changes);
  page and export load the same PNG.
- `Name | size | comet | <rock colour>` is a `micro` kind (KIND 6 in `microShader.ts`, look in `cometLook`, micro.ts): ray-marched two-lobed nucleus turning about its LONG axis so its width stays the size typed; Hartley 2 and 67P keep their real shapes by name, the rest are invented potatoes; the k-th comet takes the k-th gas colour. Coma, jets and tails are not to scale and not counted; `haze` keeps a waiting comet's gas off the shot.
- Distance videos (a `@from` line) take a separate scene: `src/lib/distance.ts` + `DistanceScene.tsx`.
- Settings: `data/settings.json`, written by the engine, merged over DEFAULTS on load (new options appear
  in old files). Presets: readable JSON in `presets/`, read only by `src/lib/presets.ts`. Settings left
  over from the previous video (music, beatSync, layout, secondPart...) silently apply to the next one.
- Music: `POST /api/sound/music` **deletes the previous music file** - copy it into `data/audio/` first.
- The repo folder contains `!`, which webpack refuses: `render.js` runs the worker through a junction in
  `%LOCALAPPDATA%\ScaleMaker\app` with `--preserve-symlinks`. Don't "simplify" that away.
- Textures live in git-ignored `assets/textures`; generated ones come from `scripts/*-textures.mjs`
  (fixed seeds, reproducible). Check the folder before making one again.
