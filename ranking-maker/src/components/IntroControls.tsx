import { useRef } from 'react'
import { thumbUrl } from '../lib/api'
import { clock, seconds as secs } from '../lib/format'
import { INTRO_LEAD, INTRO_TAIL, MAX_INTRO } from '../lib/playback'
import type { IntroStyle } from '../lib/types'
import { useProject } from '../state/ProjectContext'
import { StyleControls } from './StyleControls'
import { TrimSlider } from './TrimSlider'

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
  const {
    style, timeline, spoken, voiceHook, clips, rankOf, introShows, setIntroFrom, jumpToStart,
    introClip, addOpeningClip, updateOpeningClip, removeOpeningClip, uploading,
  } = useProject()

  const hook = spoken.lines.find((line) => line.part === 'hook') ?? null
  const voiceOn = !!style?.voice.on
  const written = voiceHook.trim().length > 0
  const running = timeline.intro
  const fileInput = useRef<HTMLInputElement>(null)

  /** How much of the opening clip there is, against how long the opening actually runs. */
  const kept = introClip ? introClip.trimEnd - introClip.trimStart : 0
  const spare = kept - running

  const subs = (patch: Partial<IntroStyle['subs']>) =>
    onChange({ subs: { ...value.subs, ...patch } })

  function bringIn(list: FileList | null) {
    if (!list?.length) return
    addOpeningClip(Array.from(list)).then(jumpToStart)
  }

  return (
    <div className="panel">
      <h2>The intro before the video starts</h2>
      <p className="hint">
        A few seconds up front with your title sharp across the top and the voice reading
        your hook over the picture. That picture is either a moment of the video itself,
        pixelated out so it gives nothing away, or a clip of its OWN that plays here and
        nowhere else. Then the countdown starts for real from its first frame. It is the
        cold open the big ranking accounts use to buy themselves three seconds.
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
              <span className="sub"> Moving picture, one frame held still, or nothing at all.</span>
            </label>
            <div className="toggle">
              <button
                className="btn"
                aria-pressed={value.background === 'clip'}
                onClick={() => onChange({ background: 'clip' })}
              >
                A bit of the video, playing
              </button>
              <button
                className="btn"
                aria-pressed={value.background === 'freeze'}
                onClick={() => onChange({ background: 'freeze' })}
              >
                One frame of it, held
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
                ? value.scramble
                  ? 'The picture plays behind the writing, scrambled - there is movement to '
                    + 'watch but nothing to make out.'
                  : 'The picture plays behind the writing, as it is.'
                : value.background === 'freeze'
                  ? `One frame, held still${value.scramble ? ' and scrambled' : ''}. Gives away the least of all.`
                  : 'Nothing behind it at all - just the title and the words being said.'}
            </p>
          </div>

          {/* The extra clip that plays only here. It is in no countdown, gets no number and
              no row on the side list, and does not use up one of the ten a video holds -
              which is what makes it an OPENING rather than a sixth entry. */}
          {value.background !== 'black' && (
            <div className="field">
              <label>
                Where does that picture come from?
                <span className="sub">
                  {' '}A moment of the video itself, or a clip of its own that plays under the
                  hook and is never seen again.
                </span>
              </label>

              {introClip ? (
                <>
                  <div className="opening-clip">
                    <img src={thumbUrl(introClip)} alt="" loading="lazy" />
                    <div>
                      <strong>{introClip.name}</strong>
                      <p className="hint" style={{ margin: '4px 0 0' }}>
                        Playing only under the hook. It has no number and no place on the side
                        list, and your countdown is still {clips.length}{' '}
                        {clips.length === 1 ? 'clip' : 'clips'}.
                      </p>
                    </div>
                  </div>

                  <TrimSlider clip={introClip} onChange={updateOpeningClip} />

                  <p className="hint" style={{ marginTop: 8 }}>
                    The opening runs {running > 0 ? `${running.toFixed(1)}s` : '3.0s'} and you are
                    keeping {secs(kept)} of this clip.
                    {spare < -0.05
                      && ` It runs out ${Math.abs(spare).toFixed(1)}s early, so the picture holds on its last frame until the hook is finished.`}
                    {spare > 0.05
                      && ` The last ${spare.toFixed(1)}s of it is never seen - trim it, or make the opening longer.`}
                  </p>

                  <div className="row-buttons">
                    <button
                      className="btn small"
                      onClick={() => onChange({
                        length: 'set',
                        seconds: Math.max(1, Math.min(MAX_INTRO, Number(kept.toFixed(1)))),
                      })}
                    >
                      Run the opening for exactly this long
                    </button>
                    <button className="btn small ghost" onClick={() => fileInput.current?.click()}>
                      Use a different clip
                    </button>
                    <button
                      className="btn small ghost"
                      onClick={() => { removeOpeningClip(); jumpToStart() }}
                    >
                      Take it out
                    </button>
                  </div>
                </>
              ) : (
                <div
                  className="drop compact"
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => { e.preventDefault(); bringIn(e.dataTransfer.files) }}
                >
                  {uploading !== null ? (
                    <>
                      <h3>Bringing it in...</h3>
                      <p>{uploading}% copied.</p>
                    </>
                  ) : (
                    <>
                      <h3>A clip of its own for the opening</h3>
                      <p>
                        Drop one here, or pick it from your folders. It plays under the hook
                        and nowhere else - no number, no place on the side list, and it does
                        not use up one of the clips your countdown is made of. Without one,
                        the opening shows a moment of the video itself.
                      </p>
                      <button className="btn" onClick={() => fileInput.current?.click()}>
                        Choose a video
                      </button>
                    </>
                  )}
                </div>
              )}

              <input
                ref={fileInput}
                type="file"
                accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm,.m4v"
                hidden
                onChange={(e) => { bringIn(e.target.files); e.target.value = '' }}
              />
            </div>
          )}

          {/* Only when there is no clip of its own: that one wins outright, and offering a
              choice that does nothing would be worse than not offering it. */}
          {value.background !== 'black' && !introClip && clips.length > 0 && (
            <div className="field">
              <label>
                Which bit of the video does it show?
                <span className="sub">
                  {' '}Any moment you like - it does not have to be the opening. Whatever you
                  pick is scrambled, played under the hook, and then the video starts from
                  its own beginning.
                </span>
              </label>

              <div className="intro-pick">
                {clips.map((clip, i) => (
                  <button
                    key={clip.id}
                    className="intro-clip"
                    aria-pressed={introShows.index === i}
                    title={clip.name}
                    onClick={() => { setIntroFrom({ clipId: clip.id, at: 0 }); jumpToStart() }}
                  >
                    <img src={thumbUrl(clip)} alt="" loading="lazy" />
                    <span className="badge">#{rankOf(i)}</span>
                  </button>
                ))}
              </div>

              {introShows.clip && (
                <>
                  <div className="slider-row" style={{ marginTop: 10 }}>
                    <input
                      id="intro-at"
                      type="range"
                      min={0}
                      max={Math.max(0.1, introShows.clip.trimEnd - introShows.clip.trimStart - 0.2)}
                      step={0.1}
                      value={introShows.at}
                      onChange={(e) => setIntroFrom({
                        clipId: introShows.clip!.id,
                        at: Number(e.target.value),
                      })}
                      onMouseUp={jumpToStart}
                      onTouchEnd={jumpToStart}
                    />
                    <span className="value">{introShows.at.toFixed(1)}s in</span>
                  </div>
                  <p className="hint" style={{ marginTop: 8, marginBottom: 0 }}>
                    Showing <strong>#{rankOf(introShows.index)}</strong> from{' '}
                    {introShows.at.toFixed(1)}s, for {running > 0 ? running.toFixed(1) : '3.0'}s
                    {' '}- then the video starts from the beginning.
                    {introShows.at > 0
                      && ` That clip has ${clock(introShows.clip.trimEnd - introShows.clip.trimStart - introShows.at)} left after that point; if it runs out, the picture simply holds.`}
                    {' '}
                    <button
                      className="btn small ghost"
                      style={{ marginLeft: 6 }}
                      onClick={jumpToStart}
                    >
                      Show me
                    </button>
                  </p>
                </>
              )}
            </div>
          )}

          {value.background !== 'black' && (
            <div className="field">
              <label>
                Is the picture scrambled?
                <span className="sub">
                  {' '}Scrambling is what stops the opening giving away a moment the video is
                  about to show properly.
                </span>
              </label>
              <div className="toggle">
                <button
                  className="btn"
                  aria-pressed={value.scramble}
                  onClick={() => onChange({ scramble: true })}
                >
                  Pixelated
                </button>
                <button
                  className="btn"
                  aria-pressed={!value.scramble}
                  onClick={() => onChange({ scramble: false })}
                >
                  Show it as it is
                </button>
              </div>
              {introClip && value.scramble && (
                <p className="problem" style={{ marginBottom: 0 }}>
                  This clip is only ever seen here, so there is nothing to give away by
                  scrambling it - all it does is waste the footage.
                  <button
                    className="btn small ghost"
                    style={{ marginLeft: 8 }}
                    onClick={() => onChange({ scramble: false })}
                  >
                    Show it as it is
                  </button>
                </p>
              )}
            </div>
          )}

          {value.background !== 'black' && value.scramble && (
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
