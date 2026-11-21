import { AbsoluteFill, useCurrentFrame } from 'remotion'
import { FPS, HEIGHT, WIDTH } from '../../lib/layout'
import { HOOK_FONT } from './safe'

/**
 * The title card that plays BEFORE the video (settings.intro, today.txt `TITLE:`; 2026-11-21, the user: "before the video
 * even starts we make a big banner zoom in telling what the title of the video is and then it just starts").
 *
 * A full-width white bar with the title in heavy dark letters, on black with a soft blue glow behind it:
 *   - IN:   it flies at the viewer from far away - scale 0.12 -> 1 with a small overshoot, sharpening from a blur,
 *           while a yellow line (the banner's yellow) shoots out from the middle under it;
 *   - HOLD: it keeps pushing in, slowly (1 -> 1.05), so the card is never still;
 *   - OUT:  it zooms on PAST the camera (scale up to 5, fading) and the video starts on the next frame.
 * A " vs " in the title is set off in red. Everything comes from the frame number, so preview == export.
 */
export const INTRO = { in: 0.5, out: 0.32, from: 0.12, past: 5, fontSize: 116, yellow: '#f2d21b', vs: '#e8402f' }

const clamp01 = (u: number) => Math.min(1, Math.max(0, u))
/** Ease-out with a small overshoot past 1 before it settles. */
const backOut = (u: number) => { const c = 1.6; const v = u - 1; return 1 + (c + 1) * v * v * v + c * v * v }
const cubicIn = (u: number) => u * u * u

/** "JUPITER vs SATURN" -> JUPITER, then vs in red, then SATURN. Without a vs, the title as it is. */
function Title({ text }: { text: string }) {
  const parts = text.split(/(\s+vs\.?\s+)/i)
  return <>{parts.map((p, i) => (/^\s+vs\.?\s+$/i.test(p) ? <span key={i} style={{ color: INTRO.vs }}> VS </span> : <span key={i}>{p}</span>))}</>
}

export function IntroCard({ text, frames }: { text: string; frames: number }) {
  const t = useCurrentFrame() / FPS
  const total = frames / FPS
  const inU = clamp01(t / INTRO.in)
  const outU = clamp01((t - (total - INTRO.out)) / INTRO.out)
  const grow = INTRO.from + (1 - INTRO.from) * backOut(inU)
  const push = 1 + 0.05 * clamp01((t - INTRO.in) / Math.max(0.01, total - INTRO.in - INTRO.out))
  const scale = grow * push * (1 + (INTRO.past - 1) * cubicIn(outU))
  const opacity = clamp01(inU * 3) * (1 - cubicIn(outU))
  const blur = 14 * (1 - clamp01(inU * 1.6)) + 10 * outU
  const line = clamp01((t - INTRO.in * 0.55) / 0.4)
  return (
    <AbsoluteFill style={{ background: 'radial-gradient(ellipse at 50% 50%, #0d1a33 0%, #05070d 55%, #000 100%)' }}>
      <div style={{
        position: 'absolute', left: 0, width: WIDTH, top: HEIGHT * 0.42, transform: `translateY(-50%) scale(${scale.toFixed(4)})`,
        transformOrigin: '50% 50%', opacity, filter: blur > 0.3 ? `blur(${blur.toFixed(1)}px)` : undefined,
      }}>
        <div style={{
          width: WIDTH, boxSizing: 'border-box', padding: '34px 50px', background: '#fff', color: '#0b0d12', textAlign: 'center',
          fontFamily: HOOK_FONT, fontSize: INTRO.fontSize, fontWeight: 900, lineHeight: 1.05, letterSpacing: '0.02em',
          boxShadow: '0 0 60px rgba(120,170,255,0.35), 0 16px 40px rgba(0,0,0,0.6)', textTransform: 'uppercase',
        }}>
          <Title text={text} />
        </div>
        <div style={{ margin: '0 auto', height: 8, width: WIDTH * line, background: INTRO.yellow, boxShadow: `0 0 18px ${INTRO.yellow}` }} />
      </div>
    </AbsoluteFill>
  )
}
