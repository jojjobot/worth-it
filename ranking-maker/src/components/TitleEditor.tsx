import { useState } from 'react'
import { fitStyle } from '../lib/overlay'
import { useProject } from '../state/ProjectContext'
import { StyleControls } from './StyleControls'
import { TitleBoxControls } from './TitleBoxControls'
import { RailControls } from './RailControls'
import { TemplatePanel } from './TemplatePanel'
import { OpenerControls } from './OpenerControls'
import { ProvenLook } from './ProvenLook'

/**
 * The colours the big ranking channels actually use on a title: white writing with one or
 * two words picked out. Any other colour is a click away, this is just the quick row.
 */
const SWATCHES = [
  { color: '#ffd400', name: 'Yellow' },
  { color: '#ff2d2d', name: 'Red' },
  { color: '#00b3ff', name: 'Blue' },
  { color: '#4ce1b6', name: 'Green' },
  { color: '#ff8a00', name: 'Orange' },
  { color: '#ff45c8', name: 'Pink' },
]

/** Step 3. The writing that sits across the whole video. */
export function TitleEditor() {
  const {
    title, setTitle, titleColors, setTitleColors, paintWords,
    subtitle, setSubtitle, strapline, setStrapline, style, updateStyle, railEntries,
  } = useProject()
  const [picked, setPicked] = useState<number[]>([])
  const [custom, setCustom] = useState('#ffd400')

  if (!style) return null

  const words = title.split(/\s+/).filter(Boolean)
  // The size the title is really drawn at once it has been fitted to the screen - asked of
  // the same file that draws it, so the panel can never claim one number and the video show
  // another.
  const fittedTitleSize = fitStyle(style, {
    title, subtitle, strapline, entries: railEntries,
  }).title.fontSize

  function togglePick(index: number) {
    setPicked((prev) => (prev.includes(index) ? prev.filter((w) => w !== index) : [...prev, index]))
  }

  function paint(color: string | null) {
    if (!picked.length) return
    paintWords(picked, color)
    setPicked([])
  }

  return (
    <>
      <ProvenLook />

      <TemplatePanel />

      <div className="panel">
        <h2>Your title</h2>
        <p className="hint">This stays on screen for the whole video.</p>

        <div className="field">
          <label htmlFor="title">What should it say?</label>
          <input
            id="title"
            className="text-input"
            value={title}
            placeholder="RANKING THE CRAZIEST POOL MOMENTS"
            onChange={(e) => {
              setTitle(e.target.value)
              // Words that no longer exist should not keep a colour nobody can see.
              const count = e.target.value.split(/\s+/).filter(Boolean).length
              setTitleColors(
                Object.fromEntries(
                  Object.entries(titleColors).filter(([index]) => Number(index) < count),
                ),
              )
              setPicked((prev) => prev.filter((w) => w < count))
            }}
          />
        </div>

        {words.length > 0 && (
          <div className="field" style={{ marginBottom: 0 }}>
            <label>
              Paint your words
              <span className="sub">
                {' '}Tap the words you want to colour, then pick a colour. Most ranking videos
                pick out one or two.
              </span>
            </label>
            <div className="words">
              {words.map((word, i) => (
                <button
                  key={`${word}-${i}`}
                  className="word"
                  aria-pressed={picked.includes(i)}
                  style={{ color: titleColors[String(i)] || undefined }}
                  onClick={() => togglePick(i)}
                >
                  {word}
                </button>
              ))}
            </div>

            <div className="swatches">
              {SWATCHES.map((s) => (
                <button
                  key={s.color}
                  className="swatch"
                  title={s.name}
                  aria-label={s.name}
                  disabled={!picked.length}
                  style={{ background: s.color }}
                  onClick={() => paint(s.color)}
                />
              ))}
              <label className="swatch custom" title="Any other colour">
                <input
                  type="color"
                  value={custom}
                  disabled={!picked.length}
                  onChange={(e) => { setCustom(e.target.value); paint(e.target.value) }}
                />
              </label>
              <button className="btn small ghost" disabled={!picked.length} onClick={() => paint(null)}>
                Back to plain
              </button>
            </div>
            <p className="hint" style={{ marginTop: 8, marginBottom: 0 }}>
              {picked.length
                ? `${picked.length} word${picked.length === 1 ? '' : 's'} chosen - now pick a colour.`
                : 'Tap a word above to choose it.'}
            </p>
          </div>
        )}
      </div>

      <div className="panel">
        <h2>The line underneath</h2>
        <p className="hint">
          The small teaser under the title - "last one is insane", "wait for number 1". It is
          what makes somebody stay past the first clip.
        </p>
        <div className="field">
          <div className="toggle">
            <button
              className="btn"
              aria-pressed={style.subtitle.show}
              onClick={() => updateStyle((s) => ({ ...s, subtitle: { ...s.subtitle, show: true } }))}
            >
              Show this line
            </button>
            <button
              className="btn"
              aria-pressed={!style.subtitle.show}
              onClick={() => updateStyle((s) => ({ ...s, subtitle: { ...s.subtitle, show: false } }))}
            >
              Hide it
            </button>
          </div>
        </div>
        {style.subtitle.show && (
          <>
            <div className="field">
              <label htmlFor="subtitle">What should it say?</label>
              <input
                id="subtitle"
                className="text-input"
                value={subtitle}
                maxLength={60}
                placeholder="the last one is insane"
                onChange={(e) => setSubtitle(e.target.value)}
              />
            </div>
            <StyleControls
              idPrefix="subtitle"
              value={style.subtitle}
              sizeRange={[28, 110]}
              onChange={(patch) => updateStyle((s) => ({ ...s, subtitle: { ...s.subtitle, ...patch } }))}
            />
          </>
        )}
      </div>

      <div className="panel">
        <h2>The line along the bottom</h2>
        <p className="hint">
          A small line that sits there all the way through - "don't try this at home", or your
          channel name. Keep it low and quiet; it is not meant to compete with the clip.
        </p>
        <div className="field">
          <div className="toggle">
            <button
              className="btn"
              aria-pressed={style.strap.show}
              onClick={() => updateStyle((s) => ({ ...s, strap: { ...s.strap, show: true } }))}
            >
              Show this line
            </button>
            <button
              className="btn"
              aria-pressed={!style.strap.show}
              onClick={() => updateStyle((s) => ({ ...s, strap: { ...s.strap, show: false } }))}
            >
              Hide it
            </button>
          </div>
        </div>
        {style.strap.show && (
          <>
            <div className="field">
              <label htmlFor="strapline">What should it say?</label>
              <input
                id="strapline"
                className="text-input"
                value={strapline}
                maxLength={60}
                placeholder="DON'T TRY THIS AT HOME"
                onChange={(e) => setStrapline(e.target.value)}
              />
            </div>
            <StyleControls
              idPrefix="strap"
              value={style.strap}
              sizeRange={[22, 90]}
              onChange={(patch) => updateStyle((s) => ({ ...s, strap: { ...s.strap, ...patch } }))}
            />
          </>
        )}
      </div>

      <div className="panel">
        <h2>How the title looks</h2>
        <p className="hint">These settings are remembered for your next video too.</p>

        <div className="field">
          <label>
            When the title is too long
            <span className="sub">
              {' '}The one that decides whether a longer title costs you the rest of the video.
            </span>
          </label>
          <div className="toggle">
            <button
              className="btn"
              aria-pressed={style.titleFit.on}
              onClick={() => updateStyle((s) => ({ ...s, titleFit: { ...s.titleFit, on: true } }))}
            >
              Shrink it to fit
            </button>
            <button
              className="btn"
              aria-pressed={!style.titleFit.on}
              onClick={() => updateStyle((s) => ({ ...s, titleFit: { ...s.titleFit, on: false } }))}
            >
              Leave it the size I set
            </button>
          </div>
          <p className="hint" style={{ marginTop: 8, marginBottom: 0 }}>
            {style.titleFit.on ? (
              <>
                A title that will not fit on {style.titleFit.maxLines}{' '}
                {style.titleFit.maxLines === 1 ? 'line' : 'lines'} is drawn smaller, and the black
                band grows to hold it - so it can never run over your clip, and the list down the
                side re-fits underneath by itself. It is only ever made smaller than the size
                below, never bigger.
                {fittedTitleSize !== style.title.fontSize && (
                  <>
                    {' '}<strong>Yours is being drawn at {fittedTitleSize}.</strong>
                  </>
                )}
              </>
            ) : (
              <>
                The title stays at the size below however long it gets, wrapping onto as many
                lines as it needs - which is what pushes it over the black band and over your
                clip.
              </>
            )}
          </p>
        </div>

        {style.titleFit.on && (
          <div className="field">
            <label>
              How many lines may it use?
              <span className="sub"> Before it starts getting smaller.</span>
            </label>
            <div className="toggle">
              {[1, 2, 3].map((lines) => (
                <button
                  key={lines}
                  className="btn"
                  aria-pressed={style.titleFit.maxLines === lines}
                  onClick={() => updateStyle((s) => ({ ...s, titleFit: { ...s.titleFit, maxLines: lines } }))}
                >
                  {lines === 1 ? 'One line' : `${lines} lines`}
                </button>
              ))}
            </div>
          </div>
        )}

        <StyleControls
          idPrefix="title"
          value={style.title}
          onChange={(patch) => updateStyle((s) => ({ ...s, title: { ...s.title, ...patch } }))}
        />
      </div>

      <TitleBoxControls
        value={style.titleBox}
        grows={style.titleFit.on}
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

      <div className="panel">
        <h2>The cold open</h2>
        <p className="hint" style={{ margin: 0 }}>
          The few seconds in front of the video - the picture scrambled, this title sharp
          over it, and the hook read out. It is set up on the <strong>Voice</strong> step,
          with the hook it is built round.
        </p>
      </div>

      <OpenerControls
        value={style.opener}
        onChange={(patch) => updateStyle((s) => ({ ...s, opener: { ...s.opener, ...patch } }))}
      />
    </>
  )
}
