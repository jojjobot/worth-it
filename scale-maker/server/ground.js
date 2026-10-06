// A planet map as crater GROUND (src/lib/crater.ts Ground): brightness only, 2048 x 1024, its mean
// scaled to 1 so the crater's own colour does the colouring. Decoded with ffmpeg; null if missing.
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import path from 'node:path'

const W = 2048, H = 1024

export function loadGround(ffmpeg, folder, file) {
  const full = path.join(folder, file)
  if (!ffmpeg || !existsSync(full)) return null
  const raw = execFileSync(ffmpeg, ['-v', 'error', '-i', full, '-vf', `scale=${W}:${H},format=gray`, '-f', 'rawvideo', '-'], { maxBuffer: W * H + 1024 })
  const lum = new Float32Array(W * H)
  let sum = 0
  for (let i = 0; i < W * H; i++) { lum[i] = raw[i]; sum += raw[i] }
  const mean = sum / (W * H) || 1
  for (let i = 0; i < W * H; i++) lum[i] /= mean
  return { w: W, h: H, lum }
}
