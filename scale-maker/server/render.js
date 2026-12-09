// Making the video: Remotion draws every frame of the SAME scene the preview plays, then
// system ffmpeg puts the narration and the music under it.
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, realpathSync, renameSync, rmdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { findFfmpeg } from './ffmpeg.js'
import { explain, Problem } from './errors.js'
import { pathOf } from './audio.js'
import { remember } from './timings.js'
import { duckExpression, sfxFile } from './sfx.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
// Finished videos go to the Videos folder, NOT output/: the project sits in OneDrive, which is full (2026-12-09, the user).
export const OUTPUT = path.join(os.homedir(), 'Videos', 'Scale Maker')
const LOCAL = path.join(process.env.LOCALAPPDATA || os.tmpdir(), 'ScaleMaker')
const WORK = path.join(LOCAL, 'work')
const FPS = 30

/** Loudness both sounds are levelled to before the music is set under the voice. */
const LEVEL = 'loudnorm=I=-16:TP=-1.5:LRA=11'
/** The sound fades out over the last this-many seconds (a quarter of a short test), so it never stops dead. */
const FADE_OUT = 1.5
/** The whoosh at the punch-in: played as it is (a short sound levels badly), this much down, on top of everything. */
const WHOOSH_DB = -3

const jobs = new Map()
let running = null

/**
 * The project folder as Remotion is allowed to see it.
 *
 * Webpack (which Remotion packages the scene with) refuses any path containing "!" - it is
 * its loader syntax - and this app lives in "claude code !!!!!!!!!!!!!!!!!!". Renaming the
 * user's folder is not ours to do, so the drawing is done through a JUNCTION with a plain
 * name that points back here (no admin rights needed), in a separate Node process started
 * with --preserve-symlinks so that Node, and Remotion's own lookups, keep using the link's
 * path instead of resolving it back to the real one. A folder without "!" is used as it is.
 */
function linkedRoot() {
  if (!ROOT.includes('!')) return ROOT
  const base = process.env.LOCALAPPDATA || os.tmpdir()
  const link = path.join(base, 'ScaleMaker', 'app')
  let pointsHere = false
  try { pointsHere = realpathSync(link) === realpathSync(ROOT) } catch { /* not there yet */ }
  if (!pointsHere) {
    try { rmdirSync(link) } catch { /* nothing to remove */ } // removes the link only, never what it points at
    mkdirSync(path.dirname(link), { recursive: true })
    symlinkSync(ROOT, link, 'junction')
  }
  return link
}

/**
 * Single frames as PNGs into data/stills/<stamp>/ (still-worker.mjs) - a way to LOOK at a change without making a
 * video. Never writes to output/. Resolves with the files' paths.
 */
export function makeStills({ scene, durationInFrames, frames }) {
  if (running) throw new Problem('BUSY')
  if (!scene?.things || scene.things.length < 2) throw new Problem('NOT_READY')
  const root = linkedRoot()
  const outDir = path.join(LOCAL, 'stills', new Date().toISOString().replace(/[:.]/g, '-'))
  mkdirSync(outDir, { recursive: true })
  mkdirSync(WORK, { recursive: true })
  const jobFile = path.join(WORK, `stills-${randomUUID()}.json`)
  writeFileSync(jobFile, JSON.stringify({ inputProps: { ...scene, still: false, durationInFrames }, frames, outDir }))
  return new Promise((resolve, reject) => {
    const p = spawn(process.execPath, ['--preserve-symlinks', '--preserve-symlinks-main', path.join(root, 'server', 'still-worker.mjs'), jobFile], { cwd: root, windowsHide: true })
    let out = ''
    p.stdout.on('data', (c) => { out += c })
    p.stderr.on('data', (c) => process.stderr.write(c))
    p.on('close', () => {
      rmSync(jobFile, { force: true })
      const line = out.split('\n').reverse().map((l) => { try { return JSON.parse(l) } catch { return null } }).find(Boolean)
      if (line?.ok) resolve(line.ok)
      else reject(new Error(line?.failed ?? 'the still drawer stopped'))
    })
  })
}

/** Runs draw-worker.mjs and passes its progress on to the job. */
function draw(job, inputProps, output) {
  const root = linkedRoot()
  const jobFile = path.join(WORK, `${job.id}.json`)
  writeFileSync(jobFile, JSON.stringify({ inputProps, output }))
  return new Promise((resolve, reject) => {
    const p = spawn(
      process.execPath,
      ['--preserve-symlinks', '--preserve-symlinks-main', path.join(root, 'server', 'draw-worker.mjs'), jobFile],
      { cwd: root, windowsHide: true },
    )
    let failed = null
    let buffer = ''
    p.stdout.on('data', (chunk) => {
      buffer += chunk
      const lines = buffer.split('\n')
      buffer = lines.pop()
      for (const line of lines) {
        let msg
        try { msg = JSON.parse(line) } catch { continue } // Remotion's own chatter
        if (msg.phase) {
          job.phase = msg.phase
          // Timed for the estimate: when drawing starts, and whether a download got in the way.
          if (msg.phase === 'Drawing the frames') job.drawStarted = Date.now()
          if (msg.phase.startsWith('One-time download')) job.downloaded = true
        }
        if (typeof msg.progress === 'number') job.progress = msg.progress
        if (msg.failed) failed = msg.failed
      }
    })
    p.stderr.on('data', (d) => process.stderr.write(d))
    p.on('error', () => reject(new Problem('DRAW_FAILED')))
    p.on('close', (code) => {
      rmSync(jobFile, { force: true })
      if (code === 0 && !failed) resolve()
      else reject(new Problem(failed || 'DRAW_FAILED'))
    })
  })
}

/** The id of the video being made right now, or null - so a page opened (or reloaded) mid-render can follow it. */
export const runningJob = () => running

export function jobState(id) {
  const j = jobs.get(id)
  if (!j) return null
  const { id: _id, started: _s, drawStarted: _d, downloaded: _dl, ...rest } = j
  return rest
}

/**
 * Starts a render and returns its id at once; the page asks for progress with jobState().
 * `scene` is exactly what the preview is playing, `sound` what settings.json holds.
 */
export function startRender({ scene, durationInFrames, sound, musicDb, firstOnly = false }) {
  if (running) throw new Problem('BUSY')
  if (!scene?.things || scene.things.length < 2) throw new Problem('NOT_READY')
  if (sound.voice && !existsSync(pathOf(sound.voice))) throw new Problem('VOICE_MISSING')
  if (sound.music && !existsSync(pathOf(sound.music))) throw new Problem('MUSIC_MISSING')
  if (sound.whoosh && !existsSync(pathOf(sound.whoosh))) sound = { ...sound, whoosh: null } // gone: just the zoom
  if ((sound.voice || sound.music || sound.whoosh || sound.sfx) && !findFfmpeg().ok) throw new Problem('NO_FFMPEG')

  const id = randomUUID()
  const job = { id, phase: 'Getting ready', progress: 0, file: null, folder: OUTPUT, error: null, done: false, started: Date.now() }
  jobs.set(id, job)
  running = id
  run(job, { scene, durationInFrames, sound, musicDb, firstOnly })
    .catch((e) => {
      console.error(e)
      job.error = explain(e, job.phase === 'Adding the sound' ? 'SOUND_FAILED' : 'DRAW_FAILED')
    })
    .finally(() => {
      job.done = true
      running = null
    })
  return id
}

async function run(job, { scene, durationInFrames, sound, musicDb, firstOnly }) {
  mkdirSync(WORK, { recursive: true })
  mkdirSync(OUTPUT, { recursive: true })
  const silent = path.join(WORK, `${job.id}-picture.mp4`)
  const seconds = durationInFrames / FPS

  // 1-3. The picture: browser check, scene packaging, every frame - in draw-worker.mjs.
  await draw(job, { ...scene, still: false, durationInFrames }, silent)
  // A 3-second test is not a fair sample of a whole video's speed - it would skew the estimate.
  if (job.drawStarted && !firstOnly) {
    const kind = [...scene.things, ...(scene.part2?.things ?? []), ...(scene.split?.things ?? []), ...(scene.parts ?? []).flatMap((q) => q.things)].some((t) => t.shape === 'sphere3d' || t.shape === 'star3d' || t.shape === 'blackhole' || t.shape === 'storm' || t.shape === 'ring') || scene.zoomFrom?.shape === 'sphere3d' ? 'threeD' : 'flat'
    remember(kind, {
      prep: job.downloaded ? null : (job.drawStarted - job.started) / 1000,
      perFrame: (Date.now() - job.drawStarted) / 1000 / durationInFrames,
    })
  }

  // 4. The sound, with system ffmpeg. The picture is copied, never re-encoded.
  job.phase = 'Adding the sound'
  job.progress = 0.93
  // Named in the order the video plays: going down, "jupiter-to-mercury".
  const order = scene.tour?.direction === 'descending' ? [...scene.things].reverse() : scene.things
  const name = uniqueName(order, firstOnly ? ' FIRST 3s' : '')
  const finished = path.join(OUTPUT, name)
  const temp = path.join(WORK, `${job.id}-final.mp4`)
  // The SFX bus (step 2a): synthesised from the page's plan, cut to this video's length.
  const sfx = sound.sfx ? { file: sfxFile({ ...sound.sfx, seconds }), duck: duckExpression(sound.sfx) } : null
  await mux({ silent, out: temp, seconds, sound: { ...sound, sfx }, musicDb })
  renameSync(temp, finished)
  rmSync(silent, { force: true })

  job.progress = 1
  job.phase = 'Done'
  job.file = name
}

/**
 * The ffmpeg half. Both sounds are levelled to the same loudness first, so "-18 dB under
 * the voice" means the same thing whatever files you bring. The music loops if it is too
 * short; everything is cut to the picture's exact length and fades out at the very end.
 * No sound at all still gets a silent AAC track - some apps refuse a video without one.
 */
export function mux({ silent, out, seconds, sound, musicDb, phone = false }) {
  const ff = findFfmpeg()
  if (!ff.ok) throw new Problem('NO_FFMPEG')
  // silent = null: SOUND ONLY, written as a WAV (the phone-speaker test, scripts/sfx-test.mjs) - the same mix, no picture.
  const args = silent ? ['-y', '-v', 'error', '-i', silent] : ['-y', '-v', 'error']
  const parts = []
  let n = silent ? 1 : 0
  if (sound.voice) {
    args.push('-i', pathOf(sound.voice))
    parts.push(`[${n++}:a]${LEVEL},aresample=48000,apad[voice]`)
  }
  if (sound.music) {
    args.push('-stream_loop', '-1', '-i', pathOf(sound.music))
    // With no narration there is nothing to sit under, so the music plays at full level.
    const gain = sound.voice ? musicDb : 0
    // Under the SFX bus the music dips at each impact; asetnsamples makes ffmpeg work the dip out every 5 ms.
    const duck = sound.sfx?.duck ? `,asetnsamples=n=240:p=0,volume='${sound.sfx.duck}':eval=frame` : ''
    parts.push(`[${n++}:a]${LEVEL},aresample=48000,volume=${gain}dB${duck}[music]`)
  }
  if (sound.whoosh) {
    // Laid in at the punch-in; it neither ducks the music nor is ducked - it lands ON TOP.
    const ms = Math.round(sound.whoosh.at * 1000)
    args.push('-i', pathOf(sound.whoosh))
    parts.push(`[${n++}:a]aresample=48000,aformat=channel_layouts=stereo,volume=${WHOOSH_DB}dB,adelay=${ms}:all=1,apad[whoosh]`)
  }
  if (sound.sfx) {
    // Synthesised at its own design level - never loudness-levelled (a bus of short hits levels badly).
    args.push('-i', sound.sfx.file)
    parts.push(`[${n++}:a]aresample=48000,aformat=channel_layouts=stereo,apad[sfx]`)
  }
  const layers = [sound.voice && '[voice]', sound.music && '[music]', sound.whoosh && '[whoosh]', sound.sfx && '[sfx]'].filter(Boolean)
  if (!layers.length) {
    args.push('-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo')
    parts.push(`[${n}:a]anull[mix]`)
  } else if (layers.length > 1) {
    // normalize=0: amix would otherwise halve each, quietly undoing the levelling.
    parts.push(`${layers.join('')}amix=inputs=${layers.length}:normalize=0:duration=longest[mix]`)
  } else {
    parts.push(`${layers[0]}anull[mix]`)
  }
  const fade = Math.min(FADE_OUT, seconds / 4)
  const fadeAt = Math.max(0, seconds - fade).toFixed(3)
  // With the SFX bus on, a limiter at -2 dBFS last (at -1 the AAC encode still overshot to +0.3 true peak): a boom on top of a loud bar of music must never clip.
  // Without it nothing changes - an old video's sound comes out byte for byte as before.
  const limit = sound.sfx ? ',alimiter=limit=0.794:attack=5:release=60:level=0:latency=1' : ''
  // The PHONE-SPEAKER test (2026-11-26): everything under 300 Hz cut away, 36 dB/octave (three 12 dB/octave stages) -
  // roughly what a phone's speaker leaves. If the sizes cannot be told apart through this, the mix is not finished.
  const hp = phone ? ',highpass=f=300:p=2,highpass=f=300:p=2,highpass=f=300:p=2' : ''
  parts.push(`[mix]afade=t=out:st=${fadeAt}:d=${fade.toFixed(3)},atrim=0:${seconds.toFixed(3)}${limit}${hp}[a]`)

  if (silent) args.push(
    '-filter_complex', parts.join(';'),
    '-map', '0:v', '-map', '[a]',
    '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000',
    '-t', seconds.toFixed(3), '-movflags', '+faststart', out,
  )
  else args.push('-filter_complex', parts.join(';'), '-map', '[a]', '-c:a', 'pcm_s16le', '-ar', '48000', '-t', seconds.toFixed(3), out)
  return new Promise((resolve, reject) => {
    const p = spawn(ff.ffmpegPath, args, { windowsHide: true })
    let err = ''
    p.stderr.on('data', (d) => { err += d })
    p.on('error', () => reject(new Problem('SOUND_FAILED')))
    p.on('close', (code) => {
      if (code === 0) resolve()
      else {
        console.error(err)
        reject(new Problem('SOUND_FAILED'))
      }
    })
  })
}

/** "human-to-burj-khalifa 2026-09-26 14.05.mp4", with (2) added if that is taken. */
function uniqueName(things, tag = '') {
  const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'object'
  const d = new Date()
  const pad = (v) => String(v).padStart(2, '0')
  const stamp = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}.${pad(d.getMinutes())}`
  const base = `${slug(things[0].name)}-to-${slug(things[things.length - 1].name)} ${stamp}${tag}`
  let name = `${base}.mp4`
  for (let i = 2; existsSync(path.join(OUTPUT, name)); i++) name = `${base} (${i}).mp4`
  return name
}
