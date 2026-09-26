import type { Settings } from '../lib/api'
import { DEFAULT_SETTINGS } from '../lib/api'

type Props = { settings: Settings; onChange: (patch: Partial<Settings>) => void; starsFound: boolean }

export default function LookControls({ settings, onChange, starsFound }: Props) {
  const changed =
    settings.background !== DEFAULT_SETTINGS.background ||
    settings.objectColor !== DEFAULT_SETTINGS.objectColor ||
    settings.fontSize !== DEFAULT_SETTINGS.fontSize ||
    settings.glow !== DEFAULT_SETTINGS.glow
  return (
    <div className="controls">
      <label className="field">
        <span>Background colour</span>
        <input type="color" value={settings.background} onChange={(e) => onChange({ background: e.target.value })} />
      </label>
      <label className="field">
        <span>Object colour</span>
        <input type="color" value={settings.objectColor} onChange={(e) => onChange({ objectColor: e.target.value })} />
      </label>
      <label className="field wide">
        <span>Label size <b>{settings.fontSize}</b></span>
        <input
          type="range" min={24} max={96} step={2} value={settings.fontSize}
          onChange={(e) => onChange({ fontSize: Number(e.target.value) })}
        />
      </label>
      <label className="field wide">
        <span>Glow <b>{settings.glow ? settings.glow + '%' : 'off'}</b> - a soft light round the objects and the writing, to catch the eye</span>
        <input
          type="range" min={0} max={100} step={5} value={settings.glow}
          onChange={(e) => onChange({ glow: Number(e.target.value) })}
        />
      </label>
      <label className="check wide">
        <input type="checkbox" checked={settings.stars && starsFound} disabled={!starsFound} onChange={(e) => onChange({ stars: e.target.checked })} />
        <span>
          <b>Stars in the background</b> - a starfield behind everything instead of the plain colour.
          {!starsFound && <> Needs <code>2k_stars.jpg</code> (or <code>stars.jpg</code>) in <code>scale-maker/assets/textures</code>.</>}
        </span>
      </label>
      <button
        className="btn ghost"
        disabled={!changed}
        onClick={() => onChange({ background: DEFAULT_SETTINGS.background, objectColor: DEFAULT_SETTINGS.objectColor, fontSize: DEFAULT_SETTINGS.fontSize, glow: DEFAULT_SETTINGS.glow })}
      >
        Back to the starting look
      </button>
    </div>
  )
}
