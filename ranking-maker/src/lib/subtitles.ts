// Hiding writing that is burned into a clip - the subtitles somebody else put on it before
// you ever downloaded it.
//
// The band is measured on the FINISHED 9:16 frame, because that is what you drag it over,
// and the patch goes on the picture BEFORE any push into the clip - so it sits on the
// writing and travels with it, exactly as the preview shows.
//
// server/subtitles.js does these very same sums in ffmpeg's language. Change one and you
// MUST change the other, or the preview and the finished video would disagree.
import type { Clip, SubCover, SubMode } from './types'

export const FRAME_W = 1080
export const FRAME_H = 1920

/** Cutting the writing off always has to leave most of the picture behind. */
export const MIN_KEEP = 0.4
/** A band thinner than this could not hide a line of writing anyway. */
export const MIN_BAND = 0.03

/** What the band is set to the first time you turn it on - where subtitles nearly always are. */
export const DEFAULT_COVER: SubCover = {
  // Taking the letters out keeps the picture, so it is what a clip starts on. Blurring is
  // still one press away for a band the letters cannot be picked out of.
  mode: 'clean',
  y: 0.78,
  height: 0.12,
  color: '#000000',
}

const clamp = (n: number, low: number, high: number) =>
  Math.max(low, Math.min(high, Number.isFinite(n) ? n : low))

const MODES: SubMode[] = ['clean', 'cut', 'blur', 'block']

/** Read what was saved, refusing anything that could not be drawn. */
export function readCover(cover: SubCover | null | undefined): SubCover | null {
  if (!cover) return null
  const mode: SubMode = MODES.includes(cover.mode) ? cover.mode : 'blur'
  const y = clamp(cover.y, 0, 1 - MIN_BAND)
  const height = clamp(cover.height, MIN_BAND, 1 - y)
  const color = /^#[0-9a-f]{6}$/i.test(String(cover.color || '')) ? cover.color : '#000000'
  return { mode, y, height, color }
}

export type CoverPlan = {
  mode: SubMode
  /** The band's edges, as shares of the finished frame. */
  top: number
  bottom: number
  /** Cutting only: which end of the picture is thrown away. */
  edge: 'top' | 'bottom'
  /** Cutting only: how much of the frame survives, how far it is blown back up to fill it
   *  again, and how far it slides while that happens. */
  keep: number
  zoom: number
  shift: number
  /** Blurring only: how fat the smear is, in pixels of a 1080-wide frame. */
  blur: number
  color: string
}

/**
 * Everything the preview and the export both need to know, worked out once.
 * A band in the lower half of the frame is cut off the BOTTOM, one in the upper half off
 * the top - whichever throws away less picture.
 */
export function planCover(cover: SubCover | null | undefined): CoverPlan | null {
  const read = readCover(cover)
  if (!read) return null

  let top = read.y
  let bottom = Math.min(1, read.y + read.height)
  const edge: 'top' | 'bottom' = (top + bottom) / 2 >= 0.5 ? 'bottom' : 'top'

  // A cut that left a sliver of picture would be a zoom so hard the clip is unwatchable,
  // so the cut line is pulled back rather than obeyed.
  if (read.mode === 'cut') {
    if (edge === 'bottom') top = Math.max(top, MIN_KEEP)
    else bottom = Math.min(bottom, 1 - MIN_KEEP)
  }

  const keep = edge === 'bottom' ? top : 1 - bottom
  const bandPx = Math.max(1, Math.round((bottom - top) * FRAME_H))
  // Enough smear to destroy a line of writing, but never wider than the band itself -
  // a box blur cannot reach further than half of what it is given.
  const blur = Math.min(
    clamp(Math.round(bandPx / 6), 12, 60),
    Math.max(2, Math.floor(bandPx / 2) - 1),
  )

  return {
    mode: read.mode,
    top,
    bottom,
    edge,
    keep,
    zoom: 1 / Math.max(keep, MIN_KEEP),
    // The kept half slides to the middle as it is blown up: half of what went missing.
    shift: edge === 'bottom' ? (1 - keep) / 2 : -(1 - keep) / 2,
    blur,
    color: read.color,
  }
}

/** The CSS that makes a preview show a cut exactly the way the render does it. */
export function cutTransform(plan: CoverPlan): string {
  if (plan.mode !== 'cut') return ''
  return `scale(${plan.zoom.toFixed(4)}) translateY(${(plan.shift * 100).toFixed(3)}%)`
}

/**
 * The blur a preview should use to stand in for the export's box blur, in the pixels of
 * however wide the picture is being shown. It is a close cousin rather than the identical
 * filter - a browser has no box blur - but the writing is unreadable in both.
 */
export function previewBlurPx(plan: CoverPlan | null, shownWidth: number): number {
  if (!plan || plan.mode !== 'blur') return 0
  return plan.blur * (Math.max(1, shownWidth) / FRAME_W) * 1.1
}

/** What this clip is doing about burned-in writing, in a sentence. */
export function describeCover(cover: SubCover | null | undefined): string {
  const plan = planCover(cover)
  if (!plan) return 'Nothing hidden on this clip.'
  const band = Math.round((plan.bottom - plan.top) * 100)
  if (plan.mode === 'clean') {
    return 'Takes the letters out and paints each one over with the picture around it. '
      + 'Everything between the letters stays exactly as sharp as it arrived.'
  }
  if (plan.mode === 'cut') {
    const gone = Math.round((1 - plan.keep) * 100)
    return `Cuts the ${plan.edge} ${gone}% off and fills the frame again - nothing is smeared, `
      + `but the picture is ${plan.zoom.toFixed(2)}x closer in.`
  }
  if (plan.mode === 'block') return `Lays a solid bar over a ${band}% band of the frame.`
  return `Smears a ${band}% band of the frame until the writing cannot be read.`
}

/** A cut this deep is worth warning about before it is a surprise in the finished video. */
export function cutWarning(cover: SubCover | null | undefined): string | null {
  const plan = planCover(cover)
  if (!plan || plan.mode !== 'cut') return null
  if (plan.keep > 0.72) return null
  return `This throws away ${Math.round((1 - plan.keep) * 100)}% of the picture and zooms `
    + 'the rest back up to fill the frame. Blurring the band keeps more of the clip.'
}

/** The band on a clip, ready to send to the engine - or nothing at all. */
export function coverOf(clip: Clip): SubCover | null {
  return readCover(clip.subs)
}
