// Asks ffprobe what is inside a video file, and makes a small thumbnail picture of it.
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import path from 'node:path'
import { findFfmpeg } from './ffmpeg.js'
import { THUMB_DIR } from './paths.js'

const run = promisify(execFile)

/**
 * duration in seconds, pixel size, and whether the clip has sound.
 * Pass `audioOnly` for a music file, which has no picture in it and does not need one.
 */
export async function inspect(file, { audioOnly = false } = {}) {
  const { ffprobePath } = findFfmpeg()
  let stdout
  try {
    ;({ stdout } = await run(ffprobePath, [
      '-v', 'error',
      '-print_format', 'json',
      '-show_format',
      '-show_streams',
      file,
    ], { maxBuffer: 8 * 1024 * 1024, windowsHide: true }))
  } catch {
    // ffprobe refused to read it at all - the file is not a video, or it is damaged.
    throw new Error('DAMAGED_FILE')
  }

  let info
  try {
    info = JSON.parse(stdout)
  } catch {
    throw new Error('DAMAGED_FILE')
  }
  const audio = (info.streams || []).find((s) => s.codec_type === 'audio')

  if (audioOnly) {
    if (!audio) throw new Error('BAD_MUSIC')
    const length = Number(info.format?.duration ?? audio.duration ?? 0)
    if (!Number.isFinite(length) || length <= 0) throw new Error('BAD_MUSIC')
    return { duration: length, hasAudio: true, width: 0, height: 0, videoCodec: 'none' }
  }

  const video = (info.streams || []).find((s) => s.codec_type === 'video')
  if (!video) throw new Error('NO_VIDEO_STREAM')

  const duration = Number(info.format?.duration ?? video.duration ?? 0)
  if (!Number.isFinite(duration) || duration <= 0) throw new Error('NO_DURATION')

  // A phone clip can be stored sideways with a rotation flag; swap so we get the real shape.
  const rotation = Math.abs(Number(video.rotation ?? video.side_data_list?.[0]?.rotation ?? 0)) % 180
  const width = rotation === 90 ? video.height : video.width
  const height = rotation === 90 ? video.width : video.height

  return {
    videoCodec: String(video.codec_name || 'unknown'),
    duration,
    width: Number(width) || 0,
    height: Number(height) || 0,
    hasAudio: (info.streams || []).some((s) => s.codec_type === 'audio'),
  }
}

/**
 * How long a sound file really runs.
 *
 * Every timing built on a sound - where a spoken line sits, how long a meme stinger holds
 * the ear - is measured rather than guessed, which is why this answers 0 instead of
 * throwing: a file that cannot be read is simply not used.
 */
export function probeSeconds(file) {
  const { ffprobePath } = findFfmpeg()
  if (!ffprobePath) return Promise.resolve(0)
  return run(ffprobePath, [
    '-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', file,
  ], { windowsHide: true })
    .then(({ stdout }) => Number(String(stdout).trim()) || 0)
    .catch(() => 0)
}

/** One JPEG taken a little way into the clip, used for the card in the list. */
export async function makeThumbnail(file, id, duration) {
  const { ffmpegPath } = findFfmpeg()
  const out = path.join(THUMB_DIR, `${id}.jpg`)
  const at = Math.min(Math.max(duration * 0.1, 0.1), Math.max(duration - 0.05, 0.1))
  await run(ffmpegPath, [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-ss', String(at),
    '-i', file,
    '-frames:v', '1',
    '-vf', 'scale=-2:360',
    '-q:v', '4',
    out,
  ], { windowsHide: true })
  return out
}
