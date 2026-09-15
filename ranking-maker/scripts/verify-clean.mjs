// Proves that taking burned-in writing OUT of a clip really is better than smearing over
// it - and, just as importantly, that it does not quietly wreck anything else.
//
// The trick is having a right answer to measure against. So this makes a clip of real
// moving picture, keeps a copy, burns subtitles into the other, and then asks how close
// each way of hiding them gets back to the copy. Measured in dB: bigger is closer.
//
//   npm run verify:clean
import { execFile, spawn } from 'node:child_process'
import { promisify } from 'node:util'
import * as fsBits from 'node:fs'
const { existsSync, mkdirSync, rmSync } = fsBits
import path from 'node:path'

import { findFfmpeg } from '../server/ffmpeg.js'
import { TMP_DIR, ensureFolders } from '../server/paths.js'
import { coverGraph, planCover, measureCover, coverPreview, TOO_SPREAD } from '../server/subtitles.js'

const run = promisify(execFile)
const W = 1080
const H = 1920
/** Where the writing goes, in shares of the finished frame - over picture, not over a bar. */
const BAND = { y: 0.47, height: 0.135 }
const HERE = path.join(TMP_DIR, 'verify-clean')

ensureFolders()
const { ok, ffmpegPath } = findFfmpeg({ refresh: true })
if (!ok) {
  console.error('ffmpeg is not installed, so there is nothing to verify. Install it and run again.')
  process.exit(1)
}

let failures = 0
function report(name, passed, detail) {
  if (!passed) failures++
  console.log(`${passed ? 'ok  ' : 'FAIL'}  ${name.padEnd(38)} ${detail}`)
}

rmSync(HERE, { recursive: true, force: true })
mkdirSync(HERE, { recursive: true })
const file = (name) => path.join(HERE, name)

// ffmpeg is run FROM the scratch folder, so every filename inside a filter graph can be a
// bare name. A path in a filter has to escape its colons, backslashes and commas, and this
// app lives in a folder called "claude code !!!!!!!!!!!!!!!!!!" on a C: drive.
async function ff(args) {
  try {
    await run(ffmpegPath, ['-hide_banner', '-loglevel', 'error', '-y', ...args],
      { windowsHide: true, maxBuffer: 64 * 1024 * 1024, cwd: HERE })
  } catch (err) {
    throw new Error(String(err.stderr || err.message).slice(-1200))
  }
}

/** A font to burn the fake subtitles in with. Windows has no fontconfig, so drawtext has
 *  to be handed a file - and it is copied in so the graph can name it without escaping. */
function findFont() {
  const { copyFileSync } = fsBits
  const tries = [
    'C:/Windows/Fonts/arialbd.ttf',
    'C:/Windows/Fonts/arial.ttf',
    '/System/Library/Fonts/Supplemental/Arial Bold.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
    '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
  ]
  for (const from of tries) {
    if (!existsSync(from)) continue
    copyFileSync(from, file('font.ttf'))
    return 'font.ttf'
  }
  return null
}

/** How close two videos are over one rectangle of the frame, in dB. */
function closeness(a, b, crop) {
  return new Promise((resolve) => {
    const child = spawn(ffmpegPath, [
      '-hide_banner', '-i', a, '-i', b,
      '-filter_complex', `[0:v]${crop}[x];[1:v]${crop}[y];[x][y]psnr`,
      '-f', 'null', '-',
    ], { windowsHide: true })
    let said = ''
    child.stderr.on('data', (c) => { said += String(c) })
    child.on('close', () => resolve(Number(/average:([\d.]+)/.exec(said)?.[1] ?? NaN)))
  })
}

// --- the clip, and the same clip with somebody's subtitles burned in ------------
// It has to be real MOVING picture with detail in it. A flat wash, or an out-of-focus
// background, is a band a blur costs nothing to destroy - and then nothing can tell the two
// ways apart, which would make this whole script agree with anything.
console.log('Building a clip with writing burned into it...')
const panning = `testsrc2=s=${W + 400}x${H + 600}:r=30:d=3,`
  + `crop=${W}:${H}:'mod(t*90,380)':'mod(t*60,560)',noise=alls=6:allf=t+u,format=yuv420p`
await ff(['-f', 'lavfi', '-i', panning, '-c:v', 'libx264', '-crf', '12', 'truth.mp4'])

// White, bold, with a black outline: how a burned-in subtitle looks every single time.
const plan = planCover({ ...BAND, mode: 'clean' })
const font = findFont()
if (!font) {
  console.error('No font could be found to burn fake subtitles in with, so there is nothing to measure.')
  process.exit(1)
}
await ff(['-i', 'truth.mp4', '-vf',
  `drawtext=fontfile=${font}:text='THE DEEPEST PLACE ON EARTH':fontcolor=white:fontsize=54:`
  + `borderw=5:bordercolor=black:x=(w-tw)/2:y=${plan.topPx + Math.round(plan.bandPx / 3)}`,
  '-c:v', 'libx264', '-crf', '12', 'burned.mp4'])

const band = `crop=${W}:${plan.bandPx}:0:${plan.topPx}`
// Somewhere well away from the band, which nothing is supposed to touch at all.
const elsewhere = `crop=${W}:400:0:100`

async function hide(mode) {
  const cover = { ...BAND, mode, color: '#000000' }
  const graph = [`[0:v]null[fit]`, ...coverGraph(cover, 'fit', 'done', 'v'), '[done]null[out]'].join(';')
  const out = file(`${mode}.mp4`)
  await ff(['-i', file('burned.mp4'), '-filter_complex', graph, '-map', '[out]',
    '-c:v', 'libx264', '-crf', '12', out])
  return out
}

const left = await closeness(file('truth.mp4'), file('burned.mp4'), band)
const blurred = await closeness(file('truth.mp4'), await hide('blur'), band)
const cleaned = await closeness(file('truth.mp4'), await hide('clean'), band)
console.log('')

report(
  'the writing really was in the way', left < 20,
  `${left.toFixed(2)} dB with it left on`,
)
report(
  'blurring gets some of it back', blurred > left,
  `${blurred.toFixed(2)} dB, up from ${left.toFixed(2)}`,
)
report(
  'taking it out beats blurring it', cleaned > blurred + 2,
  `${cleaned.toFixed(2)} dB against ${blurred.toFixed(2)} - ${(cleaned - blurred).toFixed(1)} dB better`,
)

// The whole point: the picture BETWEEN the letters is not touched. A blur cannot say this,
// because a blur destroys the lot.
const untouched = await closeness(file('truth.mp4'), file('clean.mp4'), elsewhere)
const blurAway = await closeness(file('truth.mp4'), file('blur.mp4'), elsewhere)
report(
  'nothing outside the band is touched', untouched > 45 && untouched > blurAway - 3,
  `${untouched.toFixed(2)} dB away from the band`,
)

// A `split` hands every one of its outputs the same format, and the letter mask asks for
// gray part-way down one of them. Without a format pinned on the picture branches, ffmpeg
// settles on gray for the whole split and the clip comes out black and white - which is
// exactly what happened the first time, and is invisible in a still of the band alone.
async function colourfulness(video) {
  const { stderr } = await run(ffmpegPath, [
    '-hide_banner', '-i', video, '-vf', 'signalstats,metadata=print:key=lavfi.signalstats.SATAVG',
    '-f', 'null', '-',
  ], { maxBuffer: 16 * 1024 * 1024, windowsHide: true })
  const seen = [...String(stderr).matchAll(/SATAVG=([\d.]+)/g)].map((m) => Number(m[1]))
  return seen.reduce((sum, n) => sum + n, 0) / Math.max(1, seen.length)
}
const wasColour = await colourfulness(file('burned.mp4'))
const stillColour = await colourfulness(file('clean.mp4'))
report(
  'the clip is still in colour', stillColour > wasColour * 0.9,
  `${stillColour.toFixed(1)} against ${wasColour.toFixed(1)} before`,
)

// How much of the band is being painted over. This is what the page shows, and what it
// warns on, so it has to be the mask that really does the painting that gets measured.
const covered = await measureCover(file('burned.mp4'), { ...BAND, mode: 'clean' }, { from: 0, to: 3 })
report(
  'it says how much it is touching', covered.covered > 0.02 && covered.covered < 0.6,
  `${(covered.covered * 100).toFixed(1)}% of the band`,
)

// A band with no writing in it at all must come back as touching almost nothing, or the
// warning would cry wolf on every clip.
const plain = await measureCover(file('truth.mp4'), { ...BAND, mode: 'clean' }, { from: 0, to: 3 })
report(
  'and touches less when there is no writing', plain.covered < covered.covered,
  `${(plain.covered * 100).toFixed(1)}% with nothing written there`,
)

// HOW MUCH is not the question on its own - a line of writing can put a fifth of a band
// under the mask, and so can an aerial shot of lines scratched into a desert. What tells
// them apart is WHERE: writing sits in a stripe, picture is under the mask top to bottom.
// Getting this wrong meant the page told a user their clip was fine while it was being
// wiped flat, so it is checked both ways round.
report(
  'writing sits in a stripe, not everywhere', covered.spread < TOO_SPREAD,
  `${(covered.spread * 100).toFixed(0)}% of the band's rows, bar is ${(TOO_SPREAD * 100).toFixed(0)}%`,
)
report(
  'so it does not cry wolf on real writing', covered.tooMuch === false,
  `covered ${(covered.covered * 100).toFixed(0)}%, spread ${(covered.spread * 100).toFixed(0)}%`,
)

// ...and the other way: a band that is picture from edge to edge HAS to be warned about.
// The test pattern behind all this is exactly that - thin lines everywhere - so measuring
// a band of it with no writing on it at all is the honest hard case.
const busy = await measureCover(file('truth.mp4'), { y: 0.2, height: 0.3, mode: 'clean' }, { from: 0, to: 3 })
report(
  'and does warn when the band is all picture', busy.spread > covered.spread,
  `spread ${(busy.spread * 100).toFixed(0)}% against ${(covered.spread * 100).toFixed(0)}% for writing`,
)

// The before-and-after still the page shows. A browser cannot run any of these filters, so
// if this stops being drawn there is no honest preview at all.
const shot = file('preview.png')
await coverPreview(file('burned.mp4'), { ...BAND, mode: 'clean', color: '#000000' }, 1.5, shot)
report('it can draw a before-and-after', existsSync(shot), path.basename(shot))

// Every other way of hiding writing still has to work.
for (const mode of ['blur', 'block', 'cut']) {
  let built = true
  try { await hide(mode) } catch { built = false }
  report(`"${mode}" still works`, built, built ? 'built' : 'ffmpeg refused the graph')
}

console.log('')
if (failures) {
  console.error(`${failures} check${failures === 1 ? '' : 's'} failed.`)
  process.exit(1)
}
console.log('Writing burned into a clip is taken out, not smeared over, and nothing else moved.')
rmSync(HERE, { recursive: true, force: true })
