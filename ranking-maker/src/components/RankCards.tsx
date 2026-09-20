import { useRef, useState, type DragEvent } from 'react'
import { thumbUrl } from '../lib/api'
import { clock } from '../lib/format'
import { TITLE_COMFORT } from '../lib/rankparse'
import { useProject } from '../state/ProjectContext'
import type { RankEntry } from '../lib/types'

/** How a clip already in this video is carried from one card to another. */
const CLIP_DRAG = 'application/x-ranking-clip'

/**
 * One card per entry in the pasted list: the number, the words, and a slot for the clip.
 *
 * The slot takes three things, because people reach for different ones: a video file
 * dragged straight off the desktop, a clip already in this video dragged off another card
 * or out of the tray at the bottom, or the plain old file picker. Dropping a file on a card
 * uploads it and puts it on THAT card - so a pasted list plus five drags is the whole job.
 */
export function RankCards() {
  const { entries, clips, uploading } = useProject()
  if (!entries.length) return null

  const carded = new Set(entries.map((e) => e.clipId).filter(Boolean) as string[])
  const loose = clips.filter((c) => !carded.has(c.id))
  const waiting = entries.filter((e) => !e.clipId).length

  return (
    <>
      <div className="panel">
        <h2>
          {waiting === 0
            ? 'Every card has its clip'
            : `${waiting} ${waiting === 1 ? 'card is' : 'cards are'} still waiting for a clip`}
        </h2>
        <p className="hint" style={{ margin: 0 }}>
          Drag the clip for each entry onto its card. Everything else - the words, the
          numbers, the order - came out of the paste box. You can still tweak any line here.
        </p>
      </div>

      <div className="rank-cards">
        {entries.map((entry) => <Card key={entry.id} entry={entry} />)}
      </div>

      {loose.length > 0 && (
        <div className="panel">
          <h2>{loose.length === 1 ? 'One clip is on no card' : `${loose.length} clips are on no card`}</h2>
          <p className="hint">
            These are in the video but have no entry of their own. Drag one onto a card, or
            take it out in step 2.
          </p>
          <div className="loose-clips">
            {loose.map((clip) => (
              <div
                key={clip.id}
                className="loose-clip"
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData(CLIP_DRAG, clip.id)
                  e.dataTransfer.setData('text/plain', clip.id)
                  e.dataTransfer.effectAllowed = 'move'
                }}
              >
                <img src={thumbUrl(clip)} alt="" loading="lazy" />
                <span>{clip.name}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {uploading !== null && (
        <div className="panel">
          <h2>Adding that clip...</h2>
          <p className="hint" style={{ margin: 0 }}>{uploading}% copied. Big files take a moment.</p>
        </div>
      )}
    </>
  )
}

function Card({ entry }: { entry: RankEntry }) {
  const { clips, entries, updateEntry, assignClip, addFiles, jumpToClip } = useProject()
  const [over, setOver] = useState(false)
  const picker = useRef<HTMLInputElement>(null)

  const clip = entry.clipId ? clips.find((c) => c.id === entry.clipId) ?? null : null
  const playing = clip ? clips.findIndex((c) => c.id === clip.id) : -1

  function take(e: DragEvent) {
    e.preventDefault()
    setOver(false)
    // A clip already in the video, carried off another card or out of the tray.
    const moving = e.dataTransfer.getData(CLIP_DRAG) || e.dataTransfer.getData('text/plain')
    if (moving && clips.some((c) => c.id === moving)) {
      assignClip(entry.id, moving)
      return
    }
    // Otherwise it came off the desktop: upload it onto THIS card.
    if (e.dataTransfer.files?.length) addFiles(Array.from(e.dataTransfer.files), entry.id)
  }

  return (
    <div className="rank-card">
      <div className="rank-no">#{entry.rank}</div>

      <div className="rank-words">
        <input
          className="text-input"
          value={entry.title}
          maxLength={60}
          placeholder="The title for this entry"
          aria-label={`Title for number ${entry.rank}`}
          onChange={(e) => updateEntry(entry.id, { title: e.target.value })}
        />
        {entry.title.trim().length > TITLE_COMFORT && (
          <span className="too-long">
            {entry.title.trim().length} letters - the list down the side has room for about{' '}
            {TITLE_COMFORT}, so it will be cut short there.
          </span>
        )}
        <textarea
          className="text-input"
          rows={2}
          value={entry.fact}
          maxLength={200}
          placeholder="The fact underneath. Leave it blank for none."
          aria-label={`Fact for number ${entry.rank}`}
          onChange={(e) => updateEntry(entry.id, { fact: e.target.value })}
        />
      </div>

      <div
        className={`rank-slot${over ? ' over' : ''}${clip ? ' filled' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setOver(true) }}
        onDragLeave={() => setOver(false)}
        onDrop={take}
      >
        {clip ? (
          <>
            <div
              className="slot-clip"
              draggable
              title="Drag me onto another card to swap them over"
              onDragStart={(e) => {
                e.dataTransfer.setData(CLIP_DRAG, clip.id)
                e.dataTransfer.setData('text/plain', clip.id)
                e.dataTransfer.effectAllowed = 'move'
              }}
              onClick={() => playing >= 0 && jumpToClip(playing)}
            >
              <img src={thumbUrl(clip)} alt="" loading="lazy" />
              <span className="len">{clock(clip.trimEnd - clip.trimStart)}</span>
            </div>
            <div className="slot-name">{clip.name}</div>
            <div className="slot-meta">
              {playing === 0 ? 'Plays first' : playing === clips.length - 1 ? 'Plays last' : `Plays ${playing + 1}${nth(playing + 1)}`}
            </div>
            <button className="btn small ghost" onClick={() => assignClip(entry.id, null)}>
              Take it off
            </button>
          </>
        ) : (
          <>
            <div className="slot-empty">Drop the clip for #{entry.rank} here</div>
            <button className="btn small" onClick={() => picker.current?.click()}>
              Choose a file
            </button>
          </>
        )}
        <input
          ref={picker}
          type="file"
          accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm,.m4v"
          hidden
          onChange={(e) => {
            if (e.target.files?.length) addFiles(Array.from(e.target.files), entry.id)
            e.target.value = ''
          }}
        />
      </div>
    </div>
  )
}

function nth(n: number) {
  if (n === 2) return 'nd'
  if (n === 3) return 'rd'
  return 'th'
}
