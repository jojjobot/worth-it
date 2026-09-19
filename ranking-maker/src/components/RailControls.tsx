import { fitStyle } from '../lib/overlay'
import { useProject } from '../state/ProjectContext'
import type { RailStyle } from '../lib/types'

type Props = {
  value: RailStyle
  onChange: (patch: Partial<RailStyle>) => void
}

/** The countdown list down the side of the video. */
export function RailControls({ value, onChange }: Props) {
  const { style, title, subtitle, strapline, railEntries } = useProject()

  // What the list will ACTUALLY come out at, worked out by the same file that draws it.
  // With the fitting on, the sliders below are what it is allowed to do, not what it does
  // - so the settings have to say what it did, or you would be tuning blind.
  const fitted = style
    ? fitStyle(style, { title, subtitle, strapline, entries: railEntries }).rail
    : value
  const fittingNow = value.autoFit && value.show && railEntries.length > 0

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
            <label>
              How does it get its size?
              <span className="sub">
                {' '}This is the answer to "my title got longer and now everything has to be
                smaller".
              </span>
            </label>
            <div className="toggle">
              <button
                className="btn"
                aria-pressed={value.autoFit}
                onClick={() => onChange({ autoFit: true })}
              >
                Fit it to the screen for me
              </button>
              <button
                className="btn"
                aria-pressed={!value.autoFit}
                onClick={() => onChange({ autoFit: false })}
              >
                I'll set it myself
              </button>
            </div>
            {value.autoFit ? (
              <p className="hint" style={{ marginTop: 8, marginBottom: 0 }}>
                The list takes the biggest size that fits in the room your title leaves, and sits
                itself in the middle of it. Write a longer title and it re-fits as you type - the
                rows come closer together first, then the names get smaller, and the numbers
                themselves only shrink when there is nothing else left to give.
                {fittingNow && (
                  <>
                    {' '}
                    <strong>
                      Right now: numbers at {fitted.fontSize}, rows {fitted.spacing.toFixed(2)}{' '}
                      apart, names at {Math.round((fitted.nameScale ?? 0.6) * 100)}%.
                    </strong>
                  </>
                )}
                {value.autoFit && !railEntries.length && ' Add a clip to see what it picks.'}
              </p>
            ) : (
              <p className="hint" style={{ marginTop: 8, marginBottom: 0 }}>
                Every number below is used exactly as you set it, and stays put when the title
                changes.
              </p>
            )}
          </div>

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

          {value.autoFit ? (
            <div className="field">
              <label htmlFor="rail-cap">
                How big may the numbers get?
                <span className="sub">
                  {' '}The most it will ever use. It goes smaller by itself when the room runs out
                  {fittingNow && fitted.fontSize < value.maxFontSize
                    ? ` - today it is using ${fitted.fontSize}.`
                    : '.'}
                </span>
              </label>
              <div className="slider-row">
                <input
                  id="rail-cap"
                  type="range"
                  min={40}
                  max={150}
                  step={2}
                  value={value.maxFontSize}
                  onChange={(e) => onChange({ maxFontSize: Number(e.target.value) })}
                />
                <span className="value">{value.maxFontSize}</span>
              </div>
            </div>
          ) : (
            <>
              <div className="field">
                <label htmlFor="rail-size">How big are the numbers?</label>
                <div className="slider-row">
                  <input
                    id="rail-size"
                    type="range"
                    min={30}
                    max={150}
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
            </>
          )}

          <div className="field">
            <label htmlFor="rail-names">
              How big are the names?
              <span className="sub">
                {' '}Beside the numbers, as a share of them. Smaller names let a long name stay
                whole instead of being cut short with dots
                {fittingNow && Math.round((fitted.nameScale ?? 0.6) * 100) < Math.round(value.nameScale * 100)
                  ? ` - to fit yours in, it is using ${Math.round((fitted.nameScale ?? 0.6) * 100)}%.`
                  : '.'}
              </span>
            </label>
            <div className="slider-row">
              <input
                id="rail-names"
                type="range"
                min={0.3}
                max={1}
                step={0.02}
                value={value.nameScale}
                onChange={(e) => onChange({ nameScale: Number(e.target.value) })}
              />
              <span className="value">{Math.round(value.nameScale * 100)}%</span>
            </div>
          </div>

          <div className="field">
            <label htmlFor="rail-width">
              How wide may the list get?
              <span className="sub">
                {' '}Share of the screen the numbers and names may take before a name is cut
                short. The clip needs the rest.
              </span>
            </label>
            <div className="slider-row">
              <input
                id="rail-width"
                type="range"
                min={0.3}
                max={0.95}
                step={0.01}
                value={value.widthShare}
                onChange={(e) => onChange({ widthShare: Number(e.target.value) })}
              />
              <span className="value">{Math.round(value.widthShare * 100)}%</span>
            </div>
          </div>

          <div className="field">
            <label htmlFor="rail-spacing">
              How spread out?
              <span className="sub">
                {' '}The gap between one row and the next.
                {value.autoFit
                  ? ' The fitting squeezes it closer than this when the room runs short, never wider.'
                  : ''}
              </span>
            </label>
            <div className="slider-row">
              <input
                id="rail-spacing"
                type="range"
                min={1}
                max={3}
                step={0.05}
                value={value.spacing}
                onChange={(e) => onChange({ spacing: Number(e.target.value) })}
              />
              <span className="value">
                {value.spacing.toFixed(2)}
                {fittingNow && fitted.spacing < value.spacing - 0.001
                  ? ` -> ${fitted.spacing.toFixed(2)}`
                  : ''}
              </span>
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
