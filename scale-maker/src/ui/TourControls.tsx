import { useState } from 'react'
import type { Settings } from '../lib/api'
import { BUILT_IN, KEEP_CHOICES, lookOf, sameLook, settingsOf, type CameraLook } from '../lib/cameraLooks'

type Props = {
  settings: Settings
  onChange: (patch: Partial<Settings>) => void
  /** Seconds the tour takes with these settings, and the video's real length. */
  tourSeconds: number | null
  videoSeconds: number | null
  /** The last shot was asked for but would lose the smallest object. */
  finalTiny: boolean
}

const secs = (s: number) => (s < 60 ? `${s.toFixed(1).replace(/\.0$/, '')} seconds` : `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`)

/**
 * How the camera travels: a row of styles to pick from (the ready-made ones and your own),
 * then every setting underneath, and a way to save what you have as a style of your own.
 * The length comes from these and is shown as they change.
 */
export default function TourControls({ settings, onChange, tourSeconds, videoSeconds, finalTiny }: Props) {
  const [name, setName] = useState('')
  const now = lookOf(settings, '')
  const mine = settings.cameraLooks
  const pick = (l: CameraLook) => onChange(settingsOf(l))
  const active: (CameraLook & { about?: string }) | undefined = [...BUILT_IN, ...mine].find((l) => sameLook(l, now))
  const taken = name.trim() !== '' && [...BUILT_IN, ...mine].some((l) => l.name.toLowerCase() === name.trim().toLowerCase())

  const save = () => {
    const n = name.trim()
    if (!n) return
    // The same name again replaces that style rather than making a second one.
    const rest = mine.filter((l) => l.name.toLowerCase() !== n.toLowerCase())
    onChange({ cameraLooks: [...rest, lookOf(settings, n)] })
    setName('')
  }

  const slide = settings.moveStyle === 'slide'
  const brakes = ['', '', 'gentle', 'soft', 'strong', 'hard', 'very hard']

  return (
    <div className="controls">
      <div className="looks wide">
        {([['travel', 'Camera travels along the row'], ['slide', 'Slide in from the right']] as const).map(([v, label]) => (
          <div key={v} className={'look' + (settings.moveStyle === v ? ' on' : '')}>
            <button className="look-pick" onClick={() => onChange({ moveStyle: v })}>
              {label}{v === 'travel' && <span className="muted"> (the original)</span>}
            </button>
          </div>
        ))}
      </div>
      <p className="wide muted small">
        {slide
          ? 'Each object shoots in from the right and brakes to a stop in the middle; the one before slides out to the left. The zoom keeps pulling back so each new one lands big - and the one leaving shrinks next to it.'
          : 'The camera moves along all the objects lined up side by side.'}
      </p>

      {slide && (
        <>
          <label className="field wide">
            <span>Object size on arrival <b>{Math.round(settings.arriveFill * 100)}%</b> of the frame <span className="muted">- never over the caption</span></span>
            <input type="range" min={0.3} max={0.9} step={0.05} value={settings.arriveFill}
              onChange={(e) => onChange({ arriveFill: Number(e.target.value) })} />
          </label>
          <label className="field wide">
            <span>Slide time <b>{settings.slideSeconds.toFixed(1)} s</b></span>
            <input type="range" min={0.3} max={3} step={0.1} value={settings.slideSeconds}
              onChange={(e) => onChange({ slideSeconds: Number(e.target.value) })} />
          </label>
          <label className="field wide">
            <span>Time on each object <b>{settings.slideHold.toFixed(1)} s</b> <span className="muted">once it has stopped</span></span>
            <input type="range" min={0.3} max={6} step={0.1} value={settings.slideHold}
              onChange={(e) => onChange({ slideHold: Number(e.target.value) })} />
          </label>
          <label className="field wide">
            <span>Braking <b>{brakes[Math.round(settings.slideEase)]}</b> <span className="muted">- harder = faster at the edge, longer gliding to a stop</span></span>
            <input type="range" min={2} max={6} step={0.5} value={settings.slideEase}
              onChange={(e) => onChange({ slideEase: Number(e.target.value) })} />
          </label>
          <label className="check wide">
            <input type="checkbox" checked={settings.keepPrevious} onChange={(e) => onChange({ keepPrevious: e.target.checked })} />
            <span>
              <b>Keep the one before at the left edge</b> - so the two can be compared. Off: it speeds up and leaves the picture.
            </span>
          </label>
          <label className="check wide">
            <input type="checkbox" checked={settings.finalShot} onChange={(e) => onChange({ finalShot: e.target.checked })} />
            <span>
              <b>End on everything together</b> - all of them slide back into one line-up while the zoom pulls back.
              {finalTiny && <span className="muted"> For this list the smallest shrinks to nothing in that last shot - which shows just how much bigger the biggest is.</span>}
            </span>
          </label>
        </>
      )}

      {!slide && <>
      <div className="looks wide">
        {[...BUILT_IN, ...mine].map((l) => {
          const own = !BUILT_IN.includes(l as (typeof BUILT_IN)[number])
          return (
            <div key={(own ? 'mine:' : '') + l.name} className={'look' + (sameLook(l, now) ? ' on' : '')}>
              <button className="look-pick" onClick={() => pick(l)} title={'about' in l ? String(l.about) : 'One of your own'}>
                {l.name}
                {!own && l.name === BUILT_IN[0].name && <span className="muted"> (default)</span>}
              </button>
              {own && (
                <button className="look-x" aria-label={`Remove ${l.name}`} title="Remove this style"
                  onClick={() => onChange({ cameraLooks: mine.filter((m) => m !== l) })}>×</button>
              )}
            </div>
          )
        })}
      </div>
      <p className="wide muted small">
        {active ? ('about' in active ? active.about : 'One of your own styles.') : 'Your own mix - save it below to keep it.'}
      </p>

      <label className="field wide">
        <span>Keep in view on arrival</span>
        <select value={settings.keepInView} onChange={(e) => onChange({ keepInView: Number(e.target.value) })}>
          {KEEP_CHOICES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
        <span className="muted small">
          Keeping the smaller ones in the picture keeps the comparison on screen - but the new one then comes out
          smaller whenever they would not all fit.
        </span>
      </label>
      <label className="field wide">
        <span>Object size on arrival <b>{Math.round(settings.arriveFill * 100)}%</b> of the frame <span className="muted">- the rest is background</span></span>
        <input
          type="range" min={0.3} max={0.9} step={0.05} value={settings.arriveFill}
          onChange={(e) => onChange({ arriveFill: Number(e.target.value) })}
        />
      </label>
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
      <label className="field wide">
        <span>
          Slow drift while holding <b>{settings.drift ? settings.drift + '%' : 'off'}</b>{' '}
          <span className="muted">- a very slow push-in so the picture never looks frozen</span>
        </span>
        <input type="range" min={0} max={100} step={5} value={settings.drift}
          onChange={(e) => onChange({ drift: Number(e.target.value) })} />
      </label>
      <label className="check wide">
        <input type="checkbox" checked={settings.finalShot} onChange={(e) => onChange({ finalShot: e.target.checked })} />
        <span>
          <b>End on everything together</b> - a 3-second pull-back to the whole line-up after the biggest.
          {finalTiny && <span className="muted"> For this list the smallest shrinks to nothing in that last shot - which shows just how much bigger the biggest is.</span>}
        </span>
      </label>

      <div className="save-look wide">
        <input
          type="text" value={name} maxLength={40} placeholder="Name your style, e.g. My planets"
          onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') save() }}
        />
        <button className="btn" onClick={save} disabled={!name.trim() || BUILT_IN.some((l) => l.name.toLowerCase() === name.trim().toLowerCase())}>
          {taken && !BUILT_IN.some((l) => l.name.toLowerCase() === name.trim().toLowerCase()) ? 'Replace my style' : 'Save as my own style'}
        </button>
      </div>
      </>}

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
