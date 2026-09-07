import type { RailStyle } from '../lib/types'

type Props = {
  value: RailStyle
  onChange: (patch: Partial<RailStyle>) => void
}

/** The countdown list down the side of the video. */
export function RailControls({ value, onChange }: Props) {
  return (
    <div className="panel">
      <h2>The list down the side</h2>
      <p className="hint">
        Every number sits there for the whole video, and each clip's name appears next to its
        number the moment that clip starts. Type the names in step 4.
      </p>

      <div className="field">
        <div className="toggle">
          <button className="btn" aria-pressed={value.show} onClick={() => onChange({ show: true })}>
            Show the list
          </button>
          <button className="btn" aria-pressed={!value.show} onClick={() => onChange({ show: false })}>
            Hide it
          </button>
        </div>
      </div>

      {value.show && (
        <>
          <div className="field">
            <label>Which side?</label>
            <div className="toggle">
              <button className="btn" aria-pressed={value.side === 'left'} onClick={() => onChange({ side: 'left' })}>
                Left
              </button>
              <button className="btn" aria-pressed={value.side === 'right'} onClick={() => onChange({ side: 'right' })}>
                Right
              </button>
            </div>
          </div>

          <div className="field">
            <label>
              Which way round?
              <span className="sub"> Where the number 1 sits in the list.</span>
            </label>
            <div className="toggle">
              <button
                className="btn"
                aria-pressed={value.order === 'countup'}
                onClick={() => onChange({ order: 'countup' })}
              >
                1 at the top
              </button>
              <button
                className="btn"
                aria-pressed={value.order === 'countdown'}
                onClick={() => onChange({ order: 'countdown' })}
              >
                1 at the bottom
              </button>
            </div>
          </div>

          <div className="field">
            <label>
              Names already shown
              <span className="sub"> Keep them up, or show only the clip playing right now.</span>
            </label>
            <div className="toggle">
              <button
                className="btn"
                aria-pressed={value.keepRevealed}
                onClick={() => onChange({ keepRevealed: true })}
              >
                Keep them on screen
              </button>
              <button
                className="btn"
                aria-pressed={!value.keepRevealed}
                onClick={() => onChange({ keepRevealed: false })}
              >
                Only the one playing
              </button>
            </div>
          </div>

          <div className="field">
            <label htmlFor="rail-size">How big are the numbers?</label>
            <div className="slider-row">
              <input
                id="rail-size"
                type="range"
                min={30}
                max={120}
                step={2}
                value={value.fontSize}
                onChange={(e) => onChange({ fontSize: Number(e.target.value) })}
              />
              <span className="value">{value.fontSize}</span>
            </div>
          </div>

          <div className="field">
            <label htmlFor="rail-pos">
              How far down the screen?
              <span className="sub"> This is the middle of the list.</span>
            </label>
            <div className="slider-row">
              <input
                id="rail-pos"
                type="range"
                min={0.15}
                max={0.85}
                step={0.01}
                value={value.y}
                onChange={(e) => onChange({ y: Number(e.target.value) })}
              />
              <span className="value">{Math.round(value.y * 100)}%</span>
            </div>
          </div>

          <div className="field">
            <label htmlFor="rail-spacing">How spread out?</label>
            <div className="slider-row">
              <input
                id="rail-spacing"
                type="range"
                min={1}
                max={2.4}
                step={0.05}
                value={value.spacing}
                onChange={(e) => onChange({ spacing: Number(e.target.value) })}
              />
              <span className="value">{value.spacing.toFixed(2)}</span>
            </div>
          </div>

          <div className="field">
            <label htmlFor="rail-shade">
              Dark strip behind the list
              <span className="sub"> Keeps the numbers readable over a bright clip.</span>
            </label>
            <div className="slider-row">
              <input
                id="rail-shade"
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={value.panelOpacity}
                onChange={(e) => onChange({ panelOpacity: Number(e.target.value) })}
              />
              <span className="value">{value.panelOpacity === 0 ? 'none' : `${Math.round(value.panelOpacity * 100)}%`}</span>
            </div>
          </div>

          <div className="field">
            <label htmlFor="rail-outline">How thick is the outline?</label>
            <div className="slider-row">
              <input
                id="rail-outline"
                type="range"
                min={0}
                max={20}
                step={1}
                value={value.outlineWidth}
                onChange={(e) => onChange({ outlineWidth: Number(e.target.value) })}
              />
              <span className="value">{value.outlineWidth === 0 ? 'none' : value.outlineWidth}</span>
            </div>
          </div>

          <div className="field" style={{ marginBottom: 0 }}>
            <label>Colours</label>
            <div className="slider-row" style={{ flexWrap: 'wrap', gap: 18 }}>
              <label className="meta" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <input
                  type="color"
                  value={value.activeColor}
                  onChange={(e) => onChange({ activeColor: e.target.value })}
                />
                Playing now
              </label>
              <label className="meta" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <input type="color" value={value.color} onChange={(e) => onChange({ color: e.target.value })} />
                Still to come
              </label>
              <label className="meta" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <input
                  type="color"
                  value={value.nameColor}
                  onChange={(e) => onChange({ nameColor: e.target.value })}
                />
                Names
              </label>
              <label className="meta" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <input
                  type="color"
                  value={value.panelColor}
                  onChange={(e) => onChange({ panelColor: e.target.value })}
                />
                Strip
              </label>
              <label className="meta" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <input
                  type="color"
                  value={value.outlineColor}
                  onChange={(e) => onChange({ outlineColor: e.target.value })}
                />
                Outline
              </label>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
