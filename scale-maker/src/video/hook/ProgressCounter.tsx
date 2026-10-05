import { barsBottom, counterAt, COUNTER, type Hook } from '../../lib/hook'
import type { Tour } from '../../lib/layout'
import { SAFE } from './safe'

/** Hook option 4: "1 / 8" in the top-left corner, going up as each new object arrives. */
export function ProgressCounter({ hook, tour, t, question }: { hook: Hook; tour: Tour; t: number; question: string }) {
  const at = counterAt(hook, tour, t)
  if (!at) return null
  // Under the white bars when they are in use (they hang where it used to); the same place all video, so it never jumps.
  const bars = barsBottom(hook, question)
  const top = bars === null ? SAFE.top : bars + 24
  return (
    <div style={{
      position: 'absolute', left: 48, top, padding: '8px 22px', borderRadius: 40,
      background: 'rgba(0,0,0,0.45)', color: '#fff', fontSize: 44, fontWeight: 800,
      fontVariantNumeric: 'tabular-nums', letterSpacing: 1,
    }}>
      <span style={{ display: 'inline-block', color: '#ffd166', transform: `scale(${1 + COUNTER.pop * at.pop})` }}>{at.n}</span>
      <span style={{ opacity: 0.7 }}> / {at.of}</span>
    </div>
  )
}
