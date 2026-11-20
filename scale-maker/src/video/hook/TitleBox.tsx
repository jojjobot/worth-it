import { BAR_TRACK, barTopOf, TITLE_BOX, titleBoxAt, titleFor, titleLook, type Hook } from '../../lib/hook'
import { WIDTH } from '../../lib/layout'
import { HOOK_FONT } from './safe'

/** The title box: a small white box with dark writing that drops in from above and lifts back out. */
export function TitleBox({ hook, t, still = false }: { hook: Hook; t: number; still?: boolean }) {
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
