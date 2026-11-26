/**
 * Sound effects (2026-11-26, the engine overhaul's step 2a): what the SFX bus plays and when - an impact on
 * every arrival PITCHED BY SIZE, a whoosh that follows the camera's own speed and is panned the way it
 * travels, a low drone that sinks as the objects grow, and the music dipped under each impact. Same
 * discipline as layout.ts / effects.ts: this file DECIDES from the tour; server/sfx.js only synthesises
 * the numbers it is given (oscillators, noise, envelopes - no samples), so the page's preview and the
 * export hear the same plan. Pure TS, no DOM, runs under node.
 */
import { FPS, type Row, type Tour } from './layout.ts'
import { motionAt } from './effects.ts'

/** The settings: one master switch for the whole bus, every layer mutable, one level for all of it. */
export type SfxSettings = {
  /** Master switch. Off = the video sounds exactly as before (old presets never turn it on). */
  on: boolean
  impacts: boolean
  whoosh: boolean
  drone: boolean
  /** The music dips under each impact. */
  duck: boolean
  /** The sub-bass drop under the big impacts - a headphones-only bonus that carries nothing the rest does not. */
  sub: boolean
  /** The whole bus, in dB against its own design level (-12 to +6). */
  level: number
}
export const DEFAULT_SFX: SfxSettings = { on: false, impacts: true, whoosh: true, drone: true, duck: true, sub: true, level: 0 }
export const sfxOf = (s: Partial<SfxSettings> | undefined): SfxSettings => ({ ...DEFAULT_SFX, ...s })

/**
 * The numbers the synthesiser and the ducking read. Pitch is by the LOG of the object's size, spread over
 * the row (smallest = `high`, biggest = `low`), so the arrivals are heard as one falling line whatever the
 * range of the list - 2,000 Hz down to 350 Hz, all above a phone speaker's ~300 Hz floor. Length, attack and
 * room size grow with size too (server/sfx.js), so size reads even with everything under 300 Hz cut away.
 */
export const SFX = {
  impact: { high: 2000, low: 350, shortest: 0.09, longest: 1.7, sub: 0.35, attackMin: 0.0008, attackMax: 0.11, roomMin: 0.1, roomMax: 2.6 },
  /** Music dip under each impact: -3.5 dB, in 10 ms, held 200 ms, back over 150 ms. Mirrored in server/sfx.js (the export's ffmpeg expression). */
  duck: { db: -3.5, attack: 0.01, hold: 0.2, release: 0.15 },
  /** Whoosh: camera speed (px/frame, motionAt) that counts as full; pan at most this far. */
  whoosh: { full: 80, pan: 0.75 },
  /** Drone: the smallest object's fundamental, how many octaves it falls to the biggest, fade in/out. */
  drone: { high: 98, octaves: 1, fade: 1.5 },
} as const

export type SfxImpact = { at: number; u: number }
export type SfxPlan = {
  /** The whole length, seconds. */
  seconds: number
  fps: number
  layers: { impacts: boolean; whoosh: boolean; drone: boolean; duck: boolean; sub: boolean }
  level: number
  /** One per arrival: when (video seconds) and how big, 0 = the smallest in the row, 1 = the biggest. */
  impacts: SfxImpact[]
  /** Per frame: camera speed 0-1, where it pans (-1 left .. 1 right), and the drone's size 0-1. */
  speed: number[]
  pan: number[]
  size: number[]
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const smooth = (u: number) => u * u * (3 - 2 * u)

/**
 * The plan for one ordinary row video. `offset` = seconds before the tour starts (a title card), `seconds`
 * = the video's whole length. Arrivals are the ends of the entrance and travel legs - the same moments the
 * captions, counter and beat sync call arrivals (a static opening's zero-length entrance is one at 0).
 */
export function sfxPlan(row: Row, tour: Tour, s: SfxSettings, seconds: number, offset = 0): SfxPlan {
  const logs = row.items.map((it) => Math.log(Math.max(1e-30, it.thing.metres)))
  const lo = Math.min(...logs)
  const hi = Math.max(...logs)
  const uOf = (i: number) => (hi - lo < 1e-9 ? 0.5 : (logs[i] - lo) / (hi - lo))

  const impacts: SfxImpact[] = []
  for (const leg of tour.legs) {
    if (leg.kind === 'entrance') impacts.push({ at: leg.end + offset, u: uOf(0) })
    else if (leg.kind === 'travel') impacts.push({ at: leg.end + offset, u: uOf(leg.to) })
  }

  const frames = Math.max(1, Math.round(seconds * FPS))
  const speed: number[] = []
  const pan: number[] = []
  const size: number[] = []
  for (let f = 0; f < frames; f++) {
    const t = f / FPS - offset
    if (t <= 0 || t > tour.total) {
      speed.push(0)
      pan.push(0)
      size.push(t <= 0 ? uOf(0) : sizeAt(tour, uOf, tour.total))
      continue
    }
    const m = motionAt(row, tour, t)
    const v = clamp(Math.hypot(m.pan, m.zoom) / SFX.whoosh.full, 0, 1)
    speed.push(+v.toFixed(4))
    // The camera travels the OTHER way to the picture: things sliding left = the camera going right.
    pan.push(+clamp(-m.pan / SFX.whoosh.full, -1, 1).toFixed(4))
    size.push(+sizeAt(tour, uOf, t).toFixed(4))
  }
  return {
    seconds, fps: FPS,
    layers: { impacts: s.impacts, whoosh: s.whoosh, drone: s.drone, duck: s.duck, sub: s.sub },
    level: clamp(s.level, -12, 6),
    impacts, speed, pan, size,
  }
}

/** How big the object being looked at is, 0-1, eased across each move so the drone glides, never steps. */
function sizeAt(tour: Tour, uOf: (i: number) => number, t: number): number {
  for (const leg of tour.legs) {
    if (t < leg.start || t > leg.end) continue
    if (leg.kind === 'hold') return uOf(leg.index)
    if (leg.kind === 'travel') return uOf(leg.from) + (uOf(leg.to) - uOf(leg.from)) * smooth(clamp((t - leg.start) / Math.max(1e-6, leg.end - leg.start), 0, 1))
    if (leg.kind === 'final') {
      const holds = tour.legs.filter((l) => l.kind === 'hold')
      const last = holds[holds.length - 1]
      return last && last.kind === 'hold' ? uOf(last.index) : 1
    }
    return uOf(0)
  }
  return 0
}

/** The music's gain (linear) at a moment: 1, dipped under each impact. The preview and the export both read it. */
export function duckAt(plan: Pick<SfxPlan, 'impacts' | 'layers'>, t: number): number {
  if (!plan.layers.duck || !plan.layers.impacts) return 1
  const d = SFX.duck
  let deepest = 0
  for (const { at } of plan.impacts) {
    const x = t - at
    const w = x < -d.attack || x > d.hold + d.release ? 0 : x < 0 ? 1 + x / d.attack : x <= d.hold ? 1 : 1 - (x - d.hold) / d.release
    if (w > deepest) deepest = w
  }
  return Math.pow(10, (d.db * deepest) / 20)
}
