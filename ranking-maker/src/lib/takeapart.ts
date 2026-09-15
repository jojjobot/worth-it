// Turning what the engine found in a finished video into the actual list of pieces.
//
// The engine hands back EVERY moment that might be a cut, with two scores: how much the
// PICTURE changed, and how much the WRITING painted on top of it changed. Deciding which
// ones count happens here, on the page, so the controls answer the instant they move
// instead of looking through the video again. The pieces this works out are the pieces that
// get sent back to be cut, so what is listed on screen is exactly what lands in the folder.
//
// Why it cannot simply be a threshold: a stock clip can contain its OWN cuts. Somebody's
// "top 5 places" video is five clips long, but clip three may itself be three shots edited
// together, and nothing in the video says which of those five boundaries were the ranking
// maker's. So there are three ways to land on the right answer, in the order people reach
// for them:
//
//   1. SAY HOW MANY. A top 5 has five clips. Told that, the app takes the four best-spaced,
//      strongest boundaries and stops - no guessing at a bar.
//   2. THE BAR, for a video whose length you do not know.
//   3. BY HAND. Join two pieces, or split one where you are watching. Whatever the first
//      two got wrong, this fixes, and it is why neither of them has to be perfect.

/** A moment that might be a cut, and how sure each measurement was about it. */
export type Cut = {
  at: number
  /** How much the picture changed, inside the crop. */
  score: number
  /** How much the writing painted on top changed - the rank badge, the side list. */
  writing: number
}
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

/**
 * How much a change in the WRITING counts for, against a change in the picture.
 *
 * The rank badge and the side list change when, and only when, a new clip starts, so this
 * is the one measurement that knows the difference between a ranking video's own cuts and
 * cuts that were already inside somebody's stock footage. It moves a much smaller number
 * than the picture does - a few hundredths against a few tenths - so it is weighted up to
 * matter. Evidence, though, not proof: plenty of videos have no per-clip writing at all,
 * and then this is nought throughout and the picture decides on its own.
 */
const WRITING_COUNTS = 3

/** How sure about a cut the app is by default, on the combined scale below. Inside the
 *  picture, a real cut between two clips scores 0.33 to 0.66 and a fast pan stays under
 *  0.2 - the painted-on parts of the screen are left out of it, because they never change
 *  and would drag every real cut down towards the noise. */
export const KEENNESS = 0.3
export const KEEN_LOW = 0.12
export const KEEN_HIGH = 0.7
/** Anything shorter than this is a scrap of a transition, not a clip. */
export const SHORTEST = 0.5
/** Nothing in a ranking video cuts twice inside this, so two candidates this close together
 *  are one cut seen twice - the swoosh, the flash and the first frame of the next clip all
 *  score. The STRONGEST of them wins, which matters: the first one is usually the swoosh. */
const ONE_CUT = 1.2
/**
 * Once the number of clips is known, so is roughly how long each one runs, and the clips of
 * a ranking video are not wildly uneven. Without this, one flashy clip full of hard cuts
 * takes every slot and the first twenty seconds of the video come back as a single piece:
 * on one of the videos this was built against, asking for five clips gave 20.2s, 1.6, 1.8,
 * 2.1, 7.5. So the strongest candidates are picked over a spread first, and only if that
 * cannot find enough of them is the rule relaxed.
 */
const A_FAIR_SHARE = 0.35
/** How strong a candidate has to be, against the strongest in the video, to be trusted in
 *  that first spread-out go. Below it, a join is only taken to fill a place left over. */
const CONFIDENT = 0.55
/** ...except a cut put there by hand, which is meant exactly where it was put. */
const BY_HAND = 0.25
/** A break sits ON the join, so a piece has to actually BEGIN or END inside the dead
 *  stretch before any of it is taken off. Without that, slow footage that happens to hold
 *  still for a moment reads as a break and real seconds get thrown away. */
const ON_THE_JOIN = 0.05
/** A break is short. Anything longer than this is a held shot, which is somebody's clip. */
const A_BREAK_AT_MOST = 1.5
/** The most clips one video is taken to be made of. */
export const MOST_CLIPS = 12

export type Settings = {
  /** How many clips the video is made of, or null for "however many stand out". */
  want: number | null
  /** How high a score a moment needs before it counts as a cut. Ignored when `want` is set. */
  keenness: number
  /** Seconds taken off both ends of every piece, for swooshes and flashes. */
  trim: number
  /** Moments split at by hand, and cuts taken out by hand. Both are in seconds. */
  added: number[]
  removed: number[]
}

export const DEFAULTS: Settings = {
  want: null, keenness: KEENNESS, trim: 0, added: [], removed: [],
}

const clamp = (n: number, low: number, high: number) =>
  Math.max(low, Math.min(high, Number.isFinite(n) ? n : low))

/**
 * The two measurements as one number, which is what the bar is set against.
 * An engine started before the writing was measured sends no `writing` at all, and the
 * picture has to be able to decide on its own - as it does for any video with no per-clip
 * writing painted on it.
 */
export function standing(cut: Cut): number {
  const picture = Number.isFinite(cut.score) ? cut.score : 0
  const writing = Number.isFinite(cut.writing) ? cut.writing : 0
  return picture + writing * WRITING_COUNTS
}

/**
 * Where this video gets cut: the moments chosen, in order.
 *
 * Candidates are taken STRONGEST FIRST rather than in time order, so when a swoosh, a flash
 * and the real join all score within a second of each other, the one that is kept is the
 * one the video really cut on.
 */
export function edgesFrom(look: Look | null, settings: Settings): number[] {
  if (!look) return []
  const keen = clamp(settings.keenness, KEEN_LOW, KEEN_HIGH)
  const want = settings.want == null ? null : clamp(Math.round(settings.want), 2, MOST_CLIPS)
  const removed = settings.removed ?? []
  const byHand = (settings.added ?? [])
    .map((at) => clamp(at, 0, look.duration))
    .filter((at) => at > SHORTEST && look.duration - at > SHORTEST)

  // A cut put there by hand is not up for debate, and nothing found automatically may sit
  // on top of one.
  const chosen: number[] = []
  for (const at of [...byHand].sort((a, b) => a - b)) {
    if (chosen.every((k) => Math.abs(k - at) >= BY_HAND)) chosen.push(at)
  }

  const going = (at: number) => removed.some((r) => Math.abs(r - at) < ONE_CUT / 2)
  const free = (at: number, apart: number) => chosen.every((k) => Math.abs(k - at) >= apart)

  const offered = look.cuts
    .filter((c) => c.at > SHORTEST && look.duration - c.at > SHORTEST && !going(c.at))
    .map((c) => ({ at: c.at, how: standing(c) }))
    .sort((a, b) => b.how - a.how)

  // Told how many clips there are, the picking relaxes one thing at a time. First only
  // CONFIDENT joins, and only where they are spread out the way a ranking video's clips
  // really are. Then confident joins wherever they fall. Only then anything at all.
  //
  // Both ends of that matter. Without the spread, one flashy clip full of hard cuts takes
  // every place and the first twenty seconds come back as a single piece. Without the
  // relaxing, a strong join gets turned down for being a second too close to another and a
  // much weaker one somewhere else takes its place.
  //
  // Told nothing, there is one go and the bar alone decides.
  const best = offered[0]?.how ?? 0
  const spread = Math.max(ONE_CUT, (look.duration / Math.max(2, want ?? 2)) * A_FAIR_SHARE)
  const goes: { apart: number; least: number }[] = want == null
    ? [{ apart: ONE_CUT, least: 0 }]
    : [
      { apart: spread, least: best * CONFIDENT },
      { apart: ONE_CUT, least: best * CONFIDENT },
      { apart: ONE_CUT, least: 0 },
    ]

  for (const go of goes) {
    for (const cut of offered) {
      if (want != null && chosen.length >= want - 1) break
      if (want == null && cut.how < keen) break   // sorted, so nothing after it clears either
      if (cut.how < go.least) break               // ...and the same goes for this floor
      // Never on top of a cut put there by hand, and never twice on the same join.
      if (!free(cut.at, go.apart)) continue
      chosen.push(cut.at)
    }
    if (want == null || chosen.length >= want - 1) break
  }

  return chosen.sort((a, b) => a - b)
}

/**
 * The pieces a video falls into, once the black and frozen ends of each break are taken off
 * and anything too short to be a clip is dropped.
 */
export function piecesFrom(look: Look | null, settings: Settings): Piece[] {
  if (!look) return []
  const trim = clamp(settings.trim, 0, 1)
  const edges = [0, ...edgesFrom(look, settings), look.duration]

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
  return Math.max(0, edgesFrom(look, settings).length + 1 - piecesFrom(look, settings).length)
}

/** How many clips the video looks like it is made of, before anybody says otherwise. */
export function clipsFound(look: Look | null): number {
  return piecesFrom(look, DEFAULTS).length
}

/** Join this piece to the one after it: the cut between them is taken out. */
export function joinAt(look: Look | null, settings: Settings, index: number): Settings {
  const edges = edgesFrom(look, settings)
  const at = edges[index]
  if (at == null) return settings
  return {
    ...settings,
    // A cut can have been found OR put there by hand, and either way it has to go.
    added: (settings.added ?? []).filter((n) => Math.abs(n - at) >= BY_HAND),
    removed: [...(settings.removed ?? []), at],
    // Asking for a set number of clips and then joining two of them contradict each other,
    // so saying "join these" hands the counting back.
    want: null,
  }
}

/** Split whatever piece covers this moment, right here. */
export function splitAt(look: Look | null, settings: Settings, at: number): Settings {
  if (!look || !(at > SHORTEST) || !(look.duration - at > SHORTEST)) return settings
  return {
    ...settings,
    added: [...(settings.added ?? []), at],
    // ...and it must not be un-done by a veto sitting on the same spot.
    removed: (settings.removed ?? []).filter((n) => Math.abs(n - at) >= ONE_CUT / 2),
    want: null,
  }
}

/** Has anything been moved by hand? The page offers to undo it if so. */
export function touchedByHand(settings: Settings): boolean {
  return (settings.added?.length ?? 0) > 0 || (settings.removed?.length ?? 0) > 0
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

/** Did the writing on the screen change here? Worth saying - it is the strongest sign
 *  there is that a new clip really did start. */
export function byTheWriting(look: Look | null, at: number): boolean {
  if (!look) return false
  return look.cuts.some((c) => Math.abs(c.at - at) < 0.25 && c.writing > 0.03)
}

export const seconds = (n: number) => `${n.toFixed(1)}s`
