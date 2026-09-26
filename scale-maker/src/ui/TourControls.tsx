import type { Settings } from '../lib/api'

type Props = {
  settings: Settings
  onChange: (patch: Partial<Settings>) => void
  /** Seconds the tour takes with these settings, and the video's real length. */
  tourSeconds: number | null
  videoSeconds: number | null
  /** The last shot was asked for but would lose the smallest object. */
  finalSkipped: boolean
}

const secs = (s: number) => (s < 60 ? `${s.toFixed(1).replace(/\.0$/, '')} seconds` : `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`)

/**
 * How the camera travels. There is no length slider any more: the length comes from these,
 * and is shown as they change.
 */
export default function TourControls({ settings, onChange, tourSeconds, videoSeconds, finalSkipped }: Props) {
  return (
    <div className="controls">
      <label className="field wide">
        <span>Time on each object <b>{settings.holdSeconds.toFixed(1)} s</b></span>
        <input
          type="range" min={0.5} max={6} step={0.5} value={settings.holdSeconds}
          onChange={(e) => onChange({ holdSeconds: Number(e.target.value) })}
        />
      </label>
      <label className="field wide">
        <span>
          Travel speed <b>{settings.travelSpeed.toFixed(2).replace(/0$/, '')}x</b>
          {' '}<span className="muted">(bigger jumps always take longer than small ones)</span>
        </span>
        <input
          type="range" min={0.5} max={2} step={0.25} value={settings.travelSpeed}
          onChange={(e) => onChange({ travelSpeed: Number(e.target.value) })}
        />
      </label>
      <label className="check wide">
        <input type="checkbox" checked={settings.finalShot} onChange={(e) => onChange({ finalShot: e.target.checked })} />
        <span>
          <b>End on everything together</b> - a 3-second pull-back to the whole line-up after the biggest.
          {finalSkipped && <span className="warn-text"> Left out for this list: the smallest would be too small to see, so the video ends on the biggest.</span>}
        </span>
      </label>
      {tourSeconds !== null && videoSeconds !== null && (
        <p className="wide small">
          The video is <b>{secs(videoSeconds)}</b> long.
          {videoSeconds > tourSeconds + 0.05 && (
            <span className="muted"> The narration is longer than the tour ({secs(tourSeconds)}), so every object is held a little longer to fit it.</span>
          )}
        </p>
      )}
    </div>
  )
}
