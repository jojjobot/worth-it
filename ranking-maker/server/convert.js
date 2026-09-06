// Re-saves one clip as plain H.264, for clips your browser cannot show in the preview.
// The finished video never needed this - it is only so you can SEE the clip while editing.
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { randomUUID } from 'node:crypto'
import { unlinkSync, existsSync } from 'node:fs'
import path from 'node:path'

import { findFfmpeg } from './ffmpeg.js'
import { MEDIA_DIR, THUMB_DIR } from './paths.js'
import { inspect, makeThumbnail } from './probe.js'

const run = promisify(execFile)

/** Convert media/<file> to a new H.264 mp4, delete the old one, return the new clip info. */
export async function convertToH264(fileName) {
  const { ffmpegPath } = findFfmpeg()
  if (!ffmpegPath) throw new Error('NO_FFMPEG')

  const source = path.join(MEDIA_DIR, path.basename(fileName))
  if (!existsSync(source)) throw new Error('CLIP_MISSING')

  const id = randomUUID()
  const target = path.join(MEDIA_DIR, `${id}.mp4`)

  await run(ffmpegPath, [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-i', source,
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '192k',
    '-movflags', '+faststart',
    target,
  ], { windowsHide: true, maxBuffer: 8 * 1024 * 1024 })

  const info = await inspect(target)
  await makeThumbnail(target, id, info.duration)

  // The old copy is no longer needed.
  const oldId = path.basename(fileName, path.extname(fileName))
  for (const p of [source, path.join(THUMB_DIR, oldId + '.jpg')]) {
    if (existsSync(p)) { try { unlinkSync(p) } catch { /* still open somewhere; harmless */ } }
  }

  return { id, file: path.basename(target), ...info }
}
