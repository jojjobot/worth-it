import { useState } from 'react'
import { seconds } from '../lib/format'
import { useProject } from '../state/ProjectContext'

/**
 * Ranking videos that travel sit between about fifteen seconds and a minute. This says
 * where yours is against a length you pick, and what each clip would have to be to hit it.
 */
const TARGETS = [15, 30, 60]

export function LengthMeter() {
  const { clips, timeline, style } = useProject()
  const [target, setTarget] = useState(30)

  if (!clips.length || !style) return null

  const clipTime = timeline.lengths.reduce((sum, len) => sum + len, 0)
  const breakTime = timeline.gaps.reduce((sum, len) => sum + len, 0)
  const share = Math.min(1, timeline.total / target)
  const over = timeline.total > target
  // The breaks and the ending are fixed, so only the clips themselves can give ground.
  const room = Math.max(0, target - breakTime - timeline.ending)
  const perClip = room / clips.length

  return (
    <div className="panel">
      <h2>How long it runs</h2>

      <div className="field">
        <label>Aiming for</label>
        <div className="toggle">
          {TARGETS.map((t) => (
            <button key={t} className="btn" aria-pressed={target === t} onClick={() => setTarget(t)}>
              {t} seconds
            </button>
          ))}
        </div>
      </div>

      <div className={`meter${over ? ' over' : ''}`}>
        <div className="fill" style={{ width: `${share * 100}%` }} />
      </div>

      <p className="hint" style={{ marginTop: 10 }}>
        <strong>{seconds(timeline.total)}</strong> in total
        {' - '}{seconds(clipTime)} of clips
        {breakTime > 0 && `, ${seconds(breakTime)} of breaks`}
        {timeline.ending > 0 && `, ${seconds(timeline.ending)} on the end`}.
        {' '}
        {over
          ? `That is ${seconds(timeline.total - target)} over ${target}.`
          : `That is ${seconds(target - timeline.total)} under ${target}.`}
      </p>

      <p className="hint" style={{ marginBottom: 0 }}>
        {perClip < 1
          ? `To land on ${target} seconds you would need clips of under a second each, which is `
            + 'too fast to read. Take a clip out, or aim longer.'
          : `To land on ${target} seconds, each of your ${clips.length} clips wants to be about `
            + `${seconds(perClip)} on screen.`}
      </p>
    </div>
  )
}
