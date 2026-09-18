import { useEffect, useRef, useState } from 'react'
import { api } from '../lib/api'
import { clock, megabytes } from '../lib/format'
import { CANVAS_H, CANVAS_W, drawOpener, drawOverlay, openerBeat } from '../lib/overlay'
import { FPS, openerSeconds } from '../lib/playback'
import type { OpenerSfxName } from '../lib/types'
import { useProject } from '../state/ProjectContext'
import { LengthMeter } from './LengthMeter'

type Stage =
  | { kind: 'idle' }
  | { kind: 'working'; id: string; percent: number }
  | { kind: 'done'; file: string; bytes: number | null }
  | { kind: 'failed'; message: string }

/** The last step. Make the finished MP4. */
export function ExportPanel() {
  const { clips, timeline, style, title, titleColors, subtitle, strapline, music,
    rankOf, railEntries, health, spoken } = useProject()
  const [stage, setStage] = useState<Stage>({ kind: 'idle' })
  const poll = useRef<number | undefined>(undefined)

  useEffect(() => () => window.clearInterval(poll.current), [])

  const tooFew = clips.length < 2
  const ready = health?.ok && !tooFew

  /** Draw this clip's overlay at full size and hand it over as a see-through picture. */
  function overlayFor(index: number): string {
    const canvas = document.createElement('canvas')
    canvas.width = CANVAS_W
    canvas.height = CANVAS_H
    const ctx = canvas.getContext('2d')
    if (!ctx || !style) return ''
    drawOverlay(ctx, {
      style,
      title,
      titleColors,
      subtitle,
      strapline,
      caption: clips[index].caption,
      rank: rankOf(index),
      entries: railEntries,
      playing: index,
      // No dimming here on purpose: a break is blacked out by ffmpeg UNDER this picture,
      // so putting it in the picture as well would darken the writing too.
    })
    return canvas.toDataURL('image/png')
  }

  /**
   * What the engine is handed for the opening mark: one still picture, or a run of them if
   * it springs in, plus the sound it makes as it arrives.
   */
  type OpenerRequest = {
    image?: string
    frames?: string[]
    seconds: number
    sound: OpenerSfxName
    soundVolume: number
  }

  /**
   * The opening ring or arrow, drawn on its own. It is the one thing on the overlay that
   * comes and goes with time, so the engine gets it as a separate picture and puts a timer
   * on it rather than having it baked into the first clip's overlay for the whole clip.
   *
   * A mark that SPRINGS in cannot be one picture, so it is drawn once for every frame it is
   * on screen for and sent as a run of them. It is the same drawing code the preview uses,
   * beat for beat, which is what stops the spring landing in one place on screen and
   * somewhere else in the finished file.
   */
  function openerPicture(): OpenerRequest | null {
    const opener = style?.opener
    const seconds = openerSeconds(opener, timeline.lengths[0] ?? 0)
    if (!opener?.show || seconds <= 0) return null

    const canvas = document.createElement('canvas')
    canvas.width = CANVAS_W
    canvas.height = CANVAS_H
    const ctx = canvas.getContext('2d')
    if (!ctx) return null

    // What it sounds like as it lands goes along with it, so the engine has the whole mark
    // in one place rather than half of it here and half in the sound settings.
    const heard = { sound: opener.sound, soundVolume: opener.soundVolume }

    if (!opener.pop) {
      drawOpener(ctx, opener)
      return { image: canvas.toDataURL('image/png'), seconds, ...heard }
    }

    const frames: string[] = []
    const count = Math.max(1, Math.round(seconds * FPS))
    for (let n = 0; n < count; n++) {
      ctx.clearRect(0, 0, CANVAS_W, CANVAS_H)
      drawOpener(ctx, opener, openerBeat(opener, n / FPS, seconds))
      frames.push(canvas.toDataURL('image/png'))
    }
    return { frames, seconds, ...heard }
  }

  async function makeVideo() {
    if (!ready) return
    setStage({ kind: 'working', id: '', percent: 0 })
    try {
      const { id } = await api.startRender({
        title,
        clips: clips.map((c) => ({
          file: c.file,
          trimStart: c.trimStart,
          trimEnd: c.trimEnd,
          hasAudio: c.hasAudio,
          motion: c.motion ?? 'default',
          // The patch over burned-in subtitles, if this clip came with any.
          subs: c.subs ?? null,
        })),
        overlays: clips.map((_, i) => overlayFor(i)),
        opener: openerPicture(),
        music,
        // The spoken lines, already said and already heard in the preview - the engine is
        // handed the finished times rather than working any of them out for itself, exactly
        // as it is handed the drawn overlays. That is what makes the MP4 sound like the
        // preview did.
        voice: {
          duck: style?.voice?.on ? style.voice.duck : 0,
          lines: style?.voice?.on
            ? spoken.lines.map((line) => ({
              text: line.text,
              // A line brought in names its file; the engine plays that instead of speaking.
              sound: line.sound ?? null,
              preset: line.preset,
              speed: line.speed,
              at: line.at,
              volume: line.volume,
            }))
            : [],
        },
        // The engine reads the breaks, the push, the ending and the sound levels from here.
        style: {
          motion: style?.motion,
          gap: style?.gap,
          ending: style?.ending,
          sound: style?.sound,
        },
      })
      setStage({ kind: 'working', id, percent: 0 })

      poll.current = window.setInterval(async () => {
        try {
          const status = await api.renderStatus(id)
          if (status.status === 'working') {
            setStage({ kind: 'working', id, percent: status.percent })
          } else {
            window.clearInterval(poll.current)
            if (status.status === 'done' && status.file) {
              setStage({ kind: 'done', file: status.file, bytes: status.bytes })
            }
            else setStage({ kind: 'failed', message: status.message || 'The video could not be made.' })
          }
        } catch (err) {
          window.clearInterval(poll.current)
          setStage({ kind: 'failed', message: (err as Error).message })
        }
      }, 500)
    } catch (err) {
      setStage({ kind: 'failed', message: (err as Error).message })
    }
  }

  function stop() {
    if (stage.kind === 'working' && stage.id) api.cancelRender(stage.id)
    window.clearInterval(poll.current)
    setStage({ kind: 'idle' })
  }

  return (
    <>
      <LengthMeter />

      <div className="panel">
        <h2>Make your video</h2>
        <p className="hint">
          {clips.length} clip{clips.length === 1 ? '' : 's'}, {clock(timeline.total)} long, upright
          1080 x 1920 at 30 frames a second - exactly what YouTube Shorts wants.
          {music && ' Your music runs underneath.'}
        </p>

        {!health?.ok && (
          <p className="hint">The video engine is missing, so nothing can be made yet. See step 1.</p>
        )}
        {tooFew && <p className="hint">Add at least 2 clips first.</p>}

        {stage.kind === 'idle' && (
          <button className="btn primary" onClick={makeVideo} disabled={!ready} style={{ width: '100%' }}>
            Make my video
          </button>
        )}

        {stage.kind === 'working' && (
          <>
            <div className="bar" style={{ marginBottom: 12 }}>
              <div style={{ width: `${stage.percent}%` }} />
            </div>
            <p className="hint">
              {stage.percent < 5
                ? 'Getting started...'
                : `${stage.percent}% done. You can leave this open and do something else.`}
            </p>
            <button className="btn ghost" onClick={stop}>Stop</button>
          </>
        )}

        {stage.kind === 'done' && (
          <>
            <div className="bar" style={{ marginBottom: 12 }}><div style={{ width: '100%' }} /></div>
            <p className="hint">
              Finished{stage.bytes ? ` - ${megabytes(stage.bytes)}` : ''}. Your video is saved here:
            </p>
            <p className="path">{stage.file}</p>
            <div className="transport" style={{ marginTop: 14 }}>
              <button className="btn primary" onClick={() => api.reveal(stage.file)}>
                Open the folder
              </button>
              <button className="btn ghost" onClick={() => setStage({ kind: 'idle' })}>
                Make another
              </button>
            </div>
          </>
        )}

        {stage.kind === 'failed' && (
          <>
            <div className="problem" style={{ marginTop: 8 }}>
              <span>{stage.message}</span>
            </div>
            <button className="btn" onClick={() => setStage({ kind: 'idle' })}>Try again</button>
          </>
        )}
      </div>

      {stage.kind === 'done' && (
        <div className="panel">
          <h2>Watch it back</h2>
          <p className="hint">
            This is the real file, exactly as it will look on YouTube
            {stage.bytes ? ` - all ${megabytes(stage.bytes)} of it` : ''}.
          </p>
          <video
            src={`/api/output/${encodeURIComponent(stage.file.split(/[\\/]/).pop() || '')}`}
            controls
            style={{ width: 300, maxWidth: '100%', borderRadius: 14, background: '#000' }}
          />
        </div>
      )}
    </>
  )
}
