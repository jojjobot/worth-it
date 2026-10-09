// Every frame as a tiny greyscale picture, for measurements that ffmpeg has no filter for.
import { runBytes } from './tools.mjs'

export const TINY_W = 64

/** { w, h, fps, frames: Uint8Array[] } - one entry per decoded frame, in order. */
export async function tinyFrames(tools, input, meta) {
  const w = TINY_W
  const h = Math.max(2, Math.round((w * meta.video.height) / meta.video.width / 2) * 2)
  const bytes = await runBytes(
    tools.ffmpeg,
    ['-v', 'error', '-i', input, '-map', '0:v:0', '-vf', `scale=${w}:${h}:flags=area`, '-fps_mode', 'passthrough', '-f', 'rawvideo', '-pix_fmt', 'gray', '-'],
    'Reading the frames',
  )
  const size = w * h
  const frames = []
  for (let o = 0; o + size <= bytes.length; o += size) frames.push(bytes.subarray(o, o + size))
  return { w, h, frames }
}

/** Mean absolute difference between two tiny frames, 0-255. */
export function diff(a, b) {
  let s = 0
  for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i])
  return s / a.length
}

/** How far frame m is from being a 50/50 blend of a and b, 0-255. */
export function blendError(a, m, b) {
  let s = 0
  for (let i = 0; i < m.length; i++) s += Math.abs(m[i] - (a[i] + b[i]) / 2)
  return s / m.length
}

/** The same frames averaged into blocks x blocks squares: handheld shake mostly vanishes. */
export function coarsen(tiny, block) {
  const W = Math.floor(tiny.w / block)
  const H = Math.floor(tiny.h / block)
  const frames = tiny.frames.map((f) => {
    const o = new Float32Array(W * H)
    for (let y = 0; y < H * block; y++) {
      for (let x = 0; x < W * block; x++) o[Math.floor(y / block) * W + Math.floor(x / block)] += f[y * tiny.w + x] / (block * block)
    }
    return o
  })
  return { w: W, h: H, frames }
}
