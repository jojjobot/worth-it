---
name: magnitude-video
description: >
  Makes a finished "What if ... hit magnitude 18?" Short in Scale Maker, fast: the gauge-on-the-left video where an
  energy climbs as an earthquake magnitude (M = (log10 J - 4.8) / 1.5) while bigger and bigger things hit Earth -
  our astronaut watches the first five from a hill over a city (they hit the ground in front of him), then the rest
  from space until Earth breaks apart. Also makes the 20-second "What if <the Moon / Mars / Ceres> hit Earth?" impact
  videos. Use when the user asks for "a magnitude video", "another one like the meteor one", "what if X hit
  magnitude 18", "a what-if impact video", "make one about <topic> on the scale", or runs /magnitude-video.
---

# Magnitude video (and "What if X hit Earth?")

Built 2026-11-03 from the user's corrections in one long session. Everything below is a rule they asked for -
follow it the FIRST time, don't make them repeat it. Project: `scale-maker/` (engine 5193, page 5194 must run:
`Start Scale Maker.bat`). The user is non-technical: report in plain words, lead with what's done.

## What exists (don't rebuild it)

| Piece | File |
|---|---|
| The story (words, rungs, facts, song) | `scale-maker/stories/<name>.json` - copy `stories/meteors-magnitude-18.json` |
| Timeline (pure, node-runnable) | `scale-maker/src/lib/magnitude.ts` (`setStory`, `storyProblems`, `STEP_KINDS`) |
| Space view, gauge, captions, fact cards | `scale-maker/src/video/MagnitudeScene.tsx` |
| Hill + city, first-person, ground hits | `scale-maker/src/video/HillView.tsx` |
| The astronaut narrator (SVG) | `scale-maker/src/video/Narrator.tsx` |
| Render / stills / check | `node scripts/impact.mjs --story stories/<name>.json [--check | --stills a,b,c]` |
| Preview in the app | `http://localhost:5194/?impact&magnitude` (built-in meteor story) |
| "What if X hit Earth" (20 s) | `node scripts/impact.mjs --impactor moon|mars|ceres|vesta` (`src/lib/impact.ts`) |

## The format (fixed - the pictures are built for it)

12 rungs, their ROLE set by their place (`STEP_KINDS`):

| # | Role | What is drawn |
|---|---|---|
| 1-4 | small ones | hit the GROUND in front of our guy, each bigger: the field below him, the city's edge, behind the city, the forest beyond. Craters, fireballs, debris; 3 = glass bursts, 4 = trees go down |
| 5 | too strong to watch | lands on the horizon, its blast wall flattens the city, dust-out, cut to space (the hill scene ends 2.6 s after it) |
| 6-7 | space impacts | fireball + shock ring + glowing scar on the globe |
| 8 | the ocean-boiler | the planet turns white with steam |
| 9 | big rock | huge blast |
| 10-11 | giants (round, true size) | the globe melts into lava, glowing debris cloud |
| 12 | the end | glowing cracks, Earth breaks into chunks, the narrator is blown off his ledge |

Opening (automatic): dive from space, white cloud at 2.8 s, over his shoulder on the hill, into his eyes by 5.6 s.
The gauge runs off the scale past 10 ("THE RECORD" 9.5-10, "PAST THE MAX" after). Pop-up "SAME ENERGY AS" cards
appear when the count passes each fact.

## Steps

1. **The idea.** A ladder of 12 things by ENERGY that fits the roles above (it need not be meteors - bombs, volcanoes,
   anything with an energy - but rungs 10-12 are drawn as bodies hitting Earth). Pick facts for the cards that make
   the size felt ("everything the Sun gives off in one day", "a year of sunlight on Earth", "the 1960 Chile quake").
   **Every energy you supply is yours and unverified - say so in the report and list them.** Never alter one the
   user gave (`feedback_facts_are_theirs`).
2. **The song.** If the user names a Short, save its audio: yt-dlp from the winget folder
   (`/c/Users/Jonas/AppData/Local/Microsoft/WinGet/Packages/yt-dlp.yt-dlp_Microsoft.Winget.Source_8wekyb3d8bbwe/yt-dlp`,
   `--ffmpeg-location` = ffmpeg's folder) into `tiktok-saver/downloads/` (MP4 + MP3), copy the MP3 to
   `scale-maker/data/audio/`. Measure it: `cd video-analyser && npm run analyse -- input/<copy>.mp4` (strong hits,
   tempo) and a 3-second loudness table (ffmpeg astats RMS per window). Read its description with
   `--print description` for the song name - never guess a credit.
3. **Time the rungs on the song** (`t` in the story): quiet part = rungs 1-4; the music kicking in = rung 4 or 5;
   loud hits = 6, 7, 9; the climax = 10-12. Rules `storyProblems` enforces: rung 1 at >= 5.8 s, times and
   magnitudes always rising, rung 6 >= rung 5 + 4.9 s, song >= rung 12 + 6 s. Leave room for the cards to read.
4. **Write the story** `stories/<name>.json` (copy the meteor one). `name` = the output file name, `title` = the line
   on top, `intro` = the opening question, `endLine` = the last words. Textures for rungs 5-12 from
   `assets/textures` (`npm run textures` lists them; real bodies wear their own map). **Captions must stay true to
   what is drawn**: rungs 1-4 HIT the ground, so a real air burst gets "The real one burst in the air and ...".
5. **Check:** `node scripts/impact.mjs --story stories/<name>.json --check` - fix every problem it names.
6. **Stills BEFORE the render** (12-16 frames: 1.5, 3.5, each rung + 0.4 s, the facts, the break):
   `node scripts/impact.mjs --story ... --stills 45,105,...` -> `data/stills/impact-<stamp>/`. Tile and LOOK at them.
7. **Render:** `node scripts/impact.mjs --story stories/<name>.json` (~2 min for 90 s) -> `output/<name> <stamp>.mp4`.
8. **Check the MP4** - all of these, every time:
   - ffprobe length = the song length; `volumedetect` (song in); near-black frames 0 (`signalstats` YMAX < 40).
   - **Frame-jump scan**: `ffmpeg -i X -vf "scale=108:192,tblend=all_mode=difference,signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-" -f null -`
     and list frames with YAVG > 22. EVERY one must be a rung landing, a flash or the hill->space cut. Anything else
     is a glitch - find it before handing over.
   - A strip of frames across the video; look at it.
9. **Hand over:** rename to `<name> (<song>).mp4` in `scale-maker/output/`, recycle the drafts, open the folder with
   it selected, commit locally (never push unasked). If the page preview is wanted, touch the edited src files first.
   Report: what each part shows, the energies you supplied (unverified), the song's Content ID risk if it is someone
   else's audio, and what is still rough.

## "What if X hit Earth?" (20 s, the other format)

`node scripts/impact.mjs --impactor moon` (or `mars`, `ceres`, `vesta`, `rock`) -> `output/WHAT IF THE MOON HIT EARTH ...mp4`,
on the white-dwarf Short's song. Bodies at TRUE size against Earth (`IMPACTORS` in `src/lib/impact.ts` - add one with
its real diameter and texture). Stars are refused on purpose: a star swallows Earth long before an "impact".

## Traps that already cost time (don't repeat them)

- **A tall frame sees only ~17 degrees either side.** Anything placed further out is off-screen - check with numbers.
- **camera.up parallel to the view direction makes lookAt flip** on some frames (the planet "glitches out").
  `magCamera` returns its own `up`; keep it.
- A sky dome near the camera's far plane with a tiny near plane loses faces -> black holes showing stars.
- Fireballs need depthTest off in space (or a depth-tested square cuts the dome in a straight line) but ON in the
  ground scenes (behind buildings and hills). Never depth-cut them by accident.
- Standing ON a round hilltop hides the valley floor; he stands at the hill's front edge.
- Trees/rocks close to the first-person camera fill the frame (and, knocked over, become huge slabs) - keep 600 m clear.
- A neon/shader glow or margin on a giant object off-screen can flood the frame - cap glows in screen pixels.
- **Vite misses rapid edits**: a blank page with "does not provide an export named ..." = touch the edited files.
- Long bash heredocs with quotes break - write patch scripts with the Write tool, then run them.
- A render while the PC sleeps hangs for hours; rerun it.
- `--stills` of the size videos (`npm run today`) takes at most 12 frames; `impact.mjs --stills` takes any number.
