/**
 * The movement effects: how strong each one is at a given moment. Same discipline as
 * layout.ts - this file decides, the scene only draws - so the preview and the export are
 * the same numbers. Everything here comes from the CAMERA PATH, so nothing can drift from it.
 */
import { FPS, tourCamera, WIDTH, type Row, type Tour } from './layout.ts'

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
