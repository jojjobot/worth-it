import { useRef, useState } from 'react'
import { bringInSound, phoneTest, removeSound, type Settings, type Sound, type SoundKind } from '../lib/api'
import { sfxOf, type SfxPlan, type SfxSettings } from '../lib/sfx'

type Props = { settings: Settings; onChange: (patch: Partial<Settings>) => void; onSettings: (s: Settings) => void; sfxBlocked?: string | null; sfxPlan?: SfxPlan | null }

function seconds(s: number) {
  const m = Math.floor(s / 60)
  const r = Math.round(s % 60)
  return m ? `${m} min ${r} s` : `${r} seconds`
}

export function SoundSlot({ kind, title, hint, sound, onSettings }: {
  kind: SoundKind; title: string; hint: string; sound: Sound | null; onSettings: (s: Settings) => void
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

const LAYERS: { key: keyof SfxSettings; label: string; hint: string }[] = [
  { key: 'impacts', label: 'Impacts', hint: 'a hit on every arrival - small = short, sharp, high and dry; big = lower, a slow swell, a long roomy tail' },
  { key: 'whoosh', label: 'Whoosh', hint: 'follows the camera speed, panned the way it travels' },
  { key: 'drone', label: 'Drone', hint: 'a low hum that sinks as the objects grow' },
  { key: 'duck', label: 'Duck the music', hint: 'the music dips 3.5 dB for 0.2 s under each impact' },
  { key: 'sub', label: 'Sub-bass', hint: 'a deep drop under the big hits - headphones only, a phone cannot play it' },
]

/** The SFX bus (src/lib/sfx.ts): one master switch, every layer mutable, one level. Synthesised by the engine, no samples. */
function SfxControls({ settings, onChange, blocked, plan }: { settings: Settings; onChange: Props['onChange']; blocked: string | null; plan: SfxPlan | null }) {
  const sfx = sfxOf(settings.sfx)
  const [phone, setPhone] = useState<{ busy: boolean; url: string | null; error: string | null }>({ busy: false, url: null, error: null })
  const testPhone = () => {
    if (!plan) return
    setPhone({ busy: true, url: null, error: null })
    phoneTest(plan).then((r) => setPhone({ busy: false, url: r.url, error: null }), (e) => setPhone({ busy: false, url: null, error: (e as Error).message }))
  }
  const set = (patch: Partial<SfxSettings>) => onChange({ sfx: { ...sfx, ...patch } })
  const off = !sfx.on || !!blocked
  return (
    <div className="slot">
      <div className="slot-text">
        <label className="check">
          <input type="checkbox" checked={sfx.on} disabled={!!blocked} onChange={(e) => set({ on: e.target.checked })} />
          <b>Sound effects</b>
        </label>
        <span className="muted small">{blocked ?? 'Made in the app from the video itself - mixed into the export with the music.'}</span>
        {LAYERS.map((l) => (
          <label key={l.key} className="check small" title={l.hint}>
            <input type="checkbox" checked={!!sfx[l.key]} disabled={off || ((l.key === 'duck' || l.key === 'sub') && !sfx.impacts)} onChange={(e) => set({ [l.key]: e.target.checked })} />
            {l.label} <span className="muted">- {l.hint}</span>
          </label>
        ))}
        <label className="field">
          <span>Effects level <b>{sfx.level > 0 ? '+' : ''}{sfx.level} dB</b></span>
          <input type="range" min={-12} max={6} step={1} value={sfx.level} disabled={off} onChange={(e) => set({ level: Number(e.target.value) })} />
        </label>
        <div className="row tight">
          <button className="btn" disabled={off || !plan || phone.busy} onClick={testPhone}>{phone.busy ? 'Mixing...' : 'Phone speaker test'}</button>
          <span className="muted small">The music + effects as the export mixes them, with everything under 300 Hz cut away - roughly a phone speaker. You should still hear the sizes grow.</span>
        </div>
        {phone.url && <audio controls autoPlay src={phone.url} style={{ width: '100%' }} />}
        {phone.error && <span className="bad-text small">{phone.error}</span>}
      </div>
    </div>
  )
}

export default function SoundPanel({ settings, onChange, onSettings, sfxBlocked = null, sfxPlan = null }: Props) {
  return (
    <div className="sound">
      <SoundSlot
        kind="voice" title="Narration" sound={settings.voice} onSettings={onSettings}
        hint="Optional. Drop an MP3 here - if it is longer than the tour, each object is held longer to fit it."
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

      <SfxControls settings={settings} onChange={onChange} blocked={sfxBlocked} plan={sfxPlan} />

      {settings.voice && (
        <p className="muted small">Your narration is <b>{seconds(settings.voice.seconds)}</b> long. The video is never shorter than it.</p>
      )}
    </div>
  )
}
