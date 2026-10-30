import type { ReactNode } from 'react'
import type { Settings } from '../lib/api'
import { BAR_TOP, DEFAULT_HOOK, barTopOf, hookOf, type Hook } from '../lib/hook'
import type { ZoomPlan } from '../lib/layout'
import { formatMetres, type Thing } from '../lib/parse'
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
  /** The paste's @zoomfrom body, the zoom as planned (null = it cannot apply), and the biggest object. */
  zoomFrom: Thing | null
  zoom: ZoomPlan | null
  biggest: Thing | null
}

/** One switch: a tick, what it does, and - when it is on - anything it needs underneath. */
function Switch({ on, onToggle, title, children, extra, off }: {
  on: boolean; onToggle: (on: boolean) => void; title: string; children: ReactNode; extra?: ReactNode
  /** Why this switch does nothing right now - shown, and the switch greyed out. */
  off?: string | null
}) {
  return (
    <div className="wide" style={off ? { opacity: 0.5 } : undefined}>
      <label className="check" style={{ marginTop: 0 }}>
        <input type="checkbox" checked={on} disabled={!!off} onChange={(e) => onToggle(e.target.checked)} />
        <span><b>{title}</b> - {children}{off && <> <i>({off})</i></>}</span>
      </label>
      {extra && <div className="hook-extra">{extra}</div>}
    </div>
  )
}

/**
 * The first seconds of the video: seven on/off switches, saved with your settings. Each one
 * adds or removes one thing and nothing else - switching one off never moves another.
 */
export default function HookPanel({ settings, onChange, onSettings, firstName, count, zoomFrom, zoom, biggest }: Props) {
  const hook = hookOf(settings.hook)
  const set = (patch: Partial<Hook>) => onChange({ hook: { ...hook, ...patch } })
  const madeUp = `How small is ${firstName ?? 'it'} really?`
  const down = settings.direction === 'descending'
  const finalOn = down ? settings.finalShotDown : settings.finalShot
  // What a zoom-in opening switches off: the video opens on the body, not on empty sky or a peek.
  const zoomOff = zoom && zoomFrom ? `the video opens on ${zoomFrom.name} instead` : null
  // What the static opening switches off: the first object is simply there on frame 0.
  const isStatic = !zoomOff && hook.opening === 'static'
  const staticOff = isStatic ? 'the Static opening already starts on the first object' : null

  return (
    <div className="controls">
      {zoomFrom && (
        <div className="wide subsection">
          <h3>Zoom-in opening: {zoomFrom.name}</h3>
          {zoom ? (
            <>
              <p className="muted small">
                The video opens on {zoomFrom.name} ({formatMetres(zoomFrom.metres, zoomFrom.unit)}) with its name and size written
                underneath, then dives into its face and lands on {firstName}. {zoomFrom.name} is at its true size, so the
                viewer has seen it whole before anything bigger turns up. Take the <code>@zoomfrom</code> line out of the list for the usual opening.
              </p>
              <label className="field">
                <span>Seconds on {zoomFrom.name} first <b>{settings.zoomHold.toFixed(1)} s</b></span>
                <input type="range" min={0} max={4} step={0.1} value={settings.zoomHold} onChange={(e) => onChange({ zoomHold: Number(e.target.value) })} />
              </label>
              <label className="field">
                <span>
                  Zoom length <b>x{settings.zoomPace.toFixed(2).replace(/0$/, '')}</b>
                  <span className="muted"> - {zoom.seconds.toFixed(1)} s now ({Math.round(zoom.doublings)} doublings down to {firstName}); worked out from how far it goes, this makes it longer or shorter</span>
                </span>
                <input type="range" min={0.5} max={2.5} step={0.05} value={settings.zoomPace} onChange={(e) => onChange({ zoomPace: Number(e.target.value) })} />
              </label>
              <label className="check">
                <input type="checkbox" checked={settings.zoomCaption} onChange={(e) => onChange({ zoomCaption: e.target.checked })} />
                <span>
                  <b>Show {zoomFrom.name}'s name and size</b> - written under it while the video opens on it, like every
                  object's. Untick when the video is about what is ON {zoomFrom.name}, not {zoomFrom.name} itself.
                </span>
              </label>
              <label className="check">
                <input type="checkbox" checked={settings.zoomKeep} onChange={(e) => onChange({ zoomKeep: e.target.checked })} />
                <span>
                  <b>Keep {zoomFrom.name} on screen the whole way</b> - from the first frame to the last, never fading, even
                  once bigger things arrive beside it. Off: it fades after the first object too big to fit on it.
                </span>
              </label>
              <label className="check" style={finalOn ? undefined : { opacity: 0.5 }}>
                <input type="checkbox" checked={settings.zoomBack && finalOn} disabled={!finalOn} onChange={(e) => onChange({ zoomBack: e.target.checked })} />
                <span>
                  <b>Show {zoomFrom.name} again in the last shot</b> - at its true size, so the biggest ones can be seen against it.
                  {!finalOn && <i> (needs "End on everything together" under the camera settings)</i>}
                  {finalOn && settings.zoomBack && biggest && biggest.metres < zoomFrom.metres && (
                    <span className="warn-text"> Nothing in the list is bigger than {zoomFrom.name}, so it fills the last shot with everything on its face.</span>
                  )}
                </span>
              </label>
            </>
          ) : (
            <p className="warn-text small">
              {zoomFrom.name} is not bigger than {down ? biggest?.name : firstName}, where the zoom would land {down ? '(going biggest first, the zoom lands on the biggest)' : ''} - so
              the video opens as usual. Use something bigger after <code>@zoomfrom</code>, or switch to smallest-to-biggest.
            </p>
          )}
        </div>
      )}
      <p className="wide muted small">
        The first 1-3 seconds decide whether people keep watching. Tick "Loop the first 3 seconds" under the
        preview to watch just this part over and over.
      </p>
      <div className="wide" style={zoomOff ? { opacity: 0.5 } : undefined}>
        <label className="field">
          <span>
            <b>Opening</b>
            {zoomOff && <i> ({zoomOff} - the @zoomfrom line is its own opening)</i>}
          </span>
          <select value={hook.opening} disabled={!!zoomOff} onChange={(e) => set({ opening: e.target.value as Hook['opening'] })}>
            <option value="static">Static - the first object is already there on frame 1</option>
            <option value="flyin">Fly in (the old way) - it slides in from the right over 2 seconds</option>
            <option value="flyleft">Fly in from the left - it slides in from the left over 2 seconds</option>
          </select>
        </label>
        <p className="muted small" style={{ margin: '4px 0 0' }}>
          Static: the very first frame shows {firstName ?? 'the first object'} at full size with its name and size written under it, and nothing
          moves until its time on screen is over. The white bars still drop in over it.
        </p>
      </div>

      {settings.moveStyle === 'slide' && !isStatic && (
        <p className="wide small">
          <b>Sliding in:</b> the video always opens on 0.2 s of empty sky and then the first object slides in, so
          <i> Instant start</i> and <i>Sneak peek</i> do nothing here. Everything else works the same.
        </p>
      )}

      <Switch
        on={hook.instantStart} onToggle={(v) => set({ instantStart: v })} title="Instant start" off={zoomOff ?? staticOff}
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

      {/* Where the two white bars hang. Greyed out (with the reason) when neither is switched on. */}
      <div className="wide" style={hook.titleBox || hook.hookText ? undefined : { opacity: 0.5 }}>
        <label className="field">
          <span>
            <b>How far down the white bars hang</b> - {barTopOf(hook)} px from the top
            {barTopOf(hook) === DEFAULT_HOOK.barTop && " (just under YouTube's top bar)"}
            {!(hook.titleBox || hook.hookText) && <i> (no white bar is switched on)</i>}
          </span>
          <input type="range" min={BAR_TOP.min} max={BAR_TOP.max} step={10} value={barTopOf(hook)} disabled={!(hook.titleBox || hook.hookText)}
            onChange={(e) => set({ barTop: Number(e.target.value) })} />
        </label>
        <p className="muted small" style={{ margin: '4px 0 0' }}>
          0 = touching the top edge; the phone camera and YouTube's top bar cover roughly the first 150 px.
          The bars only show in the first 3 seconds - drag the preview back to the start to see them.
          {barTopOf(hook) !== DEFAULT_HOOK.barTop && (
            <> <button type="button" className="btn ghost" onClick={() => set({ barTop: DEFAULT_HOOK.barTop })}>Back to {DEFAULT_HOOK.barTop}</button></>
          )}
        </p>
      </div>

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
        on={hook.peek} onToggle={(v) => set({ peek: v })} title="Sneak peek of the ending" off={zoomOff ?? staticOff}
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
        the real size under each name, counting up as it appears, and how much bigger it is than the one before.
        Off: the name (and the line's note) only.
      </Switch>

      <Switch on={hook.captionPlace === 'topLeft'} onToggle={(v) => set({ captionPlace: v ? 'topLeft' : 'under' })} title="Caption top-left">
        the name and the line's note in a block at the top left - bold name, thin text under it - like
        An-Ki's "How Big is the Outerverse". Off: centred under the objects. Not with "Caption moves with its object".
      </Switch>

      <Switch on={hook.instantCaption} onToggle={(v) => set({ instantCaption: v })} title="Caption already there">
        the name and the full size are up the moment each object first shows on screen -
        no fade, no counting up. Off: they come in once it has arrived.
      </Switch>

      <Switch on={hook.followCaption} onToggle={(v) => set({ followCaption: v })} title="Caption moves with its object">
        every object carries its own caption, glued under it: cut off by the edge as it slides in,
        shrinking with it as the camera pulls back. Always in full, like "Caption already there".
      </Switch>

      <Switch
        on={hook.punch} onToggle={(v) => set({ punch: v })} title="Punch-in on the first beat" off={zoomOff ? null : staticOff && 'the Static opening keeps the first shot still'}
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
