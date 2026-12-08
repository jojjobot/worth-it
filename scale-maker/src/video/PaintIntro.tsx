/**
 * The paint-splash opening (settings.paintIntro, 2026-12-08, the user: "from a black screen that quickly washes away like
 * paint being thrown on a paintboard into the video"). Frame 0 is black; splats land one after another, each a solid blob of paint that turns
 * into a hole onto the video a few frames later, grow until the black is gone (PAINT.frames, ~0.85 s), and the last scraps fade. Drawn OVER
 * the finished picture as a sibling - it never wraps the scene, so nothing under it remounts. Seeded: preview == export.
 */
import React from 'react'

export const PAINT = { frames: 26, hold: 2, gap: 1.6, grow: 8, lag: 3.5, fadeFrom: 19 }
const W = 1080, H = 1920
const RIMS = ['#ff3d8b', '#35e0ff', '#ffd23d', '#9b5bff', '#3dff9e', '#ff7a2e', '#ffffff']

type Splat = { x: number; y: number; r: number; path: string; rim: string; start: number }

function rng(seed: number) {
  let a = seed >>> 0
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

/** A splat round (0,0) of radius 1: a wobbly blob with thrown-out arms, plus loose droplets. */
function splatPath(r: () => number): string {
  const a1 = r() * 6.28, a2 = r() * 6.28
  const arms = Array.from({ length: 5 + Math.floor(r() * 5) }, () => ({ at: r() * 6.28, len: 0.2 + r() * 0.45, w: 0.012 + r() * 0.025 }))
  const pts: string[] = []
  for (let i = 0; i < 120; i++) {
    const th = (i / 120) * Math.PI * 2
    let rad = 1 + 0.14 * Math.sin(3 * th + a1) + 0.08 * Math.sin(7 * th + a2)
    for (const arm of arms) {
      const d = Math.atan2(Math.sin(th - arm.at), Math.cos(th - arm.at))
      rad += arm.len * Math.exp(-(d * d) / arm.w)
    }
    pts.push(`${(Math.cos(th) * rad).toFixed(4)},${(Math.sin(th) * rad).toFixed(4)}`)
  }
  let d = `M${pts.join('L')}Z`
  for (let i = 0; i < 12; i++) {
    const th = r() * 6.28, dist = 1.25 + r() * 0.9, s = 0.03 + r() * 0.09
    const cx = Math.cos(th) * dist, cy = Math.sin(th) * dist
    d += `M${(cx + s).toFixed(4)},${cy.toFixed(4)}a${s.toFixed(4)},${s.toFixed(4)} 0 1,0 ${(-2 * s).toFixed(4)},0a${s.toFixed(4)},${s.toFixed(4)} 0 1,0 ${(2 * s).toFixed(4)},0Z`
  }
  return d
}

const SPLATS: Splat[] = (() => {
  const r = rng(90210)
  // spread over the frame so together they cover it: a 2 x 4 grid, jittered, in a shuffled order
  const spots = [[0.3, 0.42], [0.72, 0.2], [0.25, 0.12], [0.75, 0.6], [0.3, 0.78], [0.7, 0.9], [0.5, 0.5]]
  return spots.map(([fx, fy], i) => ({
    x: (fx + (r() - 0.5) * 0.12) * W, y: (fy + (r() - 0.5) * 0.06) * H, r: 360 + r() * 140,
    path: splatPath(r), rim: RIMS[i % RIMS.length], start: PAINT.hold + i * PAINT.gap,
  }))
})()

const easeOut = (u: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, u)), 3)

export function PaintIntro({ frame }: { frame: number }) {
  if (frame >= PAINT.frames) return null
  const fade = frame < PAINT.fadeFrom ? 1 : 1 - (frame - PAINT.fadeFrom) / (PAINT.frames - PAINT.fadeFrom)
  const sized = SPLATS.map((s) => {
    // the paint lands first (a solid blob of colour), the video shows through it PAINT.lag frames later,
    // and both keep spreading so the last black is eaten
    const at = (from: number) => { const u = (frame - from) / PAINT.grow; return u <= 0 ? 0 : easeOut(u) + Math.max(0, frame - from - PAINT.grow) * 0.09 }
    return { ...s, paint: at(s.start), k: at(s.start + PAINT.lag) * 0.97 }
  })
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: 'absolute', inset: 0, opacity: fade, pointerEvents: 'none', zIndex: 1000 }}>
      <defs>
        <mask id="paint-intro-mask" maskUnits="userSpaceOnUse" x={0} y={0} width={W} height={H}>
          <rect width={W} height={H} fill="#fff" />
          {sized.map((s, i) => s.k > 0 && (
            <path key={i} d={s.path} fill="#000" transform={`translate(${s.x.toFixed(1)} ${s.y.toFixed(1)}) scale(${(s.r * s.k).toFixed(2)})`} />
          ))}
        </mask>
      </defs>
      <g mask="url(#paint-intro-mask)">
        <rect width={W} height={H} fill="#000" />
        {/* the paint itself: the same splat a little bigger, so a coloured rim shows round every hole */}
        {sized.map((s, i) => s.paint > 0 && (
          <path key={i} d={s.path} fill={s.rim} transform={`translate(${s.x.toFixed(1)} ${s.y.toFixed(1)}) scale(${(s.r * s.paint).toFixed(2)})`} />
        ))}
      </g>
    </svg>
  )
}
