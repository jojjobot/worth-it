import type { ReactNode } from 'react'
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion'

/**
 * The light beam (settings.dropHit, today.txt `DROP: 17.0` / `DROP: 17.0 every`). 2026-11-22, the user, on Kordhell's
 * "Murder In My Mind": a line on the big drop "which shoots it forward", then "kinda like in this one" - YouTube Short
 * 9cgjm24xoZ4 (Largest moon vs Earth), measured frame by frame at its Europa -> Moon switch (4.6-5.4 s):
 *  - a thin VERTICAL white line appears at the LEFT edge ~0.45 s before the switch and slowly swells (`lead`),
 *  - as the next object slides in it SWEEPS left to right across the whole frame (`sweep` 0.4 s, speeding up), a white-hot
 *    core with a soft glow either side, ~15% of the width, and leaves off the right edge.
 * "Every switch after the drop" (`every`): the same beam at the start of every slide after the drop (SizeScene works the times
 * out from its own tour, so they follow the camera). The DROP itself also shoots the picture FORWARD (a quick push-in to
 * `punch` x, settling over `settle` s), with a flash and zoom streaks - the first request. Everything from the frame number,
 * so preview == export. The push-in scales the finished picture for a moment; sizes stay in proportion to each other.
 */
export const DROP_HIT = {
  lead: 0.45, sweep: 0.4,
  /** The beam: its glow's full width and its core's, as shares of the frame width. */
  width: 0.3, core: 0.035,
  punch: 1.08, punchIn: 0.07, settle: 0.6,
  flash: 0.3, flashFade: 0.08,
  streaks: 34, streakTime: 0.5,
}

export type Hit = { t: number; big: boolean }

/** The beam at `t` s from its switch: centre (share of the width, may be off screen), core width, strength; null = none. */
export function beamAt(t: number): { x: number; core: number; alpha: number } | null {
  const d = DROP_HIT
  if (t < -d.lead || t > d.sweep) return null
  if (t < 0) {
    // Swelling at the left edge: a hairline that grows, fading in.
    const u = (t + d.lead) / d.lead
    return { x: 0.012 + 0.03 * u, core: d.core * (0.15 + 0.85 * u), alpha: Math.min(1, 0.25 + u) }
  }
  const u = t / d.sweep
  return { x: 0.042 + 1.2 * Math.pow(u, 1.5), core: d.core, alpha: 1 }
}

/** The drop's own extra: the push forward, the flash, the streaks. */
export function punchAt(t: number) {
  const d = DROP_HIT
  let push = 0
  if (t >= 0 && t < d.punchIn) push = t / d.punchIn
  else if (t >= d.punchIn && t < d.punchIn + d.settle) push = Math.pow(1 - (t - d.punchIn) / d.settle, 3)
  const flash = t >= 0 ? d.flash * Math.exp(-t / d.flashFade) : 0
  const streak = t >= 0 && t < d.streakTime ? 1 - t / d.streakTime : 0
  return { scale: 1 + (d.punch - 1) * push, flash: flash < 0.004 ? 0 : flash, streak }
}

const seeded = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}

export function DropHit({ hits, children }: { hits: Hit[]; children: ReactNode }) {
  const frame = useCurrentFrame()
  const { fps, width, height } = useVideoConfig()
  const now = frame / fps
  const d = DROP_HIT
  const near = hits.map((h) => ({ ...h, dt: now - h.t })).filter((h) => h.dt > -d.lead - 0.05 && h.dt < Math.max(d.sweep, h.big ? d.punchIn + d.settle : 0) + 0.05)
  if (!near.length) return <>{children}</>
  const big = near.find((h) => h.big)
  const p = big ? punchAt(big.dt) : null
  const beams = near.map((h) => beamAt(h.dt)).filter((b): b is NonNullable<typeof b> => !!b)
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ transform: p ? `scale(${p.scale.toFixed(4)})` : undefined, transformOrigin: '50% 50%' }}>{children}</AbsoluteFill>
      {p && p.streak > 0 && (
        <svg width={width} height={height} style={{ position: 'absolute', left: 0, top: 0, mixBlendMode: 'screen' }}>
          {Array.from({ length: d.streaks }, (_, i) => {
            const ang = seeded(i) * Math.PI * 2
            const out = 1 - p.streak
            const r0 = (0.18 + 0.25 * seeded(i + 50)) * height * (0.6 + out)
            const len = (0.12 + 0.2 * seeded(i + 90)) * height * p.streak
            const cx = width / 2, cy = height / 2
            return <line key={i} x1={cx + Math.cos(ang) * r0} y1={cy + Math.sin(ang) * r0} x2={cx + Math.cos(ang) * (r0 + len)} y2={cy + Math.sin(ang) * (r0 + len)} stroke={`rgba(255,255,255,${(0.5 * p.streak).toFixed(3)})`} strokeWidth={2 + 3 * seeded(i + 7)} strokeLinecap="round" />
          })}
        </svg>
      )}
      {beams.map((b, i) => {
        const glowW = d.width * width
        const coreW = Math.max(2, b.core * width)
        const cx = b.x * width
        return (
          <div key={i} style={{ position: 'absolute', top: 0, height, left: 0, width, opacity: b.alpha, mixBlendMode: 'screen', pointerEvents: 'none' }}>
            {/* The soft glow either side of the core. */}
            <div style={{ position: 'absolute', top: 0, height, left: cx - glowW / 2, width: glowW, background: 'linear-gradient(to right, rgba(255,255,255,0) 0%, rgba(255,255,255,0.10) 25%, rgba(255,255,255,0.55) 45%, rgba(255,255,255,0.55) 55%, rgba(255,255,255,0.10) 75%, rgba(255,255,255,0) 100%)' }} />
            {/* The white-hot core. */}
            <div style={{ position: 'absolute', top: 0, height, left: cx - coreW / 2, width: coreW, background: '#fff', boxShadow: `0 0 ${(coreW * 0.8).toFixed(0)}px ${(coreW * 0.3).toFixed(0)}px rgba(255,255,255,0.95)` }} />
          </div>
        )
      })}
      {p && p.flash > 0 && <AbsoluteFill style={{ background: '#fff', opacity: p.flash, mixBlendMode: 'screen' }} />}
    </AbsoluteFill>
  )
}
