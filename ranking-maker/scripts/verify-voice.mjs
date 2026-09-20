// Proves the voice is real: that a file made somewhere else can be brought in, that it is
// levelled to sit with everything else, that its length is known without anybody speaking,
// and - the one that matters - that it reaches the finished MP4 with the music out of its way.
//
// The ducking check is the point of this file. Everything else about the voice is visible on
// screen the moment you drop a file in; a duck that quietly does not happen is not, and it is
// the difference between a hook you can make out and a hook buried under a music bed.
//
// This app does not speak, so there is nothing here about voices, presets or keys - only
// about a file arriving and landing in the right place at the right level.
//
//   npm run verify:voice
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { existsSync, rmSync, statSync } from 'node:fs'
import path from 'node:path'

import { findFfmpeg } from '../server/ffmpeg.js'
import { MEDIA_DIR, MUSIC_DIR, ensureFolders } from '../server/paths.js'
import { startRender } from '../server/render.js'
import { bringInOwnLine, ownPath } from '../server/voice.js'

const run = promisify(execFile)
const PREFIX = 'verify-voice-'

ensureFolders()
const { ok, ffmpegPath, ffprobePath } = findFfmpeg({ refresh: true })
if (!ok) {
  console.error('ffmpeg is not installed, so there is nothing to verify. Install it and run again.')
  process.exit(1)
}

let failures = 0
const made = []

function report(name, passed, detail) {
  if (!passed) failures++
  console.log(`${passed ? 'ok  ' : 'FAIL'}  ${name.padEnd(34)} ${detail}`)
}

/** The average level of a stretch of a file, in dB. Silence comes back as -91 or so. */
async function loudness(file, from, seconds) {
  const { stderr } = await run(ffmpegPath, [
    '-hide_banner',
    ...(from == null ? [] : ['-ss', String(from), '-t', String(seconds)]),
    '-i', file, '-af', 'volumedetect', '-f', 'null', '-',
  ], { windowsHide: true }).catch((e) => e)
  const match = /mean_volume:\s*(-?[\d.]+) dB/.exec(String(stderr || ''))
  return match ? Number(match[1]) : NaN
}

async function makeClip(name, seconds, colour) {
  const file = path.join(MEDIA_DIR, name)
  await run(ffmpegPath, [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'lavfi', '-i', `color=c=${colour}:s=720x1280:d=${seconds}:r=30`,
    '-an', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-t', String(seconds), file,
  ], { windowsHide: true })
  return file
}

/**
 * A steady, LOUD music bed. Steady on purpose: against a track that moves about by itself
 * you could never tell a duck from the music simply getting quieter, and the test would
 * agree with anything.
 */
async function makeMusic(name, seconds) {
  const file = path.join(MUSIC_DIR, name)
  await run(ffmpegPath, [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'lavfi', '-i', `sine=f=220:d=${seconds}:r=48000`,
    '-c:a', 'libmp3lame', '-b:a', '192k', file,
  ], { windowsHide: true })
  return file
}

async function blankOverlay() {
  const tmp = path.join(MEDIA_DIR, `${PREFIX}overlay.png`)
  await run(ffmpegPath, [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'lavfi', '-i', 'color=c=black@0.0:s=1080x1920:d=1,format=rgba',
    '-frames:v', '1', tmp,
  ], { windowsHide: true })
  const { readFileSync } = await import('node:fs')
  const data = `data:image/png;base64,${readFileSync(tmp).toString('base64')}`
  rmSync(tmp, { force: true })
  return data
}

const render = (request) => new Promise((resolve, reject) => {
  const { promise } = startRender(request, () => {})
  promise.then(resolve, reject)
})

// --- a recording made somewhere else --------------------------------------------------
console.log('Making a file that stands in for an ElevenLabs download...')
console.log('')
const outsideFile = path.join(MEDIA_DIR, `${PREFIX}outside.mp3`)
await run(ffmpegPath, [
  '-hide_banner', '-loglevel', 'error', '-y',
  // Something with a shape to it rather than a flat tone, at a fifth of full scale, opening
  // with the breath of silence that every real exported voice line opens with.
  '-f', 'lavfi', '-i', 'sine=frequency=320:duration=2.4',
  '-af', 'tremolo=f=6:d=0.7,volume=0.2,adelay=150:all=1',
  '-c:a', 'libmp3lame', '-b:a', '128k', outsideFile,
], { windowsHide: true })
made.push(outsideFile)

const quietIn = await loudness(outsideFile)
const brought = await bringInOwnLine(outsideFile)
const broughtFile = ownPath(brought.sound)
made.push(broughtFile)

report(
  'a recording of your own comes in',
  existsSync(broughtFile) && statSync(broughtFile).size > 5000 && brought.seconds > 2,
  `${brought.seconds.toFixed(2)}s, ${(statSync(broughtFile).size / 1024).toFixed(0)} kB`,
)

const loudOut = await loudness(broughtFile)
report(
  'and is levelled to sit with the rest',
  loudOut > quietIn + 6 && loudOut > -22 && loudOut < -8,
  `came in at ${quietIn.toFixed(1)} dB, kept at ${loudOut.toFixed(1)} dB`,
)

report(
  'its length is known without saying anything',
  Math.abs(brought.seconds - 2.55) < 0.25,
  `${brought.seconds.toFixed(2)}s measured, 2.55s made`,
)

// --- and now the video ------------------------------------------------------------------
console.log('')
console.log('Building a throwaway video to check the mix...')
await makeClip(`${PREFIX}a.mp4`, 5, 'red')
await makeClip(`${PREFIX}b.mp4`, 5, 'blue')
const musicFile = await makeMusic(`${PREFIX}music.mp3`, 20)
const overlay = await blankOverlay()

// Clip one is silent and four seconds long, so the line lands entirely inside it and there
// is nothing but the music bed to measure against.
const clips = [
  { file: `${PREFIX}a.mp4`, trimStart: 0, trimEnd: 4, hasAudio: false },
  { file: `${PREFIX}b.mp4`, trimStart: 0, trimEnd: 4, hasAudio: false },
]
const style = {
  motion: { mode: 'alternate', amount: 0 },
  gap: { kind: 'none', seconds: 0.25 },
  ending: { mode: 'off', seconds: 0.6 },
  sound: { musicVolume: 0.7, clipVolume: 1, fadeOut: 0, sfx: 'none', sfxVolume: 0.5 },
}

// The line starts at 1s. Everything before it is music alone, and so is everything well
// after it - which is what makes a before-and-after comparison possible at all.
const LINE_AT = 1
const line = { text: 'Number one is not what you think it is.', sound: brought.sound, at: LINE_AT, volume: 1 }

const quiet = await render({
  title: `${PREFIX}quiet`, clips, overlays: clips.map(() => overlay), style,
  opener: null, music: { file: `${PREFIX}music.mp3` }, voice: { lines: [], duck: 0 },
})
made.push(quiet)

const spoken = await render({
  title: `${PREFIX}spoken`, clips, overlays: clips.map(() => overlay), style,
  opener: null, music: { file: `${PREFIX}music.mp3` }, voice: { lines: [line], duck: 0.6 },
})
made.push(spoken)

// The length was measured as the file came in - no speaking, no guessing, no waiting.
const length = brought.seconds

const quietWhile = await loudness(quiet, LINE_AT + 0.3, Math.max(0.5, length - 0.6))
const spokenWhile = await loudness(spoken, LINE_AT + 0.3, Math.max(0.5, length - 0.6))
report(
  'the line reaches the video', spokenWhile > quietWhile + 1.5,
  `music alone ${quietWhile.toFixed(1)} dB, with the line ${spokenWhile.toFixed(1)} dB`,
)

// The last second of the video is long past the line, so the music must be back up. If it
// never came back up, the "duck" was really just a quieter track all the way through.
const quietAfter = await loudness(quiet, 7, 0.8)
const spokenAfter = await loudness(spoken, 7, 0.8)
report(
  'the music comes back up after', Math.abs(spokenAfter - quietAfter) < 1,
  `${quietAfter.toFixed(1)} dB without, ${spokenAfter.toFixed(1)} dB with`,
)

// And the duck itself, measured where only the music can be responsible: the tenth of a
// second just BEFORE the line starts, which the duck has already reached but no syllable has.
const quietBefore = await loudness(quiet, LINE_AT - 0.02, 0.1)
const spokenBefore = await loudness(spoken, LINE_AT - 0.02, 0.1)
report(
  'the music ducks out of the way', spokenBefore < quietBefore - 3,
  `${quietBefore.toFixed(1)} dB normally, ${spokenBefore.toFixed(1)} dB as the line starts`,
)

// A line whose file has gone must cost the video nothing at all.
const survives = await render({
  title: `${PREFIX}empty`, clips, overlays: clips.map(() => overlay), style,
  opener: null, music: null, voice: {
    lines: [{ ...line, sound: 'own-00000000-0000-0000-0000-000000000000.wav' }], duck: 0.6,
  },
})
made.push(survives)
const { stdout } = await run(ffprobePath, [
  '-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', survives,
], { windowsHide: true })
report(
  'a line whose file has gone does not lose the video',
  Math.abs(Number(stdout.trim()) - 8) < 0.15,
  `came out ${Number(stdout.trim()).toFixed(2)}s, wanted 8.00s`,
)

// --- tidy up ---------------------------------------------------------------------------
for (const file of made) { try { rmSync(file, { force: true }) } catch { /* leave it */ } }
for (const name of [`${PREFIX}a.mp4`, `${PREFIX}b.mp4`]) {
  try { rmSync(path.join(MEDIA_DIR, name), { force: true }) } catch { /* leave it */ }
}
try { rmSync(musicFile, { force: true }) } catch { /* leave it */ }

console.log('')
if (failures) {
  console.log(`${failures} of these did not work.`)
  process.exit(1)
}
console.log('A line brought in was levelled, measured, and reached the video - and the music got out of its way.')
