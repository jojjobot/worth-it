import { MAX_OPENER } from '../lib/playback'
import type { OpenerStyle } from '../lib/types'
import { useProject } from '../state/ProjectContext'

type Props = {
  value: OpenerStyle
  onChange: (patch: Partial<OpenerStyle>) => void
}

const SIDES: { from: OpenerStyle['from']; label: string }[] = [
  { from: 'below', label: 'From below' },
  { from: 'above', label: 'From above' },
  { from: 'left', label: 'From the left' },
  { from: 'right', label: 'From the right' },
]

/**
 * The ring or arrow over the first second of the video - the thing that stops the scroll.
 *
 * Where it goes is set by tapping a little picture of the screen rather than by dragging two
 * sliders about, because "there" is the only way anybody thinks about it.
 */
export function OpenerControls({ value, onChange: change }: Props) {
  const { jumpToClip } = useProject()

  // The mark only exists over the opening, so every change here takes the preview back
  // there - otherwise you would be setting up something you cannot see.
  const onChange = (patch: Partial<OpenerStyle>) => {
    change(patch)
    jumpToClip(0)
  }

  function placeFrom(event: React.MouseEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect()
    const x = (event.clientX - box.left) / box.width
    const y = (event.clientY - box.top) / box.height
    onChange({
      x: Number(Math.max(0.04, Math.min(0.96, x)).toFixed(3)),
      y: Number(Math.max(0.04, Math.min(0.96, y)).toFixed(3)),
    })
  }

  return (
    <div className="panel">
      <h2>Grab the eye in the first second</h2>
      <p className="hint">
        A ring drawn round something, or an arrow pointing at it, over the opening of the
        video. It is there for the first second or so and then gone - long enough to say
        "look at THIS", short enough not to sit on top of your clip.
      </p>

      <div className="field">
        <div className="toggle">
          <button className="btn" aria-pressed={value.show} onClick={() => onChange({ show: true })}>
            Use one
          </button>
          <button className="btn" aria-pressed={!value.show} onClick={() => onChange({ show: false })}>
            No thanks
          </button>
        </div>
      </div>

      {value.show && (
        <>
          <div className="field">
            <label>Which one?</label>
            <div className="toggle">
              <button
                className="btn"
                aria-pressed={value.kind === 'circle'}
                onClick={() => onChange({ kind: 'circle' })}
              >
                A ring round it
              </button>
              <button
                className="btn"
                aria-pressed={value.kind === 'arrow'}
                onClick={() => onChange({ kind: 'arrow' })}
              >
                An arrow at it
              </button>
            </div>
          </div>

          <div className="field">
            <label>
              Where?
              <span className="sub"> Tap the spot in your clip that it should point at.</span>
            </label>
            <div className="place">
              <div className="place-screen" onClick={placeFrom} role="presentation">
                <span className="place-dot" style={{ left: `${value.x * 100}%`, top: `${value.y * 100}%` }} />
              </div>
              <p className="hint" style={{ margin: 0 }}>
                This little screen is your video, the right way up. Changing anything here
                takes the preview back to the opening, which is the only place the mark lives
                - so you are always looking at what you are setting up.
              </p>
            </div>
          </div>

          {value.kind === 'arrow' && (
            <div className="field">
              <label>Which way does it come in from?</label>
              <div className="toggle">
                {SIDES.map((side) => (
                  <button
                    key={side.from}
                    className="btn"
                    aria-pressed={value.from === side.from}
                    onClick={() => onChange({ from: side.from })}
                  >
                    {side.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="field">
            <label htmlFor="opener-size">How big?</label>
            <div className="slider-row">
              <input
                id="opener-size"
                type="range"
                min={0.15}
                max={0.9}
                step={0.01}
                value={value.size}
                onChange={(e) => onChange({ size: Number(e.target.value) })}
              />
              <span className="value">{Math.round(value.size * 100)}%</span>
            </div>
          </div>

          <div className="field">
            <label htmlFor="opener-thickness">How thick is the pen?</label>
            <div className="slider-row">
              <input
                id="opener-thickness"
                type="range"
                min={6}
                max={44}
                step={1}
                value={value.thickness}
                onChange={(e) => onChange({ thickness: Number(e.target.value) })}
              />
              <span className="value">{value.thickness}</span>
            </div>
          </div>

          <div className="field">
            <label htmlFor="opener-seconds">
              How long does it stay?
              <span className="sub"> It can never outlast your first clip.</span>
            </label>
            <div className="slider-row">
              <input
                id="opener-seconds"
                type="range"
                min={0.3}
                max={MAX_OPENER}
                step={0.1}
                value={value.seconds}
                onChange={(e) => onChange({ seconds: Number(e.target.value) })}
              />
              <span className="value">{value.seconds.toFixed(1)}s</span>
            </div>
          </div>

          <div className="field" style={{ marginBottom: 0 }}>
            <label>Colour</label>
            <div className="slider-row" style={{ flexWrap: 'wrap', gap: 18 }}>
              <label className="meta" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <input type="color" value={value.color} onChange={(e) => onChange({ color: e.target.value })} />
                The pen
              </label>
              <span className="meta">
                It is drawn with a black edge underneath, so it shows up on a bright clip too.
              </span>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
