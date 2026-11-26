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
- Normal video: exactly 8 objects. SPLIT: a split takes 2-10 on top and up to 24
  lines in total - the number after SPLIT: is how many go on top, the rest go
  underneath.
- Arrival times are 3.00, 7.78, 12.57, 17.35, 22.13, 26.91, 31.70, 36.48 ONLY
  when there are no DROP or SWITCHES lines. Those lines move the arrivals. Silent
  renders have no drop to hit, so DROP and SWITCHES lines should be removed.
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

- Never alter a number, a name or a note. If a line is rejected, stop and report it.
- Never supply a figure you weren't given without saying plainly it's unverified.
- Never fetch anything from the web, including textures, images and music.
- Never substitute or invent a texture.
- Every object must render as a distinct, vibrant, bright colour. If two
  neighbouring objects look alike, stop and say so - do not fix it yourself.
- Commit locally. Don't push.

## HOW TO WRITE THE TITLE - this is measured, not opinion

From 100 videos of this channel's own YouTube Analytics, 24 Nov 2026.

Median views by title shape:

    "X vs Y" / "Smallest vs Largest"        89,722   BEST - use this most
    Listicle, "Top 5 Biggest ..."           49,389   best for SUBSCRIBERS
    A claim, "UY Scuti Isn't the Biggest"   47,752
    A plain range, "Earth to KELT-9"        34,852
    "Everything at X, to Scale"             33,921   WORST - do not use

The proof that this is about the title and not the subject: the same subject,
nine days apart, in two different shapes:
    "Every Galaxy Has One. Ours Is the Smallest Here."   679,805 views
    "Every Galaxy, to Scale"                              25,805 views

RULES:

1. NEVER write a title containing "to Scale", "Everything at", or "Everything on".
   Fifteen of those exist and the format is the channel's weakest by median.
2. Prefer a versus framing whenever the video has two groups, two extremes or two
   ends. Four of the channel's top ten are this one shape.
3. Otherwise write a SENTENCE THAT COULD BE WRONG. The winners all invite the
   viewer to disagree:
     Ours Is the Smallest Here / The Star That Shouldn't Exist / Where the Solar
     System Actually Ends / Rings Don't Only Go Around Planets / Saturn's Famous
     Rings Are Only the Fourth Biggest / UY Scuti Isn't the Biggest / Our Black
     Hole Fits Inside Mercury's Orbit / The Black Hole Is Smaller Than Its Shadow
4. "Size Comparison:" as a prefix is fine. What follows the colon is what matters.
   "Space Size Comparison: A Magnetar to a Void" did 160,976.
   "Planet Size Comparison: Haumea to J1407b" did 29,019. Same prefix, 5.5x apart.
5. Under 60 characters. Title Case. No emojis, no all-caps words, no "Shocking"
   or "You Won't Believe".
6. Every title must be true to what the video actually shows.

Worked conversions:
    Everything at Neptune, to Scale  ->  Neptune's Biggest Moon Came From
                                         Somewhere Else
    Every World With Water, to Scale ->  Earth Is Not the Wettest World Here
    Every Ring in the Solar System   ->  Four of These Rings Aren't Around a Planet
    Everything at Saturn, to Scale   ->  Saturn's Biggest Ring Is Invisible

**The title check** (`src/lib/titleCheck.ts`) prints a WEAK / STRONG / NEUTRAL verdict on the BANNER (and TITLE, and
`--title "..."`) every time `scripts/today.mjs` loads a today.txt, and two stronger lines when WEAK. It only warns -
it never blocks and never edits anything. STRONG = " vs ", a "Top N" listicle, or a claim word (isn't, aren't,
doesn't, don't, shouldn't, is not, only, actually, smaller/bigger/wider than, came from, fits inside, smallest here,
biggest here). A plain range is WEAK only when both endpoints are familiar objects - Earth, Mars, Haumea, Jupiter.
When one endpoint is an exotic or unfamiliar object - magnetar, void, quasar, hypergiant, proplyd - treat it as
STRONG. Evidence: 'Space Size Comparison: A Magnetar to a Void' did 160,976 views, while 'Planet Size Comparison:
Haumea to J1407b' did 29,019. (The check knows exotic KINDS from the list `EXOTIC` in titleCheck.ts; it cannot tell
whether a catalogue name like J1407b is familiar.) On its own: `npm run title-check -- --last 5` or
`npm run title-check -- videos/x/today.txt --title "My Title"`.

## HOW TO WRITE THE DESCRIPTION

- Open with one line of what the video shows and the total range.
- Then the single most surprising fact, in full, with its numbers.
- Then flag any figure that is disputed, soft or measured a different way from the
  others. Say so plainly. Wrong data in a published video has drawn comment
  corrections before, and naming the uncertainty is better than being caught.
- End with one question to the viewer.
- Credit lines: the music by whatever was actually attached at upload, and the
  texture credit printed by `npm run credit -- videos/x/today.txt`.
- Never write a blanket texture credit. Build the credit line from the textures the
  video actually uses. A wrong CC BY attribution is a licence problem, not a typo.
  `npm run credit` lists every picture the video uses (sky, every star's sun.jpg, the
  detailed Earth's three maps, rings, moons, ring bodies, crater ground) with its
  source from `src/lib/textureSources.ts`, and STOPS with no credit line if any
  source is unknown. A new texture goes into textureSources.ts the day it is made.
- Never credit an artist or track that was not actually attached.
- About 15-20 hashtags, specific object names first, generic terms last.

## What does NOT matter

Retention. Across 100 videos, views spread 113x while average view percentage
spread only 1.82x, correlation r = +0.089. The three highest-retention videos rank
83rd, 76th and 87th of 100 on views. Median retention is already 82.8%. Do not
propose retention or pacing changes - there is nothing left to win there.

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
