import { useState } from 'react'
import { useProject } from '../state/ProjectContext'

/**
 * A saved look is every setting plus the wording, under a name you choose. It is how a
 * channel keeps one video looking like the last: swap the clips, keep everything else.
 * Clips are never part of it - those belong to one video only.
 */
export function TemplatePanel() {
  const { templates, saveTemplate, applyTemplate, startFromTemplate, deleteTemplate, clips } = useProject()
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)

  const existing = templates.some((t) => t.name.toLowerCase() === name.trim().toLowerCase())

  async function save() {
    if (!name.trim() || busy) return
    setBusy(true)
    await saveTemplate(name.trim())
    setName('')
    setBusy(false)
  }

  async function startNew(id: string) {
    const template = templates.find((t) => t.id === id)
    if (!template || busy) return
    const ok = clips.length === 0 || window.confirm(
      `Start a new video using "${template.name}"?\n\n`
      + `Your ${clips.length} clip${clips.length === 1 ? '' : 's'} will be removed to make room `
      + 'for the next lot. The look, the wording and your music are kept.',
    )
    if (!ok) return
    setBusy(true)
    await startFromTemplate(template)
    setBusy(false)
  }

  return (
    <div className="panel">
      <h2>Saved looks</h2>
      <p className="hint">
        Save everything about this video except the clips - the title, the colours, the list,
        the sound, the timing - then start the next one from it. Every big ranking channel
        posts the same look over and over; this is how.
      </p>

      <div className="field">
        <label htmlFor="template-name">Save how this video looks</label>
        <div className="slider-row">
          <input
            id="template-name"
            className="text-input"
            value={name}
            maxLength={60}
            placeholder="My ranking look"
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') save() }}
          />
          <button className="btn primary" disabled={!name.trim() || busy} onClick={save}>
            {existing ? 'Replace it' : 'Save it'}
          </button>
        </div>
        {existing && (
          <p className="hint" style={{ marginTop: 8, marginBottom: 0 }}>
            There is already a look called "{name.trim()}". Saving will write over it.
          </p>
        )}
      </div>

      {templates.length === 0 ? (
        <p className="hint" style={{ marginBottom: 0 }}>
          Nothing saved yet. Get one video looking right, then save it here.
        </p>
      ) : (
        <div className="templates">
          {templates.map((t) => (
            <div className="template" key={t.id}>
              <div>
                <div className="name">{t.name}</div>
                <div className="meta">{t.title || 'No title saved'}</div>
              </div>
              <div className="actions">
                <button className="btn small" disabled={busy} onClick={() => applyTemplate(t)}>
                  Use this look
                </button>
                <button className="btn small ghost" disabled={busy} onClick={() => startNew(t.id)}>
                  New video from it
                </button>
                <button
                  className="btn small ghost"
                  disabled={busy}
                  onClick={() => {
                    if (window.confirm(`Delete the saved look "${t.name}"?`)) deleteTemplate(t.id)
                  }}
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      <p className="hint" style={{ marginTop: 12, marginBottom: 0 }}>
        <strong>Use this look</strong> keeps your clips and changes everything around them.
        <strong> New video from it</strong> also clears the clips, ready for the next one.
      </p>
    </div>
  )
}
