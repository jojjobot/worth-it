import { thumbUrl } from '../lib/api'
import { useProject } from '../state/ProjectContext'
import { StyleControls } from './StyleControls'

/** Step 4. One short line of writing for each clip, shown only while that clip plays. */
export function CaptionEditor() {
  const { clips, updateClip, style, updateStyle, rankOf, jumpToClip } = useProject()
  if (!style) return null

  if (!clips.length) {
    return (
      <div className="panel">
        <h2>No clips to caption yet</h2>
        <p className="hint">Go back to step 1 and add some clips first.</p>
      </div>
    )
  }

  return (
    <>
      <div className="panel">
        <h2>Say something about each clip</h2>
        <p className="hint">
          Keep it short - a few words reads best on a phone. Click a clip to see it in the preview.
          Leave one blank if it needs no caption.
        </p>
        <p className="hint">
          The <strong>name</strong> is the short one shown next to this clip's number in the list
          down the side, the moment the clip starts.
        </p>
      </div>

      <div className="clips">
        {clips.map((clip, i) => (
          <div className="clip row" key={clip.id} onClick={() => jumpToClip(i)}>
            <div className="thumbwrap">
              <img src={thumbUrl(clip)} alt="" loading="lazy" />
              <span className="badge">#{rankOf(i)}</span>
            </div>
            <div>
              <label className="meta" htmlFor={`cap-${clip.id}`}>{clip.name}</label>
              <input
                id={`cap-${clip.id}`}
                className="text-input"
                value={clip.caption}
                placeholder="Caption - what this clip is..."
                maxLength={80}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => updateClip(clip.id, { caption: e.target.value })}
              />
              <input
                id={`label-${clip.id}`}
                className="text-input"
                style={{ marginTop: 8 }}
                value={clip.label ?? ''}
                placeholder="Name for the side list - keep it very short"
                maxLength={30}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => updateClip(clip.id, { label: e.target.value })}
              />
            </div>
            <div className="actions">
              <button
                className="btn small ghost"
                onClick={(e) => { e.stopPropagation(); updateClip(clip.id, { caption: '', label: '' }) }}
                disabled={!clip.caption && !clip.label}
              >
                Clear
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="panel">
        <h2>How the captions look</h2>
        <p className="hint">
          All captions share one look. They sit low on the screen, clear of the buttons YouTube
          puts over your video. If the list down the side already says it all, turn them off.
        </p>
        <div className="field">
          <div className="toggle">
            <button
              className="btn"
              aria-pressed={style.caption.show !== false}
              onClick={() => updateStyle((s) => ({ ...s, caption: { ...s.caption, show: true } }))}
            >
              Show the captions
            </button>
            <button
              className="btn"
              aria-pressed={style.caption.show === false}
              onClick={() => updateStyle((s) => ({ ...s, caption: { ...s.caption, show: false } }))}
            >
              Hide them
            </button>
          </div>
        </div>
        {style.caption.show !== false && <StyleControls
          idPrefix="caption"
          value={style.caption}
          onChange={(patch) => updateStyle((s) => ({ ...s, caption: { ...s.caption, ...patch } }))}
        />}
      </div>
    </>
  )
}
