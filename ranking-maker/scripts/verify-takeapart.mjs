// Proves the app can take a finished ranking video back apart into the clips it was made
// from - and that each clip really is the right piece of the right length with the writing
// cut off it.
//
// It builds a finished video first, out of four clips of known colour and known length with
// a title band and a side list painted over them, exactly the way the app itself makes one.
// So the right answer is known to the frame before anything is measured.
//
//   npm run verify:takeapart
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { existsSync, readFileSync, rmSync, unlinkSync, copyFileSync } from 'node:fs'
import path from 'node:path'

import { findFfmpeg } from '../server/ffmpeg.js'
import { APART_DIR, MEDIA_DIR, ensureFolders } from '../server/paths.js'
import { startRender } from '../server/render.js'
import { lookThrough, cutUp, apartFolder } from '../server/takeapart.js'

const run = promisify(execFile)
const PREFIX = 'verify-apart-'

ensureFolders()
const { ok, ffmpegPath, ffprobePath } = findFfmpeg({ refresh: true })
if (!ok) {
  console.error('ffmpeg is not installed, so there is nothing to verify. Install it and run again.')
  process.exit(1)
}

let failures = 0
function report(name, passed, detail) {
  if (!passed) failures++
  console.log(`${passed ? 'ok  ' : 'FAIL'}  ${name.padEnd(34)} ${detail}`)
}

// --- build a finished video whose every cut we know ---------------------------
// Four clips, each a different colour with a different pattern moving across it. Both
// matter, for different reasons: the COLOUR is how each finished file is checked to be the
// right piece, and the PATTERN is what ffmpeg actually notices at a cut. It compares how
// much of the picture is moving rather than what colour it is, so two flat colours cut
// together do not register as a cut at all - which is worth knowing about the real thing
// as well as about this test.
const MADE_OF = [
  { colour: 'red', tint: 'colorchannelmixer=rr=1:gg=0.15:bb=0.15', seconds: 3.0, dx: 80, dy: 40 },
  { colour: 'green', tint: 'colorchannelmixer=rr=0.15:gg=1:bb=0.15', seconds: 2.5, dx: 30, dy: 90 },
  { colour: 'blue', tint: 'colorchannelmixer=rr=0.15:gg=0.15:bb=1', seconds: 3.5, dx: 120, dy: 20 },
  { colour: 'gray', tint: 'hue=s=0', seconds: 2.0, dx: 50, dy: 70 },
]
const BREAK = 0.3

async function makeClip(name, clip) {
  const file = path.join(MEDIA_DIR, name)
  const long = clip.seconds + 1
  // A test pattern with the camera panning across it: detail everywhere, every pixel
  // changing, and a different corner of it in shot on each clip. Flat colour will not do -
  // ffmpeg scores a cut by how much of the picture stopped matching, so two plain washes
  // cut together do not register at all, however different their colours are.
  const panning = `testsrc2=s=1000x1700:r=30:d=${long},`
    + `crop=720:1280:'mod(t*${clip.dx},260)':'mod(t*${clip.dy},400)',${clip.tint}`
  await run(ffmpegPath, [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'lavfi', '-i', panning,
    '-f', 'lavfi', '-i', `sine=f=330:d=${long}:r=48000`,
    '-map', '0:v', '-map', '1:a', '-c:v', 'libx264', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-t', String(long), file,
  ], { windowsHide: true })
  return file
}

/** The overlay the page would send: a solid band across the top and a list down the side. */
async function makeOverlay() {
  const tmp = path.join(MEDIA_DIR, `${PREFIX}overlay.png`)
  await run(ffmpegPath, [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'lavfi', '-i', 'color=c=black@0.0:s=1080x1920:d=1,format=rgba',
    '-f', 'lavfi', '-i', 'color=c=black:s=1080x460:d=1,format=rgba',
    '-f', 'lavfi', '-i', 'color=c=white:s=150x700:d=1,format=rgba',
    '-filter_complex',
    '[0:v][1:v]overlay=0:0[band];[band][2:v]overlay=40:700:format=auto[v]',
    '-map', '[v]', '-frames:v', '1', tmp,
  ], { windowsHide: true })
  const data = `data:image/png;base64,${readFileSync(tmp).toString('base64')}`
  unlinkSync(tmp)
  return data
}

/** The average colour of one frame, as [r, g, b]. The whole frame boiled down to one pixel. */
async function averageColour(file, at) {
  const { stdout } = await run(ffmpegPath, [
    '-hide_banner', '-loglevel', 'error', '-ss', String(at), '-i', file,
    '-frames:v', '1', '-vf', 'scale=1:1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1',
  ], { encoding: 'buffer', windowsHide: true })
  return [stdout[0], stdout[1], stdout[2]]
}

async function lengthOf(file) {
  const { stdout } = await run(ffprobePath, [
    '-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file,
  ], { windowsHide: true })
  const info = JSON.parse(stdout)
  const video = (info.streams || []).find((s) => s.codec_type === 'video')
  return {
    seconds: Number(info.format?.duration ?? 0),
    width: video?.width ?? 0,
    height: video?.height ?? 0,
    hasAudio: (info.streams || []).some((s) => s.codec_type === 'audio'),
  }
}

console.log('Building a finished video to take apart again...')
const overlay = await makeOverlay()
const sources = []
for (let i = 0; i < MADE_OF.length; i++) {
  sources.push(await makeClip(`${PREFIX}${i}.mp4`, MADE_OF[i]))
}

const finished = await new Promise((resolve, reject) => {
  const { promise } = startRender({
    title: `${PREFIX}finished`,
    clips: MADE_OF.map((c, i) => ({
      file: `${PREFIX}${i}.mp4`,
      trimStart: 0.2,
      trimEnd: 0.2 + c.seconds,
      hasAudio: true,
    })),
    overlays: MADE_OF.map(() => overlay),
    style: {
      motion: { mode: 'none', amount: 0 },
      // A held frame between clips: the app has to spot those and leave them out.
      gap: { kind: 'freeze', seconds: BREAK },
      ending: { mode: 'off', seconds: 0 },
      sound: { musicVolume: 0, clipVolume: 1, fadeOut: 0, sfx: 'none', sfxVolume: 0 },
    },
  }, () => {})
  promise.then(resolve, reject)
})

// Where every cut really is, worked out from scratch rather than asked of the engine.
const truth = []
let at = 0
for (const clip of MADE_OF) {
  truth.push({ start: at, end: at + clip.seconds, colour: clip.colour })
  at += clip.seconds + BREAK
}
const whole = at - BREAK
console.log(`Made a ${whole.toFixed(2)}s video of ${MADE_OF.length} clips, `
  + `cut at ${truth.slice(1).map((t) => t.start.toFixed(2)).join(', ')}`)
console.log('')

// --- look through it ----------------------------------------------------------
const dropped = path.join(APART_DIR, `${PREFIX}finished.mp4`)
copyFileSync(finished, dropped)
const look = await lookThrough(dropped, () => {})

report(
  'it knows how long it is', Math.abs(look.duration - whole) < 0.15,
  `${look.duration.toFixed(2)}s, expected ${whole.toFixed(2)}s`,
)

// The band across the top is 460 of 1920 = 24% of the screen. Nothing kept may overlap it.
const band = 460 / 1920
report(
  'the title band is cut away', !!look.crop && look.crop.y >= band - 0.03,
  look.crop ? `keeping from ${(look.crop.y * 100).toFixed(0)}% down, band ends at ${(band * 100).toFixed(0)}%` : 'no crop found',
)

// Nothing painted on may be left inside the suggested crop at all.
function coveredInside(look, box) {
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
  return inside ? bad / inside : 1
}
report(
  'nothing painted on is kept', !!look.crop && coveredInside(look, look.crop) === 0,
  look.crop
    ? `${(look.crop.w * look.crop.h * 100).toFixed(0)}% of the screen, all of it picture`
    : 'no crop found',
)
report(
  'and it is worth keeping', !!look.crop && look.crop.w * look.crop.h > 0.2,
  look.crop ? `${(look.crop.w * look.crop.h * 100).toFixed(0)}% of the screen kept` : '-',
)
report(
  'the full-width crop clears the band', !!look.wide && look.wide.y >= band - 0.03 && look.wide.w === 1,
  look.wide ? `full width, from ${(look.wide.y * 100).toFixed(0)}% down` : 'none offered',
)

// --- the cuts -----------------------------------------------------------------
const ON_THE_JOIN = 0.05
const A_BREAK_AT_MOST = 1.5
const SHORTEST = 0.5
const ONE_CUT = 1.2
const WRITING_COUNTS = 3
const A_FAIR_SHARE = 0.35
const CONFIDENT = 0.55
/** The same sums src/lib/takeapart.ts does, written out again so a mistake there cannot
 *  agree with itself and pass.
 *
 *  `want` is how many clips the video is said to be made of, or null for "however many
 *  stand out". Candidates are taken STRONGEST FIRST, not in time order, so that when a
 *  swoosh and the real join both score within a second of each other the join wins - and
 *  when the count is known, the picking relaxes one thing at a time so that neither one
 *  flashy clip nor one near-miss can take every place. */
function edgesFrom(look, { keenness = 0.3, want = null } = {}) {
  const chosen = []
  const offered = look.cuts
    .filter((c) => c.at > SHORTEST && look.duration - c.at > SHORTEST)
    .map((c) => ({ at: c.at, how: c.score + c.writing * WRITING_COUNTS }))
    .sort((a, b) => b.how - a.how)
  const best = offered[0]?.how ?? 0
  const spread = Math.max(ONE_CUT, (look.duration / Math.max(2, want ?? 2)) * A_FAIR_SHARE)
  const goes = want == null ? [{ apart: ONE_CUT, least: 0 }] : [
    { apart: spread, least: best * CONFIDENT },
    { apart: ONE_CUT, least: best * CONFIDENT },
    { apart: ONE_CUT, least: 0 },
  ]
  for (const go of goes) {
    for (const cut of offered) {
      if (want != null && chosen.length >= want - 1) break
      if (want == null && cut.how < keenness) break
      if (cut.how < go.least) break
      if (chosen.some((k) => Math.abs(k - cut.at) < go.apart)) continue
      chosen.push(cut.at)
    }
    if (want == null || chosen.length >= want - 1) break
  }
  return chosen.sort((a, b) => a - b)
}

function piecesFrom(look, keenness, trim, want = null) {
  const edges = [0, ...edgesFrom(look, { keenness, want }), look.duration]
  const pieces = []
  for (let i = 0; i < edges.length - 1; i++) {
    let start = edges[i]
    let end = edges[i + 1]
    for (const dead of look.dead) {
      if (dead.to - dead.from > A_BREAK_AT_MOST) continue
      const roomy = (end - start) / 2
      if (dead.from <= start + ON_THE_JOIN && dead.to > start + ON_THE_JOIN) start = Math.min(dead.to, start + roomy)
      if (dead.to >= end - ON_THE_JOIN && dead.from < end - ON_THE_JOIN) end = Math.max(dead.from, end - roomy)
    }
    start += trim
    end -= trim
    if (end - start >= SHORTEST) pieces.push({ start, end })
  }
  return pieces
}

if (process.env.APART_DEBUG) {
  console.log('  cuts:', look.cuts.map((c) => `${c.at.toFixed(2)}@${c.score.toFixed(3)}/${c.writing.toFixed(3)}`).join(' ') || 'none')
  console.log('  dead:', look.dead.map((d) => `${d.kind} ${d.from.toFixed(2)}-${d.to.toFixed(2)}`).join('  ') || 'none')
}

// The app's own default keenness, so this proves what a user would actually get.
const pieces = piecesFrom(look, 0.3, 0)
report(
  'it found every clip', pieces.length === MADE_OF.length,
  `${pieces.length} found, ${MADE_OF.length} went in`,
)

// Every cut is scored twice over, and both have to be alive: the picture inside the crop,
// and the writing painted on top of it. If the writing scan ever stops reaching the page,
// this is what notices.
report(
  'both measurements reach the page',
  look.cuts.some((c) => c.score > 0) && look.cuts.some((c) => c.writing > 0),
  `${look.cuts.filter((c) => c.score > 0).length} scored on the picture, `
  + `${look.cuts.filter((c) => c.writing > 0).length} on the writing`,
)

// Saying how many clips it is made of is the control that does not need a good guess at a
// bar, so it has to hold at every count, not only the right one.
for (const want of [2, 3, MADE_OF.length, MADE_OF.length + 1]) {
  const asked = piecesFrom(look, 0.3, 0, want)
  report(
    `asked for ${want} clips`, asked.length === want,
    `${asked.length} came back`,
  )
}

// Told the right number, it must land on the right JOINS, not just the right count.
const told = piecesFrom(look, 0.3, 0, MADE_OF.length)
const slip = told.reduce((worst, piece, i) => (
  truth[i] ? Math.max(worst, Math.abs(piece.start - truth[i].start)) : worst
), 0)
report(
  'and on the right joins', slip < 0.35,
  `worst start is ${slip.toFixed(2)}s out`,
)

let worstStart = 0
let worstLength = 0
pieces.forEach((piece, i) => {
  if (!truth[i]) return
  worstStart = Math.max(worstStart, Math.abs(piece.start - truth[i].start))
  worstLength = Math.max(worstLength, Math.abs((piece.end - piece.start) - (truth[i].end - truth[i].start)))
})
report(
  'every clip starts where it should', worstStart < 0.1,
  `worst one is out by ${worstStart.toFixed(3)}s`,
)
// The held frames of a break belong to nobody, so they have to be left out of the piece.
report(
  'the break is left out of the clip', worstLength < 0.2,
  `worst length is out by ${worstLength.toFixed(3)}s`,
)

// --- cut it up ----------------------------------------------------------------
const { promise } = cutUp({
  file: path.basename(dropped),
  name: `${PREFIX}finished`,
  width: look.width,
  height: look.height,
  hasAudio: look.hasAudio,
  crop: look.crop,
  pieces,
  sound: true,
  upright: false,
}, () => {})
const { folder, clips } = await promise

report('a file per clip', clips.length === pieces.length, `${clips.length} files written`)

let worstFile = 0
let rightColour = 0
for (let i = 0; i < clips.length; i++) {
  const got = await lengthOf(clips[i].file)
  worstFile = Math.max(worstFile, Math.abs(got.seconds - (pieces[i].end - pieces[i].start)))
  const [r, g, b] = await averageColour(clips[i].file, Math.max(0.2, got.seconds / 2))
  const want = truth[i]?.colour
  const is = (want === 'red' && r > g + 40 && r > b + 40)
    || (want === 'green' && g > r + 20 && g > b + 20)
    || (want === 'blue' && b > r + 40 && b > g + 40)
    || (want === 'gray' && Math.abs(r - g) < 30 && Math.abs(g - b) < 30 && r > 60)
  if (is) rightColour++
}
report(
  'each file is as long as promised', worstFile < 0.15,
  `worst one is out by ${worstFile.toFixed(3)}s`,
)
report(
  'each file is the right clip', rightColour === clips.length,
  `${rightColour} of ${clips.length} came out the colour they went in`,
)

// The whole point: no black band on the clips that come out.
const [topR, topG, topB] = await averageColour(clips[0].file, 0.5)
report(
  'the writing is gone from the clip', topR > 60 || topG > 60 || topB > 60,
  `clip 1 averages ${topR},${topG},${topB} - it is picture, not a black band`,
)

// --- the two switches ---------------------------------------------------------
const upright = await cutUp({
  file: path.basename(dropped),
  name: `${PREFIX}upright`,
  width: look.width,
  height: look.height,
  hasAudio: look.hasAudio,
  crop: look.crop,
  pieces: pieces.slice(0, 1),
  sound: false,
  upright: true,
}, () => {}).promise
const shape = await lengthOf(upright.clips[0].file)
report(
  'upright again means 1080x1920', shape.width === 1080 && shape.height === 1920,
  `${shape.width}x${shape.height}`,
)
report(
  'leaving the sound behind works', !shape.hasAudio,
  shape.hasAudio ? 'there is still sound on it' : 'no sound track at all',
)

// --- tidy up ------------------------------------------------------------------
for (const dir of [folder, upright.folder]) {
  try { rmSync(dir, { recursive: true, force: true }) } catch { /* leave it */ }
}
for (const file of [finished, dropped, ...sources]) {
  try { rmSync(file, { force: true }) } catch { /* leave it */ }
}
const ghost = path.join(APART_DIR, `${PREFIX}finished-ghost.png`)
if (existsSync(ghost)) { try { rmSync(ghost, { force: true }) } catch { /* leave it */ } }
// apartFolder is only imported so this script fails loudly if it ever stops being exported.
void apartFolder

console.log('')
if (failures) {
  console.log(`${failures} check${failures === 1 ? '' : 's'} failed.`)
  process.exit(1)
}
console.log('A finished video was taken apart into exactly the clips it was made from.')
