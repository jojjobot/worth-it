// Turns your clips into one finished 1080x1920 MP4.
//
// The overlays (title, rank badge, caption) arrive from the page as ready-made
// see-through PNGs, drawn by the very same code that draws the preview. So this file
// never has to think about fonts or text at all - it just lays a picture over each clip.
import { spawn } from 'node:child_process'
import { writeFileSync, existsSync, mkdirSync, rmSync } from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'

import { findFfmpeg } from './ffmpeg.js'
import { MEDIA_DIR, OUTPUT_DIR, TMP_DIR, ensureFolders } from './paths.js'

const WIDTH = 1080
const HEIGHT = 1920
const FPS = 30
const MIN_CLIP = 0.5

/** "Top 5 Craziest Pool Moments" -> "top-5-craziest-pool-moments" */
function slug(text) {
  const cleaned = String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
  return cleaned || 'ranking-video'
}

function stamp() {
  const d = new Date()
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`
}

/** Check the request before ffmpeg gets anywhere near it. */
export function validate(clips) {
  if (!Array.isArray(clips) || clips.length < 2) throw new Error('TOO_FEW_CLIPS')
  if (clips.length > 10) throw new Error('TOO_MANY_CLIPS')
  for (const clip of clips) {
    const file = path.join(MEDIA_DIR, path.basename(String(clip.file || '')))
    if (!existsSync(file)) throw new Error('CLIP_MISSING')
    const length = Number(clip.trimEnd) - Number(clip.trimStart)
    if (!Number.isFinite(length) || length < MIN_CLIP) throw new Error('EMPTY_TRIM')
  }
}

/**
 * Build the whole ffmpeg command.
 * Inputs come in three groups: the clips, one overlay picture each, and a patch of
 * silence for any clip that has no sound of its own.
 */
function buildCommand(clips, overlayFiles, outFile) {
  const args = ['-hide_banner', '-loglevel', 'error', '-y']

  clips.forEach((clip) => {
    args.push('-i', path.join(MEDIA_DIR, path.basename(clip.file)))
  })
  overlayFiles.forEach((file) => {
    args.push('-i', file)
  })

  // One silent input per soundless clip, exactly as long as the bit we keep.
  const silenceInputFor = new Map()
  let nextInput = clips.length * 2
  clips.forEach((clip, i) => {
    if (!clip.hasAudio) {
      const length = (clip.trimEnd - clip.trimStart).toFixed(3)
      args.push('-f', 'lavfi', '-t', length, '-i', 'anullsrc=channel_layout=stereo:sample_rate=48000')
      silenceInputFor.set(i, nextInput++)
    }
  })

  const steps = []
  const joinInputs = []

  clips.forEach((clip, i) => {
    const start = Number(clip.trimStart).toFixed(3)
    const end = Number(clip.trimEnd).toFixed(3)
    const length = (clip.trimEnd - clip.trimStart).toFixed(3)
    const overlayIndex = clips.length + i

    // Picture: cut, scale up so it covers the frame, crop the middle out, lay the overlay on.
    steps.push(
      `[${i}:v]trim=start=${start}:end=${end},setpts=PTS-STARTPTS,` +
      `scale=${WIDTH}:${HEIGHT}:force_original_aspect_ratio=increase,` +
      `crop=${WIDTH}:${HEIGHT},fps=${FPS},setsar=1,format=yuv420p[base${i}]`,
    )
    steps.push(
      `[base${i}][${overlayIndex}:v]overlay=0:0:eof_action=repeat,format=yuv420p[v${i}]`,
    )

    // Sound: cut, level it, then pad or trim so it is exactly as long as the picture.
    if (clip.hasAudio) {
      steps.push(
        `[${i}:a]atrim=start=${start}:end=${end},asetpts=PTS-STARTPTS,` +
        `aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,` +
        `loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000,` +
        `apad,atrim=0:${length},asetpts=PTS-STARTPTS[a${i}]`,
      )
    } else {
      steps.push(
        `[${silenceInputFor.get(i)}:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,` +
        `apad,atrim=0:${length},asetpts=PTS-STARTPTS[a${i}]`,
      )
    }

    joinInputs.push(`[v${i}][a${i}]`)
  })

  steps.push(`${joinInputs.join('')}concat=n=${clips.length}:v=1:a=1[vout][aout]`)

  args.push(
    '-filter_complex', steps.join(';'),
    '-map', '[vout]',
    '-map', '[aout]',
    '-c:v', 'libx264',
    '-preset', 'medium',
    '-crf', '20',
    '-profile:v', 'high',
    '-level', '4.1',
    '-pix_fmt', 'yuv420p',
    '-r', String(FPS),
    '-c:a', 'aac',
    '-b:a', '192k',
    '-ar', '48000',
    '-movflags', '+faststart',
    '-progress', 'pipe:1',
    '-nostats',
    outFile,
  )

  return args
}

/**
 * Start a render. Calls onProgress with 0-100 as it goes.
 * Returns { promise, cancel }.
 */
export function startRender({ clips, overlays, title }, onProgress) {
  ensureFolders()
  validate(clips)

  const { ffmpegPath } = findFfmpeg()
  if (!ffmpegPath) throw new Error('NO_FFMPEG')

  const workDir = path.join(TMP_DIR, randomUUID())
  mkdirSync(workDir, { recursive: true })

  // Save the see-through overlay pictures the page drew for us.
  const overlayFiles = clips.map((_, i) => {
    const data = String(overlays[i] || '').replace(/^data:image\/png;base64,/, '')
    const file = path.join(workDir, `overlay-${i}.png`)
    writeFileSync(file, Buffer.from(data, 'base64'))
    return file
  })

  const outFile = path.join(OUTPUT_DIR, `${slug(title)}-${stamp()}.mp4`)
  const totalSeconds = clips.reduce((sum, c) => sum + (c.trimEnd - c.trimStart), 0)

  const child = spawn(ffmpegPath, buildCommand(clips, overlayFiles, outFile), { windowsHide: true })
  const errorLines = []

  child.stdout.on('data', (chunk) => {
    for (const line of String(chunk).split('\n')) {
      const match = /^out_time_us=(\d+)/.exec(line.trim())
      if (match) {
        const doneSeconds = Number(match[1]) / 1_000_000
        const pct = Math.max(0, Math.min(99, Math.round((doneSeconds / totalSeconds) * 100)))
        onProgress(pct)
      }
    }
  })
  child.stderr.on('data', (chunk) => {
    errorLines.push(String(chunk))
    if (errorLines.length > 40) errorLines.shift()
  })

  const promise = new Promise((resolve, reject) => {
    child.on('error', () => reject(new Error('NO_FFMPEG')))
    child.on('close', (code, signal) => {
      try { rmSync(workDir, { recursive: true, force: true }) } catch { /* tidy-up only */ }
      if (signal) return reject(new Error('CANCELLED'))
      if (code === 0 && existsSync(outFile)) {
        onProgress(100)
        resolve(outFile)
      } else {
        console.error('[render] ffmpeg said:\n' + errorLines.join(''))
        reject(new Error('RENDER_FAILED'))
      }
    })
  })

  return { promise, cancel: () => child.kill() }
}
