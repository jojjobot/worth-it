// Taking a finished ranking video back apart into the clips it was made from.
//
// Two questions have to be answered about somebody else's finished Short:
//
//   1. WHICH PART OF THE SCREEN IS PICTURE? The title band, the side list and the caption
//      are painted on top, and the give-away is that they do not MOVE. Sample the whole
//      video and the picture changes everywhere while the overlay stays put - so the parts
//      that barely change, plus the parts thick with letter strokes, are the painted-on
//      bits. What is left is the picture, and the biggest clean rectangle in it is the crop.
//
//   2. WHERE ARE THE CUTS? ffmpeg scores every frame against the one before it, and a cut
//      between two different clips scores far higher than anything inside one clip. Every
//      candidate and its score is handed to the page, so the sensitivity slider there can
//      re-decide instantly without looking through the video again.
//
//      Two things are scored, not one, because neither alone is enough:
//
//      THE PICTURE, inside the crop. Scoring the whole screen sounds safer but is not: the
//      painted-on parts never change, so they quieten every frame equally and drag every
//      real cut down towards the noise. On the video this was built against, the cuts score
//      0.23-0.32 across the whole screen - with the bar at 0.25, three of them are missed -
//      and 0.33-0.42 inside the picture, clear of everything else.
//
//      THE WRITING, through a mask of the painted-on cells. The rank badge and the side
//      list change ONLY when a new clip starts, so a change there is the best evidence of a
//      clip boundary there is. It is evidence and not proof - plenty of ranking videos have
//      no per-clip writing at all - so it lifts a candidate rather than deciding it.
//
//      Why both: a stock clip can contain its OWN cuts, which look exactly like clip
//      boundaries in the picture and nothing like them in the writing. Nothing can tell
//      those apart with certainty, which is why the page can also be told how many clips
//      the video is made of, and why every cut can be added or dropped by hand.
//
// Nothing here can put back what was painted over - a caption sits on top of the picture,
// not beside it. Cropping it away is the honest answer, which is why the page shows exactly
// what is being kept and lets it be dragged.
import { spawn, execFile } from 'node:child_process'
import { promisify } from 'node:util'
import {
  existsSync, mkdirSync, mkdtempSync, copyFileSync, readFileSync, rmSync, writeFileSync,
} from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'

import { findFfmpeg } from './ffmpeg.js'
import { APART_DIR, MEDIA_DIR, OUTPUT_DIR, ensureFolders } from './paths.js'
import { inspect, makeThumbnail } from './probe.js'

const run = promisify(execFile)

/** The small grey copy everything is measured on. Big enough to see a letter, small
 *  enough that a whole video fits in memory at once. */
const LOOK_W = 270
const LOOK_H = 480
const SAMPLES = 48

/** The screen is judged in cells, so a side list or a corner watermark can be spotted
 *  wherever it sits rather than only as a band across the whole width. */
const COLS = 27
const ROWS = 48

/** A cell that changes less than this share of the usual amount is painted on, not picture. */
const DIM = 0.55
/** ...and so is one this many times thicker with letter strokes than the usual cell. */
const STROKY = 2.5
const LEAST_STROKE = 0.06
/** No suggested crop is ever narrower or shorter than this share of the screen. */
const LEAST_SIDE = 0.35

const STROKE = 3
const RIDGE = 24

/** Every cut ffmpeg is asked about; the page decides which ones count. Set low, because
 *  the page can only choose from what it has been handed. */
const LOOK_FOR = 0.04
/** The writing covers a small part of the screen, so a change in it moves a much smaller
 *  number than a cut does, and it needs a bar of its own. */
const LOOK_FOR_WRITING = 0.02
/** Two moments this close together are one moment, seen by both measurements. */
const NEARLY = 0.2

const clamp = (n, low, high) => Math.max(low, Math.min(high, Number.isFinite(Number(n)) ? Number(n) : low))
const even = (n) => Math.max(2, Math.round(n / 2) * 2)
const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] ?? 0

/** "Top 5 Deadliest Places" -> "top-5-deadliest-places" */
function slug(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 50)
    // Trimmed AFTER the shortening, or a name cut off at a dash keeps it.
    .replace(/^-+|-+$/g, '') || 'taken-apart'
}

// --- 1. which part of the screen is picture? ----------------------------------

/**
 * Score every cell of the screen twice over: how much it CHANGES across the video, and how
 * thick it is with the thin strokes letters are made of. Both are measured against what is
 * usual for this video, so a dark clip is not mistaken for a black band.
 */
function mapScreen(frames, count) {
  const size = LOOK_W * LOOK_H

  // How much each pixel changes from one sample to the next. Painted-on things sit still
  // while the clips change underneath them.
  const life = new Float64Array(size)
  for (let f = 1; f < count; f++) {
    const before = frames.subarray((f - 1) * size, f * size)
    const after = frames.subarray(f * size, (f + 1) * size)
    for (let i = 0; i < size; i++) life[i] += Math.abs(after[i] - before[i])
  }
  for (let i = 0; i < size; i++) life[i] /= Math.max(1, count - 1)

  // How often each pixel is part of a letter stroke - brighter than what is on BOTH sides
  // of it, or darker than both. The same test the subtitle finder uses.
  const strokes = new Float64Array(size)
  for (let f = 0; f < count; f++) {
    const frame = frames.subarray(f * size, (f + 1) * size)
    for (let y = 0; y < LOOK_H; y++) {
      const base = y * LOOK_W
      for (let x = STROKE; x < LOOK_W - STROKE; x++) {
        const here = frame[base + x]
        const left = frame[base + x - STROKE]
        const right = frame[base + x + STROKE]
        if ((here - left >= RIDGE && here - right >= RIDGE)
          || (left - here >= RIDGE && right - here >= RIDGE)) strokes[base + x]++
      }
    }
  }
  for (let i = 0; i < size; i++) strokes[i] /= count

  const cellLife = []
  const cellStroke = []
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      let alive = 0
      let stroky = 0
      let n = 0
      for (let y = Math.floor(r * LOOK_H / ROWS); y < Math.floor((r + 1) * LOOK_H / ROWS); y++) {
        for (let x = Math.floor(c * LOOK_W / COLS); x < Math.floor((c + 1) * LOOK_W / COLS); x++) {
          alive += life[y * LOOK_W + x]
          stroky += strokes[y * LOOK_W + x]
          n++
        }
      }
      cellLife.push(alive / Math.max(1, n))
      cellStroke.push(stroky / Math.max(1, n))
    }
  }

  const usualLife = median(cellLife)
  const usualStroke = median(cellStroke)
  return cellLife.map((alive, i) => (
    alive < usualLife * DIM || cellStroke[i] > Math.max(usualStroke * STROKY, LEAST_STROKE)
  ))
}

/**
 * The other way people crop these: keep the WHOLE WIDTH and take off the bands across the
 * top and the bottom. It keeps far more picture than the clean rectangle does, at the price
 * of leaving a side list or a watermark on - which can be blurred per clip afterwards. A row
 * counts as part of a band only when MOST of it is painted on, so the odd cell of side list
 * cannot end the picture.
 */
function widestClean(dirty) {
  const band = new Array(ROWS)
  for (let r = 0; r < ROWS; r++) {
    let bad = 0
    for (let c = 0; c < COLS; c++) if (dirty[r * COLS + c]) bad++
    band[r] = bad / COLS >= 0.55
  }
  let best = null
  let from = null
  for (let r = 0; r <= ROWS; r++) {
    if (r < ROWS && !band[r]) {
      if (from === null) from = r
    } else if (from !== null) {
      const rows = r - from
      if (!best || rows > best.rows) best = { r: from, rows }
      from = null
    }
  }
  if (!best || best.rows < ROWS * LEAST_SIDE) return null
  return { x: 0, y: best.r / ROWS, w: 1, h: best.rows / ROWS }
}

/**
 * The biggest rectangle of the screen with nothing painted on it - the largest rectangle of
 * clean cells, row by row, the way you would find the largest rectangle under a histogram.
 * Returns shares of the screen, or null when the whole thing is covered.
 */
function biggestClean(dirty) {
  const leastW = Math.ceil(COLS * LEAST_SIDE)
  const leastH = Math.ceil(ROWS * LEAST_SIDE)
  const tall = new Array(COLS).fill(0)
  let best = null

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) tall[c] = dirty[r * COLS + c] ? 0 : tall[c] + 1
    const stack = []
    for (let c = 0; c <= COLS; c++) {
      const h = c === COLS ? 0 : tall[c]
      let from = c
      while (stack.length && stack[stack.length - 1].h >= h) {
        const top = stack.pop()
        const wide = c - top.c
        const area = top.h * wide
        if (top.h >= leastH && wide >= leastW && (!best || area > best.area)) {
          best = { area, c: top.c, r: r - top.h + 1, w: wide, h: top.h }
        }
        from = top.c
      }
      stack.push({ c: from, h })
    }
  }
  if (!best) return null
  return {
    x: best.c / COLS,
    y: best.r / ROWS,
    w: best.w / COLS,
    h: best.h / ROWS,
  }
}

// --- 2. where are the cuts? ---------------------------------------------------

/** Every pts_time / scene_score pair ffmpeg printed, strongest kept when one repeats. */
function readScores(text) {
  const found = new Map()
  // pts_time and the score are printed as a pair, one block per selected frame.
  const block = /pts_time:([\d.]+)[\s\S]{0,200}?scene_score=([\d.]+)/g
  let hit
  while ((hit = block.exec(text))) {
    const at = Number(hit[1])
    const score = Number(hit[2])
    if (!found.has(at) || found.get(at) < score) found.set(at, score)
  }
  return found
}

/** The strongest score the other scan found within a frame or two of this moment. */
function nearBy(scores, at) {
  let best = 0
  for (const [when, score] of scores) {
    if (Math.abs(when - at) <= NEARLY && score > best) best = score
  }
  return best
}

/**
 * Every moment that might be a cut, with both scores, plus the stretches that are black or
 * frozen - which is what a break between two clips looks like, and what has to come off the
 * end of a piece before it is worth keeping.
 *
 * The two scene scans write to their own files rather than into the log, so there is never
 * any question of which score came from which.
 */
function readCuts(pictureText, writingText, log) {
  const picture = readScores(pictureText)
  const writing = readScores(writingText)

  const cuts = [...picture.entries()]
    .map(([at, score]) => ({ at, score, writing: nearBy(writing, at) }))

  // A change in the writing that the picture did not notice is still worth offering: the
  // next clip may simply look a lot like the one before it.
  for (const [at, score] of writing) {
    if ([...picture.keys()].some((seen) => Math.abs(seen - at) <= NEARLY)) continue
    cuts.push({ at, score: 0, writing: score })
  }

  const dead = []
  for (const m of log.matchAll(/black_start:([\d.]+)\s+black_end:([\d.]+)/g)) {
    dead.push({ from: Number(m[1]), to: Number(m[2]), kind: 'black' })
  }
  // freezedetect prints the start and the end in separate lines, in order.
  const starts = [...log.matchAll(/freeze_start:\s*([\d.]+)/g)].map((m) => Number(m[1]))
  const ends = [...log.matchAll(/freeze_end:\s*([\d.]+)/g)].map((m) => Number(m[1]))
  starts.forEach((from, i) => {
    if (ends[i] != null) dead.push({ from, to: ends[i], kind: 'still' })
  })

  return { cuts: cuts.sort((a, b) => a.at - b.at), dead: dead.sort((a, b) => a.from - b.from) }
}

/**
 * Look through a finished video: what is painted on it, and where it was cut.
 * Progress runs 0-100 while ffmpeg works its way through.
 */
export async function lookThrough(file, onProgress = () => {}) {
  const { ffmpegPath } = findFfmpeg()
  if (!ffmpegPath) throw new Error('NO_FFMPEG')
  ensureFolders()

  const about = await inspect(file)
  const duration = about.duration
  if (!(duration > 0.8)) throw new Error('TOO_SHORT')

  // --- the sampled grey copy the screen is measured on ---
  onProgress(5)
  let frames
  try {
    ;({ stdout: frames } = await run(ffmpegPath, [
      '-hide_banner', '-loglevel', 'error', '-i', file,
      '-vf', `fps=${(SAMPLES / duration).toFixed(5)},scale=${LOOK_W}:${LOOK_H},format=gray`,
      '-frames:v', String(SAMPLES),
      '-f', 'rawvideo', '-pix_fmt', 'gray', 'pipe:1',
    ], { encoding: 'buffer', maxBuffer: 256 * 1024 * 1024, windowsHide: true }))
  } catch {
    throw new Error('SCAN_FAILED')
  }
  const count = Math.floor(frames.length / (LOOK_W * LOOK_H))
  if (count < 6) throw new Error('SCAN_FAILED')

  onProgress(25)
  const dirty = mapScreen(frames, count)
  const crop = biggestClean(dirty)
  const wide = widestClean(dirty)

  // --- the ghost: the whole video averaged into one picture, so the painted-on parts
  //     stand out sharp against a blur of everything that moved ---
  const ghostName = `${path.basename(file, path.extname(file))}-ghost.png`
  const ghostFile = path.join(APART_DIR, ghostName)
  const blend = Math.max(8, Math.min(48, Math.floor(duration * 2)))
  try {
    await run(ffmpegPath, [
      '-hide_banner', '-loglevel', 'error', '-y', '-i', file,
      '-vf', `fps=2,scale=540:960,tmix=frames=${blend},select='gte(n\\,${blend - 1})'`,
      '-frames:v', '1', ghostFile,
    ], { windowsHide: true })
  } catch {
    /* a missing ghost is a shame, not a failure - the page falls back to a still */
  }

  // --- the cuts ---
  // This runs AFTER the screen has been mapped, because both measurements need that map:
  // the picture is scored inside the crop, and the writing through a mask of everything
  // outside it. See the note at the top of this file for why neither alone will do.
  onProgress(40)
  const work = mkdtempSync(path.join(APART_DIR, 'scan-'))
  let cuts = []
  let dead = []
  try {
    let mask = null
    if (dirty.some(Boolean) && dirty.some((bad) => !bad)) {
      mask = path.join(work, 'writing.pgm')
      writeMask(dirty, mask)
    }
    const said = await scan(ffmpegPath, file, {
      duration, crop, mask, width: about.width, height: about.height, into: work,
    }, (pct) => onProgress(40 + Math.round(pct * 0.58)))
    ;({ cuts, dead } = readCuts(said.picture, said.writing, said.log))
  } finally {
    try { rmSync(work, { recursive: true, force: true }) } catch { /* it will go with the folder */ }
  }

  onProgress(100)
  return {
    duration,
    width: about.width,
    height: about.height,
    hasAudio: about.hasAudio,
    videoCodec: about.videoCodec,
    ghost: existsSync(ghostFile) ? ghostName : null,
    cells: { cols: COLS, rows: ROWS, dirty },
    crop,
    wide,
    cuts,
    dead,
  }
}

/** What the two scene scans write, as BARE names. ffmpeg is run with the scan folder as its
 *  working directory on purpose: a filename inside a filter graph has to escape colons,
 *  backslashes, commas and quotes, and this app lives in a folder called
 *  "claude code !!!!!!!!!!!!!!!!!!" on a C: drive. A bare name has nothing to escape. */
const PICTURE_FILE = 'picture.txt'
const WRITING_FILE = 'writing.txt'

/** A grey picture one pixel per cell, white where something is painted on the screen and
 *  black where it is picture. ffmpeg reads a PGM, and a PGM is a header and some bytes -
 *  which beats bringing in an image library to write 1296 pixels. */
function writeMask(dirty, file) {
  const head = Buffer.from(`P5\n${COLS} ${ROWS}\n255\n`, 'ascii')
  writeFileSync(file, Buffer.concat([head, Buffer.from(dirty.map((bad) => (bad ? 255 : 0)))]))
}

/**
 * One decode, three measurements: black and frozen stretches, how much the PICTURE changed,
 * and how much the WRITING changed. Returns what each one said.
 *
 * The measurements run in SEPARATE BRANCHES of one decode, never in one chain. blackdetect
 * and freezedetect sit between frames and the scene score, and a cut that scores 0.29 on
 * its own comes out at 0.02 through them - so a real cut can go missing entirely. Splitting
 * costs nothing and keeps every answer honest.
 */
function scan(ffmpegPath, file, { duration, crop, mask, width, height, into }, onProgress) {
  return new Promise((resolve, reject) => {
    // Inside the crop, so a painted-on band that never changes cannot quieten a real cut.
    const box = crop ?? { x: 0, y: 0, w: 1, h: 1 }
    const inside = `crop=iw*${box.w.toFixed(5)}:ih*${box.h.toFixed(5)}`
      + `:iw*${box.x.toFixed(5)}:ih*${box.y.toFixed(5)}`

    const parts = [
      '[0:v]split=3[dead][picture][writing]',
      '[dead]blackdetect=d=0.05:pix_th=0.10,freezedetect=n=0.001:d=0.2,nullsink',
      `[picture]${inside},select='gt(scene,${LOOK_FOR})',`
      + `metadata=print:file=${PICTURE_FILE}[out]`,
      // Everything that is NOT painted on is blacked out, so only the rank badge and the
      // side list are left to change.
      mask
        ? `[1:v]scale=${width}:${height}:flags=neighbor,format=gray[m];`
        + `[writing]format=gray[w];[w][m]blend=all_mode=multiply,`
        + `select='gt(scene,${LOOK_FOR_WRITING})',metadata=print:file=${WRITING_FILE},nullsink`
        : '[writing]nullsink',
    ]

    const child = spawn(ffmpegPath, [
      '-hide_banner', '-v', 'info', '-i', file,
      ...(mask ? ['-i', mask] : []),
      '-filter_complex', parts.join(';'), '-map', '[out]',
      '-f', 'null', '-progress', 'pipe:1', '-nostats', '-',
    ], { windowsHide: true, cwd: into })

    let said = ''
    child.stderr.on('data', (chunk) => { said += String(chunk) })
    child.stdout.on('data', (chunk) => {
      for (const line of String(chunk).split('\n')) {
        const m = /^out_time_us=(\d+)/.exec(line.trim())
        if (m) onProgress(Math.max(0, Math.min(1, Number(m[1]) / 1_000_000 / duration)))
      }
    })
    child.on('error', () => reject(new Error('NO_FFMPEG')))
    child.on('close', (code) => {
      if (code !== 0) {
        console.error('[take apart] ffmpeg said:\n' + said.slice(-3000))
        return reject(new Error('SCAN_FAILED'))
      }
      // A video with no cut in it writes no file at all, which is an answer, not a failure.
      const read = (name) => {
        const f = path.join(into, name)
        return existsSync(f) ? readFileSync(f, 'utf8') : ''
      }
      resolve({ picture: read(PICTURE_FILE), writing: read(WRITING_FILE), log: said })
    })
  })
}

// --- 3. cutting it up ---------------------------------------------------------

/** Where the finished clips go: a folder of their own, named after the video. */
export function apartFolder(name) {
  const dir = path.join(OUTPUT_DIR, `${slug(name)}-clips`)
  mkdirSync(dir, { recursive: true })
  return dir
}

/**
 * Cut the video into the pieces the page worked out. Each one is re-encoded on its own, so
 * every clip starts on a real frame rather than on whatever keyframe happened to be nearby.
 * Returns { promise, cancel }.
 */
export function cutUp(request, onProgress = () => {}) {
  const { ffmpegPath } = findFfmpeg()
  if (!ffmpegPath) throw new Error('NO_FFMPEG')
  ensureFolders()

  const file = path.join(APART_DIR, path.basename(String(request.file || '')))
  if (!existsSync(file)) throw new Error('CLIP_MISSING')

  const width = Math.max(2, Number(request.width) || 0)
  const height = Math.max(2, Number(request.height) || 0)
  const box = request.crop ?? { x: 0, y: 0, w: 1, h: 1 }
  const cw = even(clamp(box.w, 0.05, 1) * width)
  const ch = even(clamp(box.h, 0.05, 1) * height)
  const cx = Math.min(width - cw, Math.max(0, Math.round(clamp(box.x, 0, 1) * width)))
  const cy = Math.min(height - ch, Math.max(0, Math.round(clamp(box.y, 0, 1) * height)))

  const pieces = (Array.isArray(request.pieces) ? request.pieces : [])
    .map((p) => ({ start: Number(p.start), end: Number(p.end) }))
    .filter((p) => Number.isFinite(p.start) && Number.isFinite(p.end) && p.end - p.start >= 0.3)
  if (!pieces.length) throw new Error('NO_PIECES')
  if (pieces.length > 40) throw new Error('TOO_MANY_PIECES')

  const keepSound = request.sound !== false && request.hasAudio !== false
  const upright = request.upright === true
  const dir = apartFolder(request.name)

  let child = null
  let cancelled = false

  const promise = (async () => {
    const made = []
    for (let i = 0; i < pieces.length; i++) {
      if (cancelled) throw new Error('CANCELLED')
      const { start, end } = pieces[i]
      const out = path.join(dir, `clip-${String(i + 1).padStart(2, '0')}.mp4`)

      const picture = [`crop=${cw}:${ch}:${cx}:${cy}`]
      if (upright) {
        picture.push(
          'scale=1080:1920:force_original_aspect_ratio=increase',
          'crop=1080:1920',
        )
      }
      picture.push('setsar=1')

      const args = [
        '-hide_banner', '-loglevel', 'error', '-y',
        '-ss', start.toFixed(3), '-i', file, '-t', (end - start).toFixed(3),
        '-vf', picture.join(','),
        '-c:v', 'libx264', '-preset', 'medium', '-crf', '18',
        '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
        ...(keepSound ? ['-c:a', 'aac', '-b:a', '192k', '-ar', '48000'] : ['-an']),
        out,
      ]

      await new Promise((resolve, reject) => {
        child = spawn(ffmpegPath, args, { windowsHide: true })
        const said = []
        child.stderr.on('data', (chunk) => {
          said.push(String(chunk))
          if (said.length > 20) said.shift()
        })
        child.on('error', () => reject(new Error('NO_FFMPEG')))
        child.on('close', (code, signal) => {
          if (signal || cancelled) return reject(new Error('CANCELLED'))
          if (code === 0 && existsSync(out)) return resolve()
          console.error('[take apart] ffmpeg said:\n' + said.join(''))
          reject(new Error('CUT_FAILED'))
        })
      })

      made.push({
        file: out,
        name: path.basename(out),
        seconds: end - start,
        start,
        end,
      })
      onProgress(Math.round(((i + 1) / pieces.length) * 100))
    }
    return { folder: dir, clips: made }
  })()

  return {
    promise,
    cancel: () => {
      cancelled = true
      if (child) child.kill()
    },
  }
}

/**
 * Take the clips that were just cut out and put them into the video being made, exactly as
 * if they had been dropped in by hand.
 */
export async function adopt(files, room) {
  ensureFolders()
  const added = []
  for (const wanted of files.slice(0, Math.max(0, room))) {
    const from = path.resolve(String(wanted.file || ''))
    if (!from.startsWith(OUTPUT_DIR) || !existsSync(from)) continue

    const id = randomUUID()
    const to = path.join(MEDIA_DIR, `${id}.mp4`)
    copyFileSync(from, to)
    const info = await inspect(to)
    await makeThumbnail(to, id, info.duration)
    added.push({
      id,
      file: path.basename(to),
      name: String(wanted.name || path.basename(from)),
      ...info,
      trimStart: 0,
      trimEnd: info.duration,
    })
  }
  if (!added.length) throw new Error('NOTHING_TO_ADD')
  return added
}
