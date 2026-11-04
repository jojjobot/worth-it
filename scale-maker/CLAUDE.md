# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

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
