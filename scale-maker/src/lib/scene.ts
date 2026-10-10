// Saved settings -> what the video is drawn with. The page (App.tsx) and `npm run today` both
// call these, so a video made from the command line is made exactly as the page would make it.
// Plain TS with no enums, so node runs it directly.
import type { Settings } from './api.ts'
import type { Hook } from './hook.ts'
import type { TourOptions } from './layout.ts'

/** The camera: every setting the tour is planned from. */
export function tourOf(s: Settings, hook: Hook): TourOptions {
  return {
    hold: s.holdSeconds, speed: s.travelSpeed, finalShot: s.direction === 'descending' ? s.finalShotDown : s.finalShot, direction: s.direction, fill: s.arriveFill, keep: s.keepInView, layout: s.layout, centre: s.centreLine,
    opening: hook.opening, instantStart: hook.instantStart, openingHold: s.openingHold, peek: hook.peek, punch: hook.punch, drift: s.drift,
    style: s.moveStyle, slideSeconds: s.slideSeconds, slideHold: s.slideHold, slideEase: s.slideEase, keepPrevious: s.keepPrevious,
    zoomHold: s.zoomHold, zoomPace: s.zoomPace, zoomBack: s.zoomBack, zoomCaption: s.zoomCaption,
    firstExtra: s.firstHoldExtra, lastHold: s.lastHold, finalMove: s.finalMoveSeconds,
  }
}

/** The look: colours, text size, sky, glow, style. */
export function lookOf(s: Settings) {
  return { background: s.background, objectColor: s.objectColor, fontSize: s.fontSize, backdrop: s.backdrop, backdropBrightness: s.backdropBrightness, glow: s.glow, starspots: s.starspots, planetLabels: s.planetLabels, microGrid: s.microGrid, style: s.style, punch: s.punch }
}
