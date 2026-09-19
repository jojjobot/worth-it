import { INTRO_LEAD, INTRO_TAIL, MAX_INTRO } from '../lib/playback'
import type { IntroStyle } from '../lib/types'
import { useProject } from '../state/ProjectContext'
import { StyleControls } from './StyleControls'

type Props = {
  value: IntroStyle
  onChange: (patch: Partial<IntroStyle>) => void
}

/**
 * The cold open. A few seconds in front of the video where the picture is scrambled, the
 * title is the only thing you can read, and the voice says the hook - then the video
 * starts properly from its first frame.
 */
export function IntroControls({ value, onChange }: Props) {
  const { style, timeline, spoken, voiceHook } = useProject()

  const hook = spoken.lines.find((line) => line.part === 'hook') ?? null
  const voiceOn = !!style?.voice.on
  const written = voiceHook.trim().length > 0
  const running = timeline.intro

  const subs = (patch: Partial<IntroStyle['subs']>) =>
    onChange({ subs: { ...value.subs, ...patch } })

  return (
    <div className="panel">
      <h2>The intro before the video starts</h2>
      <p className="hint">
        A few seconds up front with the picture pixelated out, your title sharp across the
        top and the voice reading your hook over it. Then the video starts for real from its
        first frame - so the opening is seen twice, but only the first time is it scrambled
        and spoken over. It is the cold open the big ranking accounts use to buy themselves
        three seconds.
      </p>

      <div className="field">
        <div className="toggle">
          <button className="btn" aria-pressed={value.on} onClick={() => onChange({ on: true })}>
            Start with an intro
          </button>
          <button className="btn" aria-pressed={!value.on} onClick={() => onChange({ on: false })}>
            Straight into the video
          </button>
        </div>
      </div>

      {value.on && (
        <>
          {(!voiceOn || !written) && (
            <p className="problem" style={{ marginTop: 0 }}>
              {!written
                ? 'There is no hook written yet, so the intro would sit there in silence. '
                : 'The voice is switched off, so nothing would be said over the intro. '}
              Go to the <strong>Voice</strong> step and
              {!written ? ' write one (or pick a ready-made one).' : ' switch it on.'}
            </p>
          )}

          <div className="field">
            <label>
              What is behind it?
              <span className="sub"> Whatever it is, it is pixelated - this is what gets scrambled.</span>
            </label>
            <div className="toggle">
              <button
                className="btn"
                aria-pressed={value.background === 'clip'}
                onClick={() => onChange({ background: 'clip' })}
              >
                The opening of your video
              </button>
              <button
                className="btn"
                aria-pressed={value.background === 'freeze'}
                onClick={() => onChange({ background: 'freeze' })}
              >
                Its first frame, held
              </button>
              <button
                className="btn"
                aria-pressed={value.background === 'black'}
                onClick={() => onChange({ background: 'black' })}
              >
                Black
              </button>
            </div>
            <p className="hint" style={{ marginTop: 8, marginBottom: 0 }}>
              {value.background === 'clip'
                ? 'The first seconds of clip one play behind the writing, scrambled - there is '
                  + 'movement to watch but nothing to make out. Then they play again in focus.'
                : value.background === 'freeze'
                  ? 'One frame, held still and scrambled. Gives away the least of all.'
                  : 'Nothing behind it at all - just the title and the words being said.'}
            </p>
          </div>

          {value.background !== 'black' && (
            <div className="field">
              <label htmlFor="intro-pixels">
                How scrambled?
                <span className="sub"> How big one block is. Bigger blocks, less to make out.</span>
              </label>
              <div className="slider-row">
                <input
                  id="intro-pixels"
                  type="range"
                  min={12}
                  max={160}
                  step={2}
                  value={value.pixels}
                  onChange={(e) => onChange({ pixels: Number(e.target.value) })}
                />
                <span className="value">{value.pixels}</span>
              </div>
            </div>
          )}

          <div className="field">
            <label>
              How long does it run?
              <span className="sub"> The video starts the moment it is over.</span>
            </label>
            <div className="toggle">
              <button
                className="btn"
                aria-pressed={value.length === 'voice'}
                onClick={() => onChange({ length: 'voice' })}
              >
                As long as the hook takes
              </button>
              <button
                className="btn"
                aria-pressed={value.length === 'set'}
                onClick={() => onChange({ length: 'set' })}
              >
                A set length
              </button>
            </div>
            <p className="hint" style={{ marginTop: 8, marginBottom: 0 }}>
              {value.length === 'voice' ? (
                hook
                  ? `Your hook takes ${hook.seconds.toFixed(1)}s to say, so the intro runs `
                    + `${running.toFixed(1)}s - the line plus a beat either side.`
                  : 'Nothing has been spoken yet, so the set length below stands in until it has.'
              ) : (
                'The same every time, whatever the voice does. A hook longer than this gets cut '
                + 'off by the video starting, so watch the preview.'
              )}
            </p>
          </div>

          {(value.length === 'set' || !hook) && (
            <div className="field">
              <label htmlFor="intro-seconds">How many seconds?</label>
              <div className="slider-row">
                <input
                  id="intro-seconds"
                  type="range"
                  min={1}
                  max={MAX_INTRO}
                  step={0.5}
                  value={value.seconds}
                  onChange={(e) => onChange({ seconds: Number(e.target.value) })}
                />
                <span className="value">{value.seconds.toFixed(1)}s</span>
              </div>
            </div>
          )}

          <div className="field">
            <label>
              The hook, written up as it is said
              <span className="sub">
                {' '}Auto subtitles for the spoken line. Most people watch the first seconds
                with the sound off.
              </span>
            </label>
            <div className="toggle">
              <button
                className="btn"
                aria-pressed={value.subs.show}
                onClick={() => subs({ show: true })}
              >
                Write it on screen
              </button>
              <button
                className="btn"
                aria-pressed={!value.subs.show}
                onClick={() => subs({ show: false })}
              >
                Leave it spoken only
              </button>
            </div>
          </div>

          {value.subs.show && (
            <>
              <div className="field">
                <label>
                  How much at a time?
                  <span className="sub"> One word at a time is the karaoke look; three reads as a sentence.</span>
                </label>
                <div className="toggle">
                  {[1, 2, 3, 4].map((words) => (
                    <button
                      key={words}
                      className="btn"
                      aria-pressed={value.subs.words === words}
                      onClick={() => subs({ words })}
                    >
                      {words === 1 ? 'One word' : `${words} words`}
                    </button>
                  ))}
                </div>
              </div>

              <StyleControls
                idPrefix="intro-subs"
                value={value.subs}
                sizeRange={[32, 130]}
                onChange={(patch) => subs(patch)}
              />
            </>
          )}

          <p className="hint" style={{ marginBottom: 0 }}>
            The opening ring or arrow belongs to the intro while there is one, so it is drawn
            here rather than over the video - marking the same opening twice would only point
            out that you are showing it twice. Nothing of the clip is heard under the intro;
            the music carries on and ducks for the voice as usual, and the intro adds{' '}
            {running > 0 ? `${running.toFixed(1)}s` : `about ${(INTRO_LEAD + 2 + INTRO_TAIL).toFixed(1)}s`}
            {' '}to the length of the video.
          </p>
        </>
      )}
    </div>
  )
}
