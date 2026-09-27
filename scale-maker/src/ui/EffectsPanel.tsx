import type { Settings } from '../lib/api'
import { DEFAULT_FX, EFFECT_NAMES, fxOf, type EffectName, type Effects } from '../lib/effects'

type Props = {
  settings: Settings
  onChange: (patch: Partial<Settings>) => void
  /** The video has stars behind it - the star streak does nothing without them. */
  hasStars: boolean
  /** The video has textured 3D planets - where depth blur gets expensive. */
  has3D: boolean
}

const ABOUT: Record<EffectName, { name: string; what: string }> = {
  blur: { name: 'Motion blur', what: 'Smears the picture sideways during the fastest part of each move, so it feels like real movement.' },
  streak: { name: 'Star streak', what: 'The stars stretch into short lines while the camera moves.' },
  lines: { name: 'Speed lines', what: 'Thin lines racing along the top and bottom edges during each move.' },
  shake: { name: 'Camera shake', what: 'A tiny wobble as the camera lands on each object. Keep it low - it gets cheap fast.' },
  focus: { name: 'Depth blur', what: 'Everything except the object you are looking at goes slightly soft, and sharpens as the camera arrives.' },
}

/**
 * The movement effects: each one on or off with its own strength. Everything is worked out
 * from the camera's path, so the preview shows exactly what the saved video will.
 */
export default function EffectsPanel({ settings, onChange, hasStars, has3D }: Props) {
  const fx = fxOf(settings.effects)
  const set = (patch: Partial<Effects>) => onChange({ effects: { ...fx, ...patch } })
  const changed = JSON.stringify(fx) !== JSON.stringify(DEFAULT_FX)

  return (
    <div className="controls">
      <label className="field wide">
        <span>
          Intensity <b>{fx.master}%</b>{' '}
          <span className="muted">- turns every effect that is on up or down together</span>
        </span>
        <input type="range" min={0} max={150} step={5} value={fx.master}
          onChange={(ev) => set({ master: Number(ev.target.value) })} />
      </label>
      {EFFECT_NAMES.map((k) => {
        const e = fx[k]
        return (
          <div key={k} className="field wide effect">
            <label className="check">
              <input type="checkbox" checked={e.on} onChange={(ev) => set({ [k]: { ...e, on: ev.target.checked } })} />
              <span><b>{ABOUT[k].name}</b> - {ABOUT[k].what}</span>
            </label>
            {k === 'streak' && !hasStars && (
              <span className="muted small">Only shows when "Stars in the background" is ticked in the look.</span>
            )}
            {k === 'focus' && has3D && (
              <span className="warn-text small">
                The heaviest effect with 3D planets: it draws them in three separate layers. On this computer
                that added about 3% to saving a planets video - it can be a lot more on a slower graphics card.
              </span>
            )}
            <label className="field">
              <span className="muted small">Strength <b>{e.amount}%</b></span>
              <input type="range" min={0} max={100} step={5} value={e.amount} disabled={!e.on}
                onChange={(ev) => set({ [k]: { ...e, amount: Number(ev.target.value) } })} />
            </label>
          </div>
        )
      })}
      <button className="btn ghost" disabled={!changed} onClick={() => onChange({ effects: DEFAULT_FX })}>
        Back to the starting effects
      </button>
    </div>
  )
}
