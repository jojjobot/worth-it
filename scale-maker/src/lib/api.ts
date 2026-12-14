// Every call the page makes to the engine, with every failure turned into a sentence.
import type { CameraLook } from './cameraLooks'
import { DEFAULT_FX, type Effects } from './effects'
import type { Backdrop } from './layout'
import { DEFAULT_HOOK, type Hook } from './hook'
import { DEFAULT_PUNCH, type PunchLevels, type Style } from './punch'
import { DEFAULT_SFX, type SfxSettings } from './sfx'

export type Settings = {
  paste: string
  /** Distance videos: the footer ('' = none) and seconds per object. */
  distanceFooter: string
  distanceStep: number
  /** ...or the second each line connects ([] = use the step) and the length then. */
  distanceAt: number[]
  distanceEnd: number | null
  /** Distance videos: the things go round the hub once shown, each with its orbit drawn (today.txt ORBIT: yes). */
  distanceOrbit: boolean
  /** Distance video: lines at their TRUE lengths (today.txt SCALE: yes). */
  distanceScale: boolean
  /** Distance video: opens on the Milky Way and zooms into the hub (today.txt INTRO: milkyway). */
  distanceIntro: boolean
  background: string
  objectColor: string
  fontSize: number
  duration: number
  musicDb: number
  /** The credit line for the video description. Never drawn into the video. */
  attribution: string
  /** Behind everything: the plain background colour, the starfield or the Milky Way. */
  backdrop: Backdrop
  /** How bright that picture is, 0-100. Low by default so it never competes with the objects. */
  backdropBrightness: number
  /** A colour for the layer that dims the sky (null = black): the sky glows faintly in it, strongest round the middle. */
  skyTint: string | null
  /** The snow background's wind: -100 (from the upper right, drifting left) to 100 (drifting right); 0 = straight down. */
  snowWind: number
  /** 0 = off, 100 = brightest: a glow round the objects and the writing. */
  glow: number
  /** 'punch' = built to grab the eye (saturated, contrasty, rim light, glow); 'natural' = as before. */
  style: Style
  /** Punch's four sliders: saturation and contrast multipliers, rim light and glow 0-100. */
  punch: PunchLevels
  /** A few big darker patches on the cool stars (star3d under 4500K). */
  starspots: boolean
  /** Plain spheres turn slowly on the spot, neighbours opposite ways (2026-10-14). */
  turn: boolean
  /** The small name tags next to each object. Off: only the big caption at the bottom names it. */
  planetLabels: boolean
  /** A faint microscope grid and a scale bar while micro objects are on screen. Off by default. */
  microGrid: boolean
  /** The measuring grid: a perspective X/Z floor with numbered axes behind every object (MeasureGrid.tsx). Off by default. */
  measureGrid: boolean
  /** The still ruler on the left on a white ground line + labels standing on the object (MeasureRuler.tsx, An-Ki's Venus-to-Sun look). Off by default. */
  measureRuler: boolean
  /** The camera: seconds held on each object, travel speed (1 = normal), the last wide shot. */
  holdSeconds: number
  /** Seconds added to the FIRST object's hold; the LAST object's own hold (null = the same as the rest). */
  firstHoldExtra: number
  lastHold: number | null
  /** Seconds the last shot's pull-back to the whole row takes; null = the app's own 2.2 s. */
  finalMoveSeconds: number | null
  travelSpeed: number
  finalShot: boolean
  /** Share of the frame an object fills on arrival; how many before it stay in view (99 = all). */
  arriveFill: number
  keepInView: number
  /** With Instant start off: seconds of empty sky before the first object's entrance. */
  openingHold: number
  /** 'travel' = the camera moves along the row; 'slide' = each object slides in from the right. */
  moveStyle: 'travel' | 'slide'
  /** 'ascending' = smallest first, the camera pulls back; 'descending' = biggest first, it pushes in. */
  direction: 'ascending' | 'descending'
  /** "End on everything together" when going DOWN - its own tick, off by default (finalShot is going up's). */
  finalShotDown: boolean
  /** Slide: seconds per slide, seconds held once settled, how hard it brakes (2-6), the one before stays at the left edge. */
  slideSeconds: number
  slideHold: number
  slideEase: number
  keepPrevious: boolean
  /** Slide: seconds of empty sky before the first object slides in (0 = it is already sliding at frame 0). */
  slideEmpty: number
  /** Slides going DOWN: the most a jump is SEEN to zoom (times); 0 = the true jump, as always. See TourOptions.slideCap. */
  slideCap: number
  /**
   * The @zoomfrom opening (only used when the paste has that line): seconds on the body first,
   * the zoom's length x this (1 = worked out from the distance), and the body back in the last shot.
   */
  zoomHold: number
  zoomPace: number
  zoomBack: boolean
  /** The body's name and size under it in the opening. */
  zoomCaption: boolean
  /** The body stays on screen from frame 0 to the end, never fading (off by default). */
  zoomKeep: boolean
  /** Beat sync: arrivals on beats of a steady grid (BPM + first beat), one beat per object in list order. */
  beatSync: BeatSync
  /** The first seconds: seven switches and their words (src/lib/hook.ts). */
  hook: Hook
  /** Played at the punch-in, if one is brought in. */
  whoosh: Sound | null
  /** The slow drift while holding on an object: 0 = still, 20 = the default. */
  drift: number
  /** Centres on one line (space) or bottoms on the ground (buildings); the centre line, share of the height down. */
  /** 'mirror' = grounded on a shiny floor: every object stands on the line and is reflected, blurred, under it (no ground drawn). */
  /** 'nested' = one inside the next: every object on one centre, a move is a pure zoom (centred otherwise). */
  /** 3D globes evenly lit - glowing all round, no dark night side (the Look step's "Evenly lit"). */
  evenLight: boolean
  /** Soft light (SOFT_LIGHT in Planets3D): a clear lit side and a dim, never-black night side. Beats evenLight. */
  softLight: boolean
  /** The lineup's big card under the object, with the objects CENTRED (no mirror floor) - for black holes (2026-12-10). Needs INFOBOX: yes. */
  bigCard: boolean
  /** An-Ki look (2026-12-04, studied from An-Ki Scale's 5.1M "Largest vs Smallest"): 3D globes lit from the VIEWER (the whole face shows, soft edge), stars with a bright rim, richer colour and a stronger glow. Beats soft/even. */
  ankiLook: boolean
  /** Showcase look (2026-11-22, the user: "better looking, higher quality"): crater relief on every rocky/icy globe, thin glowing atmospheres where a world has one, a faint night side, a bigger clearer caption without a repeated ratio. */
  showcase: boolean
  /** Paint-splash opening: black, then splats wash it away into the video (PaintIntro.tsx, 2026-12-08). */
  paintIntro: boolean
  /** Fact card captions (2026-11-24, the user: "more engaging, better facts, but still not too much attention"): under the size a coloured "2.4x NEPTUNE" comparison, then the note as one quiet line that fades in after the object has landed. */
  factCard: boolean
  /** The drop hit (DropHit.tsx, today.txt DROP:): at each time in `at` (video seconds) a line flies down the screen and the picture is shot forward. */
  dropHit: { on: boolean; at: number[]; every?: boolean; switches?: number[]; slide?: number; pulse?: number; glow?: string }
  /** Fine filaments in black hole discs. */
  holeDetail: boolean
  /** The sky picture slowly turns and pushes in all video long, so the background visibly moves (2026-12-14). */
  skyMove: boolean
  /** Sound effects (src/lib/sfx.ts): impacts pitched by size, whoosh, drone, music ducking. Master off = the old sound. */
  sfx: SfxSettings
  layout: 'centred' | 'grounded' | 'nested' | 'mirror'
  centreLine: number
  /** A video in TWO parts (the first objects as set everywhere else, then a zoom-out - see SecondPart). */
  secondPart: SecondPart
  /** Two scenes at once, one above the other (see Split). */
  split: Split
  /** Every two lines a short tour of its own, smallest then biggest, with a cut to the next (scene.ts pairsOf). */
  pairs: Pairs
  /** A title card BEFORE the video (today.txt TITLE:): a big banner zooms in, then the video starts. Off = as before. */
  intro: Intro
  /** The movement effects on the travels, each on/off with a strength, plus a master. */
  effects: Effects
  /** The user's own saved camera styles. */
  cameraLooks: CameraLook[]
  /** Beat times in seconds - they belong to the music file named in beatsFor. */
  beats: number[]
  beatsFor: string | null
  voice: Sound | null
  music: Sound | null
}

export type Sound = { file: string; name: string; seconds: number }
/** `arrivals`: the beat number each object arrives on, in list order; `end`: the video's last second, or null. */
export type BeatSync = { on: boolean; bpm: number; offset: number; arrivals: number[]; end: number | null; pullAt?: number | null; pullBeats?: number | null; holdBeats?: number | null }
export const DEFAULT_BEAT_SYNC: BeatSync = { on: false, bpm: 120, offset: 0, arrivals: [], end: null }
/**
 * A video in two parts (2026-10-25, copied from An-Ki's "How Big is the Outerverse" Short): the first `first`
 * objects play with every other setting (e.g. slides on the Mirror floor), then the video CUTS to the second part,
 * which opens on the first part's last object and zooms out one inside the next. `arrivals` = the second (from the
 * video's start) each later object arrives, in list order ([] = the tour's own timing); every second-part hold is
 * `hold` s; the video ends at `end` (null = its own length). `snap` = An-Ki's whip-away move (TourOptions.snap).
 */
export type SecondPart = { on: boolean; first: number; arrivals: number[]; hold: number; end: number | null; centreLine: number; fill: number; snap: boolean }
/**
 * Split screen, two scenes at once (the An-Ki "2 in 1" look, 2026-10-30): the frame cut in two by a pair of white bars,
 * each half its own scale video on the same clock. `first` 1-11 = the first that many objects play on top and the rest
 * underneath (two topics); 0 = the SAME list in both, the bottom one going the other way.
 */
/** `info`: the An-Ki info-box look (today.txt INFOBOX: yes) - objects parked left of centre and bigger, a box of facts on their right. */
export type Split = { on: boolean; first: number; info?: boolean }
export const DEFAULT_SPLIT: Split = { on: false, first: 0 }
/** titles = each pair's word ("STAR" -> SMALLEST STAR: / LARGEST STAR:); times = each pair's start + the end (seconds), or [] = every pair `seconds` long. */
export type Pairs = { on: boolean; seconds: number; titles: string[]; times: number[]; hold?: number }
export const DEFAULT_PAIRS: Pairs = { on: false, seconds: 5.5, titles: [], times: [] }
/** The title card that plays before the video (2026-11-21, the user: "a big banner zoom in telling what the title is and then it just starts"). */
export type Intro = { on: boolean; text: string; seconds: number }
export const DEFAULT_INTRO: Intro = { on: false, text: '', seconds: 1.8 }
/** How long the title card adds to the front of the video, in seconds (0 = none). */
export const introSeconds = (s: Pick<Settings, 'intro'>) => (s.intro?.on && s.intro.text.trim() ? s.intro.seconds : 0)
export const DEFAULT_SECOND_PART: SecondPart = { on: false, first: 3, arrivals: [], hold: 2, end: null, centreLine: 0.5, fill: 0.6, snap: true }

export const DEFAULT_SETTINGS: Settings = {
  paste: '',
  distanceFooter: '',
  distanceStep: 3.2,
  distanceAt: [],
  distanceEnd: null,
  distanceOrbit: false,
  distanceScale: false,
  distanceIntro: false,
  background: '#0b0d12',
  objectColor: '#3ec5ff',
  fontSize: 46,
  duration: 25,
  musicDb: -18,
  attribution: 'Planet textures by Solar System Scope, CC BY 4.0',
  backdrop: 'plain',
  backdropBrightness: 35,
  skyTint: null,
  snowWind: -35,
  glow: 0,
  style: 'punch',
  punch: DEFAULT_PUNCH,
  starspots: false,
  turn: false,
  planetLabels: false,
  microGrid: false,
  measureGrid: false,
  measureRuler: false,
  holdSeconds: 2,
  firstHoldExtra: 0,
  lastHold: null,
  finalMoveSeconds: null,
  travelSpeed: 1,
  finalShot: true,
  arriveFill: 0.8,
  keepInView: 0,
  openingHold: 0.8,
  moveStyle: 'travel',
  direction: 'ascending',
  finalShotDown: false,
  slideSeconds: 1,
  slideHold: 1.5,
  slideEase: 4,
  keepPrevious: true,
  slideEmpty: 0.2,
  slideCap: 0,
  zoomHold: 1.5,
  zoomPace: 1,
  zoomBack: true,
  zoomCaption: true,
  zoomKeep: false,
  beatSync: DEFAULT_BEAT_SYNC,
  hook: DEFAULT_HOOK,
  whoosh: null,
  drift: 20,
  layout: 'centred',
  centreLine: 0.42,
  secondPart: DEFAULT_SECOND_PART,
  pairs: DEFAULT_PAIRS,
  intro: DEFAULT_INTRO,
  split: DEFAULT_SPLIT,
  evenLight: false,
  softLight: false,
  bigCard: false,
  ankiLook: false,
  showcase: false,
  paintIntro: false,
  factCard: false,
  dropHit: { on: false, at: [] },
  holeDetail: false,
  skyMove: false,
  sfx: DEFAULT_SFX,
  effects: DEFAULT_FX,
  cameraLooks: [],
  beats: [],
  beatsFor: null,
  voice: null,
  music: null,
}

export type Silhouettes = { found: Record<string, { file: string; aspect: number }>; unreadable: string[] }

export type EngineState = { kind: 'checking' } | { kind: 'ok' } | { kind: 'no-ffmpeg'; help: string } | { kind: 'down' }

export const NOT_RUNNING = 'The app is not running. Double-click Start Scale Maker in the games folder, then try again.'

/** `?slot=comets` on the address: this window has its own settings file (see slotOf in server/index.js). */
// typeof window: node scripts (verify:presets) load this file too, and node has no window - it crashed them.
export const SLOT = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('slot')

export async function ask<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(SLOT ? `${url}${url.includes('?') ? '&' : '?'}slot=${encodeURIComponent(SLOT)}` : url, init)
  } catch {
    throw new Error(NOT_RUNNING)
  }
  // Vite answers 5xx with an empty body when the engine behind it is gone.
  let body: any = null
  try { body = await res.json() } catch { /* not JSON */ }
  if (!res.ok || body === null) throw new Error(body?.error ?? NOT_RUNNING)
  return body as T
}

export async function checkEngine(): Promise<EngineState> {
  try {
    const h = await ask<{ ffmpeg: boolean; help: string | null }>('/api/health')
    return h.ffmpeg ? { kind: 'ok' } : { kind: 'no-ffmpeg', help: h.help ?? '' }
  } catch {
    return { kind: 'down' }
  }
}

export const loadSettings = () => ask<Settings>('/api/settings')

export const saveSettings = (s: Partial<Settings>) =>
  ask<Settings>('/api/settings', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(s),
  })

export const loadSilhouettes = () => ask<Silhouettes>('/api/silhouettes')

export const silhouetteUrl = (file: string, base = '') => `${base}/api/silhouettes/file/${encodeURIComponent(file)}`

/** assets/objects: the pictures the `image` shape draws as they are. Same answer shape. */
export const loadObjects = () => ask<Silhouettes>('/api/objects')

export const objectUrl = (file: string) => `/api/objects/file/${encodeURIComponent(file)}`

/** assets/textures: every file by its exact name, with its average colour. */
export type TextureList = { files: Record<string, { average: string | null }> }
export type Timing = { prep: number; perFrame: number; samples: number }
export type Timings = { flat: Timing; threeD: Timing }
export const loadTimings = () => ask<Timings>('/api/timings')

export const loadTextures = () => ask<TextureList>('/api/textures')
export const textureUrl = (file: string) => `/api/textures/file/${encodeURIComponent(file)}`

/** Sends a sound file to the engine as it is - no form, no re-encoding in the browser. */
export type SoundKind = 'voice' | 'music' | 'whoosh'

export const bringInSound = (kind: SoundKind, file: File) =>
  ask<Settings>(`/api/sound/${kind}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream', 'X-File-Name': encodeURIComponent(file.name) },
    body: file,
  })

export const removeSound = (kind: SoundKind) => ask<Settings>(`/api/sound/${kind}`, { method: 'DELETE' })

export type Waveform = { file: string; seconds: number; peaks: number[] }
export const loadWaveform = () => ask<Waveform>('/api/waveform')

export const soundUrl = (s: Sound) => `/api/sound/file/${encodeURIComponent(s.file)}`

export type RenderState = {
  phase: string
  progress: number
  file: string | null
  folder: string
  error: string | null
  done: boolean
}

/** The phone-speaker test: this window's music + the effects plan, mixed like the export, 300 Hz high-passed. */
export const phoneTest = (plan: unknown) =>
  ask<{ url: string }>('/api/sfx/phone', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(plan) })

export const startRender = (body: unknown) =>
  ask<{ id: string }>('/api/render', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

export const renderState = (id: string) => ask<RenderState>(`/api/render/${id}`)

/** The video the engine is making right now (started from this page before a reload, or by `npm run today`), or null. */
export const currentRender = () => ask<{ id: string | null }>('/api/render/current')

export const showInFolder = (file: string) =>
  ask<{ ok: true }>('/api/show', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ file }) })

/** The preset files in scale-maker/presets, read fresh. `preset` is null when the file is not JSON. */
export type PresetFile = { name: string; preset: unknown; error: string | null }
export const loadPresets = () => ask<{ folder: string; presets: PresetFile[] }>('/api/presets')

/** 409 (a preset of that name exists) comes back as `exists: true` so the page can ask first. */
export async function savePreset(name: string, preset: object, overwrite = false): Promise<{ exists?: boolean }> {
  let res: Response
  try {
    res = await fetch('/api/presets', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, preset, overwrite }) })
  } catch {
    throw new Error(NOT_RUNNING)
  }
  const body = await res.json().catch(() => null)
  if (res.status === 409 && body?.exists) return { exists: true }
  if (!res.ok || !body) throw new Error(body?.error ?? NOT_RUNNING)
  return {}
}
