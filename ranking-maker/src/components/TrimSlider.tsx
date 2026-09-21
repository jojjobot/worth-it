import { useProject } from '../state/ProjectContext'
import { seconds } from '../lib/format'
import type { Clip } from '../lib/types'

const MIN_KEPT = 0.5 // never let a clip shrink below half a second

/**
 * Two sliders: where this clip should start, and where it should stop.
 *
 * `onChange` is for a clip that is NOT one of the countdown's - the one brought in for the
 * cold open lives outside the clip list, so it is changed through its own hand rather than
 * by id. Left out, it trims a clip of the video as it always did.
 */
export function TrimSlider({ clip, onChange }: {
  clip: Clip
  onChange?: (patch: Partial<Clip>) => void
}) {
  const { updateClip } = useProject()
  const step = 0.05
  const change = onChange ?? ((patch: Partial<Clip>) => updateClip(clip.id, patch))

  function setStart(value: number) {
    const start = Math.min(value, clip.trimEnd - MIN_KEPT)
    change({ trimStart: Math.max(0, start) })
  }

  function setEnd(value: number) {
    const end = Math.max(value, clip.trimStart + MIN_KEPT)
    change({ trimEnd: Math.min(clip.duration, end) })
  }

  const kept = clip.trimEnd - clip.trimStart

  return (
    <div className="trim">
      <div className="row">
        <label htmlFor={`start-${clip.id}`}>Starts at</label>
        <input
          id={`start-${clip.id}`}
          type="range"
          min={0}
          max={clip.duration}
          step={step}
          value={clip.trimStart}
          onChange={(e) => setStart(Number(e.target.value))}
        />
        <span className="value">{seconds(clip.trimStart)}</span>
      </div>
      <div className="row">
        <label htmlFor={`end-${clip.id}`}>Ends at</label>
        <input
          id={`end-${clip.id}`}
          type="range"
          min={0}
          max={clip.duration}
          step={step}
          value={clip.trimEnd}
          onChange={(e) => setEnd(Number(e.target.value))}
        />
        <span className="value">{seconds(clip.trimEnd)}</span>
      </div>
      <div className="kept">You are keeping {seconds(kept)} of this clip</div>
    </div>
  )
}
