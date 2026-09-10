import { useState } from 'react'
import { thumbUrl } from '../lib/api'
import { seconds } from '../lib/format'
import { useProject } from '../state/ProjectContext'
import { LengthMeter } from './LengthMeter'
import { MotionControls } from './MotionControls'
import type { MotionMode } from '../lib/types'

/**
 * Step 2. Put the clips in the order they should appear.
 * Drag them, or use the arrows - whichever you find easier.
 */
export function OrderList() {
  const { clips, reorder, shuffle, mixUpOrder, rankMode, setRankMode, rankOf, setRank,
    jumpToClip, updateClip, style } = useProject()
  const [dragFrom, setDragFrom] = useState<number | null>(null)
  const [dragOver, setDragOver] = useState<number | null>(null)
  const pushOn = (style?.motion.amount ?? 0) > 0

  if (!clips.length) {
    return (
      <div className="panel">
        <h2>Nothing to put in order yet</h2>
        <p className="hint">Go back to step 1 and add some clips first.</p>
      </div>
    )
  }

  function drop(to: number) {
    if (dragFrom !== null) reorder(dragFrom, to)
    setDragFrom(null)
    setDragOver(null)
  }

  return (
    <>
      <div className="panel">
        <h2>Put your clips in order</h2>
        <p className="hint">
          The clip at the top plays first. A countdown starts at the highest number and
          finishes on #1, so put your best clip at the bottom.
        </p>

        <div className="field">
          <label>
            Where does the number come from?
            <span className="sub"> Try both and watch the badges change.</span>
          </label>
          <div className="toggle">
            <button
              className="btn"
              aria-pressed={rankMode === 'position'}
              onClick={() => setRankMode('position')}
            >
              By position
            </button>
            <button
              className="btn"
              aria-pressed={rankMode === 'clip'}
              onClick={() => setRankMode('clip')}
            >
              Stuck to the clip
            </button>
          </div>
          <p className="hint" style={{ marginTop: 8, marginBottom: 0 }}>
            {rankMode === 'position'
              ? 'The top clip always gets the highest number. Move a clip and its number changes.'
              : 'Each clip keeps the number you gave it, wherever you move it to.'}
          </p>
        </div>

        <div className="transport" style={{ flexWrap: 'wrap' }}>
          <button className="btn" onClick={shuffle}>Shuffle the order</button>
          <button className="btn" onClick={mixUpOrder} disabled={clips.length < 3}>
            Mix up the reveal order
          </button>
        </div>
        <p className="hint" style={{ marginTop: 10, marginBottom: 0 }}>
          <strong>Mix up the reveal order</strong> jumps around the countdown on purpose -
          #4, then #2, then #5 - and still finishes on #1, so nobody can guess what is
          coming next. It pins each number to its clip for you.
        </p>
      </div>

      <div className="clips">
        {clips.map((clip, i) => (
          <div
            key={clip.id}
            className={`clip row${dragFrom === i ? ' dragging' : ''}${dragOver === i ? ' drop-target' : ''}`}
            draggable
            onDragStart={() => setDragFrom(i)}
            onDragEnd={() => { setDragFrom(null); setDragOver(null) }}
            onDragOver={(e) => { e.preventDefault(); setDragOver(i) }}
            onDrop={(e) => { e.preventDefault(); drop(i) }}
            onClick={() => jumpToClip(i)}
          >
            <div className="thumbwrap">
              <img src={thumbUrl(clip)} alt="" loading="lazy" />
              <span className="badge">#{rankOf(i)}</span>
            </div>

            <div>
              <div className="name">{clip.name}</div>
              <div className="meta">
                Plays {i === 0 ? 'first' : i === clips.length - 1 ? 'last' : `${i + 1}${nth(i + 1)}`}
                {' - '}{seconds(clip.trimEnd - clip.trimStart)} on screen
              </div>
              {rankMode === 'clip' && (
                <label className="meta" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  This clip is number
                  <select
                    className="text-input"
                    style={{ width: 90, minHeight: 44 }}
                    value={clip.rank ?? clips.length - i}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => setRank(clip.id, Number(e.target.value))}
                  >
                    {clips.map((_, n) => (
                      <option key={n} value={n + 1}>#{n + 1}</option>
                    ))}
                  </select>
                </label>
              )}
              {pushOn && (
                <label className="meta" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  Push
                  <select
                    className="text-input"
                    style={{ width: 150, minHeight: 44 }}
                    value={clip.motion ?? 'default'}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => updateClip(clip.id, {
                      motion: e.target.value as MotionMode | 'default',
                    })}
                  >
                    <option value="default">Same as the rest</option>
                    <option value="in">Closes in</option>
                    <option value="out">Pulls back</option>
                    <option value="none">Stays still</option>
                  </select>
                </label>
              )}
            </div>

            <div className="actions">
              <button
                className="btn icon"
                title="Move this clip up"
                disabled={i === 0}
                onClick={(e) => { e.stopPropagation(); reorder(i, i - 1) }}
              >
                ↑
              </button>
              <button
                className="btn icon"
                title="Move this clip down"
                disabled={i === clips.length - 1}
                onClick={(e) => { e.stopPropagation(); reorder(i, i + 1) }}
              >
                ↓
              </button>
              <span className="grip" title="Drag me">⠿</span>
            </div>
          </div>
        ))}
      </div>

      <LengthMeter />
      <MotionControls />
    </>
  )
}

function nth(n: number) {
  if (n === 2) return 'nd'
  if (n === 3) return 'rd'
  return 'th'
}
