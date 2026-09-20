import { useRef, useState } from 'react'

import { api, voiceUrl } from '../lib/api'
import { useProject } from '../state/ProjectContext'
import type { OwnLine, OwnVoice } from '../lib/types'

/**
 * Speech made somewhere else, brought in. This is where every line in the video comes from:
 * the app itself does not speak (see server/voice.js).
 *
 * Make the lines wherever you like - ElevenLabs is the one this is written for - download
 * them, and drop them here: one for the hook, one for each clip, one for the end. Nothing is
 * generated, nothing is paid for by this app, and nothing is sent anywhere.
 *
 * The arranging lives in src/lib/voice.ts as it always did - spacing, ducking, pulling the
 * closing line back to finish on the last frame. What a file buys over a spoken line is
 * exactness with no waiting: its length is known the moment it lands, so the timings are
 * right immediately.
 */

/** One slot: the hook, a clip, or the line at the end. */
type Slot = {
  key: string
  title: string
  detail: string
  line: OwnLine | null
  put: (line: OwnLine | null) => void
}

const seconds = (n: number) => `${n.toFixed(1)} sec`

export function OwnVoicePanel() {
  const { clips, voiceOwn, setVoiceOwn, rankOf, timeline } = useProject()

  const [busy, setBusy] = useState(false)
  const [rejected, setRejected] = useState<{ name: string; message: string }[]>([])
  const player = useRef<HTMLAudioElement | null>(null)
  /** Which slot a "choose a file" click is filling, so one hidden input can serve them all. */
  const filling = useRef<Slot | null>(null)
  const picker = useRef<HTMLInputElement | null>(null)

  const patch = (change: (was: OwnVoice) => OwnVoice) => setVoiceOwn(change)

  const slots: Slot[] = [
    {
      key: 'hook',
      title: 'The hook',
      detail: 'Over the opening. The line that stops somebody scrolling.',
      line: voiceOwn.hook,
      put: (line) => patch((was) => ({ ...was, hook: line })),
    },
    ...clips.map((clip, index) => ({
      key: clip.id,
      title: `Number ${rankOf(index)}`,
      detail: clip.caption?.trim() || clip.label || `Clip ${index + 1}`,
      line: voiceOwn.clips[clip.id] ?? null,
      put: (line: OwnLine | null) =>
        patch((was) => ({ ...was, clips: { ...was.clips, [clip.id]: line } })),
    })),
    {
      key: 'outro',
      title: 'The line at the end',
      detail: 'The ask for the follow. It is placed to finish on the last frame.',
      line: voiceOwn.outro,
      put: (line) => patch((was) => ({ ...was, outro: line })),
    },
  ]

  const filled = slots.filter((slot) => slot.line).length

  /** Play one back. The very file the video will use - it has already been levelled. */
  function hear(line: OwnLine) {
    player.current?.pause()
    const audio = new Audio(voiceUrl(line.sound))
    player.current = audio
    audio.play().catch(() => { /* nothing to hear is not worth an error */ })
  }

  async function take(files: File[], into?: Slot) {
    if (!files.length) return
    setBusy(true)
    setRejected([])
    try {
      const { added, rejected: no } = await api.bringInVoice(files)
      setRejected(no)

      if (into) {
        // One slot was asked for by name, so only the first file goes in it - the rest would
        // be a surprise, and a surprise here means a line reading over the wrong clip.
        if (added[0]) {
          if (into.line) api.dropVoice(into.line.sound).catch(() => null)
          into.put(added[0])
        }
        for (const spare of added.slice(1)) api.dropVoice(spare.sound).catch(() => null)
        return
      }

      // Dropped on the panel rather than on a slot: fill the empty ones in order, which is
      // the order somebody making a countdown would have exported them in.
      let next = 0
      for (const slot of slots) {
        if (slot.line || next >= added.length) continue
        slot.put(added[next])
        next += 1
      }
      for (const spare of added.slice(next)) api.dropVoice(spare.sound).catch(() => null)
    } catch (err) {
      setRejected([{ name: 'Those files', message: err instanceof Error ? err.message : 'They could not be brought in.' }])
    } finally {
      setBusy(false)
    }
  }

  function clear(slot: Slot) {
    if (slot.line) api.dropVoice(slot.line.sound).catch(() => null)
    slot.put(null)
  }

  const spoken = slots.reduce((total, slot) => total + (slot.line?.seconds ?? 0), 0)

  return (
    <>
      <div className="panel">
        <h2>Your own recordings</h2>
        <p className="hint">
          Drop the files you downloaded in here - MP3 or WAV, one per line. Each one is
          re-made at this app's own loudness, so lines exported at different volumes still
          sit together under your music, and its length is measured as it lands, so the
          timings are right at once.
        </p>

        <div
          className={`drop${busy ? ' busy' : ''}`}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { e.preventDefault(); take([...e.dataTransfer.files]) }}
        >
          <p>
            {busy
              ? 'Bringing them in...'
              : 'Drop your voice files here - MP3, WAV, M4A or OGG'}
          </p>
          <p className="hint" style={{ marginBottom: 10 }}>
            Several at once is fine: they fill the empty slots below in order, top to bottom.
          </p>
          <button
            className="btn"
            disabled={busy}
            onClick={() => { filling.current = null; picker.current?.click() }}
          >
            Choose files
          </button>
        </div>

        <input
          ref={picker}
          type="file"
          accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg,.opus,.flac"
          multiple
          hidden
          onChange={(e) => {
            const files = [...(e.target.files ?? [])]
            const into = filling.current ?? undefined
            filling.current = null
            e.target.value = ''
            take(files, into)
          }}
        />

        {rejected.length > 0 && (
          <div className="problem">
            {rejected.map((no) => <p key={no.name}>{no.name}: {no.message}</p>)}
          </div>
        )}
      </div>

      <div className="panel">
        <h2>Where each one goes</h2>
        <p className="hint">
          {filled === 0
            ? 'Nothing brought in yet. A slot left empty is simply silent - you do not have to fill them all.'
            : `${filled} of ${slots.length} filled, ${seconds(spoken)} of talking in a ${seconds(timeline.total)} video.`}
        </p>

        <div className="ownlines">
          {slots.map((slot) => (
            <div
              key={slot.key}
              className={`ownline${slot.line ? ' has' : ''}`}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => { e.preventDefault(); take([...e.dataTransfer.files], slot) }}
            >
              <div className="what">
                <span className="name">{slot.title}</span>
                <span className="meta">{slot.detail}</span>
              </div>

              {slot.line ? (
                <div className="row">
                  <span className="meta" title={slot.line.name}>
                    {slot.line.name} - {seconds(slot.line.seconds)}
                  </span>
                  <button className="btn small" onClick={() => hear(slot.line as OwnLine)}>Hear it</button>
                  <button
                    className="btn small ghost"
                    onClick={() => { filling.current = slot; picker.current?.click() }}
                  >
                    Replace
                  </button>
                  <button className="btn small ghost" onClick={() => clear(slot)}>Remove</button>
                </div>
              ) : (
                <button
                  className="btn small"
                  disabled={busy}
                  onClick={() => { filling.current = slot; picker.current?.click() }}
                >
                  Put one here
                </button>
              )}
            </div>
          ))}
        </div>

        {voiceOwn.hook && clips.length > 0 && voiceOwn.clips[clips[0].id] && (
          <p className="hint" style={{ marginBottom: 0 }}>
            The hook and the first clip's line would talk over each other, so the first clip's
            is left out while a hook is there. Turn the cold open on in the Title step and the
            hook gets a place of its own, and clip one gets its line back.
          </p>
        )}
      </div>
    </>
  )
}
