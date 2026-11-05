// Saved settings -> what the video is drawn with. The page (App.tsx) and `npm run today` both
// call these, so a video made from the command line is made exactly as the page would make it.
// Plain TS with no enums, so node runs it directly.
import type { BeatSync, Settings } from './api.ts'
import { beatSeconds, BOTTOM_CLEAR, HEIGHT, SPLIT } from './layout.ts'
import type { Hook } from './hook.ts'
import type { TourOptions } from './layout.ts'

/** The camera: every setting the tour is planned from. */
export function tourOf(s: Settings, hook: Hook): TourOptions {
  return {
    hold: s.holdSeconds, speed: s.travelSpeed, finalShot: s.direction === 'descending' ? s.finalShotDown : s.finalShot, direction: s.direction, fill: s.arriveFill, keep: s.keepInView, layout: s.layout === 'nested' ? 'centred' : s.layout === 'mirror' ? 'grounded' : s.layout, nested: s.layout === 'nested', firstSame: s.layout === 'mirror', centre: s.centreLine,
    opening: hook.opening, instantStart: hook.instantStart, openingHold: s.openingHold, peek: hook.peek, punch: hook.punch, drift: s.drift,
    style: s.moveStyle, slideSeconds: s.slideSeconds, slideHold: s.slideHold, slideEase: s.slideEase, keepPrevious: s.keepPrevious, slideEmpty: s.slideEmpty,
    zoomHold: s.zoomHold, zoomPace: s.zoomPace, zoomBack: s.zoomBack, zoomCaption: s.zoomCaption,
    firstExtra: s.firstHoldExtra, lastHold: s.lastHold, finalMove: s.finalMoveSeconds,
    keepBody: s.zoomKeep, ...beatTimes(s.beatSync),
    ...(hook.titleText.trim() ? { variety: varietyOf(hook.titleText) } : {}),
    // Caption at the top left: nothing under the objects, so centred ones may grow down to BOTTOM_CLEAR.
    ...(hook.captionPlace === 'topLeft' ? { bottom: BOTTOM_CLEAR } : {}),
  }
}

/** Each video's own starting point in the in-turn looks (TourOptions.variety): a hash of its banner, 0-839. */
export function varietyOf(banner: string): number {
  let h = 2166136261
  for (const c of banner.trim().toUpperCase()) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return (h >>> 0) % 840
}

/** Beat sync's beats as seconds for the tour - nothing when it is off or has no beats. */
export function beatTimes(b: BeatSync | undefined): { arriveAt: number[] | null; endAt: number | null; pullAt?: number | null; finalMove?: number; beatHold?: number } {
  if (!b || !b.on || !b.arrivals.length) return { arriveAt: null, endAt: null }
  // holdBeats: every hold is that many beats and each travel takes the REST of its gap, so a jump given more beats is seen to take longer.
  const times = { arriveAt: b.arrivals.map((n) => beatSeconds(b.bpm, b.offset, n)), endAt: b.end, ...(b.holdBeats ? { beatHold: (b.holdBeats * 60) / b.bpm } : {}) }
  // The last pull-back on beats: starts on beat pullAt, takes pullBeats beats (it overrides the pull-back length).
  if (b.pullAt == null || !b.pullBeats) return times
  return { ...times, pullAt: beatSeconds(b.bpm, b.offset, b.pullAt), finalMove: (b.pullBeats * 60) / b.bpm }
}

/**
 * A video in TWO parts (settings.secondPart): how many objects the first part has, or null when it is off or the
 * list is too short for a second part (it needs at least one object of its own after the first part's last).
 */
export function firstPartLength(s: Settings, objects: number): number | null {
  const p = s.secondPart
  if (!p?.on) return null
  return p.first >= 1 && p.first < objects ? p.first : null
}

/**
 * The second part's camera, hook and look. It opens on the first part's LAST object, already held there (static,
 * hold 0, the same arrival size as on the first part), and zooms out one inside the next - no bars, no counter, no
 * last pull-back. `at` = the second (of the whole video) the cut to it happens; arrivals and end are given in the
 * whole video's seconds and moved by `at` here.
 */
export function secondPartOf(s: Settings, hook: Hook, at: number): { tour: TourOptions; hook: Hook; look: ReturnType<typeof lookOf> } {
  const p = s.secondPart
  const settings: Settings = { ...s, layout: 'nested', moveStyle: 'travel', centreLine: p.centreLine, arriveFill: p.fill, keepInView: 0, finalShot: false, beatSync: { ...s.beatSync, on: false } }
  const h: Hook = { ...hook, opening: 'static', instantStart: true, titleBox: false, hookText: false, counter: false, peek: false, punch: false, tease: false }
  const timed = p.arrivals.length ? { arriveAt: [0, ...p.arrivals.map((t) => Math.max(0.05, t - at))], beatHold: p.hold, endAt: p.end != null ? p.end - at : null } : {}
  return {
    tour: { ...tourOf(settings, h), firstSame: true, firstHold: 0, snap: p.snap, drift: 0, ...timed },
    hook: h,
    look: lookOf(settings),
  }
}

/**
 * Split screen (settings.split): what each half plays. Both halves are planned from the same settings, so they move
 * on the same clock - centred on SPLIT.centre and held to SPLIT.half (layout.ts) so an object fits in its half. With
 * `first` 1-11 the top plays the first that many object LINES (as typed - parse.ts sorts the list by size, so this goes
 * by each one's `order`) and the bottom the rest, each half sorted by size again; with 0 both play the whole list.
 * Either way the BOTTOM half goes the other way round (the user, 2026-10-30). null = off (or a list too short to split).
 */
export function splitOf<T extends { order: number; metres: number }>(s: Settings, hook: Hook, things: T[]): { top: T[]; bottom: T[]; topTour: TourOptions; bottomTour: TourOptions } | null {
  const p = s.split
  if (!p?.on || things.length < 2) return null
  const two = p.first >= 1 && p.first <= things.length - 1
  if (two && (p.first < 2 || things.length - p.first < 2)) return null
  const settings: Settings = { ...s, layout: 'centred', centreLine: SPLIT.centre }
  const base: TourOptions = { ...tourOf(settings, hook), bottom: HEIGHT * SPLIT.centre + SPLIT.half }
  // The same last shot for both, or the two halves would end at different times.
  const finalShot = s.direction === 'descending' ? s.finalShotDown : s.finalShot
  const other = s.direction === 'descending' ? 'ascending' : 'descending'
  const typed = [...things].sort((a, b) => a.order - b.order)
  const bySize = (list: T[]) => list.sort((a, b) => a.metres - b.metres || a.order - b.order)
  return {
    top: two ? bySize(typed.slice(0, p.first)) : things,
    bottom: two ? bySize(typed.slice(p.first)) : things,
    topTour: { ...base, finalShot },
    bottomTour: { ...base, direction: other, finalShot },
  }
}

/**
 * PAIRS (settings.pairs, today.txt `PAIRS: PLANETS, STARS, ...`; the user, 2026-11-05: smallest star next to biggest star,
 * then the next pair): every two lines AS TYPED are one short ordinary tour, smallest then biggest, on its own scale, with a
 * CUT to the next pair. Each part is planned like any video, so slides, captions and pull-backs are the ordinary ones. The
 * first part wears the banner + hook, every later one its own title as the white bar. null = off, or an odd list.
 */
export const PAIR_MOVES = { slideSeconds: 2.4, slideHold: 1.5, lastHold: 1, finalMoveSeconds: 1.5 }
export function pairsOf<T extends { order: number; metres: number }>(s: Settings, hook: Hook, things: T[]): { seconds: number; parts: { at: number; things: T[]; tour: TourOptions; hook: Hook }[] } | null {
  const p = s.pairs
  if (!p?.on || things.length < 4 || things.length % 2) return null
  const typed = [...things].sort((a, b) => a.order - b.order)
  const settings: Settings = { ...s, ...PAIR_MOVES, firstHoldExtra: 0, finalShot: true, direction: 'ascending', keepInView: 0, layout: 'centred', beatSync: { ...s.beatSync, on: false } }
  const parts = []
  for (let i = 0; i < typed.length; i += 2) {
    const k = i / 2
    const h: Hook = k === 0 ? hook : { ...hook, titleBox: !!p.titles[k], titleText: p.titles[k] ?? '', hookText: false, counter: false, peek: false, tease: false }
    // The looks handed out in turn follow the video's banner, not each part's bar.
    const tour: TourOptions = { ...tourOf(settings, h), ...(hook.titleText.trim() ? { variety: varietyOf(hook.titleText) + k } : {}) }
    parts.push({ at: k * p.seconds, things: typed.slice(i, i + 2).sort((a, b) => a.metres - b.metres || a.order - b.order), tour, hook: h })
  }
  return { seconds: p.seconds, parts }
}

/** The look: colours, text size, sky, glow, style. */
export function lookOf(s: Settings) {
  return { background: s.background, objectColor: s.objectColor, fontSize: s.fontSize, backdrop: s.backdrop, backdropBrightness: s.backdropBrightness, snowWind: s.snowWind, glow: s.glow, mirror: s.layout === 'mirror', starspots: s.starspots, turn: s.turn, evenLight: s.evenLight, beat: s.beatSync?.on ? { period: 60 / s.beatSync.bpm, offset: s.beatSync.offset } : null, planetLabels: s.planetLabels, microGrid: s.microGrid, style: s.style, punch: s.punch }
}
