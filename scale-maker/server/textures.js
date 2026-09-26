// The planet textures in assets/textures, each with its AVERAGE colour. The average is what
// the flat preview paints a sphere3d with, so Jupiter previews tan and Neptune blue without
// the preview having to run WebGL. Worked out once per file (ffmpeg shrinks it to one pixel)
// and remembered against size + modified time.
import { readdirSync, statSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { findFfmpeg } from './ffmpeg.js'
import { TEXTURES } from './silhouettes.js'

const averages = new Map()

function averageOf(full) {
  const st = statSync(full)
  const key = `${full}|${st.size}|${st.mtimeMs}`
  if (averages.has(key)) return averages.get(key)
  let hex = null
  const ff = findFfmpeg().ffmpegPath
  if (ff) {
    // area scaling averages every pixel into the one that is left.
    const r = spawnSync(ff, ['-v', 'error', '-i', full, '-vf', 'scale=1:1:flags=area', '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 20 })
    if (r.status === 0 && r.stdout.length >= 3) hex = '#' + [...r.stdout.subarray(0, 3)].map((b) => b.toString(16).padStart(2, '0')).join('')
  }
  averages.set(key, hex)
  return hex
}

/** { "2k_jupiter.jpg": { average: "#c5a88a" } } - every picture in the folder, by exact name. */
export function listTextures() {
  const files = {}
  let names = []
  try { names = readdirSync(TEXTURES) } catch { /* no folder yet */ }
  for (const file of names) {
    if (!/\.(jpe?g|png|webp)$/i.test(file)) continue
    let average = null
    try { average = averageOf(path.join(TEXTURES, file)) } catch { /* unreadable: no average */ }
    files[file] = { average }
  }
  return { files }
}
