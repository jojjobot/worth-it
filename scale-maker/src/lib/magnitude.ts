/**
 * MAGNITUDE video (2026-11-03, the user: "make a video just like the inspiration one but with the meteors - the scale to
 * the left, facts popping up time to time, copy its art style, fun facts like the energy the Sun makes in one day").
 * The inspiration: OutwardAnimates' "What if an Earthquake hit Magnitude 18" (mgw0J41VgQs) - one number counting up to
 * 18.4 on a gauge while things get worse. Here the number is an impact's ENERGY written as an earthquake magnitude,
 * with the same formula that Short states:  log10 E = 1.5 M + 4.8  (E in joules), so every +1 is 32x the energy.
 *
 * PURE numbers from the time (preview == export, runs under node). Times are seconds into the video, placed on the
 * inspiration song's measured sections and strong hits (video-analyser, 2026-11-03): quiet to ~21 s, in at 22.2 s,
 * loud to 45 s, softer 51-60 s, hits at 60.15 / 66.35 / 72.77, densest 79-87 s, silent from 87.3 s.
 *
 * Every energy below is MY figure from memory (unverified) - the report says so. The magnitudes are computed from them.
 * Units: Earth radius = 1, Earth at the origin, it does not turn (the camera moves instead).
 */
import { add, cross, latLon, lerp, mul, norm, smooth, type Vec } from './impact.ts'

/**
 * A STORY = everything that changes from one magnitude video to the next (2026-11-03, the skill "magnitude-video"):
 * the title on top, the intro question, the closing line, the song, the 12 rungs and the pop-up facts. Kept in
 * scale-maker/stories/<name>.json, handed to the scene as a prop (setStory), checked by `node scripts/impact.mjs --check`.
 * Each rung's ROLE is fixed by its place (STEP_KINDS) - the pictures are built for that order.
 */
export type StoryStep = { t: number; joules: number; label: string; caption: string; rock?: number; blast?: number; texture?: string }
export type Story = {
  name: string
  title: string
  intro: string
  endLine: string
  song: { file: string; seconds: number; credit?: string }
  steps: StoryStep[]
  facts: { joules: number; text: string }[]
}
/** The role of each of the 12 rungs: 4 small ones hit the ground before our guy's city, the 5th flattens the city from the
 *  horizon, 3 space impacts, the 8th (index 7) boils the oceans, the 9th a big one, 2 giants melt Earth, the 12th breaks it. */
export const STEP_KINDS = ['burst', 'burst', 'burst', 'burst', 'ground', 'ground', 'ground', 'ground', 'ground', 'giant', 'giant', 'break'] as const
/** Drawn rock radius (Earth radii) and blast size (angle) per rung when the story gives none. */
const DEFAULT_ROCK = [0.0005, 0.0009, 0.0016, 0.003, 0.006, 0.012, 0.03, 0.05, 0.0737, 0.273, 0.532, 0.532]
const DEFAULT_BLAST = [0.004, 0.008, 0.016, 0.03, 0.035, 0.06, 0.13, 0.32, 0.55, 0, 0, 0]

export let MAG_SONG = { file: 'outwardanimates-magnitude-18 [mgw0J41VgQs].mp3', seconds: 89.8 }
export let STORY_TEXT = { title: 'MAGNITUDE 18', intro: 'What if a meteor hit with the energy of a magnitude 18 earthquake?', endLine: "Earth's own gravity holds it together with about 2 × 10³² joules. Magnitude 18.4 is more." }

/** Energy (J) -> magnitude, and back. */
export const magOf = (joules: number) => (Math.log10(joules) - 4.8) / 1.5
export const joulesOf = (m: number) => Math.pow(10, 1.5 * m + 4.8)
/** The record: Chile, 1960. */
export const RECORD = 9.5

export type Step = {
  /** When it lands (the count reaches its magnitude here). */
  t: number
  m: number
  /** Small caps line under the big number. */
  label: string
  /** The italic caption that comes in as it lands. */
  caption: string
  /** How it is drawn: an air burst high up (no crater), a ground impact, a giant (melts), or Earth breaking. */
  kind: 'burst' | 'ground' | 'giant' | 'break'
  /** Rock radius drawn (Earth radii; the small ones are NOT to scale - they would be invisible) and blast size (angle on the globe). */
  rock: number
  blast: number
  /** A real body's map for the rock, if it is one. */
  texture?: string
}

const J = (x: number) => magOf(x)
const MT = 4.184e15 // one megaton of TNT, J
/** The ladder. Energies (mine, unverified): see each comment. */
const DEFAULT_STEPS: Step[] = [
  // ~1 g grain at ~20 km/s: 2e5 J
  { t: 6.0, m: J(2e5), label: 'A SHOOTING STAR', caption: 'Most of these burn up 80 km above you.', kind: 'burst', rock: 0.0005, blast: 0.004 },
  // ~5 kilotons
  { t: 12.0, m: J(0.005 * MT), label: 'A CAR-SIZED ASTEROID', caption: 'Earth is hit by one about once a year.', kind: 'burst', rock: 0.0009, blast: 0.008 },
  // ~500 kilotons
  { t: 17.62, m: J(0.5 * MT), label: 'CHELYABINSK, 2013', caption: 'The real one burst in the air and broke windows in six cities.', kind: 'burst', rock: 0.0016, blast: 0.016 },
  // ~12 megatons
  { t: 22.84, m: J(12 * MT), label: 'TUNGUSKA, 1908', caption: 'The real one burst over Siberia and flattened 80 million trees.', kind: 'burst', rock: 0.003, blast: 0.03 },
  // Apophis ~1,200 megatons
  { t: 28.03, m: J(1200 * MT), label: 'APOPHIS, 370 M', caption: 'In 2029 it flies past closer than our satellites.', kind: 'ground', rock: 0.006, blast: 0.035, texture: 'apophis.jpg' },
  // a 1 km stony asteroid at 20 km/s: ~3e20 J
  { t: 33.19, m: J(3.1e20), label: 'A 1 KM ASTEROID', caption: 'Enough to start a global winter.', kind: 'ground', rock: 0.012, blast: 0.06, texture: 'bennu.jpg' },
  // Chicxulub ~4.2e23 J
  { t: 37.79, m: J(4.2e23), label: 'CHICXULUB, 10 KM', caption: 'The impact that ended the dinosaurs.', kind: 'ground', rock: 0.03, blast: 0.13, texture: 'eros.jpg' },
  // a 300 km asteroid at 20 km/s: ~8.5e27 J
  { t: 48.0, m: J(8.5e27), label: 'A 300 KM ASTEROID', caption: 'Every ocean on Earth boils away.', kind: 'ground', rock: 0.05, blast: 0.32, texture: 'vesta.jpg' },
  // Ceres, 9.4e20 kg at 20 km/s: ~1.9e29 J
  { t: 60.15, m: J(1.9e29), label: 'CERES, 940 KM', caption: 'The biggest thing in the asteroid belt.', kind: 'ground', rock: 0.0737, blast: 0.55, texture: 'ceres.jpg' },
  // the Moon, 7.35e22 kg at 11.2 km/s (the least it could hit at): ~4.6e30 J
  { t: 66.35, m: J(4.6e30), label: 'THE MOON', caption: "Earth's whole surface melts.", kind: 'giant', rock: 0.273, blast: 0, texture: 'moon.jpg' },
  // a Mars-sized world, 6.4e23 kg at 11.2 km/s: ~4e31 J
  { t: 72.77, m: J(4.0e31), label: 'A MARS-SIZED WORLD', caption: 'Something like this probably made our Moon.', kind: 'giant', rock: 0.532, blast: 0, texture: 'mars.jpg' },
  // Mars at 25 km/s: ~2e32 J = Earth's gravitational binding energy (~2.2e32 J)
  { t: 80.18, m: J(2.2e32), label: 'MARS AT 25 KM/S', caption: 'Earth breaks apart.', kind: 'break', rock: 0.532, blast: 0, texture: 'mars.jpg' },
]

/** The pop-up facts, shown when the count passes their magnitude. Energies mine (unverified). */
const DEFAULT_FACTS: { m: number; text: string }[] = [
  { m: J(50 * MT), text: 'The Tsar Bomba, the biggest bomb ever set off' },
  { m: RECORD, text: 'The strongest earthquake ever measured: Chile, 1960' },
  { m: J(1.8e21), text: 'About three years of all the energy humans use' },
  { m: J(5.5e24), text: 'A whole year of sunlight hitting Earth' },
  { m: J(3.8e26), text: 'Everything the Sun gives off in one second' },
  { m: J(3.7e27), text: 'Enough to boil every ocean' },
  { m: J(3.3e31), text: 'Everything the Sun gives off in one day' },
]

export let STEPS: Step[] = DEFAULT_STEPS
export let FACTS: { m: number; text: string }[] = DEFAULT_FACTS

/** The count: 0 until the intro ends, then straight lines between the steps (it always climbs, like the Short's). */
let ANCHORS: [number, number][] = []
export function magAt(t: number): number {
  if (t <= ANCHORS[0][0]) return 0
  for (let i = 1; i < ANCHORS.length; i++) {
    const [t0, m0] = ANCHORS[i - 1], [t1, m1] = ANCHORS[i]
    if (t < t1) return m0 + (m1 - m0) * ((t - t0) / (t1 - t0))
  }
  return ANCHORS[ANCHORS.length - 1][1]
}
/** When the count first reaches m. */
export function timeOf(m: number): number {
  for (let i = 1; i < ANCHORS.length; i++) {
    const [t0, m0] = ANCHORS[i - 1], [t1, m1] = ANCHORS[i]
    if (m <= m1) return t0 + ((m - m0) / Math.max(1e-6, m1 - m0)) * (t1 - t0)
  }
  return ANCHORS[ANCHORS.length - 1][0]
}
/** The step whose caption is up (the last one that has landed), or null before the first. */
export const stepAt = (t: number) => [...STEPS].reverse().find((s) => t >= s.t) ?? null

// ---------------------------------------------------------------- where things are

/**
 * Everything happens round this point of the globe: northern India under the Himalayas - LAND, so the small ones are
 * seen hitting plains and mountains (2026-11-03, the user: "show the smaller asteroids on land, not just sea"; the first
 * point was the Bahamas). The sun is set from it, so the spot is always in daylight.
 */
const C: Vec = latLon(28, 80)
/** Sunlight comes from over the camera's left shoulder as seen above C. */
export const SUN_DIR: Vec = norm(add(add(mul(C, 0.9), mul(norm(cross([0, 1, 0], C)), -0.5)), mul(cross(C, norm(cross([0, 1, 0], C))), 0.35)))
const EAST = norm(cross([0, 1, 0], C))
const NORTH = cross(C, EAST)

/** Camera height over the ground (Earth radii), log-spaced keys: the dive in, then a steady pull-back as it gets worse. */
// (2.8 - 30.6 s the HILL close-up covers the picture: the dive only has to reach low by then.)
let HEIGHT: [number, number][] = []
export function heightAt(t: number): number {
  for (let i = 1; i < HEIGHT.length; i++) {
    const [t0, h0] = HEIGHT[i - 1], [t1, h1] = HEIGHT[i]
    if (t < t1) {
      const u = (t - t0) / (t1 - t0)
      return Math.exp(Math.log(h0) + (Math.log(h1) - Math.log(h0)) * (i === 1 ? smooth(u) : u))
    }
  }
  return HEIGHT[HEIGHT.length - 1][1]
}

export type MagCam = { pos: Vec; target: Vec; fov: number; up: Vec }
/** Low down it looks ACROSS the ground towards the horizon (sky above, like the Short's lookout); high up, at Earth. */
export function magCamera(t: number): MagCam {
  const h = heightAt(t)
  const back = Math.min(0.45, 2.2 * h) // stand back along the ground by about two heights - never round to the night side
  const g = norm(add(mul(C, Math.cos(back)), mul(EAST, -Math.sin(back))))
  const pos = mul(g, 1 + h)
  const ahead = norm(add(mul(C, Math.cos(1.2 * h)), mul(EAST, Math.sin(1.2 * h))))
  const s = smooth((h - 0.12) / 1.4)
  const drift = 0.03 * Math.sin(t * 0.21) * h
  // "Up": away from the ground when low, Earth's NORTH when looking down at the planet. Away-from-the-ground alone
  // points straight along the view once it looks at Earth's centre, and lookAt then flips on some frames (the planet
  // jumped off the screen at 57 s and in the opening dive).
  const up = norm(lerp(norm(pos), NORTH, smooth((h - 0.15) / 0.5)))
  return { pos: add(pos, mul(NORTH, drift)), target: lerp(mul(ahead, 1 + 0.25 * h), [0, 0, 0], s), fov: 46, up }
}

/** Where step k lands: near C, spread by the camera height so it is in the picture. */
export function hitPoint(k: number): Vec {
  const s = STEPS[k]
  const h = heightAt(s.t)
  if (s.kind === 'giant' || s.kind === 'break') return C
  const side = [0.35, -0.5, 0.2, -0.3, 0.45, -0.25, 0.1, 0.0, -0.2][k] ?? 0
  // Spread with the height while low (so it is ahead of the camera), but never more than ~15 degrees: higher up that
  // put the dinosaur-killer over the horizon.
  const k2 = Math.min(h, 0.2) * (1 - smooth((h - 0.4) / 0.8)) // high up: land where the giants land, in the middle
  return norm(add(add(C, mul(EAST, 1.3 * k2 + side * 0.6 * k2)), mul(NORTH, side * 0.5 * k2)))
}
/** Air bursts go off this high (Earth radii): Chelyabinsk ~30 km, Tunguska ~8 km, a shooting star ~80 km - lifted to read. */
export const burstHeight = (k: number) => Math.max(0.004, heightAt(STEPS[k].t) * 0.35)
/** How big an air burst LOOKS (share of its height): a shooting star is a spark, Tunguska a huge flash. */
export const burstScale = (k: number) => [0.1, 0.35, 0.7, 1.15][k] ?? 1

/** The rocks flying in: from the upper sky behind the camera's shoulder, a straight line, speeding up. */
export function rockAt(k: number, t: number) {
  const s = STEPS[k]
  const flight = s.kind === 'giant' || s.kind === 'break' ? 4.5 : s.kind === 'ground' ? 2.2 : 1.6
  const a = s.t - flight
  if (t < a || t >= s.t) return null
  const u = (t - a) / flight
  const hit = hitPoint(k)
  const end = s.kind === 'burst' ? mul(hit, 1 + burstHeight(k)) : add(hit, mul(hit, s.rock * 0.6))
  const from = norm(add(add(mul(hit, 0.8), mul(EAST, 0.5)), mul(NORTH, 0.35)))
  const dist = Math.max(0.05, heightAt(s.t) * 2.2) + s.rock * 6
  const start = add(end, mul(from, dist))
  const pos = lerp(start, end, Math.pow(u, 1.35))
  const dir = norm(add(end, mul(start, -1)))
  return { pos, dir, r: s.rock, speed: (dist * 1.35) / flight, burning: smooth((u - 0.15) * 3), giant: s.kind === 'giant' || s.kind === 'break' }
}

/** Ocean boiling (from the 300 km rock), melting (from the Moon), breaking (the end), 0-1 each. */
export function stateAt(t: number) {
  const boil = smooth((t - STEPS[7].t + 0.3) / 2.2)
  const melt = Math.PI * 1.05 * smooth((t - STEPS[9].t) / 5)
  const brk = (t - STEPS[11].t)
  return { boil, melt, breakAge: brk, broken: brk >= 0 }
}

// ---------------------------------------------------------------- ground close-ups

/**
 * Close-ups ON THE GROUND (2026-11-03, the user: "so you can see what these are actually doing, not just the space view -
 * zoom in every once in a while"). Each one starts just before its step lands - the rock is seen streaking across the
 * sky - shows what the blast does where people would be, then cuts back out to space. Units in these scenes: km.
 * NOT to scale in time: Chelyabinsk's shock took ~2 minutes to reach the city; here it takes ~1.3 s.
 */
export type Insert = { k: number; from: number; to: number; scene: 'hill' | 'city' | 'forest' | 'ejecta' | 'ocean' | 'moon'; where: string }
// 2026-11-03 (the user): the small ones are watched by OUR GUY from a hill over a city - third person as the dive lands,
// then through his eyes - until rung 5 is too strong to watch from there (its blast flattens the city).
export let INSERTS: Insert[] = []
/** The close-up running at t (null = the space view), and how far into its step we are (seconds after it lands). */
export function insertAt(t: number) {
  const i = INSERTS.find((x) => t >= x.from && t < x.to)
  return i ? { ...i, age: t - STEPS[i.k].t, u: (t - i.from) / (i.to - i.from) } : null
}
/** A quick dip to black at every cut into or out of a close-up (0..1). */
export function dipAt(t: number) {
  let d = 0
  for (const i of INSERTS) for (const c of i.scene === 'hill' ? [i.to] : [i.from, i.to]) d = Math.max(d, 1 - Math.min(1, Math.abs(t - c) / 0.14))
  return d
}
/** The dive comes down through cloud into the hill scene: white, peaking at 2.8 s. */
export const cloudAt = (t: number) => Math.max(0, 1 - Math.abs(t - 2.8) / 0.32)
/** Our guy on the hill: third person (over his shoulder) until 4.8 s, into his eyes by 5.6 s. 0 = behind him, 1 = his eyes. */
export const povAt = (t: number) => smooth((t - 4.8) / 0.8)

// ---------------------------------------------------------------- stories

/** Everything that hangs on the rungs' times: the count, the camera heights, the hill scene. */
function rebuild() {
  ANCHORS = [[4.6, 0], ...STEPS.map((s) => [s.t, s.m] as [number, number])]
  const T = STEPS.map((s) => s.t)
  const hillEnd = T[4] + 2.57
  HEIGHT = [[0, 2.6], [2.9, 0.035], [hillEnd, 0.22], [T[5], 0.3], [T[6], 0.6], [T[7], 1.5], [T[8], 2.3], [T[9], 2.9], [T[10], 3.6], [T[11], 4.1], [Math.max(T[11] + 1, MAG_SONG.seconds), 4.8]]
  INSERTS = [{ k: 4, from: 2.8, to: hillEnd, scene: 'hill', where: 'A hill outside the city' }]
}
rebuild()

const DEFAULTS = { steps: DEFAULT_STEPS, facts: DEFAULT_FACTS, song: MAG_SONG, text: STORY_TEXT }

/** Turns a story's rungs into Steps (magnitudes from the energies, roles and sizes from the place). */
export function stepsOf(story: Story): Step[] {
  return story.steps.map((s, k) => ({
    t: s.t, m: magOf(s.joules), label: s.label, caption: s.caption, kind: STEP_KINDS[k],
    rock: s.rock ?? DEFAULT_ROCK[k], blast: s.blast ?? DEFAULT_BLAST[k], texture: s.texture,
  }))
}

/** Problems with a story, in plain words (empty = good). The pictures need exactly this shape. */
export function storyProblems(story: Story): string[] {
  const out: string[] = []
  if (!story?.steps || story.steps.length !== 12) return [`It needs exactly 12 rungs (steps) - it has ${story?.steps?.length ?? 0}. Their roles: ${STEP_KINDS.join(', ')}.`]
  const st = stepsOf(story)
  if (st[0].t < 5.8) out.push(`Rung 1 lands at ${st[0].t} s - it must be 5.8 s or later (the dive and the move into his eyes come first).`)
  st.forEach((s, k) => {
    if (k && s.t <= st[k - 1].t) out.push(`Rung ${k + 1} (${s.label}) lands at ${s.t} s, not after rung ${k} (${st[k - 1].t} s).`)
    if (k && s.m <= st[k - 1].m) out.push(`Rung ${k + 1} (${s.label}) is M ${s.m.toFixed(2)} - not bigger than rung ${k} (M ${st[k - 1].m.toFixed(2)}). The count must always climb.`)
    if (!(story.steps[k].joules > 0)) out.push(`Rung ${k + 1} has no energy (joules).`)
  })
  if (st[5].t - (st[4].t + 2.57) < 2.3) out.push(`Rung 6 lands ${(st[5].t - st[4].t).toFixed(2)} s after rung 5 - give it at least 4.9 s (the hill scene runs 2.6 s past rung 5, then the space rock needs ~2.2 s).`)
  if (story.song?.seconds < st[11].t + 6) out.push(`The song (${story.song?.seconds} s) ends less than 6 s after the last rung (${st[11].t} s) - Earth breaking needs ~6 s.`)
  for (const f of story.facts ?? []) if (!(f.joules > 0)) out.push(`The fact "${f.text}" has no energy.`)
  return out
}

/** Switches the scene to a story (or back to the built-in meteor one). Called first thing by MagnitudeScene. */
export function setStory(story: Story | null | undefined) {
  if (!story) {
    STEPS = DEFAULTS.steps; FACTS = DEFAULTS.facts; MAG_SONG = DEFAULTS.song; STORY_TEXT = DEFAULTS.text
  } else {
    STEPS = stepsOf(story)
    FACTS = (story.facts ?? []).map((f) => ({ m: magOf(f.joules), text: f.text }))
    MAG_SONG = { file: story.song.file, seconds: story.song.seconds }
    STORY_TEXT = { title: story.title, intro: story.intro, endLine: story.endLine }
  }
  rebuild()
}
