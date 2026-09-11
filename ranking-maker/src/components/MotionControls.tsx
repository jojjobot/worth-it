import { useProject } from '../state/ProjectContext'
import type { GapKind } from '../lib/types'

const BREAKS: { kind: GapKind; label: string; note: string }[] = [
  { kind: 'none', label: 'No break', note: 'One clip cuts straight into the next.' },
  { kind: 'freeze', label: 'Hold still', note: 'The last frame stays put for a beat, then the next clip starts.' },
  { kind: 'black', label: 'Go black', note: 'The picture drops to black. Your title and list stay on top.' },
  { kind: 'fade', label: 'Fade through black', note: 'The picture sinks to black and the next clip comes up out of it.' },
  { kind: 'zoomin', label: 'Zoom in', note: 'The last frame holds and creeps closer, so the next clip cuts in off a push.' },
  { kind: 'zoomout', label: 'Zoom out', note: 'The phone-edit whip - the picture rushes outward and goes soft, then the next clip opens wide and swooshes back to normal.' },
]

/** How the clips move, how they join, and how the video finishes. */
export function MotionControls() {
  const { style, updateStyle } = useProject()
  if (!style) return null

  const { motion, gap, ending } = style

  return (
    <>
      <div className="panel">
        <h2>A slow push into each clip</h2>
        <p className="hint">
          The picture creeps slowly bigger while a clip plays, so nothing ever sits perfectly
          still. The writing on top never moves - only the clip behind it.
        </p>

        <div className="field">
          <label htmlFor="push-amount">
            How much?
            <span className="sub"> A little goes a long way. All the way off costs nothing to make.</span>
          </label>
          <div className="slider-row">
            <input
              id="push-amount"
              type="range"
              min={0}
              max={0.3}
              step={0.01}
              value={motion.amount}
              onChange={(e) => updateStyle((s) => ({
                ...s, motion: { ...s.motion, amount: Number(e.target.value) },
              }))}
            />
            <span className="value">
              {motion.amount === 0 ? 'off' : `${Math.round(motion.amount * 100)}%`}
            </span>
          </div>
        </div>

        {motion.amount > 0 && (
          <div className="field" style={{ marginBottom: 0 }}>
            <label>Which way?</label>
            <div className="toggle">
              <button
                className="btn"
                aria-pressed={motion.mode === 'alternate'}
                onClick={() => updateStyle((s) => ({ ...s, motion: { ...s.motion, mode: 'alternate' } }))}
              >
                Alternate
              </button>
              <button
                className="btn"
                aria-pressed={motion.mode === 'in'}
                onClick={() => updateStyle((s) => ({ ...s, motion: { ...s.motion, mode: 'in' } }))}
              >
                Always in
              </button>
              <button
                className="btn"
                aria-pressed={motion.mode === 'out'}
                onClick={() => updateStyle((s) => ({ ...s, motion: { ...s.motion, mode: 'out' } }))}
              >
                Always out
              </button>
            </div>
            <p className="hint" style={{ marginTop: 8, marginBottom: 0 }}>
              {motion.mode === 'alternate'
                ? 'Pushes in on one clip and back out on the next, so it never feels mechanical.'
                : motion.mode === 'in'
                  ? 'Every clip slowly closes in.'
                  : 'Every clip slowly pulls back.'}
              {' '}Any single clip can be overruled on its own card above.
            </p>
          </div>
        )}
      </div>

      <div className="panel">
        <h2>The break between clips</h2>
        <p className="hint">
          A short beat between one clip and the next, instead of a hard cut. It gives the name
          on the side list a moment to be read before the next thing starts. Whichever you
          pick, only the picture moves - your title and list stay exactly where they are.
        </p>

        <div className="sounds">
          {BREAKS.map((b) => (
            <button
              key={b.kind}
              className="sound"
              aria-pressed={gap.kind === b.kind}
              onClick={() => updateStyle((s) => ({ ...s, gap: { ...s.gap, kind: b.kind } }))}
            >
              <span className="name">{b.label}</span>
              <span className="meta">{b.note}</span>
            </button>
          ))}
        </div>

        {gap.kind !== 'none' && (
          <div className="field" style={{ marginTop: 18, marginBottom: 0 }}>
            <label htmlFor="gap-seconds">
              How long is the break?
              <span className="sub"> Long enough to notice, short enough that nobody scrolls away.</span>
            </label>
            <div className="slider-row">
              <input
                id="gap-seconds"
                type="range"
                min={0.05}
                max={1.5}
                step={0.05}
                value={gap.seconds}
                onChange={(e) => updateStyle((s) => ({
                  ...s, gap: { ...s.gap, seconds: Number(e.target.value) },
                }))}
              />
              <span className="value">{gap.seconds.toFixed(2)}s</span>
            </div>
          </div>
        )}
      </div>

      <div className="panel">
        <h2>How it finishes</h2>
        <p className="hint">
          What happens once the last clip is over. Shorts play again on their own, so the end
          is really the join back to the beginning.
        </p>

        <div className="field">
          <div className="toggle">
            <button
              className="btn"
              aria-pressed={ending.mode === 'off'}
              onClick={() => updateStyle((s) => ({ ...s, ending: { ...s.ending, mode: 'off' } }))}
            >
              Just stop
            </button>
            <button
              className="btn"
              aria-pressed={ending.mode === 'hold'}
              onClick={() => updateStyle((s) => ({ ...s, ending: { ...s.ending, mode: 'hold' } }))}
            >
              Hold the last moment
            </button>
            <button
              className="btn"
              aria-pressed={ending.mode === 'loop'}
              onClick={() => updateStyle((s) => ({ ...s, ending: { ...s.ending, mode: 'loop' } }))}
            >
              Loop back to the start
            </button>
          </div>
          <p className="hint" style={{ marginTop: 8, marginBottom: 0 }}>
            {ending.mode === 'off'
              ? 'The video ends the instant the last clip does.'
              : ending.mode === 'hold'
                ? 'Freezes on the final frame, so your #1 lands and the whole list can be read.'
                : 'Puts the opening of the first clip on the end, so when it plays again you cannot see the join.'}
          </p>
        </div>

        {ending.mode !== 'off' && (
          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="ending-seconds">How long for?</label>
            <div className="slider-row">
              <input
                id="ending-seconds"
                type="range"
                min={0.2}
                max={2.5}
                step={0.1}
                value={ending.seconds}
                onChange={(e) => updateStyle((s) => ({
                  ...s, ending: { ...s.ending, seconds: Number(e.target.value) },
                }))}
              />
              <span className="value">{ending.seconds.toFixed(1)}s</span>
            </div>
          </div>
        )}
      </div>
    </>
  )
}
