// Hiding writing that is burned into a clip: the filters that do it, and the look that
// tries to find it for you.
//
// The band is measured on the FINISHED 9:16 frame - the same frame the page lets you drag
// it over - so everything here is in shares of 1080x1920 and needs no knowledge of what
// shape the clip arrived in.
//
// THESE SUMS ARE A COPY of src/lib/subtitles.ts, which is what the preview draws from.
// Change one and you must change the other, or what you set up on screen would not be what
// lands in the MP4.
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

import { findFfmpeg } from './ffmpeg.js'

const run = promisify(execFile)

const FRAME_W = 1080
const FRAME_H = 1920
const MIN_KEEP = 0.4
const MIN_BAND = 0.03

const clamp = (n, low, high) =>
  Math.max(low, Math.min(high, Number.isFinite(Number(n)) ? Number(n) : low))
/** ffmpeg wants 0xRRGGBB where the page has #rrggbb. */
const hex = (color) =>
  (/^#[0-9a-f]{6}$/i.test(String(color || '')) ? `0x${String(color).slice(1)}` : '0x000000')
/** Crops and scales are happier on even numbers, and yuv420p insists on them. */
const even = (n) => Math.max(2, Math.round(n / 2) * 2)

/** Read what the page sent, refusing anything that could not be drawn. */
export function readCover(cover) {
  if (!cover || typeof cover !== 'object') return null
  const mode = ['cut', 'blur', 'block'].includes(cover.mode) ? cover.mode : null
  if (!mode) return null
  const y = clamp(cover.y, 0, 1 - MIN_BAND)
  const height = clamp(cover.height, MIN_BAND, 1 - y)
  return { mode, y, height, color: hex(cover.color) }
}

/** The same plan src/lib/subtitles.ts works out for the preview. */
export function planCover(cover) {
  const read = readCover(cover)
  if (!read) return null

  let top = read.y
  let bottom = Math.min(1, read.y + read.height)
  const edge = (top + bottom) / 2 >= 0.5 ? 'bottom' : 'top'

  // A cut that left a sliver of picture would zoom so hard the clip is unwatchable, so the
  // cut line is pulled back rather than obeyed.
  if (read.mode === 'cut') {
    if (edge === 'bottom') top = Math.max(top, MIN_KEEP)
    else bottom = Math.min(bottom, 1 - MIN_KEEP)
  }

  const topPx = even(top * FRAME_H)
  const bottomPx = Math.min(FRAME_H, even(bottom * FRAME_H))
  const bandPx = Math.max(2, bottomPx - topPx)
  // Enough smear to destroy a line of writing, but never wider than the band itself - a box
  // blur cannot reach further than half of what it is handed.
  const blur = Math.min(
    clamp(Math.round(bandPx / 6), 12, 60),
    Math.max(2, Math.floor(bandPx / 2) - 1),
  )

  return { mode: read.mode, edge, topPx, bottomPx, bandPx, blur, color: read.color }
}

/**
 * The filters that hide the writing, taking [from] to [to].
 *
 * The picture handed in must ALREADY be in its finished 1080x1920 framing, because that is
 * the frame the band was measured on. Whatever push the clip gets happens after this, so the
 * patch moves with the writing rather than sliding off it.
 */
export function coverGraph(cover, from, to, tag) {
  const plan = planCover(cover)
  if (!plan) return null

  // Cut: throw that end of the picture away and blow the rest back up to fill the frame.
  // Nothing is smeared - the writing is simply not in the video any more.
  if (plan.mode === 'cut') {
    const keepPx = Math.max(
      even(FRAME_H * MIN_KEEP),
      plan.edge === 'bottom' ? plan.topPx : FRAME_H - plan.bottomPx,
    )
    const crop = plan.edge === 'bottom'
      ? `crop=${FRAME_W}:${keepPx}:0:0`
      : `crop=${FRAME_W}:${keepPx}:0:${FRAME_H - keepPx}`
    return [
      `[${from}]${crop},scale=${FRAME_W}:${FRAME_H}:force_original_aspect_ratio=increase,`
      + `crop=${FRAME_W}:${FRAME_H},setsar=1[${to}]`,
    ]
  }

  // A solid bar. Plain, but there is no question of anything showing through it.
  if (plan.mode === 'block') {
    return [
      `[${from}]drawbox=x=0:y=${plan.topPx}:w=${FRAME_W}:h=${plan.bandPx}:`
      + `color=${plan.color}@1:t=fill[${to}]`,
    ]
  }

  // Blur: the band is taken out, smeared past reading, and laid back where it came from.
  // Twice over (power=2), because one pass still leaves the shape of big letters.
  const r = plan.blur
  return [
    `[${from}]split=2[${tag}keep][${tag}band]`,
    `[${tag}band]crop=${FRAME_W}:${plan.bandPx}:0:${plan.topPx},`
    + `boxblur=luma_radius=${r}:luma_power=2:`
    + `chroma_radius=${Math.max(1, Math.round(r / 2))}:chroma_power=1[${tag}smear]`,
    `[${tag}keep][${tag}smear]overlay=0:${plan.topPx}[${to}]`,
  ]
}

// --- finding the writing for you ----------------------------------------------
// What tells letters apart from the picture behind them is that a letter is made of THIN
// STROKES: a few pixels that are brighter than what is on both sides of them, or darker
// than both. The edge of a tree against the sky is bright on one side and dark on the
// other, so it never counts; a white letter on a pale sky does, even without a dark
// outline around it.
//
// Two more things have to hold before a band is called writing: the rows have to keep
// scoring frame after frame (subtitles stay put while the picture moves), and the marks
// have to sit clear of both edges of the screen, the way a line of writing does and the
// way a hillside never does.

const LOOK_W = 405
const LOOK_H = 720
const FRAMES = 12
const STROKE = 3         // how far either side of a pixel to look, in this small picture
const RIDGE = 24         // how much a stroke stands out from BOTH of its sides
/** However busy a clip is, writing scores several times what the rest of it does, so the
 *  bar a row has to clear is set from the clip itself rather than picked in advance. */
const OVER_REST = 3
const LEAST_HIT = 0.04   // ...but a nearly blank clip still needs a real amount of stroke
const IN_FRAMES = 0.3    // share of the frames a row has to clear the bar in
/** Rows this close together are two lines of the same subtitle, not two different things. */
const SAME_BLOCK = Math.round(LOOK_H * 0.05)
/** Writing is found by its strongest rows and then followed out to its quieter edges: the
 *  share of the strongest row a row must reach to BE the writing, and to belong to it. */
const CORE_SHARE = 0.35
const EDGE_OF_IT = 0.2
/** ...and no band is ever grown past this share of the screen. */
const MOST_OF_IT = 0.3
/** Writing never runs right off the side of the screen: these strips down the two edges
 *  have to be all but empty, or what was found is scenery rather than a line of text. */
const MARGIN = 0.05
const EDGE_SHARE = 0.25

/** Is this pixel part of a thin stroke - lighter than both its neighbours, or darker? */
function isStroke(frame, base, x) {
  const here = frame[base + x]
  const left = frame[base + x - STROKE]
  const right = frame[base + x + STROKE]
  return (here - left >= RIDGE && here - right >= RIDGE)
    || (left - here >= RIDGE && right - here >= RIDGE)
}

/**
 * Every row of one frame: how much of it is stroke, and whether those strokes run off
 * either side of the screen. A rocky shore is stroke from edge to edge; a line of writing
 * leaves the two edges alone, which is what tells them apart.
 */
function rowScores(frame) {
  const strip = Math.round(LOOK_W * MARGIN)
  const rows = new Array(LOOK_H)
  for (let y = 0; y < LOOK_H; y++) {
    const base = y * LOOK_W
    let hits = 0
    let lefties = 0
    let righties = 0
    for (let x = STROKE; x < LOOK_W - STROKE; x++) {
      if (!isStroke(frame, base, x)) continue
      hits++
      if (x < strip) lefties++
      else if (x >= LOOK_W - strip) righties++
    }
    // As thick with strokes in an edge strip as it is across the row = it runs off the side.
    const spread = (hits / LOOK_W) * EDGE_SHARE * strip
    rows[y] = {
      score: hits / LOOK_W,
      clear: hits > 0 && lefties < spread && righties < spread,
    }
  }
  return rows
}

function median(list) {
  const sorted = [...list].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)] ?? 0
}

/**
 * Look through a clip for a band of burned-in writing.
 * Returns { y, height } as shares of the finished frame, or null when nothing stands out -
 * which is a perfectly normal answer, and the page says so rather than guessing.
 */
export async function findBand(file, { from = 0, to = 0 } = {}) {
  const { ffmpegPath } = findFfmpeg()
  if (!ffmpegPath) throw new Error('NO_FFMPEG')

  const start = Math.max(0, Number(from) || 0)
  const length = Math.max(0.5, (Number(to) || 0) - start)
  const rate = Math.min(30, Math.max(0.5, FRAMES / length))

  let stdout
  try {
    ;({ stdout } = await run(ffmpegPath, [
      '-hide_banner', '-loglevel', 'error',
      '-ss', start.toFixed(3), '-t', length.toFixed(3), '-i', file,
      '-vf',
      `fps=${rate.toFixed(4)},scale=${LOOK_W}:${LOOK_H}:force_original_aspect_ratio=increase,`
      + `crop=${LOOK_W}:${LOOK_H},format=gray`,
      '-frames:v', String(FRAMES),
      '-f', 'rawvideo', '-pix_fmt', 'gray', 'pipe:1',
    ], { encoding: 'buffer', maxBuffer: 64 * 1024 * 1024, windowsHide: true }))
  } catch {
    throw new Error('LOOK_FAILED')
  }

  const size = LOOK_W * LOOK_H
  const count = Math.floor(stdout.length / size)
  if (count < 2) throw new Error('LOOK_FAILED')

  const byFrame = []
  for (let f = 0; f < count; f++) {
    byFrame.push(rowScores(stdout.subarray(f * size, (f + 1) * size)))
  }

  // How busy this clip is as a matter of course - the middling row of the middling frame.
  // Everything after this is measured against that, so a detailed clip does not read as
  // writing from top to bottom and a plain one does not need writing to shout.
  const usual = new Array(LOOK_H)
  for (let y = 0; y < LOOK_H; y++) usual[y] = median(byFrame.map((scores) => scores[y].score))
  const floor = median(usual)
  const bar = Math.max(LEAST_HIT, floor * OVER_REST)

  // How often each row cleared that bar, and how strongly WHEN IT DID. Subtitles come and
  // go, so averaging a row over the whole clip would punish writing for being off screen
  // half the time - which is exactly what subtitles do.
  const seen = new Array(LOOK_H).fill(0)
  const strength = new Array(LOOK_H).fill(0)
  for (const scores of byFrame) {
    for (let y = 0; y < LOOK_H; y++) {
      if (scores[y].score < bar || !scores[y].clear) continue
      seen[y]++
      strength[y] += scores[y].score
    }
  }
  for (let y = 0; y < LOOK_H; y++) {
    if (seen[y]) strength[y] /= seen[y]
  }

  // Rows that kept scoring, frame after frame, rather than catching one busy moment.
  const steady = seen.map((n, y) => (n / count >= IN_FRAMES ? strength[y] : 0))
  const peak = Math.max(...steady)
  if (!peak) return null

  // The middle of a line of writing scores far above anything else in the clip, so the band
  // is FOUND at that pitch and then followed out to the tops and tails of the letters, which
  // score a good deal less. One bar for both would either miss the writing or swallow the
  // picture with it.
  const core = Math.max(bar, peak * CORE_SHARE)
  const belongs = Math.max(bar, peak * EDGE_OF_IT)

  const runs = []
  let open = null
  let quiet = 0
  for (let y = 0; y < LOOK_H; y++) {
    if (steady[y] >= core) {
      if (open === null) open = y
      quiet = 0
    } else if (open !== null) {
      quiet++
      if (quiet > SAME_BLOCK) {
        runs.push([open, y - quiet])
        open = null
      }
    }
  }
  if (open !== null) runs.push([open, LOOK_H - 1])

  const good = runs
    .map(([a, b]) => ({
      a,
      b,
      rows: b - a + 1,
      total: steady.slice(a, b + 1).reduce((sum, n) => sum + n, 0),
    }))
    // Writing sits in a band. A run covering a third of the screen is the picture itself.
    .filter((r) => r.rows >= LOOK_H * 0.012 && r.rows <= LOOK_H * MOST_OF_IT)
    .sort((x, z) => z.total - x.total)

  const found = good[0]
  if (!found) return null

  // Out from there to the quieter rows that are still part of the same writing - the second
  // line of a subtitle, the tails of the letters - stopping at the first real gap.
  const most = Math.round(LOOK_H * MOST_OF_IT)
  let { a, b } = found
  for (let y = a - 1, gap = 0; y >= 0 && gap <= SAME_BLOCK && b - y < most; y--) {
    if (steady[y] >= belongs) { a = y; gap = 0 } else gap++
  }
  for (let y = b + 1, gap = 0; y < LOOK_H && gap <= SAME_BLOCK && y - a < most; y++) {
    if (steady[y] >= belongs) { b = y; gap = 0 } else gap++
  }

  // Shrinking the clip to look at it swallows the thin edges of the letters, so the band is
  // opened up a little at both ends rather than stopping at the last row that scored.
  const pad = LOOK_H * 0.018
  const y = Math.max(0, (a - pad) / LOOK_H)
  const bottom = Math.min(1, (b + 1 + pad) / LOOK_H)
  return { y, height: Math.max(MIN_BAND, bottom - y) }
}
