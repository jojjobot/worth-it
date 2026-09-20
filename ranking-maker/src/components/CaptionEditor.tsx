import { thumbUrl } from '../lib/api'
import { useProject } from '../state/ProjectContext'
import { StyleControls } from './StyleControls'

/**
 * Step 5. How the per-clip writing LOOKS.
 *
 * The words themselves are no longer typed here: they come out of the paste box in step 1,
 * a whole ranking at a time, and are tweaked on the cards there. This page shows what each
 * clip ends up saying so it can be checked against the preview, and owns the one look they
 * all share.
 */
export function CaptionEditor({ onEdit }: { onEdit?: () => void }) {
  const { clips, style, updateStyle, rankOf, jumpToClip, entries } = useProject()
  if (!style) return null

  if (!clips.length) {
    return (
      <div className="panel">
        <h2>No clips to write about yet</h2>
        <p className="hint">Paste your rankings in step 1 and drop a clip on each card.</p>
      </div>
    )
  }

  const written = clips.filter((c) => c.caption.trim()).length
  const hidden = style.caption.show === false

  return (
    <>
      <div className="panel">
        <h2>What each clip says</h2>
        <p className="hint">
          This is the line shown while that clip is playing - the fact you pasted underneath
          its title. It appears as the clip starts and goes again when the next one does.
          The short <strong>name</strong> beside it is what is revealed next to that clip's
          number in the list down the side.
        </p>
        <p className="hint" style={{ marginBottom: 0 }}>
          The words are written in step 1, where the whole list lives together.
          {onEdit && (
            <>
              {' '}
              <button className="btn small" style={{ marginLeft: 6 }} onClick={onEdit}>
                Go and edit the wording
              </button>
            </>
          )}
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
              <div className="name">{clip.label?.trim() || 'No name for the side list'}</div>
              <div className="said">
                {clip.caption.trim() || <span className="hint">Nothing written for this one.</span>}
              </div>
              <div className="meta" style={{ margin: '6px 0 0' }}>{clip.name}</div>
            </div>
          </div>
        ))}
      </div>

      {entries.length === 0 && (
        <div className="panel">
          <h2>These clips have no cards</h2>
          <p className="hint" style={{ margin: 0 }}>
            This video was made before the paste box existed, so its words live on the clips
            themselves. Step 1 can make a card for each one from what it already says, and
            then the whole list can be edited as text.
          </p>
        </div>
      )}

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
