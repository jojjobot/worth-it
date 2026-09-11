import { thumbUrl } from '../lib/api'
import { useProject } from '../state/ProjectContext'
import { StyleControls } from './StyleControls'

/**
 * Step 4. A line of writing for each clip saying what is happening in it, shown only while
 * that clip plays. Every one is optional - a clip left blank simply gets no writing.
 */
export function CaptionEditor() {
  const { clips, updateClip, style, updateStyle, rankOf, jumpToClip } = useProject()
  if (!style) return null

  if (!clips.length) {
    return (
      <div className="panel">
        <h2>No clips to write about yet</h2>
        <p className="hint">Go back to step 1 and add some clips first.</p>
      </div>
    )
  }

  const written = clips.filter((c) => c.caption.trim()).length
  const hidden = style.caption.show === false

  return (
    <>
      <div className="panel">
        <h2>Say what is happening in each clip</h2>
        <p className="hint">
          A line of your own for any clip that needs one - what the moment is, why it is on
          the list, what to look at. It appears while that clip is playing and goes again
          when the next one starts. Click a clip to see it in the preview.
        </p>
        <p className="hint">
          Every one is optional. Leave a clip blank and it simply gets no writing. Long lines
          wrap onto a second line by themselves, but short reads better on a phone.
        </p>
        <p className="hint">
          The <strong>name</strong> underneath is the short one shown next to this clip's
          number in the list down the side, the moment the clip starts.
        </p>
      </div>

      {hidden && written > 0 && (
        <div className="panel warn">
          <h2>This writing is switched off</h2>
          <p className="hint">
            {written === 1 ? 'One clip has' : `${written} clips have`} something written, but
            the writing is turned off further down this page, so none of it is in the video.
          </p>
          <button
            className="btn primary"
            onClick={() => updateStyle((s) => ({ ...s, caption: { ...s.caption, show: true } }))}
          >
            Show it
          </button>
        </div>
      )}

      <div className="clips">
        {clips.map((clip, i) => (
          <div className="clip row" key={clip.id} onClick={() => jumpToClip(i)}>
            <div className="thumbwrap">
              <img src={thumbUrl(clip)} alt="" loading="lazy" />
              <span className="badge">#{rankOf(i)}</span>
            </div>
            <div>
              <label className="meta" htmlFor={`cap-${clip.id}`}>{clip.name}</label>
              <textarea
                id={`cap-${clip.id}`}
                className="text-input"
                rows={2}
                value={clip.caption}
                placeholder="What is happening here? Leave blank for none"
                maxLength={200}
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
        <h2>How that writing looks</h2>
        <p className="hint">
          It all shares one look. It sits low on the screen, clear of the buttons YouTube puts
          over your video. If the list down the side already says it all, turn it off - two
          lots of writing saying the same thing is the commonest thing wrong with a homemade
          one. Anything you have written is kept either way.
        </p>
        <div className="field">
          <div className="toggle">
            <button
              className="btn"
              aria-pressed={!hidden}
              onClick={() => updateStyle((s) => ({ ...s, caption: { ...s.caption, show: true } }))}
            >
              Show it
            </button>
            <button
              className="btn"
              aria-pressed={hidden}
              onClick={() => updateStyle((s) => ({ ...s, caption: { ...s.caption, show: false } }))}
            >
              Hide it
            </button>
          </div>
        </div>
        {!hidden && <StyleControls
          idPrefix="caption"
          value={style.caption}
          onChange={(patch) => updateStyle((s) => ({ ...s, caption: { ...s.caption, ...patch } }))}
        />}
      </div>
    </>
  )
}
