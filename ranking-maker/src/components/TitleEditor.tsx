import { useProject } from '../state/ProjectContext'
import { StyleControls } from './StyleControls'
import { TitleBoxControls } from './TitleBoxControls'
import { RailControls } from './RailControls'

/** Step 3. The one line of writing that sits across the whole video. */
export function TitleEditor() {
  const { title, setTitle, highlightedWords, setHighlightedWords, style, updateStyle } = useProject()
  if (!style) return null

  const words = title.split(/\s+/).filter(Boolean)

  function toggleWord(index: number) {
    setHighlightedWords(
      highlightedWords.includes(index)
        ? highlightedWords.filter((w) => w !== index)
        : [...highlightedWords, index],
    )
  }

  return (
    <>
      <div className="panel">
        <h2>Your title</h2>
        <p className="hint">This stays on screen for the whole video.</p>

        <div className="field">
          <label htmlFor="title">What should it say?</label>
          <input
            id="title"
            className="text-input"
            value={title}
            placeholder="TOP 5 CRAZIEST POOL MOMENTS"
            onChange={(e) => {
              setTitle(e.target.value)
              const count = e.target.value.split(/\s+/).filter(Boolean).length
              setHighlightedWords(highlightedWords.filter((w) => w < count))
            }}
          />
        </div>

        {words.length > 0 && (
          <div className="field" style={{ marginBottom: 0 }}>
            <label>
              Make a word stand out
              <span className="sub"> Tap any word to colour it differently. Tap again to undo.</span>
            </label>
            <div className="words">
              {words.map((word, i) => (
                <button
                  key={`${word}-${i}`}
                  className="word"
                  aria-pressed={highlightedWords.includes(i)}
                  onClick={() => toggleWord(i)}
                >
                  {word}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="panel">
        <h2>How the title looks</h2>
        <p className="hint">These settings are remembered for your next video too.</p>
        <StyleControls
          idPrefix="title"
          value={style.title}
          showHighlightColour
          onChange={(patch) => updateStyle((s) => ({ ...s, title: { ...s.title, ...patch } }))}
        />
      </div>

      <TitleBoxControls
        value={style.titleBox}
        onChange={(patch) => updateStyle((s) => ({ ...s, titleBox: { ...s.titleBox, ...patch } }))}
      />

      <div className="panel">
        <h2>How the rank number looks</h2>
        <p className="hint">The big #5, #4, #3 badge on each clip.</p>
        <div className="field">
          <div className="toggle">
            <button
              className="btn"
              aria-pressed={style.badge.show}
              onClick={() => updateStyle((s) => ({ ...s, badge: { ...s.badge, show: true } }))}
            >
              Show the number
            </button>
            <button
              className="btn"
              aria-pressed={!style.badge.show}
              onClick={() => updateStyle((s) => ({ ...s, badge: { ...s.badge, show: false } }))}
            >
              Hide it
            </button>
          </div>
        </div>
        {style.badge.show && (
          <StyleControls
            idPrefix="badge"
            value={style.badge}
            sizeRange={[60, 260]}
            onChange={(patch) => updateStyle((s) => ({ ...s, badge: { ...s.badge, ...patch } }))}
          />
        )}
      </div>

      <RailControls
        value={style.rail}
        onChange={(patch) => updateStyle((s) => ({ ...s, rail: { ...s.rail, ...patch } }))}
      />
    </>
  )
}
