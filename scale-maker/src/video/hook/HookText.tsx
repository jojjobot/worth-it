import { belowTitleBox, hookTextAt, type Hook } from '../../lib/hook'
import { WIDTH } from '../../lib/layout'
import { OUTLINE, SAFE } from './safe'

/** Bigger for a short question, smaller for a long one - so it stays on two or three lines. */
const sizeFor = (text: string) => Math.round(Math.min(92, Math.max(62, 92 - (text.length - 24) * 1.1)))

/** Hook option 2: the big question, upper third, from frame 1 for about 2.5 seconds. */
export function HookText({ hook, text, t }: { hook: Hook; text: string; t: number }) {
  const at = hookTextAt(hook, t)
  if (!at || !text) return null
  const size = sizeFor(text)
  return (
    <div style={{
      position: 'absolute', left: SAFE.side, width: WIDTH - 2 * SAFE.side, top: SAFE.upperThird + Math.max(0, belowTitleBox(hook)),
      textAlign: 'center', color: '#fff', fontSize: size, fontWeight: 900, lineHeight: 1.08, letterSpacing: -0.5,
      textShadow: OUTLINE, opacity: at.opacity, transform: `scale(${at.scale})`, transformOrigin: '50% 0',
    }}>
      {text}
    </div>
  )
}
