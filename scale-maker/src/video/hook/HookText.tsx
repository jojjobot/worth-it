import { BAR_TRACK, HOOK_TEXT, hookBoxTop, hookTextAt, TITLE_BOX, type Hook } from '../../lib/hook'
import { WIDTH } from '../../lib/layout'
import { HOOK_FONT } from './safe'

/**
 * Hook option 2: the question in a small white box at the top. It falls in from above on frame 1,
 * stays, and lifts back out - gone after 2.5 s. With the Static opening it is already there on frame 0. Hangs under the title box when that shows.
 */
export function HookText({ hook, text, t, still = false }: { hook: Hook; text: string; t: number; still?: boolean }) {
  const at = hookTextAt(hook, t, text, still)
  if (!at || !text) return null
  return (
    <div style={{ position: 'absolute', left: 0, width: WIDTH, top: hookBoxTop(hook), zIndex: 1, transform: `translateY(${(-at.y).toFixed(1)}px)` }}>
      {/* White all the way up to the top of the picture (under the title box, when there is one). */}
      <div style={{ position: 'absolute', left: 0, width: WIDTH, bottom: 'calc(100% - 1px)', height: hookBoxTop(hook) + 400, background: '#fff' }} />
      <div style={{
        width: WIDTH, boxSizing: 'border-box', padding: `${HOOK_TEXT.padY}px ${HOOK_TEXT.padX}px`, background: '#fff', color: '#0b0d12',
        boxShadow: '0 10px 30px rgba(0,0,0,0.45)', textAlign: 'center',
        fontFamily: HOOK_FONT, fontSize: HOOK_TEXT.fontSize, fontWeight: 800, lineHeight: 1.1, letterSpacing: `${BAR_TRACK}em`,
      }}>
        {text}
      </div>
    </div>
  )
}
