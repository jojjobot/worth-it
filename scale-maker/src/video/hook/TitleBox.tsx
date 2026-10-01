import { TITLE_BOX, titleBoxAt, titleFor, type Hook } from '../../lib/hook'
import { WIDTH } from '../../lib/layout'
import { HOOK_FONT } from './safe'

/** The title box: a small white box with dark writing that drops in from above and lifts back out. */
export function TitleBox({ hook, t }: { hook: Hook; t: number }) {
  const at = titleBoxAt(hook, t)
  const text = titleFor(hook)
  if (!at || !text) return null
  return (
    <div style={{ position: 'absolute', left: 0, width: WIDTH, top: TITLE_BOX.top, display: 'flex', justifyContent: 'center', transform: `translateY(${(-at.y).toFixed(1)}px)` }}>
      <div style={{
        maxWidth: TITLE_BOX.maxWidth, padding: `${TITLE_BOX.padY}px ${TITLE_BOX.padX}px`, background: '#fff', color: '#0b0d12',
        borderRadius: 18, boxShadow: '0 10px 30px rgba(0,0,0,0.45)', textAlign: 'center',
        fontFamily: HOOK_FONT, fontSize: TITLE_BOX.fontSize, fontWeight: 900, lineHeight: 1.1, letterSpacing: -0.5,
      }}>
        {text}
      </div>
    </div>
  )
}
