import type { BeatSync, Settings } from '../lib/api'
import { beatSeconds } from '../lib/layout'

type Props = {
  settings: Settings
  onChange: (patch: Partial<Settings>) => void
  /** The objects in the order they arrive. */
  names: string[]
  /** The name of the @zoomfrom body, if the list has one. */
  zoomName: string | null
}

/**
 * Beat sync: every object ARRIVES on a beat of a steady grid - a BPM and where beat 0 falls,
 * worked out by hand against the song (the music is added at upload, so no file is needed).
 * One beat number per object, in the order they arrive. Travel style only.
 */
export default function BeatSyncPanel({ settings, onChange, names, zoomName }: Props) {
  const b = settings.beatSync
  const set = (patch: Partial<BeatSync>) => onChange({ beatSync: { ...b, ...patch } })
  const slide = settings.moveStyle === 'slide'
  const arrivals = names.map((_, i) => b.arrivals[i] ?? (i === 0 ? 0 : (b.arrivals[i - 1] ?? 4 * (i - 1)) + 4))
  const setBeat = (i: number, v: number) => {
    const next = [...arrivals]
    next[i] = v
    set({ arrivals: next })
  }
  const bad = arrivals.findIndex((n, i) => i > 0 && n <= arrivals[i - 1])
  return (
    <div className="wide subsection" style={slide ? { opacity: 0.5 } : undefined}>
      <h3>Beat sync</h3>
      <label className="check">
        <input type="checkbox" checked={b.on && !slide} disabled={slide}
          onChange={(e) => set({ on: e.target.checked, arrivals })} />
        <span>
          <b>Every object arrives on a beat</b> - the travels and holds are fitted between the beats you pick.
          {slide && <i> (only with the travelling camera - the slide style keeps its own timing)</i>}
        </span>
      </label>
      {b.on && !slide && (
        <>
          <label className="field">
            <span>Tempo <b>{b.bpm} BPM</b> <span className="muted">- one beat every {(60 / b.bpm).toFixed(4)} s</span></span>
            <input type="number" min={30} max={300} step={0.01} value={b.bpm} onChange={(e) => Number(e.target.value) >= 30 && set({ bpm: Number(e.target.value) })} />
          </label>
          <label className="field">
            <span>Beat 0 falls at <b>{b.offset.toFixed(2)} s</b></span>
            <input type="number" min={0} max={10} step={0.01} value={b.offset} onChange={(e) => Number(e.target.value) >= 0 && set({ offset: Number(e.target.value) })} />
          </label>
          {zoomName && <p className="muted small">{zoomName} is on screen from the very first frame; the zoom into it lands on {names[0]}'s beat.</p>}
          <table className="small">
            <tbody>
              {names.map((n, i) => (
                <tr key={i}>
                  <td>{n}</td>
                  <td>beat <input type="number" min={0} max={2000} step={1} value={arrivals[i]} style={{ width: 70 }} onChange={(e) => setBeat(i, Number(e.target.value))} /></td>
                  <td className="muted">{beatSeconds(b.bpm, b.offset, arrivals[i]).toFixed(2)} s</td>
                </tr>
              ))}
            </tbody>
          </table>
          {bad > 0 && <p className="warn-text small">{names[bad]} must come on a later beat than {names[bad - 1]} - until then the tour keeps its own timing.</p>}
          <label className="check">
            <input type="checkbox" checked={b.end !== null} onChange={(e) => set({ end: e.target.checked ? 26 : null })} />
            <span><b>End the video at a set second</b> <span className="muted">- the last object's hold takes up the difference</span></span>
          </label>
          {b.end !== null && (
            <label className="field">
              <span>Video ends at <b>{b.end.toFixed(1)} s</b></span>
              <input type="number" min={1} max={180} step={0.1} value={b.end} onChange={(e) => Number(e.target.value) > 0 && set({ end: Number(e.target.value) })} />
            </label>
          )}
        </>
      )}
    </div>
  )
}
