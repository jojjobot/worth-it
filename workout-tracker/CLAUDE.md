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
- **Several tabs**: a `storage` listener and every `visibilitychange` re-read `data` from localStorage before
  anything is drawn or saved - without that, a tab left open saves its stale copy over what another tab added.
  `navigator.storage.persist()` is requested so the browser keeps the data when space runs low.
- Day keys are LOCAL dates (`dayKey`); `shift()` steps days at noon so daylight-saving never skips one.
- `render()` redraws everything from `data` after each change; `store()` saves. Two canvas charts, both
  following the 7d/30d/90d buttons, drawn at devicePixelRatio, taking the canvas as a parameter and leaving
  `c.hits` on it for tapping (`tapGraph` -> `picked`, described in the `.pick` line under the graph; never a
  toast - the toast is outside the full-screen element, so a phone never showed it):
  - `drawChart`: daily totals as bars, best day gold, 7-day average line. Tap a bar = that day's sets.
  - `drawWhen` ("When you train"): x = day, y = TIME OF DAY (morning at the top), dot area = reps scaled
    between the smallest and biggest set in view. `trainingTimes()` groups sets into usual training times
    (a gap of `GROUP_GAP` 150 min starts a new group - one average over a morning AND an afternoon routine
    would be a meaningless midday); each group with 3+ sets gets a dashed rolling 7-day average-time line.
    `whenSummary()` writes the usual times, drift (older half vs newer half of a group's sets) and the
    strongest part of the day.
  - Full screen = the ⤢ buttons (`openBig`), the same draw function into `#bigCanvas`. `drawBig` fills the
    words BEFORE drawing: they change the canvas's flex height, and a canvas sized first is stretched (oval dots).
- **Three pages** (`view`, bottom nav, `go()`): Home (streak + 7-day strip, one-tap workout starts, a card per
  exercise: today/this week, % vs last week, 14-day mini bars, best day; tap = that exercise), Workouts, and
  Exercises (the original single-exercise page with both graphs). Canvases are only drawn while their page
  shows (`clientWidth` 0 = skip).
- **Workouts** (added 2026-11-09; `fix()` fills these in for older saves): `workouts: [{ id, name, items:
  [{ ex, sets, n }] }]`, made in the `#editor` sheet (rows, "+ Add" also creates a new exercise, "Fill in
  from what you did today"). `session` = the workout in progress: a COPY of the plan, `items[].done[j]` =
  the timestamp of the logged set. Ticking a chip writes a REAL set into `log` at once (`addSet`), unticking
  removes it (`removeSet`); a set counts as done only while it still exists in the log (`isDone`), so
  deleting it elsewhere unticks it. `stamp()` keeps every set's time unique (it is the set's identity).
  Finish appends `{ wid, name, start, end, sets }` to `finished` (shown as "Last: ..."). The ⌄ button
  minimises the session to a green pill above the nav.
- Exercises are added from the text box at the top (no prompt dialogs); a name that sounds timed
  (plank, hold, wall sit...) gets `unit: 'sec'`.
- Colours are CSS variables on `:root` (dark background, cyan accent, gold records).

## Checking a change

Look at it at phone width. Headless Chrome will not lay out narrower than ~500 px, so screenshot a page
that holds `index.html` in a 390 px-wide `<iframe>`; seed test data by injecting a `<script>` that writes
`localStorage['reps-tracker-v1']` before the app script runs. Do this in a scratchpad copy, never in the
real file.
