# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

**Reps** - a phone-first home-workout tracker. One file, `index.html`, with all CSS and JS inline, no build,
no dependencies (the repo-wide single-file rule). Open the file in a browser to run it. It is meant to be
used on a phone (GitHub Pages + "Add to Home Screen"); not online yet - publishing it is the user's decision.

## How it works

- **All data is in the phone's `localStorage`** under the key `reps-tracker-v1` - the deliberate exception
  to the repo's "no localStorage" rule, because a tracker must remember. No backend, no account.
  "Save backup" / "Load backup" move it as a JSON file. Changing the shape of the data must keep reading
  what is already stored on the user's phone (bump the key only with a migration).
- Data shape: `{ exercises: [{ id, name, unit: 'reps'|'sec', step }], current, log }` where
  `log['YYYY-MM-DD'][exerciseId]` is a list of sets `{ n, t }` (amount + ms timestamp). A bare number
  is a set from before times were stored - always read sets through `setsOn()`, which turns both into
  `{ n, t }`, and totals through `totalOn()`.
- Day keys are LOCAL dates (`dayKey`); `shift()` steps days at noon so daylight-saving never skips one.
- `render()` redraws everything from `data` after each change; `store()` saves. Two canvas charts:
  `drawChart` (daily totals as bars, best day gold, 7-day average line) and `drawWhen` (every set at its
  real date/time, height = amount, coloured morning/afternoon/evening; tap a dot -> toast). Both follow the
  7d/30d/90d buttons and are drawn at devicePixelRatio.
- Exercises are added from the text box at the top (no prompt dialogs); a name that sounds timed
  (plank, hold, wall sit...) gets `unit: 'sec'`.
- Colours are CSS variables on `:root` (dark background, cyan accent, gold records).

## Checking a change

Look at it at phone width. Headless Chrome will not lay out narrower than ~500 px, so screenshot a page
that holds `index.html` in a 390 px-wide `<iframe>`; seed test data by injecting a `<script>` that writes
`localStorage['reps-tracker-v1']` before the app script runs. Do this in a scratchpad copy, never in the
real file.
