import { useEffect, useRef, useState } from 'react'
import { musicUrl, sfxUrl } from '../lib/api'
import { clock } from '../lib/format'
import { useProject } from '../state/ProjectContext'
import type { SfxName } from '../lib/types'

const CUT_SOUNDS: { name: SfxName; label: string; note: string }[] = [
  { name: 'none', label: 'No sound', note: 'Just the clips.' },
  { name: 'whoosh', label: 'Whoosh', note: 'A rush of air. The one most ranking videos use.' },
  { name: 'ding', label: 'Ding', note: 'A bright bell. Good when a name appears on the list.' },
  { name: 'pop', label: 'Pop', note: 'A short blip. Quiet and quick.' },
  { name: 'thud', label: 'Thud', note: 'A low hit. Heavy, good for fails and impacts.' },
]

/** Step 5. The music underneath, and the little sound on every cut. */
export function SoundPanel() {
  const {
    music, addMusic, removeMusic, loadingMusic, style, updateStyle, timeline, health,
  } = useProject()
  const [over, setOver] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const preview = useRef<HTMLAudioElement | null>(null)

  // Let go of the little audio player when this step is closed, so nothing keeps playing.
  useEffect(() => () => { preview.current?.pause() }, [])

  if (!style) return null
  const sound = style.sound

  function pick(files: FileList | null) {
    const file = files?.[0]
    if (file) addMusic(file)
  }

  /** Play the real cut sound the engine made, which is the same file the export uses. */
  function tryCutSound(name: SfxName) {
    preview.current?.pause()
    if (name === 'none') return
    const audio = new Audio(sfxUrl(name))
    audio.volume = Math.min(1, sound.sfxVolume)
    preview.current = audio
    audio.play().catch(() => { /* nothing to hear is not worth an error */ })
  }

  return (
    <>
      <div className="panel">
        <h2>Music underneath</h2>
        <p className="hint">
          One track that runs the whole way through, under your clips. If it is shorter than
          the video it simply starts again, and it fades out at the end.
        </p>

        {!health?.ok && (
          <p className="hint">The video engine is missing, so music cannot be added yet. See step 1.</p>
        )}

        {music ? (
          <>
            <div className="field">
              <label className="meta">{music.name}</label>
              <audio src={musicUrl(music)} controls style={{ width: '100%' }} />
              <p className="hint" style={{ marginTop: 8, marginBottom: 0 }}>
                {clock(music.duration)} long.{' '}
                {music.duration < timeline.total
                  ? 'Shorter than your video, so it will loop round.'
                  : 'Long enough to cover the whole video.'}
              </p>
            </div>
            <div className="transport">
              <button className="btn" onClick={() => fileInput.current?.click()} disabled={loadingMusic}>
                Choose a different track
              </button>
              <button className="btn ghost" onClick={removeMusic} disabled={loadingMusic}>
                Remove the music
              </button>
            </div>
          </>
        ) : (
          <div
            className={`drop${over ? ' over' : ''}`}
            onDragOver={(e) => { e.preventDefault(); setOver(true) }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files) }}
            onClick={() => fileInput.current?.click()}
          >
            {loadingMusic
              ? 'Reading your track...'
              : 'Drop a music file here, or click to choose one. MP3, M4A, WAV or OGG.'}
          </div>
        )}

        <input
          ref={fileInput}
          type="file"
          accept="audio/*,.mp3,.m4a,.wav,.ogg,.aac,.flac"
          hidden
          onChange={(e) => { pick(e.target.files); e.target.value = '' }}
        />

        <div className="field" style={{ marginTop: 18 }}>
          <label htmlFor="music-vol">
            How loud is the music?
            <span className="sub"> It should sit under the clips, not fight them.</span>
          </label>
          <div className="slider-row">
            <input
              id="music-vol"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={sound.musicVolume}
              onChange={(e) => updateStyle((s) => ({
                ...s, sound: { ...s.sound, musicVolume: Number(e.target.value) },
              }))}
            />
            <span className="value">
              {sound.musicVolume === 0 ? 'silent' : `${Math.round(sound.musicVolume * 100)}%`}
            </span>
          </div>
        </div>

        <div className="field">
          <label htmlFor="clip-vol">
            How loud are the clips themselves?
            <span className="sub"> Turn this down if you want the music to lead.</span>
          </label>
          <div className="slider-row">
            <input
              id="clip-vol"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={sound.clipVolume}
              onChange={(e) => updateStyle((s) => ({
                ...s, sound: { ...s.sound, clipVolume: Number(e.target.value) },
              }))}
            />
            <span className="value">
              {sound.clipVolume === 0 ? 'silent' : `${Math.round(sound.clipVolume * 100)}%`}
            </span>
          </div>
        </div>

        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="music-fade">
            Fade the music out at the end
            <span className="sub"> Stops the track being chopped off mid-note.</span>
          </label>
          <div className="slider-row">
            <input
              id="music-fade"
              type="range"
              min={0}
              max={4}
              step={0.1}
              value={sound.fadeOut}
              onChange={(e) => updateStyle((s) => ({
                ...s, sound: { ...s.sound, fadeOut: Number(e.target.value) },
              }))}
            />
            <span className="value">{sound.fadeOut === 0 ? 'no fade' : `${sound.fadeOut.toFixed(1)}s`}</span>
          </div>
        </div>
      </div>

      <div className="panel">
        <h2>The sound on every cut</h2>
        <p className="hint">
          A short hit at the moment each new clip appears. It is the thing that makes a
          countdown feel edited rather than just joined together. Click one to hear it - this
          is the real sound, the same one that goes into your video.
        </p>

        <div className="sounds">
          {CUT_SOUNDS.map((s) => (
            <button
              key={s.name}
              className="sound"
              aria-pressed={sound.sfx === s.name}
              onClick={() => {
                updateStyle((st) => ({ ...st, sound: { ...st.sound, sfx: s.name } }))
                tryCutSound(s.name)
              }}
            >
              <span className="name">{s.label}</span>
              <span className="meta">{s.note}</span>
            </button>
          ))}
        </div>

        {sound.sfx !== 'none' && (
          <div className="field" style={{ marginTop: 18, marginBottom: 0 }}>
            <label htmlFor="sfx-vol">
              How loud is it?
              <span className="sub"> Loud enough to notice, quiet enough not to startle.</span>
            </label>
            <div className="slider-row">
              <input
                id="sfx-vol"
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={sound.sfxVolume}
                onChange={(e) => updateStyle((st) => ({
                  ...st, sound: { ...st.sound, sfxVolume: Number(e.target.value) },
                }))}
              />
              <span className="value">{Math.round(sound.sfxVolume * 100)}%</span>
            </div>
            <button className="btn small ghost" style={{ marginTop: 10 }} onClick={() => tryCutSound(sound.sfx)}>
              Hear it again
            </button>
          </div>
        )}
      </div>
    </>
  )
}
