import { useState } from 'react'

import { useProject } from '../state/ProjectContext'
import { HOOK_LINES, OUTRO_LINES, numberWord } from '../lib/voice'
import { IntroControls } from './IntroControls'
import { OwnVoicePanel } from './OwnVoicePanel'

/**
 * Step 6. A voice reading the video out.
 *
 * This app does NOT speak. It used to - five voices recreated out of whatever Windows had,
 * plus one fetched from ElevenLabs with the user's own key - and both were worse than the
 * thing they were standing in for. The Windows ones sounded like an office PC reading a
 * list. The fetched one meant a key, an account and a bill for something you can get in
 * better quality by going to ElevenLabs yourself and pressing download.
 *
 * So the step is now three honest parts, in the order the job is actually done:
 *   1. WRITE the lines here. The app knows what the video says, so it writes the whole
 *      script for you - the hook, "number five" and each fact, and the line at the end.
 *   2. Take that script to ElevenLabs (or anywhere else) and have it said.
 *   3. Bring the files back and drop them on their lines.
 *
 * The app's part is 1 and 3, and it does them properly: the script is exactly what the
 * video says, and a file dropped in is re-made at the app's own loudness and measured, so
 * the timings are right the moment it lands.
 */

const MAX_LINE = 220

export function VoicePanel() {
  const {
    style, updateStyle, voiceHook, setVoiceHook, voiceOutro, setVoiceOutro,
    clips, rankOf, voiceOwn,
  } = useProject()
  const [copied, setCopied] = useState<string | null>(null)

  if (!style) return null
  const voice = style.voice
  const setVoice = (patch: Partial<typeof voice>) =>
    updateStyle((s) => ({ ...s, voice: { ...s.voice, ...patch } }))

  /** The whole video, written out as a script somebody can paste in one go. */
  const script = [
    voiceHook.trim(),
    ...clips.map((clip, i) => {
      const fact = (clip.caption ?? '').trim()
      return `Number ${numberWord(rankOf(i))}.${fact ? ` ${fact}` : ''}`
    }),
    voiceOutro.trim(),
  ].filter(Boolean)

  async function copy(what: string, label: string) {
    try {
      await navigator.clipboard.writeText(what)
      setCopied(label)
      window.setTimeout(() => setCopied((was) => (was === label ? null : was)), 2000)
    } catch {
      setCopied('Your browser would not let the app copy. Select the text and copy it yourself.')
    }
  }

  const brought = (voiceOwn.hook ? 1 : 0) + (voiceOwn.outro ? 1 : 0)
    + Object.values(voiceOwn.clips).filter(Boolean).length

  return (
    <>
      <div className="panel">
        <h2>A voice reading it out</h2>
        <p className="hint">
          A read countdown is most of this format - the number said as each clip lands is
          what keeps somebody watching for the next one. This app does not do the talking
          itself: you write the lines here, have them said wherever you like, and drop the
          files back in. Nothing is sent anywhere by the app, and there is no account or key
          to keep.
        </p>

        <div className="field">
          <div className="toggle">
            <button className="btn" aria-pressed={voice.on} onClick={() => setVoice({ on: true })}>
              Use a voice
            </button>
            <button className="btn" aria-pressed={!voice.on} onClick={() => setVoice({ on: false })}>
              No voice
            </button>
          </div>
          <p className="hint" style={{ marginTop: 8, marginBottom: 0 }}>
            {voice.on
              ? brought === 0
                ? 'On, but nothing has been brought in yet - so the video is still silent. The lines go in further down.'
                : `On, with ${brought} ${brought === 1 ? 'line' : 'lines'} brought in.`
              : 'Off. Anything you write or bring in is kept, and comes back the moment you switch it on.'}
          </p>
        </div>
      </div>

      {voice.on && (
        <>
          <div className="panel">
            <h2>1. Write what it says</h2>
            <p className="hint">
              The hook is the line over the opening - the one that decides whether anybody
              stays. With a cold open it is also written on screen as it is said, which is
              why the words live here even though the sound is a file you bring in.
            </p>

            <div className="field">
              <label htmlFor="voice-hook">The hook</label>
              <textarea
                id="voice-hook"
                className="text-input"
                rows={2}
                maxLength={MAX_LINE}
                value={voiceHook}
                placeholder="Number one is not what you think it is."
                onChange={(e) => setVoiceHook(e.target.value)}
              />
              <div className="words" style={{ marginTop: 8 }}>
                {HOOK_LINES.map((line) => (
                  <button
                    key={line.text}
                    className="word"
                    title={line.note}
                    aria-pressed={voiceHook.trim() === line.text}
                    onClick={() => setVoiceHook(line.text)}
                  >
                    {line.text}
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <label htmlFor="voice-outro">The line at the end</label>
              <textarea
                id="voice-outro"
                className="text-input"
                rows={2}
                maxLength={MAX_LINE}
                value={voiceOutro}
                placeholder="Follow for part two."
                onChange={(e) => setVoiceOutro(e.target.value)}
              />
              <div className="words" style={{ marginTop: 8 }}>
                {OUTRO_LINES.map((line) => (
                  <button
                    key={line.text}
                    className="word"
                    title={line.note}
                    aria-pressed={voiceOutro.trim() === line.text}
                    onClick={() => setVoiceOutro(line.text)}
                  >
                    {line.text}
                  </button>
                ))}
              </div>
            </div>

            <p className="hint" style={{ marginBottom: 0 }}>
              The lines through the countdown are written for you, from the list you pasted
              in step 1 - the number, then that entry's fact.
            </p>
          </div>

          <div className="panel">
            <h2>2. Have it said, wherever you like</h2>
            <p className="hint">
              Open <strong>elevenlabs.io</strong>, pick the voice you want (Snap is the one
              this format is usually read in), paste a line, press download. One file per
              line - the hook, each number, and the ending. MP3 is fine.
            </p>

            {script.length === 0 ? (
              <p className="hint" style={{ marginBottom: 0 }}>
                Nothing to say yet. Write a hook above, or paste your rankings in step 1 and
                the countdown lines appear here.
              </p>
            ) : (
              <>
                <div className="script">
                  {script.map((line, i) => (
                    <div className="script-line" key={i}>
                      <span>{line}</span>
                      <button
                        className="btn small ghost"
                        onClick={() => copy(line, `line-${i}`)}
                      >
                        {copied === `line-${i}` ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                  ))}
                </div>
                <div className="transport" style={{ flexWrap: 'wrap' }}>
                  <button className="btn" onClick={() => copy(script.join('\n\n'), 'all')}>
                    {copied === 'all' ? 'Copied the lot' : 'Copy the whole script'}
                  </button>
                  <span className="hint" style={{ margin: 0 }}>
                    {script.length} {script.length === 1 ? 'line' : 'lines'} to have said.
                  </span>
                </div>
                {copied && copied.startsWith('Your browser') && (
                  <p className="hint" style={{ marginBottom: 0 }}>{copied}</p>
                )}
              </>
            )}
          </div>

          <div className="panel">
            <h2>3. Bring the files back</h2>
            <p className="hint" style={{ marginBottom: 0 }}>
              Drop them below, onto the line each one belongs to. Every file is re-made at
              this app's own loudness on the way in, so a line exported quietly from one
              place and loudly from another still sit at the same level under your music.
            </p>
          </div>

          <OwnVoicePanel />

          <IntroControls
            value={style.intro}
            onChange={(patch) => updateStyle((s) => ({ ...s, intro: { ...s.intro, ...patch } }))}
          />

          <div className="panel">
            <h2>How it sits with the rest</h2>

            <div className="field">
              <label htmlFor="voice-volume">How loud the voice is</label>
              <div className="slider-row">
                <input
                  id="voice-volume"
                  type="range"
                  min={0.4}
                  max={1.6}
                  step={0.05}
                  value={voice.volume}
                  onChange={(e) => setVoice({ volume: Number(e.target.value) })}
                />
                <span className="value">{Math.round(voice.volume * 100)}%</span>
              </div>
            </div>

            <div className="field">
              <label htmlFor="voice-duck">
                How far the music drops under it
                <span className="sub">
                  {' '}The music has to be on its way down before the first word, or the
                  start of the line is the part that gets lost.
                </span>
              </label>
              <div className="slider-row">
                <input
                  id="voice-duck"
                  type="range"
                  min={0}
                  max={0.9}
                  step={0.05}
                  value={voice.duck}
                  onChange={(e) => setVoice({ duck: Number(e.target.value) })}
                />
                <span className="value">
                  {voice.duck === 0 ? 'not at all' : `down ${Math.round(voice.duck * 100)}%`}
                </span>
              </div>
            </div>
          </div>
        </>
      )}
    </>
  )
}
