// Turning what the engine found in a finished video into the actual list of pieces.
//
// The engine hands back EVERY moment that might be a cut, with a score. Deciding which ones
// count happens here, on the page, so the sensitivity slider answers the instant it moves
// instead of looking through the video again. The pieces this works out are the pieces that
// get sent back to be cut, so what is listed on screen is exactly what lands in the folder.

/** A moment that might be a cut, and how sure ffmpeg was about it. */
export type Cut = { at: number; score: number }
/** A stretch that is black or frozen - what a break between two clips looks like. */
export type Dead = { from: number; to: number; kind: 'black' | 'still' }
/** A rectangle of the screen, in shares of it. */
export type Box = { x: number; y: number; w: number; h: number }

export type Piece = { start: number; end: number }

export type Look = {
  duration: number
  width: number
  height: number
  hasAudio: boolean
  videoCodec?: string
  /** The whole video averaged into one picture: the painted-on parts stand out sharp. */
  ghost: string | null
  cells: { cols: number; rows: number; dirty: boolean[] }
  /** The biggest part of the screen with nothing painted on it, or null if it is all covered. */
  crop: Box | null
  /** The other way to crop it: the whole width, with the bands top and bottom taken off. */
  wide: Box | null
  cuts: Cut[]
  dead: Dead[]
}

/** How sure about a cut the app is by default. A real cut between two different clips
 *  scores 0.28 to 0.7; everything else in a video - a fast pan, a flash - stays under 0.2. */
export const KEENNESS = 0.25
export const KEEN_LOW = 0.1
export const KEEN_HIGH = 0.6
/** Anything shorter than this is a scrap of a transition, not a clip. */
export const SHORTEST = 0.5
/** Two cuts this close together are one cut seen twice, not two. */
const SAME_CUT = 0.35
/** A break sits ON the join, so a piece has to actually BEGIN or END inside the dead
 *  stretch before any of it is taken off. Without that, slow footage that happens to hold
 *  still for a moment reads as a break and real seconds get thrown away. */
const ON_THE_JOIN = 0.05
/** A break is short. Anything longer than this is a held shot, which is somebody's clip. */
const A_BREAK_AT_MOST = 1.5

export type Settings = {
  /** How high a score a moment needs before it counts as a cut. */
  keenness: number
  /** Seconds taken off both ends of every piece, for swooshes and flashes. */
  trim: number
}

export const DEFAULTS: Settings = { keenness: KEENNESS, trim: 0 }

const clamp = (n: number, low: number, high: number) =>
  Math.max(low, Math.min(high, Number.isFinite(n) ? n : low))

/**
 * The pieces a video falls into, once the quiet candidates are ignored, the black and frozen
 * ends of each break are taken off, and anything too short to be a clip is dropped.
 */
export function piecesFrom(look: Look | null, settings: Settings): Piece[] {
  if (!look) return []
  const keen = clamp(settings.keenness, KEEN_LOW, KEEN_HIGH)
  const trim = clamp(settings.trim, 0, 1)

  const edges: number[] = [0]
  for (const cut of look.cuts) {
    if (cut.score < keen) continue
    if (cut.at - edges[edges.length - 1] < SAME_CUT) continue   // the same cut, seen twice
    if (look.duration - cut.at < SAME_CUT) continue             // a flicker at the very end
    edges.push(cut.at)
  }
  edges.push(look.duration)

  const pieces: Piece[] = []
  for (let i = 0; i < edges.length - 1; i++) {
    let start = edges[i]
    let end = edges[i + 1]

    // A break between clips leaves black or frozen frames on the join. They are nobody's
    // clip, so they come off - but ONLY when the piece really does begin or end inside one.
    // Underwater footage, a held shot, a slow pan: all of those hold still for a moment
    // somewhere in the middle, and none of them is a break.
    for (const dead of look.dead) {
      if (dead.to - dead.from > A_BREAK_AT_MOST) continue
      const roomy = (end - start) / 2
      if (dead.from <= start + ON_THE_JOIN && dead.to > start + ON_THE_JOIN) {
        start = Math.min(dead.to, start + roomy)
      }
      if (dead.to >= end - ON_THE_JOIN && dead.from < end - ON_THE_JOIN) {
        end = Math.max(dead.from, end - roomy)
      }
    }

    start += trim
    end -= trim
    if (end - start >= SHORTEST) pieces.push({ start, end })
  }
  return pieces
}

/** How many scraps were thrown away, so the page can own up to it. */
export function scrapsFrom(look: Look | null, settings: Settings): number {
  if (!look) return 0
  const kept = piecesFrom(look, settings).length
  const keen = clamp(settings.keenness, KEEN_LOW, KEEN_HIGH)
  const cuts = look.cuts.filter((c, i, all) => (
    c.score >= keen
    && (i === 0 || c.at - all[i - 1].at >= SAME_CUT)
    && look.duration - c.at >= SAME_CUT
  )).length
  return Math.max(0, cuts + 1 - kept)
}

/** The crop in real pixels of the video, ready to show or to hand to ffmpeg. */
export function cropPixels(look: Look | null, box: Box | null) {
  if (!look || !box) return null
  const even = (n: number) => Math.max(2, Math.round(n / 2) * 2)
  const w = even(box.w * look.width)
  const h = even(box.h * look.height)
  return {
    w,
    h,
    x: Math.min(look.width - w, Math.max(0, Math.round(box.x * look.width))),
    y: Math.min(look.height - h, Math.max(0, Math.round(box.y * look.height))),
  }
}

/** How much of the screen a crop keeps, as a percentage, for the line under the picture. */
export function keptShare(box: Box | null): number {
  if (!box) return 0
  return Math.round(box.w * box.h * 100)
}

/** Is anything painted on still inside the crop? Cells are the engine's own map. */
export function coveredInside(look: Look | null, box: Box | null): number {
  if (!look || !box) return 0
  const { cols, rows, dirty } = look.cells
  let inside = 0
  let bad = 0
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cx = (c + 0.5) / cols
      const cy = (r + 0.5) / rows
      if (cx < box.x || cx > box.x + box.w || cy < box.y || cy > box.y + box.h) continue
      inside++
      if (dirty[r * cols + c]) bad++
    }
  }
  return inside ? bad / inside : 0
}

export const seconds = (n: number) => `${n.toFixed(1)}s`
