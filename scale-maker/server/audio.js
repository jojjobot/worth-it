// Your narration and your music: brought in, checked, measured, and kept in data/audio.
import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { findFfmpeg } from './ffmpeg.js'
import { Problem } from './errors.js'

export const AUDIO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'audio')

const KINDS = ['voice', 'music', 'whoosh']
const OK_EXT = ['.mp3', '.m4a', '.wav', '.ogg', '.aac', '.flac']

/** How long a sound file is, or null if it holds no sound at all. */
export function measure(file) {
  const ff = findFfmpeg()
  if (!ff.ok) throw new Problem('NO_FFMPEG')
  const r = spawnSync(ff.ffprobePath, ['-v', 'error', '-show_entries', 'format=duration:stream=codec_type', '-of', 'json', file], {
    encoding: 'utf8', windowsHide: true,
  })
  try {
    const info = JSON.parse(r.stdout)
    if (!info.streams?.some((s) => s.codec_type === 'audio')) return null
    const seconds = Number(info.format?.duration)
    return Number.isFinite(seconds) && seconds > 0 ? seconds : null
  } catch {
    return null
  }
}

/**
 * Keep a dropped-in file. Written under a fresh name, measured, and only then does it
 * replace the one before - so a bad file never costs you the good one you already had.
 */
export function bringIn(kind, originalName, bytes, previous) {
  if (!KINDS.includes(kind)) throw new Problem('BAD_SOUND')
  if (!bytes?.length) throw new Problem('NO_SOUND_FILE')
  const ext = path.extname(originalName || '').toLowerCase()
  if (!OK_EXT.includes(ext)) throw new Problem('BAD_SOUND')
  mkdirSync(AUDIO, { recursive: true })
  const file = `${kind}-${randomUUID().slice(0, 8)}${ext}`
  const full = path.join(AUDIO, file)
  writeFileSync(full, bytes)
  const seconds = measure(full)
  if (!seconds) {
    rmSync(full, { force: true })
    throw new Problem('BAD_SOUND')
  }
  if (kind === 'voice' && seconds > 180) {
    rmSync(full, { force: true })
    throw new Problem('LONG_VOICE')
  }
  if (previous?.file) forget(previous)
  return { file, name: path.basename(originalName), seconds }
}

export function forget(sound) {
  if (sound?.file) rmSync(path.join(AUDIO, path.basename(sound.file)), { force: true })
}

export const pathOf = (sound) => path.join(AUDIO, path.basename(sound.file))
