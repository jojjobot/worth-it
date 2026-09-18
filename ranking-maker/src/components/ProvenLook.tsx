import { useState } from 'react'
import { provenLook } from '../lib/proven'
import type { Style } from '../lib/types'
import { useProject } from '../state/ProjectContext'

/**
 * One button that puts every setting onto the format the ranking videos which travel all
 * share, fitted to THIS video - the title sized so it does not wrap onto a third line, the
 * side list sized and placed in the room that is left, the big number turned off so nothing
 * is said twice - while anything you have WRITTEN about a clip is kept and fitted in.
 *
 * It writes over settings the user may have spent time on, so it always says exactly what
 * it changed and leaves a way to put it straight back.
 */
export function ProvenLook() {
  const {
    style, title, subtitle, strapline, voiceHook, railEntries, clips, music, timeline, updateStyle,
  } = useProject()
  const [changed, setChanged] = useState<string[] | null>(null)
  const [notes, setNotes] = useState<string[]>([])
  const [undo, setUndo] = useState<Style | null>(null)

  if (!style) return null

  function apply() {
    if (!style) return
    const result = provenLook({
      style,
      title,
      subtitle,
      strapline,
      entries: railEntries,
      captions: clips.map((c) => c.caption),
      hasMusic: !!music,
      voiceHook,
      totalSeconds: timeline.total,
    })
    setUndo(style)
    updateStyle(() => result.style)
    setChanged(result.changed)
    setNotes(result.notes)
  }

  function putBack() {
    if (!undo) return
    const back = undo
    updateStyle(() => back)
    setUndo(null)
    setChanged(null)
    setNotes([])
  }

  return (
    <div className="panel">
      <h2>Make it look like the ones that work</h2>
      <p className="hint">
        Every setting at once: big block capitals on a solid black band, one word in yellow,
        the countdown down the left, nothing saying the same thing twice, a freeze on
        each cut and a loop back to the start. Sizes and positions are measured against
        your own title and your own clips, so nothing lands on top of anything else.
        Anything you have written about a clip is kept, and given room along the bottom.
      </p>

      <div className="slider-row" style={{ gap: 10 }}>
        <button className="btn primary" onClick={apply}>
          {changed ? 'Do it again' : 'Set it all up for me'}
        </button>
        {undo && (
          <button className="btn ghost" onClick={putBack}>
            Put it back how it was
          </button>
        )}
      </div>

      {changed && (
        <>
          <ul className="did">
            {changed.map((line) => <li key={line}>{line}</li>)}
          </ul>
          {notes.length > 0 && (
            <>
              <p className="hint" style={{ margin: '14px 0 6px', fontWeight: 600 }}>
                Still down to you
              </p>
              <ul className="did todo">
                {notes.map((line) => <li key={line}>{line}</li>)}
              </ul>
            </>
          )}
          <p className="hint" style={{ marginTop: 12, marginBottom: 0 }}>
            Watch the preview on the right. Anything you disagree with, change it below -
            this is a starting point, not a lock.
          </p>
        </>
      )}
    </div>
  )
}
