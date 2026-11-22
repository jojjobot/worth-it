import type { ReactNode } from 'react'
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion'

/**
 * The drop hit (settings.dropHit, today.txt `DROP: 17.0`; 2026-11-22, the user, on Kordhell's "Murder In My Mind": "after
 * the big beat drop there should be a special effect for the camera ... some kind of line flying vertically over the screen
 * which shoots it forward, to highlight the big drop"). At each time given (song seconds = video seconds, the song starts
 * at 0):
 *  - a bright line flies DOWN the whole screen (`sweep` s), a soft trail behind it,
 *  - as it passes the middle the whole picture is SHOT FORWARD: a quick push-in to `punch` x, settling back over `settle` s,
 *  - a white flash and zoom streaks rushing out from the centre.
 * Everything is worked out from the frame number, so preview == export. The push-in scales the whole finished picture for a
 * moment - sizes on screen stay in proportion to each other, and it is back at 1 within `settle` s.
 */
export const DROP_HIT = {
  /** The line starts this long BEFORE the drop, so it is crossing the middle on the hit. */
  lead: 0.12,
  sweep: 0.24,
  /** The line: core height, glow height, colour of the glow. */
  core: 10, glow: 120, tint: '120, 220, 255',
  punch: 1.09, punchIn: 0.07, settle: 0.6,
  flash: 0.38, flashFade: 0.08,
  streaks: 34, streakTime: 0.5,
}

/** 0 before / after, the strength of each part at `t` seconds from the drop. */
export function dropHitAt(t: number) {
  const d = DROP_HIT
  const lineU = (t + d.lead) / d.sweep
  const line = lineU >= 0 && lineU <= 1.15 ? lineU : null
  let push = 0
  if (t >= 0 && t < d.punchIn) push = t / d.punchIn
  else if (t >= d.punchIn && t < d.punchIn + d.settle) {
    const u = (t - d.punchIn) / d.settle
    push = Math.pow(1 - u, 3)
  }
  const flash = t >= 0 ? d.flash * Math.exp(-t / d.flashFade) : 0
  const streak = t >= 0 && t < d.streakTime ? 1 - t / d.streakTime : 0
  return { line, scale: 1 + (d.punch - 1) * push, flash: flash < 0.004 ? 0 : flash, streak }
}

/** Fixed pseudo-random numbers, so every render draws the same streaks. */
const seeded = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}

export function DropHit({ at, children }: { at: number[]; children: ReactNode }) {
  const frame = useCurrentFrame()
  const { fps, width, height } = useVideoConfig()
  const t = frame / fps
  // The nearest drop that is (or is about to be) under way.
  const near = at.map((a) => t - a).filter((x) => x > -DROP_HIT.lead - 0.05 && x < DROP_HIT.settle + 0.2).sort((p, q) => Math.abs(p) - Math.abs(q))[0]
  if (near === undefined) return <>{children}</>
  const h = dropHitAt(near)
  const d = DROP_HIT
  const lineY = h.line !== null ? -d.glow + h.line * (height + 2 * d.glow) : null
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ transform: `scale(${h.scale.toFixed(4)})`, transformOrigin: '50% 50%' }}>{children}</AbsoluteFill>
      {h.streak > 0 && (
        <svg width={width} height={height} style={{ position: 'absolute', left: 0, top: 0, mixBlendMode: 'screen' }}>
          {Array.from({ length: d.streaks }, (_, i) => {
            const ang = seeded(i) * Math.PI * 2
            const out = 1 - h.streak // 0 -> 1 as they rush outwards
            const r0 = (0.18 + 0.25 * seeded(i + 50)) * height * (0.6 + out)
            const len = (0.12 + 0.2 * seeded(i + 90)) * height * h.streak
            const cx = width / 2, cy = height / 2
            return (
              <line key={i} x1={cx + Math.cos(ang) * r0} y1={cy + Math.sin(ang) * r0} x2={cx + Math.cos(ang) * (r0 + len)} y2={cy + Math.sin(ang) * (r0 + len)}
                stroke={`rgba(${d.tint}, ${(0.55 * h.streak).toFixed(3)})`} strokeWidth={2 + 3 * seeded(i + 7)} strokeLinecap="round" />
            )
          })}
        </svg>
      )}
      {lineY !== null && (
        <>
          {/* The trail above the line, fading upwards. */}
          <div style={{ position: 'absolute', left: 0, width, top: lineY - 420, height: 420, background: `linear-gradient(to bottom, rgba(${d.tint},0) 0%, rgba(${d.tint},0.18) 100%)`, mixBlendMode: 'screen' }} />
          {/* The glow round the line, then its white-hot core. */}
          <div style={{ position: 'absolute', left: 0, width, top: lineY - d.glow / 2, height: d.glow, background: `linear-gradient(to bottom, rgba(${d.tint},0) 0%, rgba(${d.tint},0.75) 50%, rgba(${d.tint},0) 100%)`, mixBlendMode: 'screen' }} />
          <div style={{ position: 'absolute', left: 0, width, top: lineY - d.core / 2, height: d.core, background: '#fff', boxShadow: `0 0 24px 6px rgba(255,255,255,0.9), 0 0 60px 20px rgba(${d.tint},0.7)` }} />
        </>
      )}
      {h.flash > 0 && <AbsoluteFill style={{ background: '#fff', opacity: h.flash, mixBlendMode: 'screen' }} />}
    </AbsoluteFill>
  )
}
