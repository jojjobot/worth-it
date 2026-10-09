import { useCallback, useEffect, useState } from 'react'
import { loadPresets, savePreset, type PresetFile, type Settings } from '../lib/api'
import { presetFile, presetOf, readPreset, type Loaded, type Problem } from '../lib/presets'

type Props = { settings: Settings; onChange: (patch: Partial<Settings>) => void }

/** Pick a preset and load it (every setting it names at once, then a summary of what it set), or save the current settings as one. */
export default function PresetPanel({ settings, onChange }: Props) {
  const [files, setFiles] = useState<PresetFile[]>([])
  const [folder, setFolder] = useState('')
  const [picked, setPicked] = useState('')
  const [loaded, setLoaded] = useState<{ name: string; result: Loaded } | null>(null)
  const [problems, setProblems] = useState<{ name: string; list: Problem[] } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saveName, setSaveName] = useState('')
  const [saved, setSaved] = useState<string | null>(null)

  const look = useCallback(() => loadPresets().then((r) => {
    setFiles(r.presets)
    setFolder(r.folder)
    setPicked((p) => (p && r.presets.some((f) => f.name === p) ? p : r.presets[0]?.name ?? ''))
    return r.presets
  }), [])
  useEffect(() => { look().catch((e: Error) => setError(e.message)) }, [look])

  const load = async () => {
    setError(null); setProblems(null); setLoaded(null); setSaved(null)
    try {
      // Read the file again now - it may have been edited in a text editor since the list was made.
      const fresh = (await look()).find((f) => f.name === picked)
      if (!fresh) return setError(`The preset ${picked} is not in the presets folder any more.`)
      if (fresh.error) return setError(fresh.error)
      const { loaded: result, problems: list } = readPreset(fresh.preset, settings)
      if (!result) return setProblems({ name: picked, list })
      onChange(result.patch)
      setLoaded({ name: picked, result })
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const save = async (overwrite = false) => {
    setError(null); setSaved(null)
    const name = presetFile(saveName)
    if (!name) return setError('Give the preset a name first.')
    try {
      const r = await savePreset(name, presetOf(settings), overwrite)
      if (r.exists) {
        if (window.confirm(`There is already a preset called ${name}. Replace it with the current settings?`)) return save(true)
        return
      }
      setSaved(name)
      setPicked(name)
      await look()
    } catch (e) {
      setError((e as Error).message)
    }
  }

  return (
    <div className="presets">
      <div className="row">
        <label className="field">
          <span>Preset</span>
          <select value={picked} onChange={(e) => setPicked(e.target.value)} onFocus={() => { look().catch(() => {}) }}>
            {files.length === 0 && <option value="">(none saved yet)</option>}
            {files.map((f) => <option key={f.name} value={f.name}>{f.name}{f.error ? ' (cannot be read)' : ''}</option>)}
          </select>
        </label>
        <button className="btn" disabled={!picked} onClick={load}>Load</button>
      </div>

      {error && <p className="warn-text small">{error}</p>}
      {problems && (
        <div className="warn-text small">
          <p><b>{problems.name}</b> was not loaded - nothing was changed. Fix {problems.list.length === 1 ? 'this' : 'these'} in the file and press Load again:</p>
          <ul>{problems.list.map((p, i) => <li key={i}>{p.message}</li>)}</ul>
        </div>
      )}
      {loaded && (
        <div className="preset-summary">
          <p><b>Loaded {loaded.name}.</b> It set:</p>
          <table className="small">
            <tbody>
              {loaded.result.summary.map((l) => (
                <tr key={l.label} className={l.fill ? 'fill' : ''}>
                  <td className="muted">{l.label}</td>
                  <td><b>{l.value}</b>{l.note && <span className="muted"> - {l.note}</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {loaded.result.untouched.length > 0 && (
            <p className="muted small">Left as they were: {loaded.result.untouched.join(', ')}.</p>
          )}
          {loaded.result.summary.some((l) => l.fill) && (
            <p className="warn-text small">Type this video's premise banner and hook line in <b>4. Hook settings</b>.</p>
          )}
        </div>
      )}

      <div className="row">
        <label className="field">
          <span>Save the current settings as</span>
          <input type="text" value={saveName} placeholder="my-preset" maxLength={60} onChange={(e) => setSaveName(e.target.value)} />
        </label>
        <button className="btn ghost" disabled={!presetFile(saveName)} onClick={() => save()}>Save current as preset</button>
      </div>
      {saved && <p className="muted small">Saved as <code>presets/{saved}.json</code>.</p>}
      <p className="muted small">
        Presets are files in <code>{folder || 'scale-maker/presets'}</code> - open one in Notepad to change it. The list, the
        sounds and your saved camera styles are never put in a preset. The premise banner and hook line are kept empty, to be typed for each video.
      </p>
    </div>
  )
}
