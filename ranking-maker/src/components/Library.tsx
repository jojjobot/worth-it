import { useEffect, useState } from 'react'
import { useProject } from '../state/ProjectContext'
import { thumbUrl } from '../lib/api'
import { clock, whenever } from '../lib/format'

/**
 * The screen the app opens on: every video you have made or are still making, plus the
 * button that starts a new one. Nothing here throws anything away by itself - finishing
 * one video and starting the next used to mean losing the first.
 */
export function Library({ onTakeApart }: { onTakeApart: () => void }) {
  const {
    projects, busyProject, openProject, newProject, renameProject, copyProject, deleteProject,
    refreshProjects, templates, startFromTemplate,
  } = useProject()

  const [renaming, setRenaming] = useState<string | null>(null)
  const [draft, setDraft] = useState('')

  // Coming back from a video shows what has just been done to it.
  useEffect(() => { refreshProjects() }, [refreshProjects])

  function startRename(id: string, name: string) {
    setRenaming(id)
    setDraft(name)
  }

  async function keepName(id: string) {
    const wanted = draft.trim()
    setRenaming(null)
    if (wanted) await renameProject(id, wanted)
  }

  return (
    <div className="library">
      <div className="panel start">
        <div>
          <h2>My videos</h2>
          <p className="hint" style={{ marginBottom: 0 }}>
            Every video is saved here on its own - its clips, its wording and its look.
            Open one to carry on where you left off.
          </p>
        </div>
        <button
          className="btn primary"
          disabled={busyProject}
          onClick={() => newProject()}
        >
          Start a new video
        </button>
      </div>

      {templates.length > 0 && (
        <div className="panel">
          <h2>Start from a saved look</h2>
          <p className="hint">
            A new video with the title, colours, list and sound of one you have already made.
          </p>
          <div className="look-row">
            {templates.map((t) => (
              <button
                key={t.id}
                className="btn small"
                disabled={busyProject}
                onClick={() => startFromTemplate(t)}
              >
                {t.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {projects.length === 0 ? (
        <div className="panel">
          <h2>Nothing saved yet</h2>
          <p className="hint" style={{ marginBottom: 0 }}>
            Press <strong>Start a new video</strong> above to make your first one. You can
            also take a ranking video you have downloaded apart, and start from the clips
            that come out of it.
          </p>
        </div>
      ) : (
        <div className="projects">
          {projects.map((p) => (
            <div className="project" key={p.id}>
              <button
                className="shot"
                title="Open this video"
                onClick={() => openProject(p.id)}
                disabled={busyProject}
              >
                {p.cover
                  ? <img src={thumbUrl({ id: p.cover })} alt="" />
                  : <span className="empty">No clips yet</span>}
              </button>

              <div className="about">
                {renaming === p.id ? (
                  <input
                    className="text-input"
                    autoFocus
                    value={draft}
                    maxLength={60}
                    onChange={(e) => setDraft(e.target.value)}
                    onBlur={() => keepName(p.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') keepName(p.id)
                      if (e.key === 'Escape') setRenaming(null)
                    }}
                  />
                ) : (
                  <div className="name" onDoubleClick={() => startRename(p.id, p.name)}>{p.name}</div>
                )}
                <div className="meta">
                  {p.clipCount === 0
                    ? 'Empty'
                    : `${p.clipCount} clip${p.clipCount === 1 ? '' : 's'} - ${clock(p.seconds)}`}
                  {' - '}{whenever(p.updatedAt)}
                </div>
                {/* The title only earns a line of its own when it is not already the name. */}
                {p.title && p.title.trim() !== p.name.trim() && (
                  <div className="wording">{p.title}</div>
                )}
              </div>

              <div className="doings">
                <button className="btn small primary" disabled={busyProject} onClick={() => openProject(p.id)}>
                  Open
                </button>
                <button className="btn small ghost" disabled={busyProject} onClick={() => startRename(p.id, p.name)}>
                  Rename
                </button>
                <button className="btn small ghost" disabled={busyProject} onClick={() => copyProject(p.id)}>
                  Duplicate
                </button>
                <button
                  className="btn small ghost"
                  disabled={busyProject}
                  onClick={() => {
                    const ok = window.confirm(
                      `Delete "${p.name}"?\n\n`
                      + 'Its clips go too, unless another video is using them. '
                      + 'Videos you have already saved to the output folder are never touched.',
                    )
                    if (ok) deleteProject(p.id)
                  }}
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="panel apart-offer">
        <div>
          <strong>Got a finished ranking video?</strong>
          <p className="hint" style={{ margin: '2px 0 0' }}>
            Take the clips back out of it - writing cut away, one file per clip - and start
            a new video from them.
          </p>
        </div>
        <button className="btn" onClick={onTakeApart}>Take a video apart</button>
      </div>
    </div>
  )
}
