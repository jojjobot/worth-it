import { peekTextAt, type Hook } from '../../lib/hook'
import { captionTop, type Tour } from '../../lib/layout'
import { OUTLINE } from './safe'

/** Hook option 3's line ("…but let's start small"), where the caption will be, while the peek shows. */
export function PeekText({ hook, tour, t, fontSize }: { hook: Hook; tour: Tour; t: number; fontSize: number }) {
  const at = peekTextAt(hook, tour, t)
  if (!at || !hook.peekText.trim()) return null
  return (
    <div style={{
      position: 'absolute', left: 40, right: 40, top: captionTop(fontSize), textAlign: 'center',
      color: '#fff', fontSize: 58, fontWeight: 700, fontStyle: 'italic', textShadow: OUTLINE, opacity: at.opacity,
    }}>
      {hook.peekText}
    </div>
  )
}
