// How the finished video runs in time: how long each clip is, the little break between
// one clip and the next, and how it ends.
//
// The preview and the export BOTH work this out from here, so a break can never land in
// one place on screen and somewhere else in the MP4.
import type {
  Clip, EndingStyle, GapStyle, IntroStyle, MotionMode, MotionStyle, OpenerStyle,
} from './types'

export const MIN_CLIP = 0.5
/** However keen you are, a mark held longer than this stops being a hint and starts nagging. */
export const MAX_OPENER = 3
/**
 * The finished video runs at this, and so does the run of pictures the opening mark is drawn
 * as - one picture per frame it is on screen for. server/render.js has the same number in it;
 * change one and you must change the other, or the mark would spring in at the wrong speed.
 */
export const FPS = 30

export type Timeline = {
  /** The pixelated cold open in front of everything. 0 when there is not one. */
  intro: number
  /** Where each clip's picture starts in the finished video - the intro included. */
  starts: number[]
  /** How long each clip's picture lasts. */
  lengths: number[]
  /** The break AFTER each clip. Always 0 after the last one. */
  gaps: number[]
  /** Time held on after the last clip, for a hold or a loop-back. */
  ending: number
  /** The whole thing, breaks and ending included. */
  total: number
}

/** A break only exists between two clips, so a one-clip video never gets one. */
export function gapLength(gap: GapStyle | undefined): number {
  if (!gap || gap.kind === 'none') return 0
  return Math.max(0, Math.min(3, Number(gap.seconds) || 0))
}

/**
 * How long the opening ring or arrow stays up. It belongs to the START of the video, and it
 * can never outlast the clip it is drawn over - a mark still on screen after the cut would
 * be pointing at something else entirely.
 */
export function openerSeconds(
  opener: OpenerStyle | undefined,
  firstClipLength: number,
): number {
  if (!opener?.show) return 0
  return Math.max(0, Math.min(Number(opener.seconds) || 0, MAX_OPENER, firstClipLength))
}

/**
 * The same thing for a video with a cold open: the mark belongs to the INTRO, so it is the
 * intro it cannot outlast. Marking the picture twice - once scrambled, once for real -
 * would only point out that the opening was shown twice.
 */
export function markLife(
  opener: OpenerStyle | undefined,
  introLength: number,
  firstClipLength: number,
): number {
  return openerSeconds(opener, introLength > 0 ? introLength : firstClipLength)
}

/** A cold open longer than this stops being a hook and starts being the video. */
export const MAX_INTRO = 12
/** The quiet moment before the voice starts, and the beat left after it finishes. */
export const INTRO_LEAD = 0.25
export const INTRO_TAIL = 0.45

/**
 * How long the intro runs.
 *
 * On 'voice' it is the spoken hook plus a beat either side, so the video starts the moment
 * the line lands rather than after a hanging pause. That length is only knowable once the
 * engine has actually said the line, so until it has, the set length stands in - which is
 * also what happens when there is no hook written at all.
 */
export function introSeconds(
  intro: IntroStyle | undefined,
  hookSeconds: number,
): number {
  if (!intro?.on) return 0
  const set = Math.max(0.5, Math.min(MAX_INTRO, Number(intro.seconds) || 0))
  if (intro.length === 'set' || !(hookSeconds > 0)) return set
  return Math.max(1, Math.min(MAX_INTRO, INTRO_LEAD + hookSeconds + INTRO_TAIL))
}

/** When the hook is spoken: a beat into the intro, or the very top of a video without one. */
export function hookAt(introLength: number): number {
  return introLength > 0 ? INTRO_LEAD : 0
}

export function endingLength(ending: EndingStyle | undefined): number {
  if (!ending || ending.mode === 'off') return 0
  return Math.max(0, Math.min(3, Number(ending.seconds) || 0))
}

export function buildTimeline(
  clips: Clip[],
  gap?: GapStyle,
  ending?: EndingStyle,
  intro = 0,
): Timeline {
  const lengths = clips.map((c) => Math.max(MIN_CLIP, c.trimEnd - c.trimStart))
  const perGap = gapLength(gap)
  const gaps = clips.map((_, i) => (i < clips.length - 1 ? perGap : 0))
  const tail = clips.length ? endingLength(ending) : 0
  // No clips, no video to put an intro in front of.
  const head = clips.length ? Math.max(0, intro) : 0

  const starts: number[] = []
  let acc = head
  for (let i = 0; i < lengths.length; i++) {
    starts.push(acc)
    acc += lengths[i] + gaps[i]
  }
  return { intro: head, starts, lengths, gaps, ending: tail, total: acc + tail }
}

export type Where = {
  /** True while we are still in the cold open, before the video proper has started. */
  inIntro: boolean
  /** Which clip we are on, or sitting just after. */
  index: number
  /** Seconds into that clip's own picture (clamped to its end while in a break). */
  into: number
  /** True while we are in the break after `index`, or in the ending. */
  inGap: boolean
  /** 0 at the start of the break, 1 at the end of it. */
  gapProgress: number
  /** True once the last clip is over and we are in the hold / loop-back. */
  inEnding: boolean
}

/** Work out what should be on screen at a moment in the finished video. */
export function locate(timeline: Timeline, time: number): Where {
  const { starts, lengths, gaps, total } = timeline
  if (!lengths.length) {
    return { inIntro: false, index: 0, into: 0, inGap: false, gapProgress: 0, inEnding: false }
  }
  const t = Math.max(0, Math.min(time, total))

  // The cold open belongs to no clip - it sits in front of the first one.
  if (t < timeline.intro) {
    return { inIntro: true, index: 0, into: 0, inGap: false, gapProgress: 0, inEnding: false }
  }

  for (let i = 0; i < lengths.length; i++) {
    const clipEnd = starts[i] + lengths[i]
    if (t < clipEnd) {
      return { inIntro: false, index: i, into: t - starts[i], inGap: false, gapProgress: 0, inEnding: false }
    }
    if (gaps[i] > 0 && t < clipEnd + gaps[i]) {
      return {
        inIntro: false,
        index: i,
        into: lengths[i],
        inGap: true,
        gapProgress: (t - clipEnd) / gaps[i],
        inEnding: false,
      }
    }
  }

  const last = lengths.length - 1
  return {
    inIntro: false,
    index: last,
    into: lengths[last],
    inGap: timeline.ending > 0,
    gapProgress: 1,
    inEnding: timeline.ending > 0,
  }
}

/**
 * How black the picture has gone during a break.
 * A freeze never darkens - it just stops. A fade dips down and comes back up, which is
 * why it takes the long way round rather than simply ramping to black.
 */
export function gapDim(kind: GapStyle['kind'], progress: number): number {
  if (kind === 'black') return 1
  if (kind === 'fade') return 1 - Math.abs(progress * 2 - 1)
  return 0
}

/** How far a zoom-IN break creeps into the held frame. */
export const GAP_ZOOM = 0.22

/**
 * The zoom-OUT break is the whip a phone editor puts on a cut. The picture rushes OUTWARD
 * past the edges of the frame, going soft as it is magnified past what the clip really
 * holds; the cut lands at the fastest moment, where the eye cannot follow it; and the next
 * clip opens wide and swooshes back out to normal.
 *
 * It never goes below 1, so the picture always FILLS the frame - there is never black down
 * the sides. The softness is the point rather than a fault: it is a real magnification, done
 * deliberately without scaling up first, and the smear on top is what sells the speed.
 *
 * These numbers ARE the move. server/render.js copies them, so change both together.
 */
export const ZOOM_OUT = {
  /** How far the break has rushed into the held frame by the cut. */
  push: 0.8,
  /** How wide the next clip opens, before it swooshes back out to normal. */
  from: 0.5,
  /** How long the next clip takes to swoosh back out. */
  settle: 0.3,
  /** The most smear, at the fastest moment, in pixels of a 1080-wide frame. */
  blur: 8,
}

const clamp01 = (n: number) => Math.max(0, Math.min(1, n))

/** A short clip must not spend half its life settling. */
export function settleSeconds(clipLength: number): number {
  return Math.min(ZOOM_OUT.settle, Math.max(0, clipLength) / 2)
}

/**
 * How big the picture is during a break, 1 being untouched. 'zoomin' creeps into the held
 * frame so the next clip cuts in off a push; 'zoomout' rushes it outward past the edges.
 * Both move the PICTURE only - the title and the side list never move.
 */
export function gapScale(kind: GapStyle['kind'], progress: number): number {
  const p = clamp01(progress)
  if (kind === 'zoomin') return 1 + GAP_ZOOM * p
  // Squared, so the break opens on exactly the frame it cut from and is travelling at its
  // fastest by the time the next clip lands.
  if (kind === 'zoomout') return 1 + ZOOM_OUT.push * p * p
  return 1
}

/**
 * The movement a clip is still carrying from the break BEFORE it. A zoom-out break hands
 * the next clip over mid-flight, so it opens wide and swooshes back out to normal - which is
 * the half of the move people actually watch. `progress` runs 0 to 1 across the settle.
 */
export function settleScale(kind: GapStyle['kind'], progress: number): number {
  if (kind !== 'zoomout') return 1
  const q = 1 - clamp01(progress)
  return 1 + ZOOM_OUT.from * q * q
}

/** How much the picture smears during the break, in pixels of a 1080-wide frame. */
export function gapBlur(kind: GapStyle['kind'], progress: number): number {
  return kind === 'zoomout' ? ZOOM_OUT.blur * clamp01(progress) : 0
}

/** The same smear, dying away as the next clip settles. */
export function settleBlur(kind: GapStyle['kind'], progress: number): number {
  return kind === 'zoomout' ? ZOOM_OUT.blur * (1 - clamp01(progress)) : 0
}

/** The push this clip gets, once 'default' and 'alternate' have been worked out. */
export function motionFor(clip: Clip | undefined, index: number, motion: MotionStyle | undefined): MotionMode {
  const own = clip?.motion
  if (own && own !== 'default') return own
  if (!motion || motion.amount <= 0) return 'none'
  if (motion.mode === 'alternate') return index % 2 === 0 ? 'in' : 'out'
  return motion.mode
}

/**
 * How much bigger the picture is right now, 1 being untouched.
 * `progress` runs 0 to 1 across the clip.
 */
export function motionScale(mode: MotionMode, amount: number, progress: number): number {
  const a = Math.max(0, Math.min(0.4, amount))
  if (mode === 'none' || a === 0) return 1
  const p = Math.max(0, Math.min(1, progress))
  return mode === 'in' ? 1 + a * p : 1 + a * (1 - p)
}
