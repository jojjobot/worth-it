/**
 * FILL videos (2026-12-05, after An-Ki's "How Many Earths Can Fit Inside Each Planet?" xrEU69K1BHI, 114k views):
 * one container per step. It pops in, its top is sliced away down to a shallow dish, small balls rain in and pile up
 * while the shell GROWS BACK with the pile and a counter climbs, then the shell closes over the top and a fact shows.
 * Measured on theirs (Neptune step, 0.2 s frames): pop 0.2 s, slice 1.2 -> 2.4 s, balls from 2.6 s at ~15/s, closed
 * ~0.4 s after the last ball, a step every ~8 s.
 *
 * Everything that changes per video is a STORY (scale-maker/stories/fill-*.json, `FillStory`). This file is pure
 * (node runs it): the timeline, the packing, where every ball is at time t, how high the shell stands, the counter.
 * src/video/FillScene.tsx only draws it.
 *
 * Ball size: N balls of the true size cannot fit in the container (a random pile fills ~64%, a perfect one 74%), so
 * the balls are drawn just small enough that the TRUE count fits (about 10% under true size). Past MAX_DRAWN the
 * balls are only a picture of the fill: MAX_DRAWN of them fall and the counter runs to the true number.
 */

export type FillStep = {
  /** The container's name, as shown ("THE MOON"). */
  container: string
  /** Its texture in assets/textures. */
  texture: string
  /** What fills it, plural, as the counter writes it ("Moons"). */
  filler: string
  /** The filler's texture. */
  fillerTexture: string
  /** The TRUE number that fits (by volume). */
  count: number
  /** Small print after the fill (a real fact). */
  fact: string
  /** Seconds this step lasts. */
  seconds: number
  /** The container glows (a star): its colour. */
  glow?: string
  /** The balls glow (stars). */
  fillerGlow?: boolean
  /** Multiply the container's texture by this colour (Betelgeuse from sun.jpg). */
  tint?: string
  /** Multiply the balls' texture by this colour. */
  fillerTint?: string
}

export type FillStory = {
  name: string
  /** The white bar that stays all video. */
  bar: string
  song: { file: string; seconds: number }
  steps: FillStep[]
}

export const FILL_FPS = 30
/** More than this many balls are not drawn one for one (the counter still runs to the true number). */
export const MAX_DRAWN = 3200

/** Seconds inside a step (from its start). */
export const PHASE = {
  pop: 0.25, // pops in from POP_FROM x its size
  popFrom: 1.3,
  nameIn: 0.12,
  openFrom: 1.0, // the slice starts
  openTo: 2.0, // down to the dish
  fillFrom: 2.15, // first ball lands
  /** the last ball lands this long before the step ends */
  fillEndBefore: 1.9,
  /** the shell closes over this long */
  close: 0.55,
  /** a ball falls this many radii of the container */
  dropHeight: 1.9, // a fall this long takes dropSeconds
  /** seconds a ball takes to fall dropHeight */
  dropSeconds: 0.55,
}
/** Balls appear at this height (container radius 1) - just under the white bar on screen - and fall from there. */
export const SPAWN_Y = 1.12
/** The dish left when the top is sliced away: the cut sits this far down (container radius 1). */
export const DISH = -0.86

let story: FillStory | null = null
export const setFillStory = (s: FillStory) => { if (story !== s) { story = s; cache.clear() } }
export const fillStory = () => {
  if (!story) throw new Error('No fill story set')
  return story
}

export const stepStarts = (s: FillStory) => {
  const out: number[] = []
  let t = 0
  for (const st of s.steps) { out.push(t); t += st.seconds }
  return out
}
export const storySeconds = (s: FillStory) => s.steps.reduce((a, st) => a + st.seconds, 0)

/** Which step is on screen at t, and how far into it. */
export function stepAt(t: number) {
  const s = fillStory()
  const starts = stepStarts(s)
  let i = 0
  while (i + 1 < starts.length && t >= starts[i + 1]) i++
  return { i, step: s.steps[i], local: t - starts[i] }
}

// ---------------------------------------------------------------------------------------------------------------
// Packing: the lowest N sites of a jittered face-centred-cubic lattice inside the container, filled bottom-up.

const rand = (seed: number) => () => {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

export type Ball = {
  /** where it comes to rest (container radius 1, y up) */
  x: number; y: number; z: number
  /** when it lands (seconds into the step) */
  land: number
  /** a fixed turn + its spin while falling */
  ax: number; ay: number; spin: number
  /** where it starts sideways, relative to its rest spot */
  dx: number; dz: number
}
export type Pile = { r: number; balls: Ball[]; /** shell height after k balls have landed */ level: number[]; drawn: number }

function sites(r: number, off: [number, number, number] = [0, 0, 0]) {
  const a = r * Math.SQRT2 // FCC: nearest neighbours 2r apart
  const lim = 1 - r * 1.3 // the jitter and the bounce must never poke a ball through the closed shell
  const n = Math.ceil(1 / a) + 1
  const out: [number, number, number][] = []
  for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) for (let k = -n; k <= n; k++) {
    if ((i + j + k) & 1) continue
    const x = (i + off[0]) * a, y = (j + off[1]) * a, z = (k + off[2]) * a
    if (x * x + y * y + z * z <= lim * lim) out.push([x, y, z])
  }
  return out
}

const cache = new Map<number, Pile>()

/** The pile of step i: computed once. */
export function pileOf(i: number): Pile {
  const hit = cache.get(i)
  if (hit) return hit
  const st = fillStory().steps[i]
  const drawn = Math.max(1, Math.min(MAX_DRAWN, Math.round(st.count)))
  // The biggest r whose lattice still holds `drawn` sites (bisection), trying a few lattice offsets - the wall
  // wastes a lot of room when there are few balls, and where the lattice sits changes how much.
  const offsets: [number, number, number][] = [[0, 0, 0], [0.5, 0, 0], [0.5, 0.5, 0], [0.5, 0.5, 0.5], [0.25, 0.25, 0.25], [0, 0.5, 0], [0.25, 0, 0.5], [0.33, 0.66, 0]]
  let r = 0, off = offsets[0]
  for (const o of offsets) {
    let lo = 0.01, hi = 0.6
    for (let k = 0; k < 40; k++) {
      const mid = (lo + hi) / 2
      if (sites(mid, o).length >= drawn) lo = mid; else hi = mid
    }
    if (lo > r) { r = lo; off = o }
  }
  const rnd = rand(7919 * (i + 1))
  const all = sites(r, off).map(([x, y, z]) => {
    const j = r * 0.16
    return { x: x + (rnd() - 0.5) * j, y: y + (rnd() - 0.5) * j, z: z + (rnd() - 0.5) * j, key: y + rnd() * r * 2.2 }
  })
  all.sort((p, q) => p.key - q.key)
  const chosen = all.slice(0, drawn)
  // Landing times: a slow first few, then faster (u^1.35) - the count reads one by one, then pours.
  const from = PHASE.fillFrom
  const to = st.seconds - PHASE.fillEndBefore
  const balls: Ball[] = chosen.map((p, k) => {
    const u = drawn === 1 ? 0 : k / (drawn - 1)
    return {
      x: p.x, y: p.y, z: p.z,
      land: from + (to - from) * Math.pow(u, 1.35),
      ax: rnd() * Math.PI * 2, ay: rnd() * Math.PI * 2, spin: (rnd() - 0.5) * 9,
      dx: (rnd() - 0.5) * 0.35, dz: (rnd() - 0.5) * 0.35,
    }
  })
  // The shell stands just over the pile: running highest top after k balls.
  const level: number[] = [DISH]
  let top = DISH
  for (const b of balls) { top = Math.max(top, b.y + r * 1.4); level.push(Math.min(1.02, top)) }
  const pile = { r, balls, level, drawn }
  cache.set(i, pile)
  return pile
}

const easeInOut = (u: number) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2)
const clamp01 = (u: number) => Math.max(0, Math.min(1, u))

/** Seconds ball b takes to fall from SPAWN_Y to its rest spot (gravity: time ~ sqrt(distance)). */
const fallOf = (b: Ball) => PHASE.dropSeconds * Math.sqrt(Math.max(0.05, SPAWN_Y - b.y) / PHASE.dropHeight)

/** Where ball b is at local time t (null = not in the air yet). `grow` 0..1 = it appears (scales up) as it spawns. */
export function ballAt(b: Ball, t: number, r: number) {
  const fall = fallOf(b)
  const start = b.land - fall
  if (t < start) return null
  if (t >= b.land) {
    // a small damped bounce after landing
    const a = t - b.land
    const hop = a < 0.35 ? Math.abs(Math.sin(a * 18)) * Math.exp(-a * 12) * r * 0.5 : 0
    return { x: b.x, y: b.y + hop, z: b.z, turn: b.spin * fall, grow: 1 }
  }
  const u = (t - start) / fall // 0..1, falling under gravity: height ~ (1-u^2)
  const h = (SPAWN_Y - b.y) * (1 - u * u)
  const side = (1 - u) * (1 - u)
  return { x: b.x + b.dx * side, y: b.y + h, z: b.z + b.dz * side, turn: b.spin * (t - start), grow: Math.min(1, (t - start) / 0.09) }
}
/** How many balls have landed by local time t. */
export function landedAt(p: Pile, t: number) {
  let lo = 0, hi = p.balls.length
  while (lo < hi) { const m = (lo + hi) >> 1; if (p.balls[m].land <= t) lo = m + 1; else hi = m }
  return lo
}

/** The height the shell is cut at (y <= h is drawn), local time t. */
export function shellAt(i: number, t: number) {
  const st = fillStory().steps[i]
  const p = pileOf(i)
  if (t < PHASE.openFrom) return 1.05
  if (t < PHASE.openTo) return 1.05 + (DISH - 1.05) * easeInOut((t - PHASE.openFrom) / (PHASE.openTo - PHASE.openFrom))
  // During the fill: follow the pile, smoothly (the level of the balls landed 0.25 s ago -> now).
  const k = landedAt(p, t)
  const level = p.level[k]
  const closeFrom = st.seconds - PHASE.fillEndBefore + 0.15
  if (t < closeFrom) return level
  return level + (1.05 - level) * easeInOut(clamp01((t - closeFrom) / PHASE.close))
}

/** The counter: the true number, in step with the balls landed. */
export function counterAt(i: number, t: number) {
  const st = fillStory().steps[i]
  const p = pileOf(i)
  const k = landedAt(p, t)
  if (k >= p.drawn) return st.count
  return Math.round((st.count * k) / p.drawn)
}

/** 0..1: how far the pop-in is (1 = full size). */
export const popAt = (t: number) => {
  const u = clamp01(t / PHASE.pop)
  return PHASE.popFrom + (1 - PHASE.popFrom) * (1 - Math.pow(1 - u, 3))
}

/** Writing: the name, the question, the counter, the fact - each 0..1 opacity. */
export function textAt(i: number, t: number) {
  const st = fillStory().steps[i]
  const fillEnd = st.seconds - PHASE.fillEndBefore
  const fade = (a: number, b: number, w = 0.18) => clamp01(Math.min((t - a) / w, (b - t) / w))
  return {
    name: fade(PHASE.nameIn, PHASE.openFrom + 0.05, 0.15),
    question: fade(PHASE.openFrom + 0.15, PHASE.fillFrom, 0.15),
    counter: fade(PHASE.fillFrom - 0.05, st.seconds + 1),
    fact: fade(fillEnd + 0.55, st.seconds + 1, 0.3),
  }
}

/** Big totals count in round steps (4 significant figures), so a passing number reads 120,700,000, not 120,698,750. */
export const formatCount = (n: number) => {
  const v = Math.round(n)
  const keep = v >= 100000 ? Math.pow(10, Math.floor(Math.log10(v)) - 3) : 1
  return (Math.round(v / keep) * keep).toLocaleString('en-US')
}

/** Problems with a story (empty = fine). Textures are checked by the script that has the folder. */
export function fillStoryProblems(s: FillStory) {
  const out: string[] = []
  if (!s.steps?.length) out.push('The story has no steps.')
  for (const [k, st] of (s.steps ?? []).entries()) {
    const at = `Step ${k + 1} (${st.container ?? '?'})`
    if (!st.container || !st.texture || !st.filler || !st.fillerTexture) out.push(`${at}: container, texture, filler and fillerTexture are all needed.`)
    if (!(st.count >= 1)) out.push(`${at}: count must be 1 or more.`)
    if (!(st.seconds >= PHASE.fillFrom + PHASE.fillEndBefore + 1)) out.push(`${at}: seconds must be at least ${PHASE.fillFrom + PHASE.fillEndBefore + 1}.`)
  }
  const total = storySeconds(s)
  if (s.song && Math.abs(total - s.song.seconds) > 0.05) out.push(`The steps add up to ${total.toFixed(2)} s but the song is ${s.song.seconds} s.`)
  return out
}
