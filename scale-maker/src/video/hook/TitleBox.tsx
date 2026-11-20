import { BAR_TRACK, barTopOf, TITLE_BOX, titleBoxAt, titleFor, titleLook, type Hook } from '../../lib/hook'
import { WIDTH } from '../../lib/layout'
import { HOOK_FONT } from './safe'

/** The title box: a small white box with dark writing that drops in from above and lifts back out. */
/**
 * The banner that stays (hook.barStays) comes in with its own little animation (2026-11-21, the user: "make a little animation
 * for the banner to come in"): the white bar opens out from the middle, the words settle in from wide letter spacing while
 * rising into place, and a thin yellow line - the planet names' yellow - draws in under the bar from the left. All from t, so
 * preview == export; done by BANNER_IN.line[1] s and still from then on.
 */
export const BANNER_IN = { bar: [0.05, 0.6], words: [0.3, 0.95], line: [0.55, 1.25], yellow: '#f2d21b' }
const ease = (t: number, a: number, b: number) => {
  const u = Math.min(1, Math.max(0, (t - a) / (b - a)))
  return 1 - Math.pow(1 - u, 3)
}
function StayingBanner({ hook, t }: { hook: Hook; t: number }) {
  const text = titleFor(hook)
  if (!text) return null
  const look = titleLook(hook)
  const bar = ease(t, BANNER_IN.bar[0], BANNER_IN.bar[1])
  const words = ease(t, BANNER_IN.words[0], BANNER_IN.words[1])
  const line = ease(t, BANNER_IN.line[0], BANNER_IN.line[1])
  if (bar <= 0) return null
  return (
    <div style={{ position: 'absolute', left: 0, width: WIDTH, top: barTopOf(hook), zIndex: 2 }}>
      <div style={{
        width: WIDTH, boxSizing: 'border-box', padding: `${look.padY}px ${TITLE_BOX.padX}px`, background: '#fff', color: '#0b0d12',
        boxShadow: '0 10px 30px rgba(0,0,0,0.45)', textAlign: 'center', transform: `scaleX(${bar.toFixed(4)})`, transformOrigin: '50% 50%',
        fontFamily: HOOK_FONT, fontSize: look.fontSize, fontWeight: 900, lineHeight: 1.1, overflow: 'hidden',
      }}>
        <div style={{
          opacity: words, transform: `translateY(${((1 - words) * 0.45 * look.fontSize).toFixed(1)}px)`,
          letterSpacing: `${(BAR_TRACK + (1 - words) * 0.3).toFixed(3)}em`, whiteSpace: 'nowrap',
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
