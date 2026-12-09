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
 * `punch` x, settling over `settle` s) with a faint flash. Streaks and the strong flash were dropped (2026-11-22, "cleaner"). Everything from the frame number,
 * so preview == export. The push-in scales the finished picture for a moment; sizes stay in proportion to each other.
 */
export const DROP_HIT = {
  lead: 0.45, sweep: 0.4,
  /** The beam: its glow's full width and its core's, as shares of the frame width. */
  width: 0.3, core: 0.035,
  punch: 1.05, punchIn: 0.08, settle: 0.5,
  flash: 0.12, flashFade: 0.07,
}

/**
 * The beat kick (DROP: ... pulse:<seconds> glow:<colour>; 2026-12-09, the user: "a special effect or the planets should
 * switch on the beat drops ... to keep the emotion"). In the half second before the drop the picture goes dark and leans
 * back; on the drop it slams in (`drop` x) with a shake and a flash; after it every beat gives a small push and a glow of
 * the sky's colour round the edges, and every switch a bigger one. The push only ever enlarges, so no edge of the
 * picture can show, and the shake stays inside what the push adds.
 */
export const BEAT = { beat: 0.018, change: 0.055, drop: 0.12, fade: 0.16, dropFade: 0.3, shake: 0.28, dark: 0.6, build: 0.5, glow: 0.5, dropGlow: 1, flash: 0.45 }
export type Beat = { from: number; period: number; colour: string }

export function kickAt(now: number, beat: Beat, hits: Hit[]) {
  const b = BEAT, t = now - beat.from
  if (t < -b.build) return { scale: 1, x: 0, y: 0, dark: 0, glow: 0, flash: 0 }
  if (t < 0) return { scale: 1, x: 0, y: 0, dark: b.dark * Math.pow((t + b.build) / b.build, 1.6), glow: 0, flash: 0 }
  const since = t - Math.floor(t / beat.period + 1e-6) * beat.period
  let push = b.beat * Math.exp(-Math.max(0, since) / b.fade)
  let glow = b.glow * Math.exp(-Math.max(0, since) / (b.fade * 1.4))
  let shake = 0, flash = 0
  for (const h of hits) {
    const u = now - h.t
    if (u < 0 || u > 1.6) continue
    const e = Math.exp(-u / (h.big ? b.dropFade : b.fade * 1.3))
    push = Math.max(push, (h.big ? b.drop : b.change) * e)
    glow = Math.max(glow, (h.big ? b.dropGlow : 0.8) * e)
    shake = Math.max(shake, (h.big ? 1 : 0.5) * e)
    if (h.big) flash = Math.max(flash, b.flash * Math.exp(-u / 0.09))
  }
  // Half the push is spare picture on each side of 1080 px; the shake uses a share of it.
  const room = push * 540 * b.shake * shake
  return { scale: 1 + push, x: room * Math.sin(t * 71), y: room * Math.cos(t * 57), dark: 0, glow: glow < 0.01 ? 0 : glow, flash: flash < 0.004 ? 0 : flash }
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

/** The drop's own extra: the push forward and a faint flash. */
export function punchAt(t: number) {
  const d = DROP_HIT
  let push = 0
  if (t >= 0 && t < d.punchIn) push = t / d.punchIn
  else if (t >= d.punchIn && t < d.punchIn + d.settle) push = Math.pow(1 - (t - d.punchIn) / d.settle, 3)
  const flash = t >= 0 ? d.flash * Math.exp(-t / d.flashFade) : 0
  return { scale: 1 + (d.punch - 1) * push, flash: flash < 0.004 ? 0 : flash }
}

export function DropHit({ hits, beat, children }: { hits: Hit[]; beat?: Beat | null; children: ReactNode }) {
  const frame = useCurrentFrame()
  const { fps, width, height } = useVideoConfig()
  const now = frame / fps
  const d = DROP_HIT
  const near = hits.map((h) => ({ ...h, dt: now - h.t })).filter((h) => h.dt > -d.lead - 0.05 && h.dt < Math.max(d.sweep, h.big ? d.punchIn + d.settle : 0) + 0.05)
  const big = near.find((h) => h.big)
  const kick = beat ? kickAt(now, beat, hits) : null
  const p = kick ?? (big ? punchAt(big.dt) : null)
  // No light beam in the beat videos (2026-12-09, the user: it "feels forced").
  const beams = beat ? [] : near.map((h) => beamAt(h.dt)).filter((b): b is NonNullable<typeof b> => !!b)
  // The SAME elements at every frame (2026-11-22, the user: "the song doesn't need to stop for the switch thing ... less laggy"):
  // the first version returned the bare picture between hits and a wrapper during them, so React threw the picture away and
  // built it again at every hit - the music restarted and the 3D canvas reloaded. Now only styles change.
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ transform: p && p.scale !== 1 ? `${kick ? `translate(${kick.x.toFixed(2)}px, ${kick.y.toFixed(2)}px) ` : ''}scale(${p.scale.toFixed(4)})` : undefined, transformOrigin: '50% 50%' }}>{children}</AbsoluteFill>
      <AbsoluteFill style={{ pointerEvents: 'none' }}>
        {kick && beat && <AbsoluteFill style={{ opacity: kick.glow, background: `radial-gradient(ellipse 75% 62% at 50% 45%, ${beat.colour}00 62%, ${beat.colour}66 84%, ${beat.colour}cc 100%)` }} />}
        {kick && <AbsoluteFill style={{ background: '#000', opacity: kick.dark }} />}
        {beams.map((b, i) => {
          const glowW = d.width * width
          const coreW = Math.max(2, b.core * width)
          const cx = b.x * width
          return (
            <div key={i} style={{ position: 'absolute', top: 0, height, left: 0, width, opacity: b.alpha }}>
              {/* The soft glow either side of the core (plain alpha: no blend mode, cheap to draw). */}
              <div style={{ position: 'absolute', top: 0, height, left: cx - glowW / 2, width: glowW, background: 'linear-gradient(to right, rgba(255,255,255,0) 0%, rgba(255,255,255,0.08) 25%, rgba(255,255,255,0.45) 46%, rgba(255,255,255,0.45) 54%, rgba(255,255,255,0.08) 75%, rgba(255,255,255,0) 100%)' }} />
              {/* The white-hot core, its edge softened by a gradient rather than a big box-shadow. */}
              <div style={{ position: 'absolute', top: 0, height, left: cx - coreW, width: coreW * 2, background: 'linear-gradient(to right, rgba(255,255,255,0) 0%, #fff 30%, #fff 70%, rgba(255,255,255,0) 100%)' }} />
            </div>
          )
        })}
        {p && p.flash > 0 && <AbsoluteFill style={{ background: '#fff', opacity: p.flash }} />}
      </AbsoluteFill>
    </AbsoluteFill>
  )
}
