import { useRef, useState } from 'react'
import { bringInSound, removeSound, type Settings, type Sound } from '../lib/api'

type Props = { settings: Settings; onChange: (patch: Partial<Settings>) => void; onSettings: (s: Settings) => void }

function seconds(s: number) {
  const m = Math.floor(s / 60)
  const r = Math.round(s % 60)
  return m ? `${m} min ${r} s` : `${r} seconds`
}

function SoundSlot({ kind, title, hint, sound, onSettings }: {
  kind: 'voice' | 'music'; title: string; hint: string; sound: Sound | null; onSettings: (s: Settings) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [over, setOver] = useState(false)

  const take = async (file: File | undefined) => {
    if (!file) return
    setBusy(true)
    setError(null)
    try {
      onSettings(await bringInSound(kind, file))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className={'slot' + (over ? ' over' : '')}
      onDragOver={(e) => { e.preventDefault(); setOver(true) }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files[0]) }}
    >
      <div className="slot-text">
        <b>{title}</b>
        {sound ? (
          <span className="good-text small">{sound.name} · {seconds(sound.seconds)}</span>
        ) : (
          <span className="muted small">{hint}</span>
        )}
        {error && <span className="bad-text small">{error}</span>}
      </div>
      <div className="row tight">
        <button className="btn" disabled={busy} onClick={() => input.current?.click()}>
          {busy ? 'Bringing it in...' : sound ? 'Change' : 'Choose a file'}
        </button>
        {sound && (
          <button className="btn ghost" disabled={busy} onClick={() => removeSound(kind).then(onSettings, (e) => setError(e.message))}>
            Remove
          </button>
        )}
      </div>
      <input
        ref={input} type="file" accept=".mp3,.m4a,.wav,.ogg,.aac,.flac,audio/*" hidden
        onChange={(e) => { take(e.target.files?.[0]); e.target.value = '' }}
      />
    </div>
  )
}

export default function SoundPanel({ settings, onChange, onSettings }: Props) {
  return (
    <div className="sound">
      <SoundSlot
        kind="voice" title="Narration" sound={settings.voice} onSettings={onSettings}
        hint="Optional. Drop an MP3 here - the video becomes exactly as long as it."
      />
      <SoundSlot
        kind="music" title="Music" sound={settings.music} onSettings={onSettings}
        hint="Optional. Drop an MP3 here - it repeats if it is shorter than the video."
      />

      {settings.music && (
        <label className="field">
          <span>
            Music volume <b>{settings.musicDb} dB</b>
            {settings.voice ? ' under the narration' : ' (no narration, so the music plays at full volume in the video)'}
          </span>
          <input
            type="range" min={-36} max={-6} step={1} value={settings.musicDb} disabled={!settings.voice}
            onChange={(e) => onChange({ musicDb: Number(e.target.value) })}
          />
        </label>
      )}

      {settings.voice ? (
        <p className="muted small">The video is <b>{seconds(settings.voice.seconds)}</b> long - the length of your narration.</p>
      ) : (
        <label className="field">
          <span>How long the video is <b>{settings.duration} seconds</b></span>
          <input
            type="range" min={8} max={60} step={1} value={settings.duration}
            onChange={(e) => onChange({ duration: Number(e.target.value) })}
          />
        </label>
      )}
      <p className="muted small">The last 2 seconds always hold still on the wide shot.</p>
    </div>
  )
}
