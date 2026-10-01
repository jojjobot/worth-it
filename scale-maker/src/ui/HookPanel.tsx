import type { ReactNode } from 'react'
import type { Settings } from '../lib/api'
import { hookOf, type Hook } from '../lib/hook'
import { SoundSlot } from './SoundPanel'

type Props = {
  settings: Settings
  onChange: (patch: Partial<Settings>) => void
  /** A sound upload answers with the whole settings file. */
  onSettings: (s: Settings) => void
  /** The first object's name, for the made-up question. */
  firstName: string | null
  /** How many objects the list has, for the counter's example. */
  count: number
}

/** One switch: a tick, what it does, and - when it is on - anything it needs underneath. */
function Switch({ on, onToggle, title, children, extra }: {
  on: boolean; onToggle: (on: boolean) => void; title: string; children: ReactNode; extra?: ReactNode
}) {
  return (
    <div className="wide">
      <label className="check" style={{ marginTop: 0 }}>
        <input type="checkbox" checked={on} onChange={(e) => onToggle(e.target.checked)} />
        <span><b>{title}</b> - {children}</span>
      </label>
      {extra && <div className="hook-extra">{extra}</div>}
    </div>
  )
}

/**
 * The first seconds of the video: seven on/off switches, saved with your settings. Each one
 * adds or removes one thing and nothing else - switching one off never moves another.
 */
export default function HookPanel({ settings, onChange, onSettings, firstName, count }: Props) {
  const hook = hookOf(settings.hook)
  const set = (patch: Partial<Hook>) => onChange({ hook: { ...hook, ...patch } })
  const madeUp = `How small is ${firstName ?? 'it'} really?`

  return (
    <div className="controls">
      <p className="wide muted small">
        The first 1-3 seconds decide whether people keep watching. Tick "Loop the first 3 seconds" under the
        preview to watch just this part over and over.
      </p>
      {settings.moveStyle === 'slide' && (
        <p className="wide small">
          <b>Sliding in:</b> the video always opens on 0.2 s of empty sky and then the first object slides in, so
          <i> Instant start</i> and <i>Sneak peek</i> do nothing here. Everything else works the same.
        </p>
      )}

      <Switch
        on={hook.instantStart} onToggle={(v) => set({ instantStart: v })} title="Instant start"
        extra={!hook.instantStart && (
          <label className="field">
            <span>Empty sky first <b>{settings.openingHold.toFixed(1)} s</b></span>
            <input type="range" min={0} max={3} step={0.1} value={settings.openingHold}
              onChange={(e) => onChange({ openingHold: Number(e.target.value) })} />
          </label>
        )}
      >
        the first object is already appearing on the very first frame. Off: some empty sky first.
      </Switch>

      <Switch
        on={hook.titleBox} onToggle={(v) => set({ titleBox: v })} title="Title box"
        extra={hook.titleBox && (
          <label className="field">
            <span>The title <span className="muted">- leave empty for no box</span></span>
            <input type="text" maxLength={60} value={hook.titleText} placeholder="e.g. Biggest black holes"
              onChange={(e) => set({ titleText: e.target.value })} />
          </label>
        )}
      >
        a small white box that drops in from the top at the start, stays 2 seconds, then flies back up.
        The hook question hangs under it.
      </Switch>

      <Switch
        on={hook.hookText} onToggle={(v) => set({ hookText: v })} title="Hook text"
        extra={hook.hookText && (
          <label className="field">
            <span>The question <span className="muted">- leave empty for "{madeUp}"</span></span>
            <input type="text" maxLength={120} value={hook.question} placeholder={madeUp}
              onChange={(e) => set({ question: e.target.value })} />
          </label>
        )}
      >
        the question in a small white box that drops in at the top on the first frame and flies back up after 2.5 seconds.
      </Switch>

      <Switch
        on={hook.peek} onToggle={(v) => set({ peek: v })} title="Sneak peek of the ending"
        extra={hook.peek && (
          <label className="field">
            <span>The small line under it</span>
            <input type="text" maxLength={120} value={hook.peekText} onChange={(e) => set({ peekText: e.target.value })} />
          </label>
        )}
      >
        the biggest object for 0.7 seconds at the very start, then back to the first one.
      </Switch>

      <Switch on={hook.counter} onToggle={(v) => set({ counter: v })} title="Progress counter">
        a small "1 / {count || 8}" in the top-left corner,
        going up as each object arrives.
      </Switch>

      <Switch on={hook.sizeNumber} onToggle={(v) => set({ sizeNumber: v })} title="Size number">
        the real size under each name, counting up as it appears. Off: the name only.
      </Switch>

      <Switch
        on={hook.punch} onToggle={(v) => set({ punch: v })} title="Punch-in on the first beat"
        extra={hook.punch && (
          <SoundSlot
            kind="whoosh" title="Whoosh sound (optional)" sound={settings.whoosh} onSettings={onSettings}
            hint="Drop a short whoosh here. Without one, the punch-in is just the zoom."
          />
        )}
      >
        a quick 5% zoom-in the moment the first object settles, with a whoosh if you add one.
      </Switch>

      <Switch
        on={hook.tease} onToggle={(v) => set({ tease: v })} title={'"Wait for the last one" tease'}
        extra={hook.tease && (
          <label className="field">
            <span>The tease</span>
            <input type="text" maxLength={120} value={hook.teaseText} onChange={(e) => set({ teaseText: e.target.value })} />
          </label>
        )}
      >
        a small line at the top for 1.5 seconds around the halfway point.
      </Switch>
    </div>
  )
}
