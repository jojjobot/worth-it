import type { PanelStyle } from '../lib/types'

type Props = {
  value: PanelStyle
  onChange: (patch: Partial<PanelStyle>) => void
  /** Whether the title is fitting itself, in which case the height here is a minimum. */
  grows?: boolean
}

/** The solid block sitting behind the title, so the words read over any clip. */
export function TitleBoxControls({ value, onChange, grows = false }: Props) {
  return (
    <div className="panel">
      <h2>The block behind the title</h2>
      <p className="hint">
        A solid strip across the video with your title on top of it - the look most ranking
        videos use. It follows the title, so moving the title moves the block with it.
        {grows && ' With "shrink it to fit" on, the height below is a minimum: the block '
          + 'grows past it by itself when a title needs more room, and never less.'}
      </p>

      <div className="field">
        <div className="toggle">
          <button className="btn" aria-pressed={value.show} onClick={() => onChange({ show: true })}>
            Show the block
          </button>
          <button className="btn" aria-pressed={!value.show} onClick={() => onChange({ show: false })}>
            Hide it
          </button>
        </div>
      </div>

      {value.show && (
        <>
          <div className="field">
            <label htmlFor="box-width">
              How wide?
              <span className="sub"> All the way across, or a shorter bar in the middle.</span>
            </label>
            <div className="slider-row">
              <input
                id="box-width"
                type="range"
                min={0.2}
                max={1}
                step={0.01}
                value={value.width}
                onChange={(e) => onChange({ width: Number(e.target.value) })}
              />
              <span className="value">{Math.round(value.width * 100)}%</span>
            </div>
          </div>

          <div className="field">
            <label htmlFor="box-height">
              How tall?
              <span className="sub"> Make it tall enough that a two-line title still fits inside.</span>
            </label>
            <div className="slider-row">
              <input
                id="box-height"
                type="range"
                min={0.03}
                max={0.5}
                step={0.005}
                value={value.height}
                onChange={(e) => onChange({ height: Number(e.target.value) })}
              />
              <span className="value">{Math.round(value.height * 100)}%</span>
            </div>
          </div>

          <div className="field">
            <label htmlFor="box-fade">
              How solid?
              <span className="sub"> All the way up is properly black. Lower lets the clip show through.</span>
            </label>
            <div className="slider-row">
              <input
                id="box-fade"
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={value.opacity}
                onChange={(e) => onChange({ opacity: Number(e.target.value) })}
              />
              <span className="value">{Math.round(value.opacity * 100)}%</span>
            </div>
          </div>

          <div className="field">
            <label htmlFor="box-radius">
              Rounded corners
              <span className="sub"> Zero gives hard square corners.</span>
            </label>
            <div className="slider-row">
              <input
                id="box-radius"
                type="range"
                min={0}
                max={80}
                step={2}
                value={value.radius}
                onChange={(e) => onChange({ radius: Number(e.target.value) })}
              />
              <span className="value">{value.radius === 0 ? 'square' : value.radius}</span>
            </div>
          </div>

          <div className="field" style={{ marginBottom: 0 }}>
            <label>Colour</label>
            <div className="slider-row">
              <label className="meta" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <input type="color" value={value.color} onChange={(e) => onChange({ color: e.target.value })} />
                The block
              </label>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
