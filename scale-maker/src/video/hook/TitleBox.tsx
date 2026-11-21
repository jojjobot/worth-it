import { BAR_TRACK, barTopOf, TITLE_BOX, titleBoxAt, titleFor, titleLook, type Hook } from '../../lib/hook'
import { HEIGHT, WIDTH } from '../../lib/layout'
import { HOOK_FONT } from './safe'

/** The title box: a small white box with dark writing that drops in from above and lifts back out. */
/**
 * The banner that stays (hook.barStays) comes in with its own little animation (2026-11-21, the user: "make a little animation
 * for the banner to come in"): the white bar opens out from the middle, the words settle in from wide letter spacing while
 * rising into place, and a thin yellow line - the planet names' yellow - draws in under the bar from the left. All from t, so
 * preview == export; done by BANNER_IN.line[1] s and still from then on.
 */
export const BANNER_IN = { bar: [0.05, 0.6], words: [0.3, 0.95], line: [0.55, 1.25], yellow: '#f2d21b' }
/**
 * hook.bannerBig (2026-11-22, the universe-to-atom video, the user: "a little animation of the title coming in and then we
 * start going"): the same banner opens BIG in the middle of the picture, holds a moment, then glides up and shrinks into
 * its place at the top, and only then draws its yellow line. Seconds; `scale` and `y` (share of the height) where it opens.
 * The first hold must outlast `line[1]` or the first slide starts under it.
 */
export const BANNER_BIG = { bar: [0.1, 0.7], words: [0.35, 1.05], move: [1.35, 2.05], line: [1.95, 2.55], scale: 1.1, y: 0.4 }
const inOut = (t: number, a: number, b: number) => {
  const u = Math.min(1, Math.max(0, (t - a) / (b - a)))
  return u * u * (3 - 2 * u)
}
const ease = (t: number, a: number, b: number) => {
  const u = Math.min(1, Math.max(0, (t - a) / (b - a)))
  return 1 - Math.pow(1 - u, 3)
}
function StayingBanner({ hook, t }: { hook: Hook; t: number }) {
  const text = titleFor(hook)
  if (!text) return null
  const look = titleLook(hook)
  const big = !!hook.bannerBig
  const at = big ? BANNER_BIG : BANNER_IN
  const bar = ease(t, at.bar[0], at.bar[1])
  const words = ease(t, at.words[0], at.words[1])
  const line = ease(t, at.line[0], at.line[1])
  if (bar <= 0) return null
  // Big: opens at BANNER_BIG.y down the picture, BANNER_BIG.scale times its size, then moves up into place.
  const m = big ? inOut(t, BANNER_BIG.move[0], BANNER_BIG.move[1]) : 1
  const top = barTopOf(hook)
  const dy = (HEIGHT * BANNER_BIG.y - top) * (1 - m)
  const k = 1 + (BANNER_BIG.scale - 1) * (1 - m)
  return (
    <div style={{ position: 'absolute', left: 0, width: WIDTH, top, zIndex: 2, transform: big ? `translateY(${dy.toFixed(1)}px) scale(${k.toFixed(4)})` : undefined, transformOrigin: '50% 0' }}>
      <div style={{
        width: WIDTH, boxSizing: 'border-box', padding: `${look.padY}px ${TITLE_BOX.padX}px`, background: '#fff', color: '#0b0d12',
        boxShadow: '0 10px 30px rgba(0,0,0,0.45)', textAlign: 'center', transform: `scaleX(${bar.toFixed(4)})`, transformOrigin: '50% 50%',
        fontFamily: HOOK_FONT, fontSize: look.fontSize, fontWeight: 900, lineHeight: 1.1, overflow: 'hidden',
      }}>
        <div style={{
          opacity: words, transform: `translateY(${((1 - words) * 0.45 * look.fontSize).toFixed(1)}px)`,
          letterSpacing: `${(BAR_TRACK + (1 - words) * (big ? 0.12 : 0.3)).toFixed(3)}em`, whiteSpace: 'nowrap',
        }}>
          {text}
        </div>
      </div>
      <div style={{ height: 5, width: WIDTH * line, background: BANNER_IN.yellow, boxShadow: `0 0 12px ${BANNER_IN.yellow}` }} />
    </div>
  )
}

export function TitleBox({ hook, t, still = false }: { hook: Hook; t: number; still?: boolean }) {
  if (hook.barStays) return <StayingBanner hook={hook} t={t} />
  const at = titleBoxAt(hook, t, still)
  const text = titleFor(hook)
  if (!at || !text) return null
  return (
    <div style={{ position: 'absolute', left: 0, width: WIDTH, top: barTopOf(hook), zIndex: 2, transform: `translateY(${(-at.y).toFixed(1)}px)` }}>
      {/* White all the way up to the top of the picture: the box stays where it hangs, nothing black above it.
          400 px more than needed, or the drop's overshoot opened a black strip along the top edge. */}
      {!hook.barStays && <div style={{ position: 'absolute', left: 0, width: WIDTH, bottom: 'calc(100% - 1px)', height: barTopOf(hook) + 400, background: '#fff' }} />}
      <div style={{
        width: WIDTH, boxSizing: 'border-box', padding: `${titleLook(hook).padY}px ${TITLE_BOX.padX}px`, background: '#fff', color: '#0b0d12',
        boxShadow: '0 10px 30px rgba(0,0,0,0.45)', textAlign: 'center',
        fontFamily: HOOK_FONT, fontSize: titleLook(hook).fontSize, fontWeight: 900, lineHeight: 1.1, letterSpacing: `${BAR_TRACK}em`,
      }}>
        {text}
      </div>
    </div>
  )
}
