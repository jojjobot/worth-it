// The engine: says whether ffmpeg is here, remembers your settings, serves the
// silhouettes, holds your sound files and makes the video.
import express from 'express'
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { findFfmpeg, installHelp } from './ffmpeg.js'
import { spawn } from 'node:child_process'
import { listObjects, listSilhouettes, OBJECTS, SILHOUETTES, TEXTURES } from './silhouettes.js'
import { listTextures } from './textures.js'
import { loadTimings } from './timings.js'
import { waveform } from './waveform.js'
import { AUDIO, bringIn, forget, pathOf } from './audio.js'
import { jobState, makeStills, mux, OUTPUT, startRender, runningJob } from './render.js'
import { explain, Problem } from './errors.js'
import { craterFile } from './craters.js'
import { icyFile } from './icy.js'
import { duckExpression, SFX_DIR, sfxFile, validPlan } from './sfx.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const DATA = path.join(ROOT, 'data')
const SETTINGS = path.join(DATA, 'settings.json')
/** Presets: readable JSON a person can edit by hand. NOT in data/ - they are meant to be found. */
const PRESETS = path.join(ROOT, 'presets')
const PORT = 5193

/**
 * Everything the page remembers between sessions. A settings file saved before a newer
 * option existed still comes back with that option's default rather than `undefined`.
 */
const DEFAULTS = {
  paste: '',
  /** Distance videos (a @from line, src/lib/distance.ts): the small print at the bottom ('' = none), and seconds per object. */
  distanceFooter: '',
  distanceStep: 3.2,
  /** ...or the second each line connects (one per object, [] = use the step) and the length then (null = worked out). */
  distanceAt: [],
  distanceEnd: null,
  /** ...and whether the things orbit the hub, each with its orbit drawn (today.txt ORBIT: yes). */
  distanceOrbit: false,
  distanceScale: false,
  distanceIntro: false,
  background: '#0b0d12',
  objectColor: '#3ec5ff',
  fontSize: 46,
  duration: 25,
  musicDb: -18,
  /** Credit for the planet textures - shown as a reminder for the video DESCRIPTION, never burned in. */
  attribution: 'Planet textures by Solar System Scope, CC BY 4.0',
  /**
   * Behind everything: 'plain' (the background colour), 'stars' or 'milkyway' (pictures from
   * assets/textures), at a brightness of 0-100 - low, so the sky never outshines the objects.
   */
  backdrop: 'plain',
  backdropBrightness: 35,
  skyTint: null,
  /** The snow background's wind, -100 (drifting left) to 100 (drifting right). */
  snowWind: -35,
  /** 0 = off, 100 = brightest: a glow round the objects and the writing, to catch the eye. */
  glow: 0,
  /** 'punch' (saturated, contrasty, rim light, glow - the default) or 'natural', and Punch's sliders. */
  style: 'punch',
  punch: { saturation: 1.4, contrast: 1.2, rim: 60, glow: 40 },
  /** A few big darker patches on the cool stars (star3d under 4500K). Off by default. */
  starspots: false,
  turn: false,
  /** The small name tags next to each object - off, so a name never shows before its object does. */
  planetLabels: false,
  /** A faint microscope grid and a live scale bar behind micro objects - off unless ticked. */
  microGrid: false,
  /** The measuring grid (X/Z floor with numbered axes) behind every object - off unless ticked. */
  measureGrid: false,
  /** The still ruler on the left + ground line + labels on the object (An-Ki's Venus-to-Sun look). */
  measureRuler: false,
  /** The camera: seconds on each object, travel speed, and the last wide shot. */
  holdSeconds: 2,
  /** Seconds added to the first object's hold, and the last object's own hold (null = the same as the rest). */
  firstHoldExtra: 0,
  lastHold: null,
  /** Seconds the last shot's pull-back takes; null = the app's own 2.2 s. */
  finalMoveSeconds: null,
  travelSpeed: 1,
  finalShot: true,
  /** How much of the frame an object fills on arrival, and how many before it stay in view (99 = all). */
  arriveFill: 0.8,
  keepInView: 0,
  /** With the hook's Instant start off: this long of empty sky before the first object's entrance. */
  openingHold: 0.8,
  /** 'travel' (the camera moves along the row) or 'slide' (each object slides in from the right). */
  moveStyle: 'travel',
  /** 'ascending' (smallest first, pull back) or 'descending' (biggest first, push in). */
  direction: 'ascending',
  /** The last wide shot when going DOWN: its own tick, off - a video going down ends on the smallest. */
  finalShotDown: false,
  /** Slide: seconds per slide, seconds held once settled, ease-out power (2-6), the one before parked at the left edge. */
  slideSeconds: 1,
  slideHold: 1.5,
  slideEase: 4,
  keepPrevious: true,
  /** Slide: seconds of empty sky before the first slide. */
  slideEmpty: 0.2,
  slideCap: 0,
  /** The @zoomfrom opening: seconds on the body, the zoom's length x this, the body back at the end. */
  zoomHold: 1.5,
  zoomPace: 1,
  zoomBack: true,
  zoomCaption: true,
  /** The body on screen from frame 0 to the end, never fading. */
  zoomKeep: false,
  /** Beat sync: BPM, first beat (s), the beat each object arrives on in list order, the video's end (s) or null. */
  beatSync: { on: false, bpm: 120, offset: 0, arrivals: [], end: null },
  /** The first seconds - seven switches and their words. Mirrors DEFAULT_HOOK in src/lib/hook.ts. */
  hook: {
    opening: 'static',
    instantStart: true,
    hookText: true,
    question: '',
    peek: false,
    peekText: '\u2026but let\u2019s start small',
    counter: true,
    sizeNumber: true,
    instantCaption: false,
    followCaption: false,
    punch: false,
    tease: false,
    teaseText: 'the last one is insane',
    titleBox: true,
    titleText: '',
    barTop: 190,
  },
  /** { file, name, seconds }: the sound at the punch-in. Set only by the upload route. */
  whoosh: null,
  /** The slow drift while holding on an object: 0 = still, 20 = the default, 100 = the most. */
  drift: 20,
  /** 'centred' (centres on one line, for space) or 'grounded' (bottoms on the ground); where the centre line sits. */
  layout: 'centred',
  centreLine: 0.42,
  /** A video in two parts - mirrors DEFAULT_SECOND_PART in src/lib/api.ts. */
  evenLight: false,
  /** Soft light: a lit side and a dim night side (Planets3D SOFT_LIGHT). */
  softLight: false,
  bigCard: false,
  ankiLook: false,
  /** Showcase look (ScaleScene SHOWCASE, Planets3D SHOWCASE_AIR). */
  showcase: false,
  paintIntro: false,
  /** Fact card captions (ScaleScene FACT_CARD). */
  factCard: false,
  /** The drop hit (src/video/DropHit.tsx). */
  dropHit: { on: false, at: [] },
  /** Sound effects (src/lib/sfx.ts) - mirrors DEFAULT_SFX. Off = exactly the old sound. */
  sfx: { on: false, impacts: true, whoosh: true, drone: true, duck: true, sub: true, level: 0 },
  holeDetail: false,
  skyMove: false,
  /** Split screen - mirrors DEFAULT_SPLIT in src/lib/api.ts. */
  split: { on: false, first: 0 },
  secondPart: { on: false, first: 3, arrivals: [], hold: 2, end: null, centreLine: 0.5, fill: 0.6, snap: true },
  pairs: { on: false, seconds: 5.5, titles: [], times: [] },
  /** A title card BEFORE the video (today.txt TITLE:): a big banner zooms in, then the video starts. */
  intro: { on: false, text: '', seconds: 1.8 },
  /** The movement effects: each { on, amount 0-100 }, and a master 0-150 that scales them all. */
  effects: {
    blur: { on: true, amount: 30 },
    streak: { on: true, amount: 30 },
    lines: { on: false, amount: 40 },
    shake: { on: false, amount: 25 },
    focus: { on: false, amount: 40 },
    master: 100,
  },
  /** Camera styles the user saved: [{ name, hold, speed, finalShot, fill, keep }]. */
  cameraLooks: [],
  /** Beat times in seconds, for the music file named in beatsFor (another track = no beats). */
  beats: [],
  beatsFor: null,
  /** { file, name, seconds } once brought in. Set only by the upload route, never by PUT. */
  voice: null,
  music: null,
}

/** What the page may set, and the range each number is held to. Colours must be #rrggbb. */
const RULES = {
  paste: (v) => typeof v === 'string' && v.length < 20000,
  distanceFooter: (v) => typeof v === 'string' && v.length <= 80,
  distanceStep: (v) => Number.isFinite(v) && v >= 1 && v <= 10,
  distanceAt: (v) => Array.isArray(v) && v.length <= 20 && v.every((x) => Number.isFinite(x) && x >= 0 && x < 300),
  distanceEnd: (v) => v === null || (Number.isFinite(v) && v >= 5 && v <= 180),
  distanceOrbit: (v) => typeof v === 'boolean',
  distanceScale: (v) => typeof v === 'boolean',
  distanceIntro: (v) => typeof v === 'boolean',
  background: (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v),
  objectColor: (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v),
  fontSize: (v) => Number.isFinite(v) && v >= 20 && v <= 110,
  duration: (v) => Number.isFinite(v) && v >= 5 && v <= 180,
  musicDb: (v) => Number.isFinite(v) && v >= -40 && v <= 0,
  attribution: (v) => typeof v === 'string' && v.length <= 500,
  backdrop: (v) => v === 'plain' || v === 'stars' || v === 'milkyway' || v === 'nebula' || v === 'ember' || v === 'cobalt' || v === 'aurora' || v === 'pillars' || v === 'crimson' || v === 'snow' || v === 'halloween',
  snowWind: (v) => Number.isFinite(v) && v >= -100 && v <= 100,
  backdropBrightness: (v) => Number.isFinite(v) && v >= 0 && v <= 100,
  skyTint: (v) => v === null || (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)),
  glow: (v) => Number.isFinite(v) && v >= 0 && v <= 100,
  style: (v) => v === 'punch' || v === 'natural',
  punch: (v) => !!v && typeof v === 'object' &&
    Number.isFinite(v.saturation) && v.saturation >= 1 && v.saturation <= 2 &&
    Number.isFinite(v.contrast) && v.contrast >= 1 && v.contrast <= 1.6 &&
    Number.isFinite(v.rim) && v.rim >= 0 && v.rim <= 100 &&
    Number.isFinite(v.glow) && v.glow >= 0 && v.glow <= 100,
  starspots: (v) => typeof v === 'boolean',
  turn: (v) => typeof v === 'boolean',
  evenLight: (v) => typeof v === 'boolean',
  softLight: (v) => typeof v === 'boolean',
  bigCard: (v) => typeof v === 'boolean',
  ankiLook: (v) => typeof v === 'boolean',
  showcase: (v) => typeof v === 'boolean',
  paintIntro: (v) => typeof v === 'boolean',
  factCard: (v) => typeof v === 'boolean',
  dropHit: (v) => !!v && typeof v === 'object' && typeof v.on === 'boolean' && (v.every === undefined || typeof v.every === 'boolean') && (v.slide === undefined || (typeof v.slide === 'number' && v.slide >= 0.3 && v.slide <= 5)) && (v.pulse === undefined || (typeof v.pulse === 'number' && v.pulse >= 0.2 && v.pulse <= 5)) && (v.glow === undefined || /^#[0-9a-f]{6}$/i.test(v.glow)) && (v.switches === undefined || (Array.isArray(v.switches) && v.switches.every((x) => typeof x === 'number' && x >= 0 && x < 600))) && Array.isArray(v.at) && v.at.every((x) => typeof x === 'number' && x >= 0 && x < 600),
  holeDetail: (v) => typeof v === 'boolean',
  skyMove: (v) => typeof v === 'boolean',
  sfx: (v) => !!v && typeof v === 'object' && ['on', 'impacts', 'whoosh', 'drone', 'duck'].every((k) => typeof v[k] === 'boolean') && (v.sub === undefined || typeof v.sub === 'boolean') && Number.isFinite(v.level) && v.level >= -12 && v.level <= 6,
  planetLabels: (v) => typeof v === 'boolean',
  microGrid: (v) => typeof v === 'boolean',
  measureGrid: (v) => typeof v === 'boolean',
  measureRuler: (v) => typeof v === 'boolean',
  holdSeconds: (v) => Number.isFinite(v) && v >= 0.5 && v <= 6,
  travelSpeed: (v) => Number.isFinite(v) && v >= 0.5 && v <= 2,
  firstHoldExtra: (v) => Number.isFinite(v) && v >= 0 && v <= 4,
  lastHold: (v) => v === null || (Number.isFinite(v) && v >= 0.5 && v <= 10),
  finalMoveSeconds: (v) => v === null || (Number.isFinite(v) && v >= 1 && v <= 10),
  finalShot: (v) => typeof v === 'boolean',
  arriveFill: (v) => Number.isFinite(v) && v >= 0.3 && v <= 1.3, // over 1: a black hole's faint outer disc may run off the sides (2026-12-14)
  keepInView: (v) => Number.isInteger(v) && v >= 0 && v <= 99,
  openingHold: (v) => Number.isFinite(v) && v >= 0 && v <= 3,
  moveStyle: (v) => v === 'travel' || v === 'slide',
  direction: (v) => v === 'ascending' || v === 'descending',
  finalShotDown: (v) => typeof v === 'boolean',
  slideSeconds: (v) => Number.isFinite(v) && v >= 0.3 && v <= 5,
  slideHold: (v) => Number.isFinite(v) && v >= 0.3 && v <= 6,
  slideEase: (v) => Number.isFinite(v) && v >= 2 && v <= 6,
  keepPrevious: (v) => typeof v === 'boolean',
  slideEmpty: (v) => Number.isFinite(v) && v >= 0 && v <= 2,
  slideCap: (v) => Number.isFinite(v) && (v === 0 || (v >= 1.5 && v <= 1000)),
  zoomHold: (v) => Number.isFinite(v) && v >= 0 && v <= 4,
  zoomPace: (v) => Number.isFinite(v) && v >= 0.5 && v <= 2.5,
  zoomBack: (v) => typeof v === 'boolean',
  zoomCaption: (v) => typeof v === 'boolean',
  zoomKeep: (v) => typeof v === 'boolean',
  beatSync: (v) => !!v && typeof v === 'object' && typeof v.on === 'boolean' &&
    Number.isFinite(v.bpm) && v.bpm >= 30 && v.bpm <= 300 && Number.isFinite(v.offset) && v.offset >= 0 && v.offset <= 10 &&
    Array.isArray(v.arrivals) && v.arrivals.length <= 50 && v.arrivals.every((b) => Number.isFinite(b) && b >= 0 && b <= 2000) &&
    (v.end === null || (Number.isFinite(v.end) && v.end > 0 && v.end <= 180)) &&
    (v.pullAt == null || (Number.isFinite(v.pullAt) && v.pullAt >= 0 && v.pullAt <= 2000)) &&
    (v.pullBeats == null || (Number.isFinite(v.pullBeats) && v.pullBeats > 0 && v.pullBeats <= 64)) &&
    (v.holdBeats == null || (Number.isFinite(v.holdBeats) && v.holdBeats > 0 && v.holdBeats <= 64)),
  hook: (v) => !!v && typeof v === 'object' &&
    ['instantStart', 'hookText', 'peek', 'counter', 'sizeNumber', 'punch', 'tease'].every((k) => typeof v[k] === 'boolean') &&
    ['question', 'peekText', 'teaseText'].every((k) => typeof v[k] === 'string' && v[k].length <= 120) &&
    (v.titleBox === undefined || typeof v.titleBox === 'boolean') && (v.titleText === undefined || (typeof v.titleText === 'string' && v.titleText.length <= 60)) &&
    (v.opening === undefined || v.opening === 'static' || v.opening === 'flyin' || v.opening === 'flyleft') &&
    (v.barTop === undefined || (Number.isFinite(v.barTop) && v.barTop >= 0 && v.barTop <= 700)) &&
    (v.instantCaption === undefined || typeof v.instantCaption === 'boolean') &&
    (v.followCaption === undefined || typeof v.followCaption === 'boolean') &&
    (v.captionPlace === undefined || v.captionPlace === 'under' || v.captionPlace === 'topLeft'),
  split: (v) => !!v && typeof v === 'object' && typeof v.on === 'boolean' && Number.isInteger(v.first) && v.first >= 0 && v.first <= 11,
  intro: (v) => !!v && typeof v === 'object' && typeof v.on === 'boolean' && typeof v.text === 'string' && v.text.length <= 80 && Number.isFinite(v.seconds) && v.seconds >= 0.8 && v.seconds <= 4,
  pairs: (v) => !!v && typeof v === 'object' && typeof v.on === 'boolean' && Number.isFinite(v.seconds) && v.seconds >= 3 && v.seconds <= 30 &&
    Array.isArray(v.titles) && v.titles.length <= 7 && v.titles.every((t) => typeof t === 'string' && t.length <= 60) &&
    Array.isArray(v.times) && v.times.length <= 8 && v.times.every((t) => Number.isFinite(t) && t >= 0 && t <= 180),
  secondPart: (v) => !!v && typeof v === 'object' && typeof v.on === 'boolean' && typeof v.snap === 'boolean' &&
    Number.isInteger(v.first) && v.first >= 1 && v.first <= 11 &&
    Array.isArray(v.arrivals) && v.arrivals.length <= 12 && v.arrivals.every((t) => Number.isFinite(t) && t >= 0 && t <= 180) &&
    Number.isFinite(v.hold) && v.hold >= 0.3 && v.hold <= 10 && (v.end === null || (Number.isFinite(v.end) && v.end > 0 && v.end <= 180)) &&
    Number.isFinite(v.centreLine) && v.centreLine >= 0.25 && v.centreLine <= 0.6 && Number.isFinite(v.fill) && v.fill >= 0.3 && v.fill <= 0.9,
  drift: (v) => Number.isFinite(v) && v >= 0 && v <= 100,
  layout: (v) => v === 'centred' || v === 'grounded' || v === 'nested' || v === 'mirror',
  effects: (v) => !!v && typeof v === 'object' && Number.isFinite(v.master) && v.master >= 0 && v.master <= 150 &&
    ['blur', 'streak', 'lines', 'shake', 'focus'].every((k) =>
      v[k] && typeof v[k].on === 'boolean' && Number.isFinite(v[k].amount) && v[k].amount >= 0 && v[k].amount <= 100),
  centreLine: (v) => Number.isFinite(v) && v >= 0.25 && v <= 0.6,
  beats: (v) => Array.isArray(v) && v.length <= 5000 && v.every((t) => Number.isFinite(t) && t >= 0),
  beatsFor: (v) => v === null || (typeof v === 'string' && v.length < 300),
  cameraLooks: (v) => Array.isArray(v) && v.length <= 30 && v.every((l) =>
    l && typeof l.name === 'string' && l.name.trim().length > 0 && l.name.length <= 40 &&
    [l.hold, l.speed, l.fill, l.keep].every(Number.isFinite) && typeof l.finalShot === 'boolean'),
}

/**
 * `?slot=comets` on the page's address: that window keeps its own settings file, so several videos can
 * be open side by side. A new slot starts as a copy of the main settings. No slot = settings.json, as ever.
 */
const slotOf = (req) => (/^[a-z0-9-]{1,40}$/i.test(String(req.query.slot ?? '')) ? String(req.query.slot) : null)
const slotFile = (slot) => (slot ? path.join(DATA, `settings-${slot}.json`) : SETTINGS)

function loadSettings(slot = null) {
  try {
    const file = slot && existsSync(slotFile(slot)) ? slotFile(slot) : SETTINGS
    const saved = JSON.parse(readFileSync(file, 'utf8'))
    // Before the three-way choice the starfield was a tick, shown at full strength. A ticked
    // one comes back as 'stars' at 100%, so a saved look does not quietly change.
    if (typeof saved.stars === 'boolean') {
      if (!('backdrop' in saved)) saved.backdrop = saved.stars ? 'stars' : 'plain'
      if (!('backdropBrightness' in saved) && saved.stars) saved.backdropBrightness = 100
      delete saved.stars
    }
    // A hook saved before a newer switch existed gets that switch's default, not undefined.
    return { ...DEFAULTS, ...saved, hook: { ...DEFAULTS.hook, ...(saved.hook ?? {}) } }
  } catch {
    return { ...DEFAULTS }
  }
}

/** Written to a side file first and then swapped in, so a crash mid-write cannot blank it. */
function saveSettings(next, slot = null) {
  mkdirSync(DATA, { recursive: true })
  const tmp = slotFile(slot) + '.tmp'
  writeFileSync(tmp, JSON.stringify(next, null, 2))
  renameSync(tmp, slotFile(slot))
}

const app = express()
app.use(express.json({ limit: '1mb' }))

app.get('/api/health', (_req, res) => {
  const ff = findFfmpeg({ refresh: true })
  res.json({ ok: true, ffmpeg: ff.ok, help: ff.ok ? null : installHelp() })
})

app.get('/api/settings', (req, res) => res.json(loadSettings(slotOf(req))))

app.put('/api/settings', (req, res) => {
  const body = req.body && typeof req.body === 'object' ? req.body : {}
  const next = { ...loadSettings(slotOf(req)) }
  // Only keys the app knows about are kept - nothing else gets written to disk.
  for (const [key, ok] of Object.entries(RULES)) {
    if (key in body && ok(body[key])) next[key] = body[key]
  }
  try {
    saveSettings(next, slotOf(req))
    res.json(next)
  } catch {
    res.status(500).json({ error: 'Your settings could not be saved. Check the scale-maker folder is not read-only.' })
  }
})

/**
 * Every preset file, read fresh each time (so one edited in a text editor counts at once). The
 * page reads the settings out of them (src/lib/presets.ts); a file that is not JSON comes back
 * with a sentence saying so instead of being left out.
 */
app.get('/api/presets', (_req, res) => {
  let files = []
  try { files = readdirSync(PRESETS).filter((f) => f.toLowerCase().endsWith('.json')).sort() } catch { /* no folder yet */ }
  res.json({
    folder: PRESETS,
    presets: files.map((file) => {
      const name = file.replace(/\.json$/i, '')
      try {
        return { name, preset: JSON.parse(readFileSync(path.join(PRESETS, file), 'utf8')), error: null }
      } catch (e) {
        return { name, preset: null, error: `${file} could not be read: it is not written as JSON any more (${String(e.message).split('\n')[0]}). Open it in a text editor and check the commas and quotes.` }
      }
    }),
  })
})

app.post('/api/presets', (req, res) => {
  const { name, preset, overwrite } = req.body ?? {}
  if (typeof name !== 'string' || !/^[a-z0-9][a-z0-9-]{0,59}$/.test(name)) return res.status(400).json({ error: 'Give the preset a name: letters, numbers and dashes.' })
  if (!preset || typeof preset !== 'object' || Array.isArray(preset)) return res.status(400).json({ error: 'There was nothing to save.' })
  const file = path.join(PRESETS, name + '.json')
  if (existsSync(file) && overwrite !== true) return res.status(409).json({ error: `There is already a preset called ${name}.`, exists: true })
  try {
    mkdirSync(PRESETS, { recursive: true })
    writeFileSync(file + '.tmp', JSON.stringify(preset, null, 2) + '\n')
    renameSync(file + '.tmp', file)
    res.json({ ok: true, name })
  } catch {
    res.status(500).json({ error: 'The preset could not be saved. Check the scale-maker folder is not read-only.' })
  }
})

app.get('/api/silhouettes', (_req, res) => res.json(listSilhouettes()))

// The pictures themselves. Open to any origin: the renderer draws them as a CSS mask, and
// a mask image from another address is only allowed when the file says so.
app.use('/api/silhouettes/file', (_req, res, next) => { res.set('Access-Control-Allow-Origin', '*'); next() },
  express.static(SILHOUETTES, { fallthrough: false }))

app.get('/api/objects', (_req, res) => res.json(listObjects()))

app.get('/api/textures', (_req, res) => res.json(listTextures()))
app.get('/api/timings', (_req, res) => res.json(loadTimings()))

// The waveform outline of the music, for the beat editor.
app.get('/api/waveform', (req, res) => {
  const music = loadSettings(slotOf(req)).music
  if (!music) return res.status(404).json({ error: 'There is no music yet. Add a music file first.' })
  try {
    res.json({ file: music.file, ...waveform(pathOf(music)) })
  } catch (e) {
    res.status(400).json({ error: explain(e, 'BAD_SOUND') })
  }
})

// Textures are loaded by three.js as WebGL images, which must be CORS-clean.
app.use('/api/textures/file', (_req, res, next) => { res.set('Access-Control-Allow-Origin', '*'); next() },
  express.static(TEXTURES, { fallthrough: false }))
app.use('/api/objects/file', (_req, res, next) => { res.set('Access-Control-Allow-Origin', '*'); next() },
  express.static(OBJECTS, { fallthrough: false }))

// Crater pictures: made on first ask (in a worker thread), then served from data/craters.
// CORS-clean for the same reason as the textures: the drawing browser fetches them.
app.get('/api/craters/draw', async (req, res) => {
  res.set('Access-Control-Allow-Origin', '*')
  try {
    const file = await craterFile(req.query)
    if (!file) return res.status(400).json({ error: 'That crater recipe is not one I can draw.' })
    // Ask again every time (a cheap 304 when nothing changed): kept forever, a browser held on to a
    // picture an older engine had made under the same address, and no refresh would let it go.
    res.set('Cache-Control', 'no-cache')
    res.sendFile(file)
  } catch (e) {
    res.status(500).json({ error: 'The crater picture could not be made.' })
  }
})

// Icy moon pictures: the same way - made on first ask in a worker, then served from data/icy.
app.get('/api/icy/draw', async (req, res) => {
  res.set('Access-Control-Allow-Origin', '*')
  try {
    const file = await icyFile(req.query)
    if (!file) return res.status(400).json({ error: 'That icy moon recipe is not one I can draw.' })
    res.set('Cache-Control', 'no-cache')
    res.sendFile(file)
  } catch (e) {
    res.status(500).json({ error: 'The icy moon picture could not be made.' })
  }
})

// ---------- sound ----------
app.post('/api/sound/:kind', express.raw({ type: '*/*', limit: '300mb' }), (req, res) => {
  const kind = req.params.kind
  try {
    const slot = slotOf(req)
    const settings = loadSettings(slot)
    const name = decodeURIComponent(String(req.get('X-File-Name') || ''))
    // In a slot the old file may still be another window's, so it is left on disk.
    settings[kind] = bringIn(kind, name, req.body, slot ? null : settings[kind])
    saveSettings(settings, slot)
    res.json(settings)
  } catch (e) {
    res.status(400).json({ error: explain(e, 'BAD_SOUND') })
  }
})

app.delete('/api/sound/:kind', (req, res) => {
  const kind = req.params.kind
  if (kind !== 'voice' && kind !== 'music' && kind !== 'whoosh') return res.status(404).json({ error: 'Unknown sound.' })
  const slot = slotOf(req)
  const settings = loadSettings(slot)
  if (!slot) forget(settings[kind])
  settings[kind] = null
  saveSettings(settings, slot)
  res.json(settings)
})

app.use('/api/sound/file', express.static(AUDIO, { fallthrough: false }))

// The SFX bus for the PREVIEW (step 2a): the page posts its plan, the same synthesiser the export uses
// makes (or finds) the WAV, and the page plays that file. Same plan = same bytes as the export.
app.post('/api/sfx', express.json({ limit: '2mb' }), (req, res) => {
  try {
    if (!validPlan(req.body)) throw new Problem('NOT_READY')
    res.json({ url: `/api/sfx/file/${path.basename(sfxFile(req.body))}` })
  } catch (e) {
    res.status(400).json({ error: explain(e) })
  }
})
app.use('/api/sfx/file', express.static(SFX_DIR, { fallthrough: false }))
// The PHONE-SPEAKER test: this window's music + the effects, mixed as the export mixes them, then 300 Hz high-pass.
app.post('/api/sfx/phone', async (req, res) => {
  try {
    if (!validPlan(req.body)) throw new Problem('NOT_READY')
    const settings = loadSettings(slotOf(req))
    const plan = req.body
    const file = sfxFile(plan)
    const out = path.join(SFX_DIR, `phone-${path.basename(file, '.wav')}-${settings.music ? path.parse(settings.music.file).name : 'none'}.wav`)
    if (!existsSync(out)) {
      await mux({ silent: null, out, seconds: plan.seconds, musicDb: settings.musicDb, phone: true,
        sound: { voice: settings.voice, music: settings.music, whoosh: null, sfx: { file, duck: duckExpression(plan) } } })
    }
    res.json({ url: `/api/sfx/file/${path.basename(out)}` })
  } catch (e) {
    res.status(400).json({ error: explain(e) })
  }
})

// ---------- making the video ----------
/** The pictures a drawing browser fetches itself, with the engine's full address. */
function addressedFiles() {
  const addressed = (found, route) => {
    const out = {}
    for (const [slug, p] of Object.entries(found)) {
      out[slug] = { url: `http://127.0.0.1:${PORT}/api/${route}/file/${encodeURIComponent(p.file)}`, aspect: p.aspect }
    }
    return out
  }
  const textures = {}
  for (const [file, t] of Object.entries(listTextures().files)) {
    textures[file.toLowerCase()] = { url: `http://127.0.0.1:${PORT}/api/textures/file/${encodeURIComponent(file)}`, average: t.average }
  }
  return { shapes: addressed(listSilhouettes().found, 'silhouettes'), photos: addressed(listObjects().found, 'objects'), textures }
}

// Single frames as PNGs (data/stills/), for checking a change by eye - never a video.
app.post('/api/stills', async (req, res) => {
  try {
    const { scene, durationInFrames, frames } = req.body ?? {}
    const total = Math.round(Number(durationInFrames))
    if (!Number.isFinite(total) || !Array.isArray(frames) || !frames.length || frames.length > 12 || frames.some((f) => !Number.isInteger(f) || f < 0 || f >= total)) throw new Problem('NOT_READY')
    const files = await makeStills({ scene: { ...scene, ...addressedFiles(), threeD: true, audio: undefined, engine: `http://127.0.0.1:${PORT}` }, durationInFrames: total, frames })
    res.json({ files })
  } catch (e) {
    console.error(e)
    res.status(400).json({ error: explain(e) })
  }
})

app.post('/api/render', (req, res) => {
  try {
    const settings = loadSettings(slotOf(req))
    const { scene, durationInFrames, firstOnly, whooshAt, sfx } = req.body ?? {}
    const { shapes, photos, textures } = addressedFiles()
    const frames = Math.round(Number(durationInFrames))
    if (!Number.isFinite(frames) || frames < 30 || frames > 30 * 200) throw new Problem('NOT_READY')
    const id = startRender({
      // The drawing browser fetches crater pictures from the engine itself, so it needs the full address.
      scene: { ...scene, shapes, photos, textures, threeD: true, audio: undefined, engine: `http://127.0.0.1:${PORT}` },
      durationInFrames: frames,
      // The whoosh only when the page says where the punch-in is (it is on) and one is set.
      sound: {
        voice: settings.voice,
        music: settings.music,
        whoosh: settings.whoosh && Number.isFinite(whooshAt) && whooshAt >= 0 ? { ...settings.whoosh, at: whooshAt } : null,
        // The SFX bus: only when the window has it switched on AND the page sent a plan for this video.
        sfx: settings.sfx?.on && validPlan(sfx) ? sfx : null,
      },
      musicDb: settings.musicDb,
      firstOnly: firstOnly === true,
    })
    res.json({ id })
  } catch (e) {
    res.status(400).json({ error: explain(e) })
  }
})

// Before /:id, or "current" is read as a job id. A reloaded page asks this to find the video still being made.
app.get('/api/render/current', (_req, res) => res.json({ id: runningJob() }))

app.get('/api/render/:id', (req, res) => {
  const state = jobState(req.params.id)
  if (!state) return res.status(404).json({ error: 'That video job has finished or was never started.' })
  res.json(state)
})

app.use('/api/output', express.static(OUTPUT, { fallthrough: false }))

// Opens the output folder with the finished video picked out.
app.post('/api/show', (req, res) => {
  const name = path.basename(String(req.body?.file || ''))
  const full = path.join(OUTPUT, name)
  if (!name || !existsSync(full)) return res.status(404).json({ error: explain(new Problem('NO_SUCH_FILE')) })
  if (process.platform === 'win32') spawn('explorer.exe', [`/select,${full}`], { detached: true, stdio: 'ignore' }).unref()
  else if (process.platform === 'darwin') spawn('open', ['-R', full], { detached: true, stdio: 'ignore' }).unref()
  else spawn('xdg-open', [OUTPUT], { detached: true, stdio: 'ignore' }).unref()
  res.json({ ok: true })
})

// The launcher asks the engine to stop itself when clearing up after a badly closed window.
app.post('/api/stop', (_req, res) => {
  res.json({ ok: true })
  setTimeout(() => process.exit(0), 100)
})

// Anything unexpected becomes a sentence, never a stack trace.
app.use((_err, _req, res, _next) => {
  res.status(500).json({ error: 'Something went wrong in the engine. Close the black window and start the app again.' })
})

if (!existsSync(DATA)) mkdirSync(DATA, { recursive: true })
app.listen(PORT, '127.0.0.1', () => console.log(`Engine ready on port ${PORT}.`))
