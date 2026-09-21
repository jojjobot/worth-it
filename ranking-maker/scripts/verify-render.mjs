// Proves the engine can actually make every kind of video the page can ask for.
//
// It builds throwaway clips, renders one video per combination of settings, and checks the
// finished file is exactly as long as the app said it would be. A filter graph that ffmpeg
// refuses, or a break that quietly does not happen, both fail here.
//
//   npm run verify:render
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync, unlinkSync } from 'node:fs'
import path from 'node:path'

import { findFfmpeg } from '../server/ffmpeg.js'
import { MEDIA_DIR, MUSIC_DIR, ensureFolders } from '../server/paths.js'
import { startRender } from '../server/render.js'

const run = promisify(execFile)
const PREFIX = 'verify-render-'

ensureFolders()
const { ok, ffmpegPath, ffprobePath } = findFfmpeg({ refresh: true })
if (!ok) {
  console.error('ffmpeg is not installed, so there is nothing to verify. Install it and run again.')
  process.exit(1)
}

/** A short clip of flat colour with a tone on it, so every render has real frames and sound. */
async function makeClip(name, seconds, colour, tone) {
  const file = path.join(MEDIA_DIR, name)
  await run(ffmpegPath, [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'lavfi', '-i', `color=c=${colour}:s=720x1280:d=${seconds}:r=30`,
    ...(tone
      ? ['-f', 'lavfi', '-i', `sine=f=${tone}:d=${seconds}:r=48000`, '-c:a', 'aac', '-shortest']
      : ['-an']),
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-t', String(seconds),
    file,
  ], { windowsHide: true })
  return file
}

async function makeMusic(name, seconds) {
  const file = path.join(MUSIC_DIR, name)
  await run(ffmpegPath, [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'lavfi', '-i', `sine=f=220:d=${seconds}:r=48000`,
    '-c:a', 'libmp3lame', file,
  ], { windowsHide: true })
  return file
}

async function lengthOf(file) {
  const { stdout } = await run(ffprobePath, [
    '-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file,
  ], { windowsHide: true })
  const info = JSON.parse(stdout)
  return {
    seconds: Number(info.format?.duration ?? 0),
    hasVideo: (info.streams || []).some((s) => s.codec_type === 'video'),
    hasAudio: (info.streams || []).some((s) => s.codec_type === 'audio'),
  }
}

/** A see-through 1080x1920 overlay, the shape the page really sends. */
async function blankOverlay() {
  const tmp = path.join(MEDIA_DIR, `${PREFIX}overlay.png`)
  await run(ffmpegPath, [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'lavfi', '-i', 'color=c=black@0.0:s=1080x1920:d=1,format=rgba',
    '-frames:v', '1', tmp,
  ], { windowsHide: true })
  const { readFileSync } = await import('node:fs')
  const data = `data:image/png;base64,${readFileSync(tmp).toString('base64')}`
  unlinkSync(tmp)
  return data
}

// --- what a render is expected to come out at ---------------------------------
// Deliberately worked out here from scratch rather than imported, so a mistake in the
// engine's own sums cannot agree with itself and pass.
function expected(clips, style, intro) {
  const lengths = clips.map((c) => c.trimEnd - c.trimStart)
  const gap = !style.gap || style.gap.kind === 'none' ? 0 : style.gap.seconds
  const breaks = gap * Math.max(0, clips.length - 1)
  const tail = !style.ending || style.ending.mode === 'off' ? 0 : style.ending.seconds
  const head = intro?.seconds ?? 0
  return head + lengths.reduce((sum, len) => sum + len, 0) + breaks + tail
}

/** A see-through 1080x1920 picture with one solid white bar across the middle of it - the
 *  shape of thing the page sends for the opening ring or arrow. */
async function markPicture() {
  const tmp = path.join(MEDIA_DIR, `${PREFIX}mark.png`)
  await run(ffmpegPath, [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'lavfi', '-i', 'color=c=black@0.0:s=1080x1920:d=1,format=rgba',
    '-f', 'lavfi', '-i', 'color=c=white:s=900x600:d=1,format=rgba',
    '-filter_complex', '[0:v][1:v]overlay=(W-w)/2:(H-h)/2:format=auto[v]',
    '-map', '[v]', '-frames:v', '1', tmp,
  ], { windowsHide: true })
  const { readFileSync } = await import('node:fs')
  const data = `data:image/png;base64,${readFileSync(tmp).toString('base64')}`
  unlinkSync(tmp)
  return data
}

const render = (request) => new Promise((resolve, reject) => {
  const { promise } = startRender(request, () => {})
  promise.then(resolve, reject)
})

// ------------------------------------------------------------------------------
const made = []
let failures = 0

async function check(name, style, extra = {}) {
  const clips = [
    { file: `${PREFIX}a.mp4`, trimStart: 0.2, trimEnd: 1.7, hasAudio: true },
    { file: `${PREFIX}b.mp4`, trimStart: 0, trimEnd: 1.2, hasAudio: false },
    { file: `${PREFIX}c.mp4`, trimStart: 0.5, trimEnd: 2.0, hasAudio: true },
  ]
  const want = expected(clips, style, extra.intro)

  try {
    const out = await render({
      title: `${PREFIX}${name}`,
      clips: clips.map((c) => ({ ...c, ...(extra.perClip?.[c.file] ?? {}) })),
      overlays: clips.map(() => overlay),
      style,
      opener: extra.opener ?? null,
      intro: extra.intro ?? null,
      music: extra.music ?? null,
    })
    made.push(out)
    const got = await lengthOf(out)

    // A tenth of a second of slack: the last frame of a 30fps video lands where it lands.
    const off = Math.abs(got.seconds - want)
    const ok = off < 0.12 && got.hasVideo && got.hasAudio
    if (!ok) failures++
    console.log(
      `${ok ? 'ok  ' : 'FAIL'}  ${name.padEnd(26)} wanted ${want.toFixed(2)}s, got ${got.seconds.toFixed(2)}s`
      + `${got.hasVideo && got.hasAudio ? '' : '  (a stream is missing)'}`,
    )
  } catch (err) {
    failures++
    console.log(`FAIL  ${name.padEnd(26)} ${err.message}`)
  }
}

const base = {
  motion: { mode: 'alternate', amount: 0 },
  gap: { kind: 'none', seconds: 0.25 },
  ending: { mode: 'off', seconds: 0.6 },
  sound: { musicVolume: 0.25, clipVolume: 1, fadeOut: 1.2, sfx: 'none', sfxVolume: 0.5 },
}
const withPart = (part) => ({ ...base, ...part })

console.log('Building throwaway clips...')
await makeClip(`${PREFIX}a.mp4`, 2.5, 'red', 440)
await makeClip(`${PREFIX}b.mp4`, 2.0, 'green', null)   // no sound on purpose
await makeClip(`${PREFIX}c.mp4`, 2.5, 'blue', 660)
const musicFile = await makeMusic(`${PREFIX}bed.mp3`, 1.5)   // shorter than the video on purpose
const overlay = await blankOverlay()
const mark = await markPicture()
console.log('')

await check('plain (as before)', base)

await check('break: hold still', withPart({ gap: { kind: 'freeze', seconds: 0.4 } }))
await check('break: go black', withPart({ gap: { kind: 'black', seconds: 0.4 } }))
await check('break: fade through', withPart({ gap: { kind: 'fade', seconds: 0.5 } }))
await check('break: zoom in', withPart({ gap: { kind: 'zoomin', seconds: 0.4 } }))
await check('break: zoom out', withPart({ gap: { kind: 'zoomout', seconds: 0.4 } }))
await check('break: very short', withPart({ gap: { kind: 'black', seconds: 0.05 } }))

await check('push in', withPart({ motion: { mode: 'in', amount: 0.15 } }))
await check('push out', withPart({ motion: { mode: 'out', amount: 0.15 } }))
await check('push alternating', withPart({ motion: { mode: 'alternate', amount: 0.12 } }))
await check('push, one clip overruled', withPart({ motion: { mode: 'in', amount: 0.12 } }), {
  perClip: { [`${PREFIX}b.mp4`]: { motion: 'none' } },
})

await check('opening mark', base, { opener: { image: mark, seconds: 0.8 } })
await check('opening mark, longer than its clip', base, { opener: { image: mark, seconds: 9 } })

const coldOpen = (extra = {}) => ({
  seconds: 2, background: 'clip', pixels: 46, writing: overlay, frames: [],
  sound: 'none', soundVolume: 0.6, ...extra,
})

await check('intro: over the clip', base, { intro: coldOpen() })
await check('intro: on a held frame', base, { intro: coldOpen({ background: 'freeze' }) })
await check('intro: on black', base, { intro: coldOpen({ background: 'black' }) })
await check('intro: longer than clip one', base, { intro: coldOpen({ seconds: 4 }) })
await check('intro: with words moving on it', base, {
  intro: coldOpen({ frames: Array.from({ length: 60 }, () => overlay) }),
})
await check('intro: and everything else too', {
  motion: { mode: 'alternate', amount: 0.14 },
  gap: { kind: 'freeze', seconds: 0.3 },
  ending: { mode: 'loop', seconds: 0.5 },
  sound: { musicVolume: 0.3, clipVolume: 0.9, fadeOut: 1, sfx: 'whoosh', sfxVolume: 0.6 },
}, {
  intro: coldOpen({ sound: 'swoosh-up' }),
  music: { file: `${PREFIX}bed.mp3`, name: 'bed.mp3', duration: 1.5 },
})

await check('ending: hold', withPart({ ending: { mode: 'hold', seconds: 0.8 } }))
await check('ending: loop back', withPart({ ending: { mode: 'loop', seconds: 0.6 } }))

await check('cut sound: whoosh', withPart({ sound: { ...base.sound, sfx: 'whoosh' } }))
await check('cut sound: ding', withPart({ sound: { ...base.sound, sfx: 'ding' } }))

await check('music (looped to fit)', base, {
  music: { file: `${PREFIX}bed.mp3`, name: 'bed.mp3', duration: 1.5 },
})
await check('music, clips silenced', withPart({ sound: { ...base.sound, clipVolume: 0 } }), {
  music: { file: `${PREFIX}bed.mp3`, name: 'bed.mp3', duration: 1.5 },
})

await check('everything at once', {
  motion: { mode: 'alternate', amount: 0.14 },
  gap: { kind: 'fade', seconds: 0.35 },
  ending: { mode: 'loop', seconds: 0.5 },
  sound: { musicVolume: 0.3, clipVolume: 0.9, fadeOut: 1, sfx: 'whoosh', sfxVolume: 0.6 },
}, { music: { file: `${PREFIX}bed.mp3`, name: 'bed.mp3', duration: 1.5 } })

// ------------------------------------------------------------------------------
// Coming out the right length only proves the sums add up. These look at the picture
// and listen to the sound, because a break that is not actually black, or music that
// never made it into the mix, would sail straight past a duration check.
console.log('')
console.log('Now checking that what is in the file is what was asked for...')

/** How bright one frame is, 0 (black) to 255 (white). Pass a `crop=w:h:x:y` to ask about
 *  one part of it - a corner is how you tell a picture that fills the frame from one that
 *  has shrunk and left black behind. */
async function brightnessAt(file, at, crop) {
  const { stderr } = await run(ffmpegPath, [
    '-hide_banner', '-v', 'info', '-ss', String(at), '-i', file,
    '-frames:v', '1', '-vf', `${crop ? `${crop},` : ''}signalstats,metadata=print`,
    '-f', 'null', '-',
  ], { windowsHide: true }).catch((e) => e)
  const match = /lavfi\.signalstats\.YAVG=([\d.]+)/.exec(String(stderr || ''))
  return match ? Number(match[1]) : NaN
}

/** How far apart the dark and the light of a frame are - the 10th and 90th of every pixel,
 *  and of one part of it when a `crop=w:h:x:y` is passed,
 *  not the very darkest and lightest, which a single stray pixel would decide. A fine
 *  checkerboard comes back wide open; smear it and the two ends close in on each other. */
async function contrastAt(file, at, crop) {
  const { stderr } = await run(ffmpegPath, [
    '-hide_banner', '-v', 'info', '-ss', String(at), '-i', file,
    '-frames:v', '1', '-vf', `${crop ? `${crop},` : ''}signalstats,metadata=print`,
    '-f', 'null', '-',
  ], { windowsHide: true }).catch((e) => e)
  const text = String(stderr || '')
  const low = /lavfi\.signalstats\.YLOW=([\d.]+)/.exec(text)
  const high = /lavfi\.signalstats\.YHIGH=([\d.]+)/.exec(text)
  return low && high ? Number(high[1]) - Number(low[1]) : NaN
}

/** How loud the whole file is, in dB. Silence comes back around -91. */
async function loudness(file, from, seconds) {
  const { stderr } = await run(ffmpegPath, [
    '-hide_banner',
    // A stretch of the file rather than all of it, which is what says WHEN something landed.
    ...(from == null ? [] : ['-ss', String(from), '-t', String(seconds)]),
    '-i', file, '-af', 'volumedetect', '-f', 'null', '-',
  ], { windowsHide: true }).catch((e) => e)
  const match = /mean_volume:\s*(-?[\d.]+) dB/.exec(String(stderr || ''))
  return match ? Number(match[1]) : NaN
}

function report(name, ok, detail) {
  if (!ok) failures++
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name.padEnd(26)} ${detail}`)
}

// A clip that is mostly black with a small white square in the middle. Push in and more of
// the frame becomes white, so the brightness itself says whether the zoom really happened.
await run(ffmpegPath, [
  '-hide_banner', '-loglevel', 'error', '-y',
  '-f', 'lavfi', '-i', 'color=c=black:s=720x1280:d=3:r=30',
  '-f', 'lavfi', '-i', 'color=c=white:s=200x200:d=3:r=30',
  '-filter_complex', '[0:v][1:v]overlay=(W-w)/2:(H-h)/2[v]',
  '-map', '[v]', '-an', '-c:v', 'libx264', '-pix_fmt', 'yuv420p',
  path.join(MEDIA_DIR, `${PREFIX}square.mp4`),
], { windowsHide: true })

const squareClips = [
  { file: `${PREFIX}square.mp4`, trimStart: 0, trimEnd: 2, hasAudio: false },
  { file: `${PREFIX}a.mp4`, trimStart: 0, trimEnd: 1.5, hasAudio: true },
]

// --- does the push actually push? ---
const pushed = await render({
  title: `${PREFIX}push-look`,
  clips: squareClips,
  overlays: squareClips.map(() => overlay),
  style: withPart({ motion: { mode: 'in', amount: 0.3 } }),
})
made.push(pushed)
const startBright = await brightnessAt(pushed, 0.1)
const endBright = await brightnessAt(pushed, 1.85)
report(
  'push really zooms in', endBright > startBright * 1.15,
  `middle of frame went from ${startBright.toFixed(1)} to ${endBright.toFixed(1)} bright`,
)

const still = await render({
  title: `${PREFIX}push-off`,
  clips: squareClips,
  overlays: squareClips.map(() => overlay),
  style: base,
})
made.push(still)
const stillStart = await brightnessAt(still, 0.1)
const stillEnd = await brightnessAt(still, 1.85)
report(
  'no push means no movement', Math.abs(stillEnd - stillStart) < 0.5,
  `stayed at ${stillStart.toFixed(1)} bright throughout`,
)

// --- is a black break actually black, and a held one actually held? ---
const blacked = await render({
  title: `${PREFIX}break-black`,
  clips: squareClips,
  overlays: squareClips.map(() => overlay),
  style: withPart({ gap: { kind: 'black', seconds: 0.6 } }),
})
made.push(blacked)
// A video frame stores black as 16, not 0 - so the test is that the break is FLOOR black
// and clearly darker than the picture that was there a moment before it.
const BLACK = 17
const beforeBlack = await brightnessAt(blacked, 1.9)
const inBlack = await brightnessAt(blacked, 2.3)
report(
  'black break is black', inBlack < BLACK && beforeBlack > BLACK,
  `picture was ${beforeBlack.toFixed(1)} bright, the break is ${inBlack.toFixed(1)}`,
)

const held = await render({
  title: `${PREFIX}break-freeze`,
  clips: squareClips,
  overlays: squareClips.map(() => overlay),
  style: withPart({ gap: { kind: 'freeze', seconds: 0.6 } }),
})
made.push(held)
const beforeBreak = await brightnessAt(held, 1.9)
const duringBreak = await brightnessAt(held, 2.3)
report(
  'held break holds the picture', duringBreak > BLACK && Math.abs(duringBreak - beforeBreak) < 0.5,
  `still showing the last frame at ${duringBreak.toFixed(1)} bright, not blacked out`,
)

// --- do the zoom breaks actually zoom, and the right way round? ---
// The square is centred, so closing in on it makes the frame brighter and pulling back off
// it makes the frame darker. That is the whole test - no need to look at the picture.
const zoomedIn = await render({
  title: `${PREFIX}break-zoomin`,
  clips: squareClips,
  overlays: squareClips.map(() => overlay),
  style: withPart({ gap: { kind: 'zoomin', seconds: 0.6 } }),
})
made.push(zoomedIn)
const beforeZoomIn = await brightnessAt(zoomedIn, 1.9)
const insideZoomIn = await brightnessAt(zoomedIn, 2.5)
report(
  'zoom-in break closes in', insideZoomIn > beforeZoomIn + 1.5,
  `frame went from ${beforeZoomIn.toFixed(1)} to ${insideZoomIn.toFixed(1)} bright across the break`,
)

const zoomedOut = await render({
  title: `${PREFIX}break-zoomout`,
  clips: squareClips,
  overlays: squareClips.map(() => overlay),
  style: withPart({ gap: { kind: 'zoomout', seconds: 0.6 } }),
})
made.push(zoomedOut)
const beforeZoomOut = await brightnessAt(zoomedOut, 1.9)
const insideZoomOut = await brightnessAt(zoomedOut, 2.5)
report(
  'zoom-out break rushes out', insideZoomOut > beforeZoomOut + 1.5,
  `frame went from ${beforeZoomOut.toFixed(1)} to ${insideZoomOut.toFixed(1)} bright as it magnified`,
)

// The first frame of a zoom break must match the clip that was just playing, or the break
// would start with a jump instead of a move.
const atCut = await brightnessAt(zoomedOut, 2.03)
report(
  'a zoom break starts still', Math.abs(atCut - beforeZoomOut) < 1,
  `${beforeZoomOut.toFixed(1)} bright before the cut, ${atCut.toFixed(1)} just after it`,
)

// --- the zoom-out whip: does the move carry on THROUGH the cut, and does it smear? ---
// The break races the picture away, the cut lands at the fastest moment, and the next clip
// is supposed to open big and settle. So the frame just after the cut must be showing MORE
// white square than the same clip does once it has settled.
const whipClips = [
  { file: `${PREFIX}a.mp4`, trimStart: 0, trimEnd: 1.5, hasAudio: true },
  { file: `${PREFIX}square.mp4`, trimStart: 0, trimEnd: 2, hasAudio: false },
]
const whipped = await render({
  title: `${PREFIX}whip`,
  clips: whipClips,
  overlays: whipClips.map(() => overlay),
  style: withPart({ gap: { kind: 'zoomout', seconds: 0.6 } }),
})
made.push(whipped)
// The whole point of the rework: it magnifies rather than shrinking, so a corner of the
// frame is still showing picture all the way through the break - never black.
const cornerMidBreak = await brightnessAt(whipped, 2.0, 'crop=120:120:0:0')
report(
  'the picture still fills the frame', cornerMidBreak > BLACK + 20,
  `the corner is ${cornerMidBreak.toFixed(1)} bright mid-break, not black bars`,
)

const opening = await brightnessAt(whipped, 2.13)   // just after the cut at 2.10
const settledDown = await brightnessAt(whipped, 2.9)
report(
  'next clip carries the move', opening > settledDown + 1.5,
  `opens at ${opening.toFixed(1)} bright, settles back to ${settledDown.toFixed(1)}`,
)

// A fine checkerboard, so the smear has something to destroy.
await run(ffmpegPath, [
  '-hide_banner', '-loglevel', 'error', '-y',
  '-f', 'lavfi', '-i', 'color=c=black:s=720x1280:d=3:r=30',
  '-vf', "geq=lum='if(mod(floor(X/8)+floor(Y/8),2),235,16)':cb=128:cr=128",
  '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '14',
  path.join(MEDIA_DIR, `${PREFIX}checks.mp4`),
], { windowsHide: true })

const checkClips = [
  { file: `${PREFIX}checks.mp4`, trimStart: 0, trimEnd: 1.5, hasAudio: false },
  { file: `${PREFIX}checks.mp4`, trimStart: 0, trimEnd: 2, hasAudio: false },
]
const smeared = await render({
  title: `${PREFIX}whip-blur`,
  clips: checkClips,
  overlays: checkClips.map(() => overlay),
  style: withPart({ gap: { kind: 'zoomout', seconds: 0.6 } }),
})
made.push(smeared)
const sharp = await contrastAt(smeared, 0.5)         // well before anything moves
const atTheCut = await contrastAt(smeared, 2.13)     // fastest moment, most smear
report(
  'the whip smears the picture', atTheCut < sharp * 0.7,
  `checks run ${sharp.toFixed(0)} dark-to-light still, ${atTheCut.toFixed(0)} through the cut`,
)
const recovered = await contrastAt(smeared, 2.9)
report(
  'the smear clears again', recovered > sharp * 0.9,
  `back to ${recovered.toFixed(0)} dark-to-light once it has settled`,
)

try { rmSync(path.join(MEDIA_DIR, `${PREFIX}checks.mp4`), { force: true }) } catch { /* leave it */ }

// --- is writing burned into a clip actually hidden? ---
// A flat grey clip with a strip of fine checks across the bottom of it, standing in for a
// line of subtitles: something with detail in it, in the place subtitles live. Grey rather
// than black, so a cut that left bars down the side would show up as darkness.
await run(ffmpegPath, [
  '-hide_banner', '-loglevel', 'error', '-y',
  '-f', 'lavfi', '-i', 'color=c=gray:s=720x1280:d=3:r=30',
  '-f', 'lavfi', '-i', 'color=c=black:s=720x154:d=3:r=30',
  '-filter_complex',
  '[1:v]geq=lum=if(mod(floor(X/6)+floor(Y/6)\\,2)\\,235\\,16):cb=128:cr=128[strip];'
  + '[0:v][strip]overlay=0:1024[v]',
  '-map', '[v]', '-an', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '14',
  path.join(MEDIA_DIR, `${PREFIX}burned.mp4`),
], { windowsHide: true })

// The strip sits at 0.80 to 0.92 of the frame, so the band covers 0.78 to 0.94.
const BAND = { y: 0.78, height: 0.16, color: '#000000' }
// ...which is 1498 to 1805 of a 1920-tall frame. Measured a little inside that, so a
// rounded edge either way cannot decide the answer.
const BAND_CROP = 'crop=1080:280:0:1520'

const burnedClips = [
  { file: `${PREFIX}burned.mp4`, trimStart: 0, trimEnd: 2, hasAudio: false },
  { file: `${PREFIX}a.mp4`, trimStart: 0, trimEnd: 1.5, hasAudio: true },
]

/** The same two clips every time, with one way of hiding the writing on the first. */
async function hidden(name, subs) {
  const out = await render({
    title: `${PREFIX}${name}`,
    clips: burnedClips.map((c, i) => (i === 0 && subs ? { ...c, subs } : c)),
    overlays: burnedClips.map(() => overlay),
    style: base,
  })
  made.push(out)
  return out
}

const asFound = await hidden('subs-none', null)
const writingContrast = await contrastAt(asFound, 1, BAND_CROP)
const writingLight = await brightnessAt(asFound, 1, BAND_CROP)
report(
  'the writing is there to begin with', writingContrast > 100,
  `the strip runs ${writingContrast.toFixed(0)} dark-to-light`,
)

const blurred = await hidden('subs-blur', { ...BAND, mode: 'blur' })
const blurredBand = await contrastAt(blurred, 1, BAND_CROP)
const blurredLight = await brightnessAt(blurred, 1, BAND_CROP)
report(
  'blurring smears the writing away', blurredBand < writingContrast * 0.5,
  `the band runs ${blurredBand.toFixed(0)} dark-to-light, down from ${writingContrast.toFixed(0)}`,
)
report(
  'blurring leaves the picture there', Math.abs(blurredLight - writingLight) < 20,
  `the band is still ${blurredLight.toFixed(1)} bright, not blacked out or cut away`,
)

const blocked = await hidden('subs-block', { ...BAND, mode: 'block' })
const underBar = await brightnessAt(blocked, 1, BAND_CROP)
const aboveBar = await brightnessAt(blocked, 1, 'crop=1080:400:0:600')
report(
  'a bar covers the writing', underBar < BLACK && aboveBar > 100,
  `the band is ${underBar.toFixed(1)} bright, the picture above it still ${aboveBar.toFixed(1)}`,
)

// Taking the writing out, on the hardest possible band: a fine checkerboard is thin strokes
// from edge to edge, so the letter mask covers nearly all of it and this behaves much like a
// blur. That is the point - it has to hold up on a band it cannot win on, without blacking
// anything out or moving the picture. How much BETTER it is than a blur on a band that is
// mostly picture is measured properly, against a known right answer, by verify:clean.
const cleaned = await hidden('subs-clean', { ...BAND, mode: 'clean' })
const cleanedBand = await contrastAt(cleaned, 1, BAND_CROP)
const cleanedLight = await brightnessAt(cleaned, 1, BAND_CROP)
report(
  'taking the writing out hides it too', cleanedBand < writingContrast * 0.5,
  `the band runs ${cleanedBand.toFixed(0)} dark-to-light, down from ${writingContrast.toFixed(0)}`,
)
report(
  'and leaves the picture where it was', Math.abs(cleanedLight - writingLight) < 20,
  `the band is still ${cleanedLight.toFixed(1)} bright, not blacked out or cut away`,
)
// The picture WELL AWAY from the band must be untouched to the pixel - that is the whole
// difference between taking the letters out and smearing the strip.
const cleanAway = await brightnessAt(cleaned, 1, 'crop=1080:400:0:600')
const foundAway = await brightnessAt(asFound, 1, 'crop=1080:400:0:600')
report(
  'nothing above the band moved at all', Math.abs(cleanAway - foundAway) < 2,
  `${cleanAway.toFixed(1)} bright against ${foundAway.toFixed(1)} before`,
)

const cut = await hidden('subs-cut', { ...BAND, mode: 'cut' })
const cutBand = await contrastAt(cut, 1, BAND_CROP)
const cutCorner = await brightnessAt(cut, 1, 'crop=120:120:0:1800')
report(
  'cutting takes the writing out of the video', cutBand < 30,
  `where it was runs ${cutBand.toFixed(0)} dark-to-light, down from ${writingContrast.toFixed(0)}`,
)
report(
  'and what is left still fills the frame', cutCorner > BLACK + 40,
  `the bottom corner is ${cutCorner.toFixed(1)} bright, not a black bar`,
)

// Hiding the writing must not change how long anything is, whatever else is going on.
await check('subtitles: blurred', base, {
  perClip: { [`${PREFIX}a.mp4`]: { subs: { ...BAND, mode: 'blur' } } },
})
await check('subtitles: cut off', withPart({ motion: { mode: 'in', amount: 0.15 } }), {
  perClip: { [`${PREFIX}b.mp4`]: { subs: { ...BAND, mode: 'cut' } } },
})
await check('subtitles: covered, looping', withPart({ ending: { mode: 'loop', seconds: 0.6 } }), {
  perClip: { [`${PREFIX}a.mp4`]: { subs: { ...BAND, mode: 'block' } } },
})
// Taking the writing out is by far the longest filter chain in the app - a letter mask,
// then the picture crept into the letters five times over. It has to survive being stacked
// under a push and a loop-back ending, where the clip is rendered twice.
await check('subtitles: taken out', base, {
  perClip: { [`${PREFIX}a.mp4`]: { subs: { ...BAND, mode: 'clean' } } },
})
await check('subtitles: taken out, pushed, looping',
  withPart({ motion: { mode: 'in', amount: 0.15 }, ending: { mode: 'loop', seconds: 0.6 } }), {
    perClip: { [`${PREFIX}a.mp4`]: { subs: { ...BAND, mode: 'clean' } } },
  })

try { rmSync(path.join(MEDIA_DIR, `${PREFIX}burned.mp4`), { force: true }) } catch { /* leave it */ }

// --- is the opening mark there at the start, and GONE a moment later? ---
// The mark is a big white bar on an otherwise black clip, so the frame brightness says
// both whether it arrived and whether it left - and it must leave without taking the rest
// of the writing with it.
const opened = await render({
  title: `${PREFIX}opener`,
  clips: squareClips,
  overlays: squareClips.map(() => overlay),
  style: base,
  opener: { image: mark, seconds: 0.8 },
})
made.push(opened)
const marked = await brightnessAt(opened, 0.3)
const unmarked = await brightnessAt(opened, 1.3)
report(
  'the opening mark is there', marked > unmarked + 10,
  `${marked.toFixed(1)} bright while it is up, ${unmarked.toFixed(1)} after`,
)
report(
  'and it goes again by itself', Math.abs(unmarked - 25.5) < 2,
  `back to the clip alone at ${unmarked.toFixed(1)} bright`,
)

// Asking for longer than the first clip must not leave it hanging over the second one.
const overrun = await render({
  title: `${PREFIX}opener-long`,
  clips: squareClips,
  overlays: squareClips.map(() => overlay),
  style: base,
  opener: { image: mark, seconds: 9 },
})
made.push(overrun)
const afterCut = await brightnessAt(overrun, 2.2)   // the first clip ends at 2.0
report(
  'it cannot outlast its own clip', afterCut < 90,
  `the second clip is ${afterCut.toFixed(1)} bright, not washed out by a mark still up`,
)

// --- did the music and the cut sound reach the mix? ---
const silentClips = [
  { file: `${PREFIX}b.mp4`, trimStart: 0, trimEnd: 1.5, hasAudio: false },
  { file: `${PREFIX}b.mp4`, trimStart: 0, trimEnd: 1.5, hasAudio: false },
]
const nothing = await render({
  title: `${PREFIX}silence`,
  clips: silentClips,
  overlays: silentClips.map(() => overlay),
  style: base,
})
made.push(nothing)
const quiet = await loudness(nothing)

const musicOnly = await render({
  title: `${PREFIX}music-only`,
  clips: silentClips,
  overlays: silentClips.map(() => overlay),
  style: withPart({ sound: { ...base.sound, musicVolume: 0.8 } }),
  music: { file: `${PREFIX}bed.mp3`, name: 'bed.mp3', duration: 1.5 },
})
made.push(musicOnly)
const withMusic = await loudness(musicOnly)
report(
  'music reaches the video', withMusic > quiet + 20,
  `silent clips ${quiet.toFixed(1)} dB, with music ${withMusic.toFixed(1)} dB`,
)

const stingOnly = await render({
  title: `${PREFIX}sting-only`,
  clips: silentClips,
  overlays: silentClips.map(() => overlay),
  style: withPart({ sound: { ...base.sound, sfx: 'whoosh', sfxVolume: 1 } }),
})
made.push(stingOnly)
const withSting = await loudness(stingOnly)
report(
  'cut sound reaches the video', withSting > quiet + 15,
  `silent clips ${quiet.toFixed(1)} dB, with a whoosh ${withSting.toFixed(1)} dB`,
)

// --- does the opening mark actually SPRING in? ---------------------------------
// One picture cannot move, so a mark that pops is sent as a RUN of pictures, one per frame.
// These stand in for the ring springing out: a white block travelling DOWN the frame over a
// black clip. If the sequence really arrives frame by frame, a spot low in the picture starts
// dark, is covered as the block reaches it, and is dark again the moment the mark's time is
// up. A still picture would give the same answer at all three moments, which is the point.
//
// It is drawn by moving an overlay rather than by growing a box, because drawbox's numbers
// cannot be worked out per frame - only overlay's x and y know what frame they are on.
const MARK_SECONDS = 0.8

/** The run of see-through pictures the page would send for a mark that springs in. */
async function markSequence(seconds) {
  const dir = path.join(MEDIA_DIR, `${PREFIX}seq`)
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  await run(ffmpegPath, [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'lavfi', '-i', `color=c=black@0.0:s=1080x1920:d=${seconds}:r=30,format=rgba`,
    '-f', 'lavfi', '-i', `color=c=white:s=400x400:d=${seconds}:r=30,format=rgba`,
    '-filter_complex', "[0:v][1:v]overlay=x=340:y='100+40*n':format=auto[v]",
    '-map', '[v]',
    path.join(dir, 'mark-%04d.png'),
  ], { windowsHide: true })
  const frames = readdirSync(dir).sort()
    .map((f) => `data:image/png;base64,${readFileSync(path.join(dir, f)).toString('base64')}`)
  rmSync(dir, { recursive: true, force: true })
  return frames
}

// A black clip, so white paint on it is unarguable.
await run(ffmpegPath, [
  '-hide_banner', '-loglevel', 'error', '-y',
  '-f', 'lavfi', '-i', 'color=c=black:s=720x1280:d=3:r=30',
  '-an', '-c:v', 'libx264', '-pix_fmt', 'yuv420p',
  path.join(MEDIA_DIR, `${PREFIX}dark.mp4`),
], { windowsHide: true })

const markClips = [
  { file: `${PREFIX}dark.mp4`, trimStart: 0, trimEnd: 2.5, hasAudio: false },
  { file: `${PREFIX}b.mp4`, trimStart: 0, trimEnd: 1.2, hasAudio: false },
]
const markFrames = await markSequence(MARK_SECONDS)

// Low in the finished frame: the block has not reached it early on, sits over it by the end
// of the spring, and is gone with the mark.
const SPOT = 'crop=80:80:500:1160'

const sprung = await render({
  title: `${PREFIX}mark-springs`,
  clips: markClips,
  overlays: markClips.map(() => overlay),
  style: base,
  opener: { frames: markFrames, seconds: MARK_SECONDS, sound: 'none', soundVolume: 0 },
})
made.push(sprung)

const early = await brightnessAt(sprung, 0.1, SPOT)
const late = await brightnessAt(sprung, 0.7, SPOT)
const after = await brightnessAt(sprung, MARK_SECONDS + 0.4, SPOT)
report(
  'the mark springs in', late - early > 60,
  `that spot is ${early.toFixed(0)} early on and ${late.toFixed(0)} as it lands`,
)
report(
  'and goes when its time is up', after < 40,
  `${after.toFixed(0)} once the ${MARK_SECONDS}s is up`,
)

// The other half of the same question: with the spring turned off the page sends ONE
// picture, and that picture has to stay put for the whole time rather than vanish after a
// single frame. Same spot, same video, and now it must NOT change.
const stillMark = await render({
  title: `${PREFIX}mark-still`,
  clips: markClips,
  overlays: markClips.map(() => overlay),
  style: base,
  opener: {
    image: markFrames[markFrames.length - 1], seconds: MARK_SECONDS,
    sound: 'none', soundVolume: 0,
  },
})
made.push(stillMark)
const stillEarly = await brightnessAt(stillMark, 0.1, SPOT)
const stillLate = await brightnessAt(stillMark, 0.7, SPOT)
report(
  'a still mark stays put', stillEarly > 150 && Math.abs(stillLate - stillEarly) < 12,
  `${stillEarly.toFixed(0)} early on, ${stillLate.toFixed(0)} as it ends`,
)

// --- and does it make a sound? -------------------------------------------------
const markQuiet = await render({
  title: `${PREFIX}mark-quiet`,
  clips: markClips,
  overlays: markClips.map(() => overlay),
  style: base,
  opener: { frames: markFrames, seconds: MARK_SECONDS, sound: 'none', soundVolume: 0 },
})
made.push(markQuiet)
const markLoud = await render({
  title: `${PREFIX}mark-loud`,
  clips: markClips,
  overlays: markClips.map(() => overlay),
  style: base,
  opener: { frames: markFrames, seconds: MARK_SECONDS, sound: 'swoosh-up', soundVolume: 1 },
})
made.push(markLoud)
const withoutSound = await loudness(markQuiet)
const withSound = await loudness(markLoud)
report(
  'the mark lands on a sound', withSound > withoutSound + 10,
  `silent clips ${withoutSound.toFixed(1)} dB, with a swoosh ${withSound.toFixed(1)} dB`,
)

// --- the meme stingers: does one land on the beat it was put on? ---
// Silent clips, one boom placed 2.5s in. The half-second it was put on has to be loud and
// the half-second before it silent - which is the only way to tell "the sound is in the
// file" from "the sound is in the file at the right moment".
console.log('')
console.log('Now looking at the meme stingers...')
const { MEMES, ensureMeme, memePath } = await import('../server/memes.js')
const boom = MEMES[0].name
let haveBoom = true
try { await ensureMeme(boom) } catch { haveBoom = false }

if (!haveBoom) {
  console.log(`ok    meme stingers                skipped - ${boom} is not on this computer and could not be fetched`)
} else {
  const memeClips = [
    { file: `${PREFIX}b.mp4`, trimStart: 0, trimEnd: 2, hasAudio: false },
    { file: `${PREFIX}b.mp4`, trimStart: 0, trimEnd: 2, hasAudio: false },
  ]
  const banged = await render({
    title: `${PREFIX}meme`,
    clips: memeClips,
    overlays: memeClips.map(() => overlay),
    style: base,
    memes: [{ sound: boom, at: 2.5, volume: 1 }],
  })
  made.push(banged)
  const quietBefore = await loudness(banged, 1.6, 0.6)
  const atTheBeat = await loudness(banged, 2.5, 0.6)
  report(
    'a stinger lands on its own beat', atTheBeat > quietBefore + 20,
    `${quietBefore.toFixed(1)} dB just before it, ${atTheBeat.toFixed(1)} dB on it`,
  )

  const quiet = await render({
    title: `${PREFIX}meme-quiet`,
    clips: memeClips,
    overlays: memeClips.map(() => overlay),
    style: base,
    memes: [{ sound: boom, at: 2.5, volume: 0.05 }],
  })
  made.push(quiet)
  const turnedDown = await loudness(quiet, 2.5, 0.6)
  report(
    'and how loud it is is obeyed', atTheBeat > turnedDown + 10,
    `${atTheBeat.toFixed(1)} dB at full, ${turnedDown.toFixed(1)} dB turned down`,
  )

  const gone = await render({
    title: `${PREFIX}meme-gone`,
    clips: memeClips,
    overlays: memeClips.map(() => overlay),
    style: base,
    memes: [{ sound: 'not-a-sound-this-app-has', at: 1, volume: 1 }],
  })
  made.push(gone)
  const goneLength = (await lengthOf(gone)).seconds
  report(
    'a sound it does not know loses nothing', Math.abs(goneLength - 4.0) < 0.12,
    `wanted 4.00s, got ${goneLength.toFixed(2)}s`,
  )
}

// --- the cold open: is it really scrambled, and is the opening really shown twice? ---
// Coming out the right length says the segment is there. It does not say the picture was
// pixelated, that the writing landed on it, or that the video went back to its first frame
// afterwards - which is the whole trick. So each of those is looked at.
console.log('')
console.log('Now looking at the cold open itself...')

// A clip that gets steadily brighter, so a frame's brightness says WHERE in the clip it
// came from. That is what makes "the opening is shown twice" measurable at all.
await run(ffmpegPath, [
  '-hide_banner', '-loglevel', 'error', '-y',
  '-f', 'lavfi', '-i', 'color=c=white:s=720x1280:d=4:r=30',
  '-vf', 'fade=t=in:st=0:d=4', '-an', '-c:v', 'libx264', '-pix_fmt', 'yuv420p',
  path.join(MEDIA_DIR, `${PREFIX}ramp.mp4`),
], { windowsHide: true })

// ...and a fine checkerboard, because scrambling is only visible on detail. Squash this
// down to a few dozen blocks and every one of them averages out to grey.
await run(ffmpegPath, [
  '-hide_banner', '-loglevel', 'error', '-y',
  '-f', 'lavfi', '-i', 'nullsrc=s=720x1280:d=3:r=30',
  '-vf', "geq=lum='255*mod(floor(X/6)+floor(Y/6)\\,2)':cb=128:cr=128,format=yuv420p",
  '-an', '-c:v', 'libx264',
  path.join(MEDIA_DIR, `${PREFIX}check.mp4`),
], { windowsHide: true })

const introClips = (first) => [
  { file: first, trimStart: 0, trimEnd: 2.5, hasAudio: false },
  { file: `${PREFIX}a.mp4`, trimStart: 0, trimEnd: 1.5, hasAudio: true },
]

const HEAD = 2
const coldLook = (extra = {}) => ({
  seconds: HEAD, background: 'clip', pixels: 46, writing: overlay, frames: [],
  sound: 'none', soundVolume: 0.6, ...extra,
})

async function withIntro(name, first, intro) {
  const clips = introClips(first)
  const out = await render({
    title: `${PREFIX}${name}`,
    clips,
    overlays: clips.map(() => overlay),
    style: base,
    intro,
  })
  made.push(out)
  return out
}

// --- is it scrambled? ---
const scrambled = await withIntro('intro-look', `${PREFIX}check.mp4`, coldLook())
const introContrast = await contrastAt(scrambled, 1)
const realContrast = await contrastAt(scrambled, HEAD + 1)
report(
  'the intro really is pixelated', introContrast < realContrast * 0.45,
  `checks run ${introContrast.toFixed(0)} dark-to-light scrambled, ${realContrast.toFixed(0)} after it`,
)

// --- is it left alone when the scramble is off? ---
// A clip brought in for the opening is seen here and nowhere else, so there is nothing to
// give away: it should come out as sharp as the video that follows it.
const clear = await withIntro('intro-clear', `${PREFIX}check.mp4`, coldLook({ scramble: false }))
const clearContrast = await contrastAt(clear, 1)
const clearAfter = await contrastAt(clear, HEAD + 1)
report(
  'with the scramble off the picture is left alone', clearContrast > clearAfter * 0.8,
  `checks run ${clearContrast.toFixed(0)} dark-to-light in the opening, ${clearAfter.toFixed(0)} after it`,
)

// --- a clip of its OWN behind the opening ---
// The countdown's clips are red; the opening is told to show a file that is in NO countdown
// at all, three seconds into it, where the ramp is nearly white. It has to come out bright
// with red behind it afterwards - otherwise the engine has quietly fallen back to clip one,
// which is exactly what it used to have to do.
const ownClips = introClips(`${PREFIX}a.mp4`)
const ownOpening = await render({
  title: `${PREFIX}intro-own`,
  clips: ownClips,
  overlays: ownClips.map(() => overlay),
  style: base,
  intro: coldLook({ from: { file: `${PREFIX}ramp.mp4`, at: 3, end: 4 } }),
})
made.push(ownOpening)
const ownIntro = await brightnessAt(ownOpening, 0.3)
const ownVideo = await brightnessAt(ownOpening, HEAD + 0.3)
report(
  'the opening can show a clip that is in no countdown',
  ownIntro > ownVideo + 40,
  `${ownIntro.toFixed(1)} bright in the opening, ${ownVideo.toFixed(1)} once the countdown starts`,
)
const ownLength = (await lengthOf(ownOpening)).seconds
const ownWanted = expected(ownClips, base, { seconds: HEAD })
report(
  'and a whole video still comes out of it', Math.abs(ownLength - ownWanted) < 0.12,
  `wanted ${ownWanted.toFixed(2)}s, got ${ownLength.toFixed(2)}s`,
)

// --- is the opening shown twice? ---
const twice = await withIntro('intro-twice', `${PREFIX}ramp.mp4`, coldLook())
const introStart = await brightnessAt(twice, 0.2)
const introEnd = await brightnessAt(twice, HEAD - 0.2)
const videoStart = await brightnessAt(twice, HEAD + 0.2)
report(
  'the clip plays behind the intro', introEnd > introStart + 20,
  `${introStart.toFixed(1)} bright at the top of the intro, ${introEnd.toFixed(1)} by the end of it`,
)
report(
  'and then the video starts again from the beginning',
  Math.abs(videoStart - introStart) < 12 && videoStart < introEnd - 20,
  `back to ${videoStart.toFixed(1)} bright, the same opening as the intro's ${introStart.toFixed(1)}`,
)

// --- does it show the moment that was CHOSEN? ---
// The ramp gets brighter as it runs, so "which second is on screen" is readable as a
// number. The intro is told to open two seconds in: it must come out BRIGHT, while the
// video proper still starts from the ramp's own dark beginning.
const chosen = await withIntro('intro-chosen', `${PREFIX}ramp.mp4`, coldLook({
  from: { file: `${PREFIX}ramp.mp4`, at: 2 },
}))
const chosenIntro = await brightnessAt(chosen, 0.2)
const chosenVideo = await brightnessAt(chosen, HEAD + 0.2)
report(
  'the intro shows the moment you picked, not the opening',
  chosenIntro > chosenVideo + 20,
  `picked 2s in and got ${chosenIntro.toFixed(1)} bright, against ${chosenVideo.toFixed(1)} at the video's own start`,
)
report(
  'and the video still starts from its own beginning',
  Math.abs(chosenVideo - introStart) < 12,
  `${chosenVideo.toFixed(1)} bright, the same opening as ${introStart.toFixed(1)}`,
)

// --- a held frame really holds ---
const frozen = await withIntro('intro-freeze', `${PREFIX}ramp.mp4`, coldLook({ background: 'freeze' }))
const frozenStart = await brightnessAt(frozen, 0.2)
const frozenEnd = await brightnessAt(frozen, HEAD - 0.2)
report(
  'a held frame does not move at all', Math.abs(frozenEnd - frozenStart) < 6,
  `${frozenStart.toFixed(1)} bright throughout, against ${frozenEnd.toFixed(1)}`,
)

// --- black is black ---
const dark = await withIntro('intro-black', `${PREFIX}ramp.mp4`, coldLook({ background: 'black' }))
const blackIntro = await brightnessAt(dark, 1)
const afterBlack = await brightnessAt(dark, HEAD + 1)
report(
  'a black intro is black', blackIntro < 20 && afterBlack > blackIntro + 30,
  `${blackIntro.toFixed(1)} bright in the intro, ${afterBlack.toFixed(1)} once the video starts`,
)

// --- the title over it, and the words on top of that ---
const middle = 'crop=400:400:340:760'
const titled = await withIntro('intro-writing', `${PREFIX}ramp.mp4`, coldLook({ writing: mark }))
const writingUp = await brightnessAt(titled, 1, middle)
const writingGone = await brightnessAt(titled, HEAD + 1, middle)
report(
  'the writing sits over the intro', writingUp > 200 && writingGone < 200,
  `${writingUp.toFixed(0)} bright while the intro is up, ${writingGone.toFixed(0)} after it`,
)

// A run of pictures where nothing shows for the first half and a white bar for the second:
// if ffmpeg read them at its own 25 a second instead of the video's 30, the bar would turn
// up late - and if it held the last one, it would still be there over the video.
const half = Math.round((HEAD * 30) / 2)
const moving = await withIntro('intro-frames', `${PREFIX}ramp.mp4`, coldLook({
  frames: [
    ...Array.from({ length: half }, () => overlay),
    ...Array.from({ length: HEAD * 30 - half }, () => mark),
  ],
}))
const beforeWords = await brightnessAt(moving, 0.3, middle)
const afterWords = await brightnessAt(moving, HEAD - 0.3, middle)
const wordsGone = await brightnessAt(moving, HEAD + 0.5, middle)
report(
  'the words arrive on the beat they were drawn for',
  beforeWords < 200 && afterWords > 200,
  `${beforeWords.toFixed(0)} bright early on, ${afterWords.toFixed(0)} once they are up`,
)
report(
  'and they do not carry on over the video', wordsGone < 200,
  `${wordsGone.toFixed(0)} bright after the intro`,
)

try { rmSync(path.join(MEDIA_DIR, `${PREFIX}ramp.mp4`), { force: true }) } catch { /* leave it */ }
try { rmSync(path.join(MEDIA_DIR, `${PREFIX}check.mp4`), { force: true }) } catch { /* leave it */ }

try { rmSync(path.join(MEDIA_DIR, `${PREFIX}square.mp4`), { force: true }) } catch { /* leave it */ }
try { rmSync(path.join(MEDIA_DIR, `${PREFIX}dark.mp4`), { force: true }) } catch { /* leave it */ }

// --- tidy up -------------------------------------------------------------------
for (const file of made) { try { rmSync(file, { force: true }) } catch { /* leave it */ } }
for (const name of [`${PREFIX}a.mp4`, `${PREFIX}b.mp4`, `${PREFIX}c.mp4`]) {
  try { rmSync(path.join(MEDIA_DIR, name), { force: true }) } catch { /* leave it */ }
}
try { rmSync(musicFile, { force: true }) } catch { /* leave it */ }

console.log('')
if (failures) {
  console.log(`${failures} of these did not work.`)
  process.exit(1)
}
console.log('Every kind of video the page can ask for was made, and each came out the right length.')
