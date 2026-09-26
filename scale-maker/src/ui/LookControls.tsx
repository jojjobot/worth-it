import type { Settings } from '../lib/api'
import { DEFAULT_SETTINGS } from '../lib/api'

type Props = { settings: Settings; onChange: (patch: Partial<Settings>) => void }

export default function LookControls({ settings, onChange }: Props) {
  const changed =
    settings.background !== DEFAULT_SETTINGS.background ||
    settings.objectColor !== DEFAULT_SETTINGS.objectColor ||
    settings.fontSize !== DEFAULT_SETTINGS.fontSize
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
      <button
        className="btn ghost"
        disabled={!changed}
        onClick={() => onChange({ background: DEFAULT_SETTINGS.background, objectColor: DEFAULT_SETTINGS.objectColor, fontSize: DEFAULT_SETTINGS.fontSize })}
      >
        Back to the starting look
      </button>
    </div>
  )
}
