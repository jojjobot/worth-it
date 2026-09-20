import { useRef, useState } from 'react'
import { MAX_CLIPS, useProject } from '../state/ProjectContext'

/** The big area you drop video files onto. Clicking it opens the normal file picker. */
export function DropZone() {
  const { addFiles, uploading, clips, entries } = useProject()
  // With a pasted list on the page, clips dropped here are put straight onto the cards
  // still waiting for one, from the top. Saying so is the difference between a drop that
  // looks like it did nothing and one that did the matching up for you.
  const waiting = entries.filter((e) => !e.clipId).length
  const [over, setOver] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const full = clips.length >= 10

  function take(list: FileList | null) {
    if (!list || full) return
    addFiles(Array.from(list))
  }

  return (
    <div
      className={`drop${over ? ' over' : ''}${clips.length ? ' compact' : ''}`}
      onDragOver={(e) => { e.preventDefault(); setOver(true) }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files) }}
    >
      {uploading !== null ? (
        <>
          <h3>Adding your clips...</h3>
          <p>{uploading}% copied. Big files take a moment.</p>
        </>
      ) : full ? (
        <>
          <h3>That is {MAX_CLIPS} clips - the most one video can hold</h3>
          <p>Remove one below if you want to swap it for another.</p>
        </>
      ) : clips.length ? (
        <>
          <h3>Add another clip</h3>
          <p>
            Drag it here, or pick it from your folders. {MAX_CLIPS - clips.length} more will fit.
            {waiting > 0 && ` Anything dropped here goes onto the ${waiting === 1 ? 'card' : 'cards'} still waiting in step 1.`}
          </p>
          <button className="btn" onClick={() => fileInput.current?.click()}>
            Choose files
          </button>
        </>
      ) : (
        <>
          <h3>Drag your video clips here</h3>
          <p>
            MP4, MOV or WebM. Add between 3 and 10 of them.
            {waiting > 0 && ` They go onto the ${waiting} ${waiting === 1 ? 'card' : 'cards'} waiting in step 1, from the top.`}
          </p>
          <button className="btn primary" onClick={() => fileInput.current?.click()}>
            Choose files instead
          </button>
        </>
      )}
      <input
        ref={fileInput}
        type="file"
        accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm,.m4v"
        multiple
        hidden
        onChange={(e) => { take(e.target.files); e.target.value = '' }}
      />
    </div>
  )
}
