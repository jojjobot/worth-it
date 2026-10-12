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
}

/**
 * WARP (2026-10-12, the user: "make the snowfall look different while switching planets"): while the camera
 * moves between objects the snow becomes streaks flying past it - outwards when it pushes in, inwards when it
 * pulls back - and settles back into snowfall as the next object lands. Driven by the camera alone: `zoomLog`
 * is log(camera scale) (where the streaks are), `rush` 0-1 how fast it is changing now (how much they show).
 */
export const WARP = {
  count: 170,
  /** Trips from the middle to the edge per e-fold of camera zoom. */
  perFold: 1.3,
  /** Change of log(scale) per frame that counts as full speed (0.03 = 2.5x a second). */
  fullAt: 0.02,
  /** Streaks start this far out (px) and reach this far (the frame's corners). */
  inner: 30,
  outer: 1150,
  /** A streak is this many frames of travel long, and this wide (px), near to far. */
  trail: 4,
  width: [1.6, 5],
  /** How much the falling snow fades while the warp is at full speed. */
  snowFade: 0.85,
}

type Streak = { angle: number; p: number; depth: number }
const STREAKS: Streak[] = (() => {
  const rnd = seeded(77120412)
  return Array.from({ length: WARP.count }, () => ({ angle: rnd() * Math.PI * 2, p: rnd(), depth: rnd() }))
})()

/** The streaks at a moment: each a line from (x1,y1) to (x2,y2), its width and strength (before `rush`). */
export function warpAt(zoomLog: number, dLog: number): { x1: number; y1: number; x2: number; y2: number; w: number; a: number }[] {
  const cx = WIDTH / 2, cy = HEIGHT / 2
  const ratio = WARP.outer / WARP.inner
  const radius = (p: number) => WARP.inner * Math.pow(ratio, p)
  const frac = (v: number) => v - Math.floor(v)
  return STREAKS.map((s) => {
    const speed = WARP.perFold * (0.6 + 0.8 * s.depth)
    const p = frac(s.p + speed * zoomLog)
    const back = p - speed * dLog * WARP.trail
    const r2 = radius(p), r1 = radius(Math.max(0, Math.min(1, back)))
    const c = Math.cos(s.angle), sn = Math.sin(s.angle)
    // Faint where they are born in the middle, strongest towards the edges.
    return { x1: cx + c * r1, y1: cy + sn * r1, x2: cx + c * r2, y2: cy + sn * r2, w: lerp(WARP.width, s.depth) * (0.4 + 0.6 * p), a: (0.35 + 0.65 * s.depth) * Math.min(1, p * 3) }
  })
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
export function snowAt(frame: number, wind: number): { x: number; y: number; r: number; a: number }[] {
  const t = frame / FPS
  const slant = (Math.max(-100, Math.min(100, wind)) / 100) * SNOW.windSlant
  const pad = 20
  const w = WIDTH + 2 * pad
  const h = HEIGHT + 2 * pad
  const wrap = (v: number, m: number) => ((v % m) + m) % m
  return FLAKES.map((f) => {
    const fall = lerp(SNOW.speed, f.depth) * t
    const sway = lerp(SNOW.sway, f.depth) * Math.sin(f.phase + 2 * Math.PI * f.hz * t)
    return {
      x: wrap(f.x * w + fall * slant + sway, w) - pad,
      y: wrap(f.y * h + fall, h) - pad,
      r: lerp(SNOW.size, f.depth),
      a: lerp(SNOW.alpha, f.depth),
    }
  })
}

export default function Snow({ frame, wind, zoomLog = 0, dLog = 0 }: { frame: number; wind: number; zoomLog?: number; dLog?: number }) {
  const flakes = snowAt(frame, wind)
  const rush = Math.min(1, Math.abs(dLog) / WARP.fullAt)
  const calm = 1 - WARP.snowFade * rush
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
        <circle key={i} cx={p.x.toFixed(1)} cy={p.y.toFixed(1)} r={(p.r * 1.6).toFixed(2)} fill="url(#scale-snow-flake)" opacity={(p.a * calm).toFixed(3)} />
      ))}
      {rush > 0.02 && warpAt(zoomLog, dLog).map((w, i) => (
        <line key={'w' + i} x1={w.x1.toFixed(1)} y1={w.y1.toFixed(1)} x2={w.x2.toFixed(1)} y2={w.y2.toFixed(1)}
          stroke="#fff" strokeWidth={w.w.toFixed(2)} strokeLinecap="round" opacity={(w.a * rush).toFixed(3)} />
      ))}
    </svg>
  )
}
