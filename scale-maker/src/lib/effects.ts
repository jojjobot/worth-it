/**
 * The movement effects: how strong each one is at a given moment. Same discipline as
 * layout.ts - this file decides, the scene only draws - so the preview and the export are
 * the same numbers. Everything here comes from the CAMERA PATH, so nothing can drift from it.
 */
import { ease, FPS, HEIGHT, inOpening, slideMotion, tourCamera, WIDTH, type Row, type Tour } from './layout.ts'

/** One effect: switched on or not, and how strong (0-100). */
export type Effect = { on: boolean; amount: number }
export type Effects = {
  /** Sideways blur while the camera moves fast. */
  blur: Effect
  /** The starfield stretches into short lines in the direction of travel. */
  streak: Effect
  /** Thin lines along the top and bottom edges during travel. */
  lines: Effect
  /** A small, quickly dying wobble on each arrival. */
  shake: Effect
  /** Everything but the object being looked at goes a little soft. */
  focus: Effect
  /** Scales every effect that is on: 100 = as set, 0 = none, 150 = half as much again. */
  master: number
}
export const EFFECT_NAMES = ['blur', 'streak', 'lines', 'shake', 'focus'] as const
export type EffectName = (typeof EFFECT_NAMES)[number]

export const DEFAULT_FX: Effects = {
  blur: { on: true, amount: 30 },
  streak: { on: true, amount: 30 },
  lines: { on: false, amount: 40 },
  shake: { on: false, amount: 25 },
  focus: { on: false, amount: 40 },
  master: 100,
}

/** An older saved setting lacks some (or all) of these: the defaults fill them in. */
export function fxOf(fx: Partial<Effects> | undefined): Effects {
  const out = { ...DEFAULT_FX, ...fx }
  for (const k of EFFECT_NAMES) out[k] = { ...DEFAULT_FX[k], ...fx?.[k] }
  return out
}

/** 0-1.5: what an effect actually gets, after its switch, its own amount and the master. */
export function strength(fx: Effects, k: EffectName): number {
  return fx[k].on ? (Math.max(0, fx[k].amount) / 100) * (Math.max(0, fx.master) / 100) : 0
}

/**
 * How fast the picture moves at this moment, in pixels per frame. `pan`: how far the point in
 * the middle of the screen slid sideways since the frame before (signed: + = to the right).
 * `zoom`: how far the edge of the screen moved in or out from the zoom alone.
 * Measured on the planets: the fly-in peaks at 147 px, travels at 30-130; a row of tall
 * buildings is almost all zoom (pan under 10, zoom 20-25).
 */
export function motionAt(row: Row, tour: Tour, t: number): { pan: number; zoom: number } {
  if (t <= 0) return { pan: 0, zoom: 0 }
  // Sliding, the objects move, not the camera - and the first slide in IS a move.
  if (tour.style === 'slide') return slideMotion(row, tour, t)
  // The opening never moves: the entrance stands still, and the cut from the sneak peek to
  // the first object is a cut, not a move - read as one it would smear the whole sky.
  if (inOpening(tour, t) || inOpening(tour, t - 1 / FPS)) return { pan: 0, zoom: 0 }
  const now = tourCamera(row, tour, t)
  const before = tourCamera(row, tour, t - 1 / FPS)
  const mid = WIDTH / 2
  const wx = (mid - now.left) / now.s
  return { pan: mid - (before.left + wx * before.s), zoom: Math.abs(Math.log(now.s / before.s)) * mid }
}

/**
 * Motion blur, as the SVG blur's horizontal spread in px. A film camera's half-open shutter
 * smears a point over half its travel in a frame, which as a gaussian is about 0.14x the
 * speed; at full strength (100) this is 0.25x - a stylised look - and 30 (the default) is
 * 0.075x, so the planets' fastest travel gives ~10 px. Under half a pixel it is not drawn at
 * all, which is what keeps the cost to the frames that move.
 */
const BLUR = { perPx: 0.25, max: 40, min: 0.5 }
export function blurAt(fx: Effects, motion: { pan: number }): number {
  const b = Math.min(BLUR.max, strength(fx, 'blur') * BLUR.perPx * Math.abs(motion.pan))
  return b < BLUR.min ? 0 : b
}

/**
 * How fast the camera is going, 0-1: the sideways slide and the zoom at the screen's edge
 * together, against SPEED_FULL px a frame. The travels between planets reach it; a slow creep
 * does not. The effects that are about "moving fast" (streaks, speed lines) follow this.
 */
const SPEED_FULL = 100
export function speedOf(motion: { pan: number; zoom: number }): number {
  return Math.min(1, Math.hypot(motion.pan, motion.zoom) / SPEED_FULL)
}

/**
 * Star streak: how long the starfield's lines are (px) and which way they trail (-1 = to the
 * left of each star, +1 = right). The picture slides one way, so the streak trails the other.
 * Drawn as ONE more copy of the starfield, blurred sideways into lines and brightened back up
 * (a blur spreads a 1 px star thin), laid over the stars and shifted half a length back so
 * the line trails. Stepped copies were tried first and came out as dotted dashes.
 */
export const STREAK = { maxPx: 120, min: 1.5 }
export function streakAt(fx: Effects, motion: { pan: number; zoom: number }): { length: number; dir: number; spread: number; gain: number } {
  const raw = strength(fx, 'streak') * STREAK.maxPx * speedOf(motion)
  const length = raw < STREAK.min ? 0 : Math.min(STREAK.maxPx * 1.5, raw)
  const spread = length / 3
  return { length, dir: motion.pan > 0 ? -1 : 1, spread, gain: 1 + spread * 0.9 }
}

/**
 * Speed lines: thin white lines in two bands along the top and bottom edges, sliding the way
 * the picture slides and only as visible as the camera is fast. Where each one sits and how
 * long it is comes from a fixed list, so every frame of the export draws the same line in
 * the same place the preview did.
 */
export type SpeedLine = { x: number; y: number; length: number; thickness: number; opacity: number }
const LINES = { count: 18, band: 0.13, min: 0.02 }
const seeded = (i: number, k: number) => {
  const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453
  return v - Math.floor(v)
}
export function speedLinesAt(fx: Effects, motion: { pan: number; zoom: number }, frame: number): SpeedLine[] {
  const a = strength(fx, 'lines') * speedOf(motion)
  if (a < LINES.min) return []
  const dir = motion.pan < 0 ? -1 : 1
  return Array.from({ length: LINES.count }, (_, i) => {
    const top = i % 2 === 0
    const inBand = seeded(i, 1) * LINES.band
    const y = top ? 0.015 + inBand : 1 - 0.015 - inBand
    const length = 160 + seeded(i, 2) * 300
    const pace = 50 + seeded(i, 3) * 70 // px a frame
    const run = WIDTH + length
    const x = ((((seeded(i, 4) * run + dir * frame * pace) % run) + run) % run) - length
    // Lines nearest the edge are the strongest; the ones reaching into the picture fade.
    const opacity = Math.min(0.85, a * (1 - (inBand / LINES.band) * 0.6) * (0.6 + 0.4 * seeded(i, 5)))
    return { x, y: y * HEIGHT, length, thickness: 1.5 + seeded(i, 6) * 1.5, opacity }
  })
}

/**
 * Camera shake: a small wobble when the camera lands (the end of the entrance and of each
 * travel), dying away within SHAKE.seconds. At full strength it starts at SHAKE.px; the
 * default (25) is a quarter of that - felt more than seen. Worked out from the time since the
 * landing, so it is the same wobble in the preview and the export.
 */
export const SHAKE = { px: 16, seconds: 0.18 }
export function shakeAt(fx: Effects, tour: Tour, t: number): { x: number; y: number } {
  const amp = strength(fx, 'shake') * SHAKE.px
  if (amp <= 0) return { x: 0, y: 0 }
  const landing = tour.legs.find((l) => (l.kind === 'entrance' || l.kind === 'travel') && l.end > l.start && t >= l.end && t < l.end + SHAKE.seconds)
  if (!landing) return { x: 0, y: 0 }
  const age = t - landing.end
  const fall = Math.exp(-age * 25)
  return { x: amp * fall * Math.sin(age * 2 * Math.PI * 22), y: 0.6 * amp * fall * Math.cos(age * 2 * Math.PI * 17) }
}

/**
 * Depth blur: how soft each object is (px of CSS blur). The one being looked at is sharp;
 * during a travel the focus pulls from the one being left to the one arrived at, with the
 * same easing as the camera; the last wide shot brings everything into focus. A small object
 * is never blurred by more than a share of its own size, or it would smear to nothing.
 */
export const FOCUS = { px: 10, ofSize: 0.12 }
export function focusAt(tour: Tour, t: number, n: number): number[] {
  const leg = tour.legs.find((l) => t < l.end) ?? tour.legs[tour.legs.length - 1]
  const out = Array.from({ length: n }, () => 0)
  const u = Math.min(1, Math.max(0, (t - leg.start) / Math.max(1e-9, leg.end - leg.start)))
  if (leg.kind === 'peek') out[tour.peek?.index ?? 0] = 1
  else if (leg.kind === 'empty' || leg.kind === 'entrance') out[0] = 1
  else if (leg.kind === 'hold') out[leg.index] = 1
  else if (leg.kind === 'travel') { out[leg.from] = 1 - ease(u); out[leg.to] = ease(u) }
  else {
    // The wide shot: everything sharpens over the pull-back (2.2 s of its length).
    const e = ease(Math.min(1, (t - leg.start) / 2.2))
    return out.map((_, i) => (i === n - 1 ? 1 : e))
  }
  return out
}
export function depthBlurAt(fx: Effects, focus: number, sizePx: number): number {
  const b = Math.min(strength(fx, 'focus') * FOCUS.px * (1 - focus), sizePx * FOCUS.ofSize)
  return b < 0.3 ? 0 : b
}
