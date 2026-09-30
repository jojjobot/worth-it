import { teaseAt, type Hook } from '../../lib/hook'
import { WIDTH } from '../../lib/layout'
import { OUTLINE, SAFE } from './safe'

/** Hook option 7: "the last one is insane", upper third, for 1.5 s around the halfway point. */
export function TeaseText({ hook, t, videoSeconds }: { hook: Hook; t: number; videoSeconds: number }) {
  const at = teaseAt(hook, t, videoSeconds)
  if (!at || !hook.teaseText.trim()) return null
  return (
    <div style={{
      position: 'absolute', left: SAFE.side, width: WIDTH - 2 * SAFE.side, top: SAFE.upperThird, textAlign: 'center',
      color: '#fff', fontSize: 60, fontWeight: 800, textShadow: OUTLINE, opacity: at.opacity,
      transform: `translateY(${(1 - at.opacity) * 16}px)`,
    }}>
      {hook.teaseText}
    </div>
  )
}
