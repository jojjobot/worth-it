import { useCallback, useEffect, useRef, useState } from 'react'
import { clipUrl } from '../lib/api'
import { clock } from '../lib/format'
import { CANVAS_H, CANVAS_W, drawOverlay } from '../lib/overlay'
import { useProject } from '../state/ProjectContext'

/**
 * Plays your clips one after another, in a phone-shaped frame, with the title,
 * rank badge and caption drawn on top - the same drawing the export uses.
 */
export function PhonePreview() {
  const { clips, timeline, style, title, highlightedWords, rankOf, railEntries, jumpRequest,
    unshowable, markUnshowable, convertClip, converting } = useProject()
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const pendingSeek = useRef<number | null>(null)
  const rafRef = useRef<number>(0)

  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)     // where we are in the whole video
  const [muted, setMuted] = useState(false)

  const safeIndex = Math.min(index, Math.max(0, clips.length - 1))
  const clip = clips[safeIndex]

  // If clips are added, removed or reordered, don't point at a clip that has gone.
  useEffect(() => {
    if (index > clips.length - 1) {
      setIndex(0)
      setTime(0)
      setPlaying(false)
    }
  }, [clips.length, index])

  /** Jump to a moment in the finished video. */
  const seek = useCallback(
    (global: number) => {
      if (!clips.length) return
      const clamped = Math.max(0, Math.min(global, timeline.total - 0.01))
      let i = 0
      while (i < clips.length - 1 && clamped >= timeline.starts[i] + timeline.lengths[i]) i++
      const local = clips[i].trimStart + (clamped - timeline.starts[i])
      setTime(clamped)
      if (i === safeIndex && videoRef.current) {
        videoRef.current.currentTime = local
      } else {
        pendingSeek.current = local
        setIndex(i)
      }
    },
    [clips, timeline, safeIndex],
  )

  // A new clip is loaded: move to the right moment inside it, and keep playing if we were.
  function onLoadedMetadata() {
    const video = videoRef.current
    if (!video || !clip) return
    // Nudge past the exact start so the browser actually decodes and shows a frame,
    // instead of leaving the preview black until you press play.
    const target = pendingSeek.current ?? clip.trimStart
    video.currentTime = Math.min(target + 0.001, Math.max(clip.trimEnd - 0.01, 0))
    pendingSeek.current = null
    if (playing) video.play().catch(() => setPlaying(false))
  }

  // Clicking a clip elsewhere in the app moves the preview to it.
  useEffect(() => {
    if (!jumpRequest.token || !clips.length) return
    const i = Math.min(jumpRequest.index, clips.length - 1)
    const video = videoRef.current
    if (video) video.pause()
    setPlaying(false)
    setTime(timeline.starts[i])
    if (i === safeIndex && video) video.currentTime = clips[i].trimStart + 0.001
    else { pendingSeek.current = null; setIndex(i) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jumpRequest.token])

  // Some clips (usually HEVC) load but the browser cannot decode the picture, which
  // would leave the preview mysteriously black. Spot it and say so.
  function onLoadedData() {
    const video = videoRef.current
    if (video && clip && video.videoWidth === 0) markUnshowable(clip.id)
  }

  // The heartbeat: follow the video, hop to the next clip at the trim point, redraw the overlay.
  useEffect(() => {
    function frame() {
      const video = videoRef.current
      if (video && clip) {
        if (video.currentTime >= clip.trimEnd - 0.02) {
          if (safeIndex < clips.length - 1) {
            pendingSeek.current = null
            setIndex(safeIndex + 1)
            setTime(timeline.starts[safeIndex + 1])
          } else {
            video.pause()
            setPlaying(false)
            setTime(timeline.total)
          }
        } else if (!video.paused) {
          setTime(timeline.starts[safeIndex] + (video.currentTime - clip.trimStart))
        }
      }
      rafRef.current = requestAnimationFrame(frame)
    }
    rafRef.current = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(rafRef.current)
  }, [clip, safeIndex, clips.length, timeline])

  // Redraw the overlay whenever anything about it changes.
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !style) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    drawOverlay(ctx, {
      style,
      title,
      highlightedWords,
      caption: clip?.caption ?? '',
      rank: clips.length ? rankOf(safeIndex) : null,
      entries: railEntries,
      playing: clips.length ? safeIndex : null,
    })
  }, [style, title, highlightedWords, clip, safeIndex, clips, rankOf, railEntries])

  function togglePlay() {
    const video = videoRef.current
    if (!video || !clips.length) return
    if (playing) {
      video.pause()
      setPlaying(false)
    } else {
      if (time >= timeline.total - 0.05) seek(0)
      video.play().then(() => setPlaying(true)).catch(() => setPlaying(false))
    }
  }

  return (
    <div className="preview">
      <div className="phone">
        {clip ? (
          <video
            ref={videoRef}
            src={clipUrl(clip)}
            muted={muted}
            playsInline
            preload="auto"
            onLoadedMetadata={onLoadedMetadata}
            onLoadedData={onLoadedData}
            onClick={togglePlay}
          />
        ) : (
          <div className="empty">
            Your video appears here once you add clips.
          </div>
        )}
        <canvas ref={canvasRef} width={CANVAS_W} height={CANVAS_H} />

        {clip && unshowable.includes(clip.id) && (
          <div className="empty cannot-show">
            <div>
              <strong>This clip will not show here</strong>
              <p style={{ marginTop: 8 }}>
                Your browser cannot display this kind of video file. It is fine - it will
                still be in your finished video, exactly as normal.
              </p>
              <button
                className="btn primary"
                disabled={converting === clip.id}
                onClick={() => convertClip(clip.id)}
              >
                {converting === clip.id ? 'Working on it...' : 'Re-save it so I can see it'}
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="transport">
        <button className="btn primary" onClick={togglePlay} disabled={!clips.length} style={{ minWidth: 104 }}>
          {playing ? 'Pause' : 'Play'}
        </button>
        <input
          className="scrub"
          type="range"
          min={0}
          max={Math.max(timeline.total, 0.1)}
          step={0.05}
          value={time}
          disabled={!clips.length}
          onChange={(e) => seek(Number(e.target.value))}
          aria-label="Move through the video"
        />
        <span className="time">{clock(time)} / {clock(timeline.total)}</span>
      </div>

      <div className="marks" aria-hidden>
        {clips.map((c, i) => (
          <div
            key={c.id}
            className={`mark${i === safeIndex ? ' on' : ''}`}
            style={{ flex: timeline.lengths[i] || 1 }}
          />
        ))}
      </div>

      <div className="transport">
        <button className="btn small ghost" onClick={() => setMuted((m) => !m)} disabled={!clips.length}>
          {muted ? 'Sound is off' : 'Sound is on'}
        </button>
        <span className="hint" style={{ margin: 0 }}>
          {clips.length ? `Clip ${safeIndex + 1} of ${clips.length}` : 'No clips yet'}
        </span>
      </div>
    </div>
  )
}
