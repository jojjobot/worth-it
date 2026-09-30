/**
 * The hook - the first seconds, where a Short is kept or scrolled past. Seven switches, each
 * on its own. WHEN each piece of writing shows is worked out here and nowhere else; the scene
 * only draws (src/video/hook/), so the preview and the export cannot disagree. The three that
 * move the camera (instant start, sneak peek, punch-in) live in the camera path in layout.ts,
 * as ordinary legs of the tour - so beat-sync will reach them like any other arrival.
 */
import type { Thing } from './parse'
import { FPS, inOpening, legAt, PEEK, type Tour } from './layout.ts'

export type Hook = {
  /** Something visible and moving on frame 1 - no empty sky first. */
  instantStart: boolean
  /** The big question in the upper third for the first HOOK_TEXT.seconds. */
  hookText: boolean
  /** Its words. Empty = "How small is <first object> really?" */
  question: string
  /** The biggest object for 0.7 s before anything else. */
  peek: boolean
  peekText: string
  /** "1 / 8" in the top-left corner. */
  counter: boolean
  /** The size under the name in the caption, counting up. Off: the name alone. */
  sizeNumber: boolean
  /** A quick 5% push-in (and the whoosh, if one is set) as the first object settles. */
  punch: boolean
  /** "the last one is insane" around the halfway point. */
  tease: boolean
  teaseText: string
}

export const DEFAULT_HOOK: Hook = {
  instantStart: true,
  hookText: true,
  question: '',
  peek: false,
  peekText: '…but let’s start small',
  counter: true,
  sizeNumber: true,
  punch: false,
  tease: false,
  teaseText: 'the last one is insane',
}

/** An older save, or a missing field, falls back to the default for that one switch. */
export const hookOf = (h?: Partial<Hook> | null): Hook => ({ ...DEFAULT_HOOK, ...(h ?? {}) })

/** On screen from frame 1 for `seconds`, the last `fadeOut` fading; it grows a touch all along so it is never frozen. */
export const HOOK_TEXT = { seconds: 2.5, fadeOut: 0.3, grow: 0.04 }
/** Around the halfway point, for `seconds`, fading in and out over `fade`. */
export const TEASE = { seconds: 1.5, fade: 0.25 }
/** The counter's number pops this much bigger when it changes, settling over `seconds`. */
export const COUNTER = { pop: 0.25, seconds: 0.25 }

/** The question as it will be shown - the typed one, or one made from the first object's name. */
export function questionFor(hook: Hook, things: Thing[]): string {
  const typed = hook.question.trim()
  if (typed) return typed
  return things.length ? `How small is ${things[0].name} really?` : 'How small is it really?'
}

/** The hook text's strength (0-1) and scale at `t` seconds, or null when it is not on screen. */
export function hookTextAt(hook: Hook, t: number): { opacity: number; scale: number } | null {
  if (!hook.hookText || t >= HOOK_TEXT.seconds) return null
  const opacity = Math.min(1, (HOOK_TEXT.seconds - t) / HOOK_TEXT.fadeOut)
  return { opacity, scale: 1 + HOOK_TEXT.grow * (t / HOOK_TEXT.seconds) }
}

/** The small line under the sneak peek, while the peek is on screen (it sinks with it). */
export function peekTextAt(hook: Hook, tour: Tour, t: number): { opacity: number } | null {
  if (!hook.peek || !tour.peek) return null
  const leg = legAt(tour, t)
  if (leg.kind !== 'peek') return null
  return { opacity: Math.min(1, (leg.end - t) / PEEK.fadeOut) }
}

/**
 * "n / of": n is the newest object ARRIVED - it goes up the moment the camera lands on the
 * next one, not when the travel starts. Shown from the first object's entrance (not during
 * the sneak peek, which would give the ending's number away).
 */
export function counterAt(hook: Hook, tour: Tour, t: number): { n: number; of: number; pop: number } | null {
  if (!hook.counter) return null
  const of = tour.cams.length
  const leg = legAt(tour, t)
  if (leg.kind === 'peek' || leg.kind === 'empty') return null
  if (inOpening(tour, t)) return { n: 1, of, pop: 0 }
  let n = 1
  let since = Infinity
  for (const l of tour.legs) {
    if (l.kind !== 'hold' || t < l.start) continue
    n = l.index + 1
    since = t - l.start
  }
  // The first number arrives with the object, not as a change - no pop.
  const pop = n > 1 && since < COUNTER.seconds ? 1 - since / COUNTER.seconds : 0
  return { n, of, pop }
}

/** When the tease starts: the halfway point of the video, but never over the hook text. */
export function teaseStart(hook: Hook, videoSeconds: number): number {
  const half = videoSeconds / 2 - TEASE.seconds / 2
  return Math.max(half, hook.hookText ? HOOK_TEXT.seconds : 0)
}

export function teaseAt(hook: Hook, t: number, videoSeconds: number): { opacity: number } | null {
  if (!hook.tease) return null
  const start = teaseStart(hook, videoSeconds)
  const into = t - start
  if (into < 0 || into >= TEASE.seconds) return null
  return { opacity: Math.min(1, into / TEASE.fade, (TEASE.seconds - into) / TEASE.fade) }
}

/** Frames in the "first 3 seconds" test. */
export const FIRST_SECONDS = 3
export const firstFrames = () => FIRST_SECONDS * FPS
