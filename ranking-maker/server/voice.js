// The spoken lines: the hook over the opening, a line on each clip, and the line at the
// end that asks for the follow.
//
// This app does not speak. It used to: five voices recreated out of whatever Windows had
// installed, plus one fetched from ElevenLabs with the user's own key. Both are gone. The
// Windows ones sounded like Windows - a viewer hears an office PC reading a list, not the
// voice they associate with the format - and the fetched one meant an API key, an account
// and a bill for something the user can get in better quality by going to ElevenLabs
// themselves and pressing download.
//
// So the voice is now always BROUGHT IN. Make the line wherever you like - ElevenLabs'
// own site is the one this was written for - download it, drop it in. This file's whole
// job is to take that file and make it the app's own: re-made at one loudness so it sits
// with the music exactly like every other line, measured so the timings are exact the
// moment it lands, and kept in data/voice under a name only this app hands out.
//
// Nothing here talks to the internet. There is no key to keep, so there is nothing to
// leak, nothing to spend, and an old video reopens years later without an account.
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync, statSync, rmSync } from 'node:fs'
import path from 'node:path'

import { findFfmpeg } from './ffmpeg.js'
import { VOICE_DIR, ensureFolders } from './paths.js'

/**
 * The longest single recording that can be brought in. A line of a ranking video is a
 * sentence; anything much past this is somebody importing a whole podcast by mistake, and
 * it would sit over the rest of the video rather than on one clip.
 */
export const MAX_OWN_SECONDS = 20

const clamp = (value, low, high) => Math.max(low, Math.min(high, Number(value) || 0))

/** What can be brought in. Anything ffmpeg will open and a phone will export. */
export const OWN_AUDIO = new Set(['.mp3', '.wav', '.m4a', '.aac', '.ogg', '.opus', '.flac', '.webm'])

/** Only ever a file inside the voice folder, whatever the page asks for. */
export const ownPath = (sound) => path.join(VOICE_DIR, path.basename(String(sound || '')))

/**
 * A name this app handed out itself. Everything that serves or deletes a sound checks
 * against this, so a project file edited by hand cannot point the engine anywhere else.
 */
export const isOwnSound = (sound) => /^own-[a-f0-9-]{36}\.wav$/.test(String(sound || ''))

/** How long a file really runs. Every timing in the video is built on this. */
function probeSeconds(file) {
  const { ffprobePath } = findFfmpeg()
  if (!ffprobePath) return Promise.resolve(0)
  return new Promise((resolve) => {
    const child = spawn(ffprobePath, [
      '-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', file,
    ], { windowsHide: true })
    let out = ''
    child.stdout.on('data', (d) => { out += d })
    child.on('error', () => resolve(0))
    child.on('close', () => resolve(Number(String(out).trim()) || 0))
  })
}

/**
 * Take a recording somebody made elsewhere and make it one of this app's own lines.
 *
 * It is RE-MADE rather than copied, and that is the point: the same loudnorm every line
 * gets, so a line exported quietly from one place and loudly from another still sit at the
 * same level under the same music, and so the ducking can be one set of numbers rather
 * than a guess per file. From here on an imported line and any other line are the same
 * thing to the render - same folder, same serving route, same ducking.
 */
export async function bringInOwnLine(source) {
  ensureFolders()
  const { ffmpegPath } = findFfmpeg()
  if (!ffmpegPath) throw new Error('NO_FFMPEG')

  const file = path.join(VOICE_DIR, `own-${randomUUID()}.wav`)
  await new Promise((resolve, reject) => {
    const child = spawn(ffmpegPath, [
      '-hide_banner', '-loglevel', 'error', '-y',
      '-i', source,
      '-af', 'aformat=sample_fmts=fltp:sample_rates=48000,loudnorm=I=-14:TP=-1.5:LRA=7,aresample=48000,aformat=channel_layouts=stereo',
      '-vn', '-ac', '2', '-ar', '48000', '-c:a', 'pcm_s16le',
      file,
    ], { windowsHide: true })
    child.on('error', () => reject(new Error('NO_FFMPEG')))
    child.on('close', (code) => (code === 0 ? resolve() : reject(new Error('BAD_RECORDING'))))
  })

  if (!existsSync(file) || statSync(file).size < 2000) {
    try { rmSync(file, { force: true }) } catch { /* nothing to clean up */ }
    throw new Error('BAD_RECORDING')
  }

  const seconds = await probeSeconds(file)
  if (!seconds) {
    try { rmSync(file, { force: true }) } catch { /* nothing to clean up */ }
    throw new Error('BAD_RECORDING')
  }
  return { sound: path.basename(file), seconds }
}

/**
 * Place every line of a video, in order, dropping any whose file has gone missing.
 *
 * There is nothing to make here any more - each line is already on disk and already
 * levelled - so this only looks each one up and measures it. A video is not worth failing
 * to render over one missing line: it comes out without it.
 */
export async function ensureLines(lines) {
  const made = []
  for (const line of Array.isArray(lines) ? lines : []) {
    const at = Math.max(0, Number(line?.at) || 0)
    if (!isOwnSound(line?.sound)) continue
    const file = ownPath(line.sound)
    if (!existsSync(file)) continue
    const seconds = await probeSeconds(file)
    if (seconds > 0) made.push({ file, at, seconds, volume: clamp(line?.volume ?? 1, 0, 2) })
  }
  return made.sort((a, b) => a.at - b.at)
}
