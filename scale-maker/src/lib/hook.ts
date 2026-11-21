/**
 * The hook - the first seconds, where a Short is kept or scrolled past. Seven switches, each
 * on its own. WHEN each piece of writing shows is worked out here and nowhere else; the scene
 * only draws (src/video/hook/), so the preview and the export cannot disagree. The three that
 * move the camera (instant start, sneak peek, punch-in) live in the camera path in layout.ts,
 * as ordinary legs of the tour - so beat-sync will reach them like any other arrival.
 */
import type { Thing } from './parse'
import { FPS, inOpening, legAt, PEEK, type Opening, type Tour } from './layout.ts'

export type Hook = {
  /**
   * 'static' (the default since 2026-10-06): frame 0 already shows the first object at full size with
   * its caption - the user's swipe-away rate was 50-55%. 'flyin' = the old slide in from the right; 'flyleft' = the same from the left.
   */
  opening: Opening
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
  /**
   * The caption is already up - name and the FULL size, no fade, no count-up - from the moment its
   * object first shows on screen, like the labels in An-Ki's Shorts (the user, 2026-10-15). Off: it
   * comes in once the object has arrived, as before.
   */
  instantCaption: boolean
  /**
   * Every object carries its OWN caption, glued to it like the labels in An-Ki's Shorts (the user,
   * 2026-10-15: "while travelling you might see a part of Saturn and already see the Satur... and the
   * rest will come"): it moves with the object, is cut off by the frame edge as it slides in, and grows
   * and shrinks with it. At the object's arrival it sits exactly where the fixed caption would.
   * Implies instantCaption (always in full, no fade, no count-up).
   */
  followCaption: boolean
  /** A quick 5% push-in (and the whoosh, if one is set) as the first object settles. */
  punch: boolean
  /** "the last one is insane" around the halfway point. */
  tease: boolean
  teaseText: string
  /** A small white box with a title ("Biggest black holes") that drops in from above at the start. */
  titleBox: boolean
  /** Its words. Empty = no box at all. */
  titleText: string
  /**
   * How far down the white bars (title box, hook question) hang, px of the 1920 frame. 190 = just under
   * YouTube's top bar (moved off the very top 2026-10-05: the phone camera covered them); the user's slider.
   */
  barTop: number
  /**
   * Where the fixed caption sits: 'under' = centred under the ground line (as before); 'topLeft' = a left-aligned
   * block in the upper part of the frame - the name in bold, the line's note under it in thin white, up to three
   * lines - like An-Ki's "How Big is the Outerverse" Short (2026-10-25). Left out: 'under'. Glued captions ignore it.
   */
  captionPlace?: 'under' | 'topLeft'
  /**
   * The title bar STAYS for the whole video, smaller (TITLE_STAYS), with black above it - An-Ki's "Venus to the Sun"
   * banner (2026-11-20). Left out = the old drop-in box that leaves after 2 s.
   */
  barStays?: boolean
  /** With barStays: the banner opens big in the middle, then moves up into place (TitleBox.tsx BANNER_BIG). Off = as before. */
  bannerBig?: boolean
}

export const DEFAULT_HOOK: Hook = {
  opening: 'static',
  instantStart: true,
  hookText: true,
  question: '',
  peek: false,
  peekText: '…but let’s start small',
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
}

/** An older save, or a missing field, falls back to the default for that one switch. */
export const hookOf = (h?: Partial<Hook> | null): Hook => ({ ...DEFAULT_HOOK, ...(h ?? {}) })

/** The slider's range for barTop: the very top edge down to well into the upper half. */
export const BAR_TOP = { min: 0, max: 700 }
/** Where the white bars hang, px - always inside BAR_TOP, whatever an old or hand-edited save says. */
export const barTopOf = (hook: Hook) =>
  Math.min(BAR_TOP.max, Math.max(BAR_TOP.min, Number.isFinite(hook.barTop) ? hook.barTop : DEFAULT_HOOK.barTop))

/**
 * The hook question (2026-10-01, the user's call): a small WHITE BOX at the top, like the title
 * box, that falls in from above on frame 1 (`drop`, with a little bounce), stays, and lifts back
 * out over the last `rise` - gone at `seconds`. Smaller writing than the title box. Slowed down
 * twice the same day: now 1.3 s in, 1.1 s out (it starts leaving at 2.5 s), and a full-width
 * white bar, square corners, no gaps at the sides - hung under YouTube's top bar since 2026-10-05 (TITLE_BOX.top).
 */
export const HOOK_TEXT = { seconds: 3.6, drop: 1.3, rise: 1.1, fontSize: 46, padX: 40, padY: 28 }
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

/**
 * A box falling in from above and lifting back out: how far ABOVE its resting place it is (px,
 * 0 = resting) `t` seconds in, or null once it has gone. Falling it speeds up and lands with a
 * small bounce (back-out); leaving it speeds up as it goes (ease-in). `away` = far enough up to
 * be wholly out of the picture. Shared by the title box and the hook question.
 */
export function droppedAt(t: number, drop: number, total: number, rise: number, away: number): number | null {
  if (t < 0 || t >= total) return null
  if (t < drop) {
    const u = t / drop
    const c = 1.4 // how far the bounce goes past
    const e = 1 + (c + 1) * Math.pow(u - 1, 3) + c * Math.pow(u - 1, 2)
    return away * (1 - e)
  }
  const leaving = t - (total - rise)
  if (leaving <= 0) return 0
  const u = leaving / rise
  return away * u * u * u
}

/** Letter spacing of the white bars' writing, in em (2026-10-17: "make the text wider on everything"). */
export const BAR_TRACK = 0.04

/**
 * Roughly how wide a letter of the bars' heavy writing is, in em - pure (runs under node, no canvas), so
 * it errs WIDE: guessing one line too many only hangs the question a little lower under the white, while
 * guessing too few hid it behind the title box (2026-10-18: "HOW BIG CAN A PLANET GET?" was counted as
 * one line by letters x 0.58 and drew as two, covering the hook line).
 */
function letterEm(c: string): number {
  if (c === ' ') return 0.3
  if (/[A-Z]/.test(c)) return /[IJ]/.test(c) ? 0.4 : /[MW]/.test(c) ? 0.95 : 0.74
  if (/[0-9]/.test(c)) return 0.62
  if (/[a-z]/.test(c)) return /[ijlft]/.test(c) ? 0.35 : /[mw]/.test(c) ? 0.9 : 0.6
  return /[.,:;'!|]/.test(c) ? 0.32 : 0.62
}

/** Roughly how tall a white box of `text` is, wrapped by words to `maxWidth` (letterEm, plus the spacing). */
export function boxHeight(text: string, fontSize: number, padX: number, padY: number, maxWidth = TITLE_BOX.maxWidth): number {
  if (!text) return 0
  const room = maxWidth - 2 * padX
  const width = (w: string) => [...w].reduce((sum, c) => sum + (letterEm(c) + BAR_TRACK) * fontSize, 0)
  let lines = 1
  let line = ''
  for (const word of text.trim().split(/\s+/)) {
    const next = line ? line + ' ' + word : word
    if (line && width(next) > room) { lines++; line = word } else line = next
  }
  return lines * fontSize * 1.1 + 2 * padY
}

/** Where the hook question's box hangs from: the top, or just under the title box when that shows. */
export const hookBoxTop = (hook: Hook) => {
  const title = titleFor(hook)
  return title ? barTopOf(hook) + titleBoxHeight(title, titleLook(hook)) + TITLE_BOX.gap : barTopOf(hook)
}

/**
 * Where the bottom of the white bars is when they rest (px), or null with neither switched on - the
 * counter hangs below it, or it would sit ON the bars now they hang at TITLE_BOX.top, not the top edge.
 */
export function barsBottom(hook: Hook, question: string): number | null {
  const title = titleFor(hook)
  if (hook.hookText && question) return hookBoxTop(hook) + boxHeight(question, HOOK_TEXT.fontSize, HOOK_TEXT.padX, HOOK_TEXT.padY)
  return title ? barTopOf(hook) + titleBoxHeight(title, titleLook(hook)) : null
}

/**
 * The hook question's box at `t` seconds: `y` px above its place, or null when it is not on screen.
 * `still` = the Static opening (Tour.still): frame 0 is the finished picture, so the box is
 * already hanging in place - no drop - and leaves at the same moment it always did.
 */
export function hookTextAt(hook: Hook, t: number, text = 'x', still = false): { y: number } | null {
  if (!hook.hookText || !text) return null
  const { seconds, rise, fontSize, padX, padY } = HOOK_TEXT
  const drop = still ? 0 : HOOK_TEXT.drop
  // barStays (the info-box split, An-Ki's "LARGEST / SMALLEST THING" bars): it drops in and never leaves.
  const y = droppedAt(t, drop, hook.barStays ? Infinity : seconds, rise, hookBoxTop(hook) + boxHeight(text, fontSize, padX, padY) + 40)
  return y === null ? null : { y }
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

/**
 * The title box: drops in from above the frame over `drop` seconds (landing with a little
 * bounce), stays still for `stay`, then lifts back up out of the picture over `rise`. It hangs
 * from `top` px down. 2026-10-05, the user's call: NOT at the very top any more - on YouTube the phone's
 * camera and the top bar covered it. Where it hangs is now the user's slider, `Hook.barTop` (barTopOf),
 * default 190 px = SAFE.top, under YouTube's top bar. The hook question hangs from the same place (or under this box).
 */
export const TITLE_BOX = { drop: 1.3, stay: 2, rise: 1.1, fontSize: 64, padX: 44, padY: 30, gap: 0, maxWidth: 1080 }
/** The banner that stays (hook.barStays), measured on An-Ki's at 1080 wide: ~46 px bold capitals in an ~85 px bar. */
export const TITLE_STAYS = { fontSize: 46, padY: 18 }
export const titleLook = (hook: Hook) => (hook.barStays ? { fontSize: TITLE_STAYS.fontSize, padY: TITLE_STAYS.padY } : { fontSize: TITLE_BOX.fontSize, padY: TITLE_BOX.padY })

/** The words in the box as they will be shown, or '' when there is no box. */
export const titleFor = (hook: Hook) => (hook.titleBox ? hook.titleText.trim() : '')

/** Roughly how tall the box is: bold 64 px runs ~0.58 of its size a letter, wrapped to the box's width. */
export const titleBoxHeight = (text: string, look: { fontSize: number; padY: number } = TITLE_BOX) => boxHeight(text, look.fontSize, TITLE_BOX.padX, look.padY)

/**
 * Where the box is at `t` seconds: `y` = how far ABOVE its resting place (px, 0 = resting), or
 * null when it is not on screen. Falling it speeds up then lands with a small bounce (back-out);
 * leaving it speeds up as it goes (ease-in), the mirror of the fall.
 */
export function titleBoxAt(hook: Hook, t: number, still = false): { y: number } | null {
  const text = titleFor(hook)
  if (!text) return null
  const { stay, rise } = TITLE_BOX
  // The Static opening: in place at frame 0 (see hookTextAt), leaving when it always did.
  const drop = still ? 0 : TITLE_BOX.drop
  const y = droppedAt(t, drop, hook.barStays ? Infinity : TITLE_BOX.drop + stay + rise, rise, barTopOf(hook) + titleBoxHeight(text, titleLook(hook)) + 40)
  return y === null ? null : { y }
}

/** Frames in the "first 3 seconds" test. */
export const FIRST_SECONDS = 3
export const firstFrames = () => FIRST_SECONDS * FPS
