/**
 * The snowfall background (settings.backdrop 'snow', 2026-10-12, the user's idea): soft white flakes
 * drifting down the black sky, worked out from the FRAME alone, so preview == export and any frame
 * can be drawn on its own. Fixed to the screen like the stars - it does not move with the camera.
 * Three depths: far flakes small, faint and slow; near ones big, soft and quick. `wind` (-100..100)
 * blows them sideways: negative = from the upper right towards the lower left.
 */
import { WIDTH, HEIGHT, FPS } from '../lib/layout'

export const SNOW = {
  /** How many flakes are on screen at once. */
  count: 150,
  /** Size in px (radius), far to near. */
  size: [1.6, 10],
  /** Falling speed in px a second, far to near. */
  speed: [45, 190],
  /** Strength, far to near. */
  alpha: [0.35, 0.85],
  /** At wind 100 a flake moves sideways this many px for every px it falls. */
  windSlant: 0.9,
  /** A flake's own sway: px, and cycles a second. */
  sway: [4, 16],
  swayHz: [0.15, 0.5],
  /**
   * FASTER WHILE THE CAMERA MOVES (2026-10-12, the user: "fall faster while it's changing"): at full camera speed
   * the snow falls `rushTimes` times as fast; full speed = the camera's scale changing `rushFullAt` (log) a frame.
   */
  rushTimes: 6,
  rushFullAt: 0.02,
}

/**
 * Seconds of "full rush" up to each frame: the sum of how fast the camera zooms, frame by frame (0-1 each, /FPS).
 * Worked out once per video from the camera scale at every frame, so every frame of the snow follows from it.
 */
export function rushSeconds(scaleAt: (frame: number) => number, frames: number): number[] {
  const out = [0]
  let prev = Math.log(scaleAt(0))
  for (let f = 1; f < frames; f++) {
    const now = Math.log(scaleAt(f))
    out.push(out[f - 1] + Math.min(1, Math.abs(now - prev) / SNOW.rushFullAt) / FPS)
    prev = now
  }
  return out
}

/** mulberry32: the same flakes every time, so every render of a frame is identical. */
function seeded(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const lerp = (r: number[], u: number) => r[0] + (r[1] - r[0]) * u

type Flake = { x: number; y: number; depth: number; phase: number; hz: number }
const FLAKES: Flake[] = (() => {
  const rnd = seeded(20261012)
  return Array.from({ length: SNOW.count }, () => {
    // More far flakes than near ones, as in real snow.
    const depth = Math.pow(rnd(), 1.4)
    return { x: rnd(), y: rnd(), depth, phase: rnd() * Math.PI * 2, hz: lerp(SNOW.swayHz, rnd()) }
  })
})()

/** Where every flake is at a frame: x, y, radius, strength. */
export function snowAt(frame: number, wind: number, rush = 0): { x: number; y: number; r: number; a: number }[] {
  const t = frame / FPS
  // Distance fallen is time plus the extra from the camera's moves - faster while it changes, never jumping.
  const tFall = t + (SNOW.rushTimes - 1) * rush
  const slant = (Math.max(-100, Math.min(100, wind)) / 100) * SNOW.windSlant
  const pad = 20
  const w = WIDTH + 2 * pad
  const h = HEIGHT + 2 * pad
  const wrap = (v: number, m: number) => ((v % m) + m) % m
  return FLAKES.map((f) => {
    const fall = lerp(SNOW.speed, f.depth) * tFall
    const sway = lerp(SNOW.sway, f.depth) * Math.sin(f.phase + 2 * Math.PI * f.hz * t)
    return {
      x: wrap(f.x * w + fall * slant + sway, w) - pad,
      y: wrap(f.y * h + fall, h) - pad,
      r: lerp(SNOW.size, f.depth),
      a: lerp(SNOW.alpha, f.depth),
    }
  })
}

export default function Snow({ frame, wind, rush = 0 }: { frame: number; wind: number; rush?: number }) {
  const flakes = snowAt(frame, wind, rush)
  return (
    <svg width={WIDTH} height={HEIGHT} style={{ position: 'absolute', inset: 0 }}>
      <defs>
        {/* Soft edge: bright middle fading out, so a near flake reads as out of focus, not a dot. */}
        <radialGradient id="scale-snow-flake">
          <stop offset="0" stopColor="#fff" stopOpacity="1" />
          <stop offset="0.3" stopColor="#fff" stopOpacity="0.8" />
          <stop offset="0.65" stopColor="#fff" stopOpacity="0.25" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
      </defs>
      {flakes.map((p, i) => (
        <circle key={i} cx={p.x.toFixed(1)} cy={p.y.toFixed(1)} r={(p.r * 1.6).toFixed(2)} fill="url(#scale-snow-flake)" opacity={p.a.toFixed(3)} />
      ))}
    </svg>
  )
}
