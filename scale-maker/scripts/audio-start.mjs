// npm run audio-start -- --drop 36.0            (the drop's time in the song, in seconds)
// npm run audio-start -- --file "track.mp3"     (find the drop in the file itself - a detection, may be wrong)
//   optional: --preset <name> (default anki-rings-copy)
//
// Works out where to START a song so its beat drop lands on each object slot: start = drop - arrival.
// The number is for the trim bar of the YouTube Shorts sound picker. It only PRINTS - it never touches
// audio, the render, the settings or today.txt (2026-10-24, the user's request).
//
// "Arrives at" = the moment the object starts sliding in (the start of the leg that ends at its hold) -
// the moment the measured videos put the drop on. The arrival times are not written here: they come from
// the preset run through the same planner the page uses (scene.ts tourOf -> layout.ts planTour).
import { existsSync, readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseThings } from '../src/lib/parse.ts'
import { readToday } from '../src/lib/today.ts'
import { readPreset, presetFile } from '../src/lib/presets.ts'
import { hookOf } from '../src/lib/hook.ts'
import { placeRow, planTour } from '../src/lib/layout.ts'
import { tourOf } from '../src/lib/scene.ts'
import { findFfmpeg } from '../server/ffmpeg.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const ENGINE = 'http://127.0.0.1:5193'
const say = (s = '') => console.log(s)
const stop = (s) => { say(s); process.exit(1) }

const arg = (name) => {
  const i = process.argv.indexOf(name)
  return i < 0 ? null : process.argv[i + 1] ?? ''
}
const dropArg = arg('--drop')
const fileArg = arg('--file')
const presetName = arg('--preset') || 'anki-rings-copy'
if ((dropArg === null) === (fileArg === null)) stop('Give ONE of: --drop <seconds>   or   --file "<song file>"')

// ---------- the preset's arrival times ----------
/** The saved settings the preset is laid over: the engine's (merged over its defaults), else the file on disk. */
async function savedSettings() {
  try {
    const res = await fetch(ENGINE + '/api/settings')
    if (res.ok) return { settings: await res.json(), from: 'the running engine' }
  } catch {}
  const file = path.join(ROOT, 'data', 'settings.json')
  if (!existsSync(file)) stop('The app is not running and there is no data/settings.json. Start Scale Maker, then run this again.')
  return { settings: JSON.parse(readFileSync(file, 'utf8')), from: 'data/settings.json (the app is not running)' }
}
const { settings: current, from: settingsFrom } = await savedSettings()
const presetPath = path.join(ROOT, 'presets', presetFile(presetName) + '.json')
if (!existsSync(presetPath)) stop(`There is no preset called "${presetName}" (looked for ${presetPath}).`)
const preset = readPreset(JSON.parse(readFileSync(presetPath, 'utf8')), current)
if (!preset.loaded) stop(`The preset "${presetName}" has problems: ${preset.problems.map((p) => p.message).join('; ')}`)
const wanted = { ...current, ...preset.loaded.patch }
const opts = tourOf(wanted, hookOf(wanted.hook ?? current.hook))

// The objects only give the row its length - a slide's timing does not depend on the sizes.
// today.txt is only READ here.
let things = null
let thingsFrom = ''
const todayFile = path.join(ROOT, 'today.txt')
if (existsSync(todayFile)) {
  const read = readToday(readFileSync(todayFile, 'utf8'))
  const parsed = read.today ? parseThings(read.today.objects) : null
  if (parsed && !parsed.problems.length && parsed.things.length) { things = parsed.things; thingsFrom = `today.txt's ${things.length} objects` }
}
if (!things) {
  things = parseThings(Array.from({ length: 8 }, (_, i) => `Slot ${i + 1} | ${2 ** i} m`).join('\n')).things
  thingsFrom = '8 placeholder objects (today.txt could not be read cleanly)'
}
const tour = planTour(placeRow(things, {}, {}, {}, { opts, fontSize: wanted.fontSize }), opts, wanted.fontSize)
const holds = tour.legs.filter((l) => l.kind === 'hold')
const arrivals = holds.map((h) => {
  const brings = tour.legs.find((l) => l.end === h.start && (l.kind === 'entrance' || l.kind === 'travel'))
  return { index: h.index, arrive: brings ? brings.start : h.start, settled: h.start }
})
const opening = tour.legs.filter((l) => l.end <= (arrivals[0]?.arrive ?? 0) && (l.kind === 'empty' || l.kind === 'peek'))
const openingSeconds = opening.reduce((s, l) => s + (l.end - l.start), 0)
const total = tour.total

say(`Preset "${presetName}" (${presetPath}), laid over the settings from ${settingsFrom}; row = ${thingsFrom}.`)
say(`"Arrives at" = the moment each object STARTS sliding in. Video length: ${total.toFixed(2)} s.`)
say(openingSeconds > 0.0005
  ? `Black opening: YES - ${openingSeconds.toFixed(3)} s of ${opening.map((l) => l.kind).join(' + ')} before object 1, already included in every arrival below.`
  : 'Black opening: NO - object 1 is already sliding in at 0.00 s.')

// Compared with the figures in the request (2026-10-24), so a changed preset is said out loud.
const EXPECTED = [0.0, 4.78, 9.57, 14.35, 19.13, 23.92, 28.70, 33.48]
const EXPECTED_TOTAL = 43.3
if (presetName === 'anki-rings-copy') {
  const off = arrivals.map((a, i) => (i < EXPECTED.length && Math.abs(a.arrive - EXPECTED[i]) > 0.0051 ? `object ${i + 1} ${a.arrive.toFixed(2)} (expected ${EXPECTED[i].toFixed(2)})` : null)).filter(Boolean)
  if (arrivals.length !== EXPECTED.length) off.push(`${arrivals.length} objects (expected ${EXPECTED.length})`)
  if (Math.abs(total - EXPECTED_TOTAL) > 0.05) off.push(`length ${total.toFixed(2)} s (expected ${EXPECTED_TOTAL})`)
  // Within half a hundredth = the same figure rounded (23.915 is "23.92" there and 23.91 in the table).
  say(off.length ? `DIFFERS from the expected figures: ${off.join('; ')}.` : `Matches the expected figures (${EXPECTED.join(', ')} s; ${EXPECTED_TOTAL} s) to the hundredth.`)
}
say(`Exact arrivals: ${arrivals.map((a) => a.arrive.toFixed(3)).join(', ')} s.`)

// ---------- the drop ----------
/** Drop detection: low-pass (Hz), loudness frame (s), windows before/after (s), smallest rise (dB), candidates apart (s). */
const DROP = { lowpass: 150, frame: 0.05, before: 2, after: 3, minRise: 6, apart: 4, rate: 8000 }
let drop
let trackSeconds = null
if (dropArg !== null) {
  drop = Number(String(dropArg).replace(',', '.'))
  if (!Number.isFinite(drop) || drop < 0) stop(`--drop needs a number of seconds, like 36.0 (got "${dropArg}").`)
  say(`\nDrop: ${drop.toFixed(2)} s (given with --drop).`)
} else {
  const file = path.resolve(fileArg)
  if (!existsSync(file)) stop(`There is no file at ${file}`)
  const ff = findFfmpeg()
  if (!ff.ok) stop('ffmpeg/ffprobe are not installed, so the file cannot be read. Give the drop with --drop instead.')
  const probe = spawnSync(ff.ffprobePath, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', file], { encoding: 'utf8' })
  trackSeconds = Number(probe.stdout.trim())
  if (!Number.isFinite(trackSeconds)) stop(`ffprobe could not read the length of ${file}`)
  const found = detectDrop(ff.ffmpegPath, file)
  if (!found.length) stop(`No drop found in ${path.basename(file)} (no rise of ${DROP.minRise} dB or more in the low end). Give it with --drop.`)
  drop = found[0].time
  say(`\nTrack: ${path.basename(file)}, ${trackSeconds.toFixed(2)} s long.`)
  say(`Detected drop: ${drop.toFixed(2)} s.`)
  say(`How: the sound under ${DROP.lowpass} Hz, loudness every ${DROP.frame * 1000} ms; at every moment, the average of the next ${DROP.after} s minus the`)
  say(`average of the ${DROP.before} s before. The biggest such rise is the drop, then moved back to the first frame halfway up the jump.`)
  if (found.length > 1) say(`Other candidates: ${found.slice(1).map((c) => `${c.time.toFixed(2)} s (+${c.rise.toFixed(1)} dB)`).join(', ')}  [chosen: +${found[0].rise.toFixed(1)} dB]`)
  else say('No other candidates.')
  say(`This is a DETECTION and may be wrong. If you hear the drop somewhere else, run it again with --drop <seconds>.`)
}

// ---------- the table ----------
const rows = arrivals.map((a, i) => {
  const start = drop - a.arrive
  const label = `${a.index + 1}${a.index === 6 ? ' (measured reference)' : ''}`
  let status
  if (start < -0.0005) {
    const reach = arrivals.filter((b) => b.arrive <= drop + 0.0005).pop()
    status = `IMPOSSIBLE - drop is too early: it would have to come ${(-start).toFixed(2)} s later in the song` +
      (reach ? `; this drop can reach object ${reach.index + 1} at most` : '; it cannot reach any object')
  } else if (trackSeconds !== null) {
    const left = trackSeconds - start
    status = left + 0.0005 >= total ? 'OK' : `TOO SHORT - track ends before the video does (${left.toFixed(2)} s left, ${total.toFixed(2)} s needed)`
  } else {
    status = `OK - the song must be at least ${(start + total).toFixed(2)} s long`
  }
  return [label, `${a.arrive.toFixed(2)} s`, start < -0.0005 ? '-' : formatStart(start), status]
})
const head = ['object', 'arrives at', 'start the song at', 'status']
const width = head.map((h, c) => Math.max(h.length, ...rows.map((r) => r[c].length)))
const line = (r) => r.map((cell, c) => (c === r.length - 1 ? cell : cell.padEnd(width[c]))).join(' | ')
say()
say(line(head))
say(width.map((w, c) => '-'.repeat(c === width.length - 1 ? Math.max(w, 6) : w)).join('-|-'))
for (const r of rows) say(line(r))

/** Seconds as the picker's trim bar reads them: m:ss.ss, plus the plain seconds. */
function formatStart(s) {
  const m = Math.floor(s / 60)
  return `${m}:${(s - m * 60).toFixed(2).padStart(5, '0')} (${s.toFixed(2)} s)`
}

// ---------- drop detection ----------
/** Biggest sustained rises in low-frequency loudness, biggest first: [{ time, rise }]. */
function detectDrop(ffmpeg, file) {
  const r = spawnSync(ffmpeg, ['-v', 'error', '-i', file, '-vn', '-ac', '1', '-af', `lowpass=f=${DROP.lowpass},lowpass=f=${DROP.lowpass}`, '-ar', String(DROP.rate), '-f', 's16le', '-'], { maxBuffer: 1 << 30 })
  if (r.status !== 0) stop(`ffmpeg could not read the file: ${r.stderr}`)
  const pcm = new Int16Array(r.stdout.buffer, r.stdout.byteOffset, r.stdout.length >> 1)
  const per = Math.round(DROP.rate * DROP.frame)
  const db = []
  for (let i = 0; i + per <= pcm.length; i += per) {
    let s = 0
    for (let j = i; j < i + per; j++) s += pcm[j] * pcm[j]
    db.push(10 * Math.log10(s / per / 32768 ** 2 + 1e-10))
  }
  const nb = Math.round(DROP.before / DROP.frame), na = Math.round(DROP.after / DROP.frame)
  const mean = (a, b) => { let s = 0; for (let k = a; k < b; k++) s += db[k]; return s / (b - a) }
  const rise = db.map((_, k) => (k < nb || k + na > db.length ? -Infinity : mean(k, k + na) - mean(k - nb, k)))
  // Local maxima over the minimum spacing, strong enough, biggest first.
  const sep = Math.round(DROP.apart / DROP.frame)
  const peaks = []
  for (let k = 0; k < rise.length; k++) {
    if (rise[k] < DROP.minRise) continue
    let top = true
    for (let q = Math.max(0, k - sep); q <= Math.min(rise.length - 1, k + sep) && top; q++) if (rise[q] > rise[k] || (rise[q] === rise[k] && q < k)) top = false
    if (top) peaks.push(k)
  }
  return peaks.sort((a, b) => rise[b] - rise[a]).slice(0, 6).map((k) => {
    // The exact moment: the first frame near the peak that is halfway between the levels before and after.
    const lo = mean(k - nb, k), hi = mean(k, k + na), half = (lo + hi) / 2
    let at = k
    for (let q = Math.max(0, k - 10); q <= Math.min(db.length - 1, k + 10); q++) if (db[q] >= half) { at = q; break }
    return { time: at * DROP.frame, rise: rise[k] }
  })
}
