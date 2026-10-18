// Saved settings -> what the video is drawn with. The page (App.tsx) and `npm run today` both
// call these, so a video made from the command line is made exactly as the page would make it.
// Plain TS with no enums, so node runs it directly.
import type { BeatSync, Settings } from './api.ts'
import { beatSeconds } from './layout.ts'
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
  }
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

/** The look: colours, text size, sky, glow, style. */
export function lookOf(s: Settings) {
  return { background: s.background, objectColor: s.objectColor, fontSize: s.fontSize, backdrop: s.backdrop, backdropBrightness: s.backdropBrightness, snowWind: s.snowWind, glow: s.glow, mirror: s.layout === 'mirror', starspots: s.starspots, turn: s.turn, beat: s.beatSync?.on ? { period: 60 / s.beatSync.bpm, offset: s.beatSync.offset } : null, planetLabels: s.planetLabels, microGrid: s.microGrid, style: s.style, punch: s.punch }
}
