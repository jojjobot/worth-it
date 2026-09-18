import { useEffect, useRef, useState } from 'react'

import { api, voiceUrl, type KeyResult, type VoiceReport } from '../lib/api'
import { clock } from '../lib/format'
import { OwnVoicePanel } from './OwnVoicePanel'
import { useProject } from '../state/ProjectContext'
import { HOOK_LINES, OUTRO_LINES, clipLine } from '../lib/voice'
import { isOnlineVoice } from '../lib/types'
import type { VoicePreset } from '../lib/types'

/** What a voice says when you press it to hear it, before anything has been written. */
const SAMPLE = 'Number one is not what you think it is.'

const MAX_HOOK = 120

/**
 * Step 5. The spoken lines.
 *
 * A ranking video is watched with the sound on, and the voice is doing more work than any
 * other thing on the screen: the hook decides whether anybody stays past the first second,
 * and the number read out as each clip lands is what makes somebody wait for the next one.
 */
export function VoicePanel() {
  const {
    style, updateStyle, voiceHook, setVoiceHook, voiceOutro, setVoiceOutro,
    voiceSource, setVoiceSource, clips, spoken, health, timeline,
  } = useProject()

  const [report, setReport] = useState<VoiceReport | null>(null)
  /** Asking Windows what it can say takes a moment, and a blank panel explains nothing. */
  const [asking, setAsking] = useState(true)
  const [askFailed, setAskFailed] = useState(false)
  const [hearing, setHearing] = useState<VoicePreset | null>(null)
  const player = useRef<HTMLAudioElement | null>(null)

  // The ElevenLabs key. Typed here, checked with them, and kept on this computer - the page
  // only ever gets its last four characters back, so it cannot put the key on screen again.
  const [key, setKey] = useState('')
  const [keySaving, setKeySaving] = useState(false)
  const [keyResult, setKeyResult] = useState<KeyResult | null>(null)
  const [keyProblem, setKeyProblem] = useState<string | null>(null)

  useEffect(() => {
    let dropped = false
    api.voices()
      .then((r) => { if (!dropped) setReport(r) })
      .catch(() => { if (!dropped) setAskFailed(true) })
      .finally(() => { if (!dropped) setAsking(false) })
    return () => { dropped = true; player.current?.pause() }
  }, [])

  if (!style) return null
  const voice = style.voice

  const setVoice = (patch: Partial<typeof voice>) =>
    updateStyle((s) => ({ ...s, voice: { ...s.voice, ...patch } }))

  /** Speak one line with a voice and play it - the real file, the one the export uses. */
  async function hear(preset: VoicePreset, text: string) {
    // A voice that has to be fetched cannot say anything without a key, and asking anyway
    // would answer a click with an error. The key box is the useful answer instead.
    if (isOnlineVoice(preset) && !keyIsIn) return

    player.current?.pause()
    setHearing(preset)
    try {
      const said = text.trim() || SAMPLE
      const { lines } = await api.speak([
        { key: `try|${preset}|${voice.speed}|${said}`, text: said, preset, speed: voice.speed },
      ])
      const sound = lines[0]?.sound
      if (!sound) return
      const audio = new Audio(voiceUrl(sound))
      audio.volume = Math.min(1, voice.volume)
      player.current = audio
      await audio.play().catch(() => { /* nothing to hear is not worth an error */ })
    } finally {
      setHearing(null)
    }
  }

  const engineMissing = !health?.ok
  const cannotSpeak = report && !report.canSpeak
  const keyIsIn = Boolean(keyResult?.saved ?? report?.key.saved)
  const keyTail = keyResult?.tail ?? report?.key.tail ?? null
  /** The chosen voice is a paid one, so the key box has to be reachable while it is chosen. */
  const usingOnline = isOnlineVoice(voice.preset)

  async function keepKey() {
    setKeySaving(true)
    setKeyProblem(null)
    try {
      const result = await api.saveVoiceKey(key)
      setKeyResult(result)
      setKey('')
    } catch (err) {
      setKeyProblem(err instanceof Error ? err.message : 'That key could not be saved.')
    } finally {
      setKeySaving(false)
    }
  }

  async function dropKey() {
    await api.forgetVoiceKey().catch(() => null)
    setKeyResult({ saved: false, tail: null, tier: null, left: null, voice: null })
    setKeyProblem(null)
  }

  return (
    <>
      <div className="panel">
        <h2>A voice reading it out</h2>
        <p className="hint">
          The thing that keeps somebody watching. A line over the opening to stop the scroll,
          the number said out loud as each clip lands, and an ask at the end. Five of the six
          voices are made by this computer and never leave it. Snap is the exception - it is
          fetched from ElevenLabs with your own key, so those lines do go to them.
        </p>

        {engineMissing && (
          <p className="hint">The video engine is missing, so lines cannot be spoken yet. See step 1.</p>
        )}
        {cannotSpeak && (
          <p className="problem">
            This computer has no speech voices installed, so nothing can be read out. Everything
            else in the app works exactly as before.
          </p>
        )}

        <div className="field" style={{ marginBottom: 0 }}>
          <label>
            Read this video out loud
            <span className="sub"> Off leaves the video exactly as it is now.</span>
          </label>
          <div className="toggle">
            <button
              className="btn"
              aria-pressed={voice.on}
              disabled={Boolean(cannotSpeak) || engineMissing}
              onClick={() => setVoice({ on: true })}
            >
              Read it out
            </button>
            <button className="btn" aria-pressed={!voice.on} onClick={() => setVoice({ on: false })}>
              Stay quiet
            </button>
          </div>
        </div>
      </div>

      {voice.on && (
        <>
          <div className="panel">
            <h2>Where the voice comes from</h2>
            <p className="hint">
              Either this app says your lines, or you bring in speech you made somewhere else -
              in ElevenLabs, say - and it fits them into the video for you.
            </p>
            <div className="toggle">
              <button
                className="btn"
                aria-pressed={voiceSource === 'made'}
                onClick={() => setVoiceSource('made')}
              >
                Let the app say it
              </button>
              <button
                className="btn"
                aria-pressed={voiceSource === 'own'}
                onClick={() => setVoiceSource('own')}
              >
                Use my own recordings
              </button>
            </div>
          </div>
        </>
      )}

      {voice.on && voiceSource === 'own' && <OwnVoicePanel />}

      {voice.on && voiceSource === 'made' && (
        <>
          <div className="panel">
            <h2>Which voice</h2>
            <p className="hint">
              Each one is built to sound like the reader you already know from this kind of
              video - the closest voice on this computer, sped up, pitched and processed to
              match. Click one to hear it say your hook.
            </p>

            {asking && <p className="hint">Asking Windows which voices it has...</p>}
            {askFailed && (
              <p className="problem">
                The app could not ask Windows which voices it has. Close the window and start
                the app again - that clears it nearly every time.
              </p>
            )}

            <div className="sounds">
              {(report?.presets ?? []).map((preset) => (
                <button
                  key={preset.name}
                  className="sound"
                  aria-pressed={voice.preset === preset.name}
                  onClick={() => { setVoice({ preset: preset.name }); hear(preset.name, voiceHook) }}
                >
                  <span className="name">
                    {preset.label}
                    {hearing === preset.name && ' ...'}
                  </span>
                  <span className="meta">{preset.note}</span>
                  {preset.online ? (
                    <span className="meta" style={{ opacity: 0.65 }}>
                      {keyIsIn ? 'ElevenLabs - your key is in' : 'ElevenLabs - put your key in below'}
                    </span>
                  ) : preset.using && (
                    <span className="meta" style={{ opacity: 0.65 }}>
                      Using {preset.using}{preset.neural ? ' - a natural voice' : ''}
                    </span>
                  )}
                </button>
              ))}
            </div>

            {report?.upgrade && !usingOnline && (
              <p className="hint" style={{ marginTop: 14, marginBottom: 0 }}>{report.upgrade}</p>
            )}

            {usingOnline && (
              <div className="field" style={{ marginTop: 16, marginBottom: 0 }}>
                <label htmlFor="voice-key">
                  Your ElevenLabs key
                  <span className="sub">
                    {' '}Snap is theirs, not this computer's, so it needs your account. The key is kept
                    on this computer only. Get it from their website: your picture, then API Keys.
                  </span>
                </label>

                {keyIsIn ? (
                  <>
                    <p className="hint" style={{ margin: '4px 0 10px' }}>
                      Saved{keyTail ? ' - the one ending ' + keyTail : ''}
                      {keyResult?.tier ? ' on the ' + keyResult.tier + ' plan' : ''}
                      {typeof keyResult?.left === 'number'
                        ? ' - ' + keyResult.left.toLocaleString() + ' characters left this month'
                        : ''}
                      .
                    </p>
                    {keyResult && keyResult.voice === null && (
                      <p className="problem">
                        That key works, but Snap is not on the account. Add the voice to your voices
                        on the ElevenLabs website, then press a voice here again.
                      </p>
                    )}
                    <button className="btn small ghost" onClick={dropKey}>Forget this key</button>
                  </>
                ) : (
                  <>
                    <div className="row">
                      <input
                        id="voice-key"
                        type="password"
                        value={key}
                        placeholder="sk_..."
                        autoComplete="off"
                        spellCheck={false}
                        onChange={(e) => setKey(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter' && key.trim()) keepKey() }}
                      />
                      <button className="btn" disabled={!key.trim() || keySaving} onClick={keepKey}>
                        {keySaving ? 'Checking...' : 'Keep it'}
                      </button>
                    </div>
                    <p className="hint" style={{ marginTop: 8, marginBottom: 0 }}>
                      It is checked with ElevenLabs before it is kept, so you find out now rather
                      than halfway through a video.
                    </p>
                  </>
                )}

                {keyProblem && <p className="problem">{keyProblem}</p>}
              </div>
            )}

            <div className="field" style={{ marginTop: 18 }}>
              <label htmlFor="voice-speed">
                How fast does it talk?
                <span className="sub"> Most ranking videos run theirs a touch fast. Too fast and nobody keeps up.</span>
              </label>
              <div className="slider-row">
                <input
                  id="voice-speed"
                  type="range"
                  min={0.7}
                  max={1.5}
                  step={0.05}
                  value={voice.speed}
                  onChange={(e) => setVoice({ speed: Number(e.target.value) })}
                />
                <span className="value">
                  {voice.speed === 1 ? 'as it comes' : `${voice.speed.toFixed(2)}x`}
                </span>
              </div>
            </div>

            <div className="field">
              <label htmlFor="voice-vol">
                How loud is it?
                <span className="sub"> It should sit clearly on top of everything else.</span>
              </label>
              <div className="slider-row">
                <input
                  id="voice-vol"
                  type="range"
                  min={0}
                  max={1.5}
                  step={0.05}
                  value={voice.volume}
                  onChange={(e) => setVoice({ volume: Number(e.target.value) })}
                />
                <span className="value">{Math.round(voice.volume * 100)}%</span>
              </div>
            </div>

            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor="voice-duck">
                How far does everything else drop while it talks?
                <span className="sub"> The music and the clips get out of the way, then come back up.</span>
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

          <div className="panel">
            <h2>The hook</h2>
            <p className="hint">
              Spoken over the very first clip, and the single thing that decides whether
              anybody stays. Keep it under about fifteen words so it lands before the first
              cut - and make it a promise you actually keep by the end.
            </p>

            <div className="field">
              <textarea
                className="text-input"
                value={voiceHook}
                maxLength={MAX_HOOK}
                rows={2}
                placeholder="Number one is not what you think it is."
                onChange={(e) => setVoiceHook(e.target.value)}
              />
              <div className="transport" style={{ marginTop: 8 }}>
                <button
                  className="btn small"
                  disabled={!voiceHook.trim() || hearing !== null}
                  onClick={() => hear(voice.preset, voiceHook)}
                >
                  Hear it
                </button>
                {voiceHook.trim() && (
                  <button className="btn small ghost" onClick={() => setVoiceHook('')}>Clear it</button>
                )}
                <span className="hint" style={{ margin: 0 }}>{voiceHook.length} of {MAX_HOOK}</span>
              </div>
            </div>

            <p className="hint" style={{ marginBottom: 6 }}>
              Or start from one that works. Each is either a bold claim or a gap somebody
              needs closing - the two shapes that keep winning.
            </p>
            <div className="sounds">
              {HOOK_LINES.map((line) => (
                <button
                  key={line.text}
                  className="sound"
                  aria-pressed={voiceHook.trim() === line.text}
                  onClick={() => { setVoiceHook(line.text); hear(voice.preset, line.text) }}
                >
                  <span className="name">{line.text}</span>
                  <span className="meta">{line.note}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="panel">
            <h2>Through the countdown</h2>

            <div className="field">
              <label>
                Say the number as each clip lands
                <span className="sub"> "Number five." This is what makes it a countdown rather than five clips.</span>
              </label>
              <div className="toggle">
                <button className="btn" aria-pressed={voice.sayNumbers} onClick={() => setVoice({ sayNumbers: true })}>
                  Say the number
                </button>
                <button className="btn" aria-pressed={!voice.sayNumbers} onClick={() => setVoice({ sayNumbers: false })}>
                  Do not
                </button>
              </div>
            </div>

            <div className="field" style={{ marginBottom: 0 }}>
              <label>
                Read out what you wrote about each clip
                <span className="sub">
                  {' '}Uses the Describe step. Leave it off if that writing is already on screen -
                  hearing it read word for word is what makes a video sound automated.
                </span>
              </label>
              <div className="toggle">
                <button className="btn" aria-pressed={voice.readCaptions} onClick={() => setVoice({ readCaptions: true })}>
                  Read it out
                </button>
                <button className="btn" aria-pressed={!voice.readCaptions} onClick={() => setVoice({ readCaptions: false })}>
                  Just the number
                </button>
              </div>
            </div>
          </div>

          <div className="panel">
            <h2>The line at the end</h2>
            <p className="hint">
              Spoken over the last moments. Ask for one thing only - a follow, or a comment,
              never both.
            </p>

            <div className="field">
              <textarea
                className="text-input"
                value={voiceOutro}
                maxLength={MAX_HOOK}
                rows={2}
                placeholder="Follow for part two."
                onChange={(e) => setVoiceOutro(e.target.value)}
              />
              <div className="transport" style={{ marginTop: 8 }}>
                <button
                  className="btn small"
                  disabled={!voiceOutro.trim() || hearing !== null}
                  onClick={() => hear(voice.preset, voiceOutro)}
                >
                  Hear it
                </button>
                {voiceOutro.trim() && (
                  <button className="btn small ghost" onClick={() => setVoiceOutro('')}>Clear it</button>
                )}
              </div>
            </div>

            <div className="sounds">
              {OUTRO_LINES.map((line) => (
                <button
                  key={line.text}
                  className="sound"
                  aria-pressed={voiceOutro.trim() === line.text}
                  onClick={() => { setVoiceOutro(line.text); hear(voice.preset, line.text) }}
                >
                  <span className="name">{line.text}</span>
                  <span className="meta">{line.note}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="panel">
            <h2>Everything it will say</h2>
            <p className="hint">
              In order, at the moment each one starts. These are the real lines, already
              spoken - the preview plays them and your video gets these very files.
            </p>

            {/*
              A paid voice is never spoken by itself. Windows is free, so those lines are said
              the moment the typing stops; Snap is charged by the character, so saying a hook
              again on every pause would spend somebody's money while they were still deciding
              what to write. One press, when the wording is settled.
            */}
            {spoken.onlyWhenAsked && spoken.waiting > 0 && (
              <div className="field">
                <button className="btn" disabled={!keyIsIn || spoken.busy} onClick={spoken.sayThem}>
                  {spoken.busy
                    ? 'Snap is saying them...'
                    : `Say ${spoken.waiting} line${spoken.waiting === 1 ? '' : 's'} with Snap`}
                </button>
                <p className="hint" style={{ marginTop: 8, marginBottom: 0 }}>
                  {keyIsIn
                    ? 'Nothing is sent to ElevenLabs until you press this. A line you have already had said is kept, so it is never paid for twice - and your video cannot be made until these have been said.'
                    : 'Put your key in above first.'}
                </p>
              </div>
            )}

            {spoken.problem && <p className="problem">{spoken.problem}</p>}

            {spoken.lines.length === 0 ? (
              <p className="hint" style={{ marginBottom: 0 }}>
                {spoken.busy
                  ? 'Saying it...'
                  : 'Nothing to say yet. Write a hook above, or switch the numbers on.'}
              </p>
            ) : (
              <ol className="saidlist">
                {spoken.lines.map((line) => (
                  <li key={line.key}>
                    <span className="value">{clock(line.at)}</span>
                    <span className="name">{line.text}</span>
                    <span className="meta">
                      {line.part === 'hook' ? 'the hook'
                        : line.part === 'outro' ? 'the end'
                        : `clip ${line.index + 1}`}
                      {' - '}{line.seconds.toFixed(1)}s
                    </span>
                  </li>
                ))}
              </ol>
            )}

            {/*
              A line pushed later than the clip it belongs to is the one thing here that can
              go quietly wrong, so it is said out loud rather than left to be noticed.
            */}
            {spoken.lines.some((line) => line.part === 'clip' && line.at > (timeline.starts[line.index] ?? 0) + 0.25) && (
              <p className="hint" style={{ marginBottom: 0 }}>
                Some lines start later than their clip does, because the one before is still
                talking. Shorten the wording, turn the descriptions off, or give the clips
                more time on the Order step.
              </p>
            )}

            {voice.readCaptions && clips.some((c) => !clipLine(c.caption, 1, voice).trim()) && (
              <p className="hint" style={{ marginBottom: 0 }}>
                Some clips have nothing written about them yet, so they are read as just the
                number. Fill them in on the Describe step.
              </p>
            )}
          </div>
        </>
      )}
    </>
  )
}
