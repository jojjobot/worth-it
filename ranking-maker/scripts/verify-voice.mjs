// Proves the spoken lines are real: that this computer says them, that each voice really
// is a different voice, that a line is never made twice, and - the one that matters - that
// the line reaches the finished MP4 and the music gets out of its way while it talks.
//
// The ducking check is the point of this file. Everything else about the voice is visible
// on screen the moment you press a button; a duck that quietly does not happen is not, and
// it is the difference between a hook you can make out and a hook buried under a music bed.
//
//   npm run verify:voice
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { existsSync, rmSync, statSync } from 'node:fs'
import path from 'node:path'

import { findFfmpeg } from '../server/ffmpeg.js'
import { MEDIA_DIR, MUSIC_DIR, ensureFolders } from '../server/paths.js'
import { startRender } from '../server/render.js'
import { readKey } from '../server/eleven.js'
import {
  bringInOwnLine, ensureLine, isOnline, listVoices, ownPath, voiceReport, PRESET_NAMES,
} from '../server/voice.js'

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

// --- can this computer speak at all? --------------------------------------------------
console.log('Asking Windows what it can say...')
const voices = await listVoices({ refresh: true })
if (!voices.canSpeak) {
  console.error('This computer has no speech voices at all, so there is nothing to verify.')
  process.exit(1)
}
const heard = await voiceReport()
console.log(
  `  ${voices.voices.length} voices installed`
  + `${heard.hasNeural ? ', including natural ones' : ' - all of them the older robotic kind'}`,
)
for (const preset of heard.presets) console.log(`    ${preset.label.padEnd(15)} ${preset.using}`)
console.log('')

// --- one line, said for real ----------------------------------------------------------
const first = await ensureLine({ text: 'Number five will genuinely shock you.', preset: 'jessie' })
report(
  'a line is really spoken',
  existsSync(first.file) && statSync(first.file).size > 5000 && first.seconds > 0.6,
  `${first.seconds.toFixed(2)}s, ${(statSync(first.file).size / 1024).toFixed(0)} kB, via ${first.voice}`,
)

const level = await loudness(first.file)
report('and it is not silence', level > -40, `${level.toFixed(1)} dB`)

// --- made once, kept for ever ---------------------------------------------------------
const again = await ensureLine({ text: 'Number five will genuinely shock you.', preset: 'jessie' })
report('the same line is not made twice', again.file === first.file, 'same file came back')

const faster = await ensureLine({ text: 'Number five will genuinely shock you.', preset: 'jessie', speed: 1.3 })
report(
  'changing the speed makes a new one',
  faster.file !== first.file && faster.seconds < first.seconds,
  `${first.seconds.toFixed(2)}s at normal, ${faster.seconds.toFixed(2)}s at 1.3x`,
)

// --- the presets really are different -------------------------------------------------
// Only the ones made here. A paid voice is left out on purpose: a check that spends somebody's
// money every time it runs is a check nobody dares run.
const HERE = PRESET_NAMES.filter((name) => !isOnline(name))
const said = {}
for (const preset of HERE) {
  said[preset] = await ensureLine({ text: 'These are the five craziest ever recorded.', preset })
}
const files = new Set(Object.values(said).map((s) => s.file))
report(
  'each voice is its own recording', files.size === HERE.length,
  `${files.size} different files from ${HERE.length} voices`,
)
report(
  'the deep one is slower than the hyper one',
  said.deep.seconds > said.hype.seconds,
  `deep ${said.deep.seconds.toFixed(2)}s, hype ${said.hype.seconds.toFixed(2)}s`,
)

// --- the voice that is not made here ----------------------------------------------------
//
// Skipped, loudly, when no key is saved: every other check must still run on a computer that
// has never had one, and a silent skip would read as a pass.
const ONLINE = PRESET_NAMES.filter((name) => isOnline(name))
if (!readKey()) {
  console.log('')
  console.log(`skip  ${'the ElevenLabs voices'.padEnd(34)} no key saved - nothing was sent, nothing was spent`)
} else {
  console.log('')
  for (const preset of ONLINE) {
    const words = 'These are the five craziest ever recorded.'
    const one = await ensureLine({ text: words, preset })
    report(
      `${preset} is really fetched and spoken`,
      existsSync(one.file) && statSync(one.file).size > 5000 && one.seconds > 0.6,
      `${one.seconds.toFixed(2)}s, ${(statSync(one.file).size / 1024).toFixed(0)} kB, via ${one.voice}`,
    )

    const heardIt = await loudness(one.file)
    report(`and ${preset} is not silence`, heardIt > -40, `${heardIt.toFixed(1)} dB`)

    // The one that actually matters for a paid voice: asking twice must cost once.
    const twice = await ensureLine({ text: words, preset })
    report(`${preset} is never paid for twice`, twice.file === one.file, 'same file came back')
  }
}

// --- speech made somewhere else ----------------------------------------------------------
//
// The point of these checks is that an imported line is INDISTINGUISHABLE from a spoken one
// from the render's point of view: same folder, same loudness, same placing, same ducking.
// So the file is deliberately made WRONG on the way in - far too quiet - and has to come out
// levelled like everything else.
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
const line = { text: 'Number one is not what you think it is.', preset: 'jessie', speed: 1, at: LINE_AT, volume: 1 }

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

// How long the line runs, so the "while it talks" window is the real one rather than a guess.
const length = (await ensureLine({ text: line.text, preset: line.preset, speed: line.speed })).seconds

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

// A line asked for but impossible must cost the video nothing at all.
const survives = await render({
  title: `${PREFIX}empty`, clips, overlays: clips.map(() => overlay), style,
  opener: null, music: null, voice: { lines: [{ ...line, text: '   ' }], duck: 0.6 },
})
made.push(survives)
const { stdout } = await run(ffprobePath, [
  '-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', survives,
], { windowsHide: true })
// The same video again, but the line is the file brought in rather than anything spoken.
const ownLine = { sound: brought.sound, at: LINE_AT, volume: 1 }
const withOwn = await render({
  title: `${PREFIX}own`, clips, overlays: clips.map(() => overlay), style,
  opener: null, music: { file: `${PREFIX}music.mp3` }, voice: { lines: [ownLine], duck: 0.6 },
})
made.push(withOwn)

const ownWhile = await loudness(withOwn, LINE_AT + 0.3, 1.6)
report(
  'a brought-in line reaches the video', ownWhile > quietWhile + 1.5,
  `music alone ${quietWhile.toFixed(1)} dB, with the recording ${ownWhile.toFixed(1)} dB`,
)

// The same window the spoken line's duck is measured in, so the two answer the same question.
const ownBefore = await loudness(withOwn, LINE_AT - 0.02, 0.1)
report(
  'and the music ducks for it too', ownBefore < quietBefore - 2,
  `${quietBefore.toFixed(1)} dB normally, ${ownBefore.toFixed(1)} dB as it starts`,
)

report(
  'an unsayable line does not lose the video',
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
console.log('Every line was spoken, kept, and reached the video - and the music got out of its way.')
