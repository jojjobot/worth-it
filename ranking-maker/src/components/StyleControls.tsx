import type { TextStyle } from '../lib/types'

type Props = {
  value: TextStyle
  onChange: (patch: Partial<TextStyle>) => void
  /** Only the title lets you paint single words a second colour. */
  showHighlightColour?: boolean
  sizeRange?: [number, number]
  /** Keeps the labels pointing at the right slider when two of these are on screen. */
  idPrefix: string
}

/** The same set of look-and-feel controls, used by the title and by the captions. */
export function StyleControls({ value, onChange, showHighlightColour, sizeRange = [36, 170], idPrefix }: Props) {
  return (
    <>
      <div className="field">
        <label htmlFor={`${idPrefix}-size`}>
          How big is the writing?
          <span className="sub"> Bigger is easier to read on a phone.</span>
        </label>
        <div className="slider-row">
          <input
            id={`${idPrefix}-size`}
            type="range"
            min={sizeRange[0]}
            max={sizeRange[1]}
            step={2}
            value={value.fontSize}
            onChange={(e) => onChange({ fontSize: Number(e.target.value) })}
          />
          <span className="value">{value.fontSize}</span>
        </div>
      </div>

      <div className="field">
        <label>Colours</label>
        <div className="slider-row" style={{ flexWrap: 'wrap', gap: 18 }}>
          <label className="meta" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <input type="color" value={value.color} onChange={(e) => onChange({ color: e.target.value })} />
            Writing
          </label>
          {showHighlightColour && (
            <label className="meta" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <input
                type="color"
                value={value.highlightColor}
                onChange={(e) => onChange({ highlightColor: e.target.value })}
              />
              Highlighted words
            </label>
          )}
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

      <div className="field">
        <label htmlFor={`${idPrefix}-outline`}>
          How thick is the outline?
          <span className="sub"> The dark edge that keeps writing readable over a busy clip.</span>
        </label>
        <div className="slider-row">
          <input
            id={`${idPrefix}-outline`}
            type="range"
            min={0}
            max={26}
            step={1}
            value={value.outlineWidth}
            onChange={(e) => onChange({ outlineWidth: Number(e.target.value) })}
          />
          <span className="value">{value.outlineWidth === 0 ? 'none' : value.outlineWidth}</span>
        </div>
      </div>

      <div className="field">
        <label htmlFor={`${idPrefix}-pos`}>
          How far down the screen?
          <span className="sub"> Watch it move in the preview.</span>
        </label>
        <div className="slider-row">
          <input
            id={`${idPrefix}-pos`}
            type="range"
            min={0.05}
            max={0.95}
            step={0.01}
            value={value.y}
            onChange={(e) => onChange({ y: Number(e.target.value) })}
          />
          <span className="value">{Math.round(value.y * 100)}%</span>
        </div>
      </div>

      <div className="field" style={{ marginBottom: 0 }}>
        <label>Letters</label>
        <div className="toggle">
          <button className="btn" aria-pressed={value.allCaps} onClick={() => onChange({ allCaps: true })}>
            ALL CAPITALS
          </button>
          <button className="btn" aria-pressed={!value.allCaps} onClick={() => onChange({ allCaps: false })}>
            As I typed it
          </button>
        </div>
      </div>
    </>
  )
}
