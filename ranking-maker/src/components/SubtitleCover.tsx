import { useEffect, useRef, useState } from 'react'
import { api, clipUrl, coverPreviewUrl, thumbUrl } from '../lib/api'
import { cutWarning, describeCover, DEFAULT_COVER, MIN_BAND, planCover } from '../lib/subtitles'
import type { Clip, SubCover, SubMode } from '../lib/types'
import { useProject } from '../state/ProjectContext'

const MODES: { mode: SubMode; label: string; sub: string }[] = [
  { mode: 'clean', label: 'Take it out', sub: 'Paints over the letters alone. The picture around them stays sharp.' },
  { mode: 'blur', label: 'Blur it out', sub: 'Smears the whole band away. Always works, but the picture goes with it.' },
  { mode: 'cut', label: 'Cut it off', sub: 'Removes that strip and fills the frame again. Nothing smeared, but closer in.' },
  { mode: 'block', label: 'Cover it up', sub: 'A solid bar. Nothing can show through.' },
]

const MAX_BAND = 0.4

/**
 * Hiding writing that somebody else burned into a clip before you ever downloaded it.
 *
 * The band is dragged over the writing on a little picture of the FINISHED video, which is
 * the same frame the export patches - so what you cover here is what goes. The big preview
 * on the right then shows the real thing, cut and all.
 */
export function SubtitleCover({ clip }: { clip: Clip }) {
  const { updateClip, unshowable, setProblem } = useProject()
  const [open, setOpen] = useState(false)
  const [looking, setLooking] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const [at, setAt] = useState(clip.trimStart)

  const [shot, setShot] = useState<{ picture: string; covered: number | null; spread: number | null; tooBusy: boolean } | null>(null)
  const [drawing, setDrawing] = useState(false)

  const videoRef = useRef<HTMLVideoElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const drag = useRef<{ kind: 'move' | 'top' | 'bottom'; from: number; y: number; height: number } | null>(null)

  const cover = clip.subs ?? null
  const plan = planCover(cover)
  const canShow = !unshowable.includes(clip.id)

  /**
   * Ask the engine to draw what this will really look like. Taking the writing out is
   * erosions and a letter mask, which no browser can do, so a stand-in drawn on the page
   * would be a promise the finished video might not keep.
   */
  async function drawIt() {
    if (!cover) return
    setDrawing(true)
    setNote(null)
    try {
      setShot(await api.coverPreview(clip.id, {
        file: clip.file,
        cover,
        at: at,
        from: clip.trimStart,
        to: clip.trimEnd,
      }))
    } catch (err) {
      setProblem((err as Error).message)
    } finally {
      setDrawing(false)
    }
  }

  // A picture of the old band would be a lie once the band has moved or the mode changed.
  useEffect(() => { setShot(null) }, [cover?.mode, cover?.y, cover?.height, at])

  // Show a real frame of the clip, so the band goes over the writing itself.
  useEffect(() => {
    const video = videoRef.current
    if (video && open) video.currentTime = Math.min(at, Math.max(clip.trimEnd - 0.05, 0))
  }, [at, open, clip.trimEnd])

  function set(patch: Partial<SubCover>) {
    updateClip(clip.id, { subs: { ...(cover ?? DEFAULT_COVER), ...patch } })
  }

  function turnOn() {
    if (!cover) updateClip(clip.id, { subs: { ...DEFAULT_COVER } })
    setOpen(true)
  }

  function turnOff() {
    updateClip(clip.id, { subs: null })
    setNote(null)
    setOpen(false)
  }

  /** Ask the engine to look through the clip and put the band on the writing. */
  async function findIt() {
    setLooking(true)
    setNote(null)
    try {
      const { band } = await api.findSubtitles(clip.id, clip.file, clip.trimStart, clip.trimEnd)
      if (band) {
        set({ y: Number(band.y.toFixed(4)), height: Number(band.height.toFixed(4)) })
        setNote('Found writing there. Nudge the band if it has not covered all of it.')
      } else {
        setNote('Nothing stood out as writing. Drag the band over it yourself - it works just the same.')
      }
    } catch (err) {
      setProblem((err as Error).message)
    } finally {
      setLooking(false)
    }
  }

  // --- dragging the band ------------------------------------------------------
  function pointAt(clientY: number): number {
    const box = stageRef.current?.getBoundingClientRect()
    if (!box) return 0
    return (clientY - box.top) / box.height
  }

  function startDrag(event: React.PointerEvent, kind: 'move' | 'top' | 'bottom') {
    if (!cover) return
    event.stopPropagation()
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { kind, from: pointAt(event.clientY), y: cover.y, height: cover.height }
  }

  function onDrag(event: React.PointerEvent) {
    const going = drag.current
    if (!going || !cover) return
    const moved = pointAt(event.clientY) - going.from
    if (going.kind === 'move') {
      set({ y: clamp(going.y + moved, 0, 1 - going.height) })
    } else if (going.kind === 'top') {
      const y = clamp(going.y + moved, 0, going.y + going.height - MIN_BAND)
      set({ y, height: clamp(going.y + going.height - y, MIN_BAND, MAX_BAND) })
    } else {
      set({ height: clamp(going.height + moved, MIN_BAND, Math.min(MAX_BAND, 1 - going.y)) })
    }
  }

  const endDrag = () => { drag.current = null }

  /** Tapping the picture drops the band where you tapped. */
  function tap(event: React.PointerEvent) {
    if (!cover || drag.current) return
    const height = cover.height
    set({ y: clamp(pointAt(event.clientY) - height / 2, 0, 1 - height) })
  }

  if (!cover && !open) {
    return (
      <div className="subs-off">
        <button className="btn small ghost" onClick={turnOn}>Hide subtitles on this clip</button>
        <span className="hint" style={{ margin: 0 }}>
          For clips that came with writing burned into them.
        </span>
      </div>
    )
  }

  if (cover && !open) {
    return (
      <div className="subs-off">
        <button className="btn small" onClick={() => setOpen(true)}>Subtitles hidden - change it</button>
        <span className="hint" style={{ margin: 0 }}>{describeCover(cover)}</span>
      </div>
    )
  }

  const warning = cutWarning(cover)
  const bandTop = `${((cover?.y ?? 0) * 100).toFixed(2)}%`
  const bandHeight = `${((cover?.height ?? 0) * 100).toFixed(2)}%`

  return (
    <div className="subs">
      <div
        className="subs-stage"
        ref={stageRef}
        onPointerDown={tap}
        onPointerMove={onDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        {canShow ? (
          <video
            ref={videoRef}
            src={clipUrl(clip)}
            muted
            playsInline
            preload="metadata"
            onLoadedMetadata={() => {
              const video = videoRef.current
              if (video) video.currentTime = Math.min(at, Math.max(clip.trimEnd - 0.05, 0))
            }}
          />
        ) : (
          <img src={thumbUrl(clip)} alt="" />
        )}

        {/* The picture is shown UNTOUCHED here, so you can see what you are covering.
            The phone preview on the right is where the finished thing is. */}
        {/* A cut takes everything from the band to that edge of the frame with it. */}
        {plan?.mode === 'cut' && (
          <div
            className="subs-gone"
            style={plan.edge === 'bottom'
              ? { top: bandTop, bottom: 0 }
              : { top: 0, height: `${((cover!.y + cover!.height) * 100).toFixed(2)}%` }}
          />
        )}

        <div
          className={`subs-band ${cover?.mode}`}
          style={{
            top: bandTop,
            height: bandHeight,
            ...(cover?.mode === 'block' ? { background: cover.color } : {}),
            ...(cover?.mode === 'blur' && plan
              // A close stand-in for the real smear: the export uses a box blur of the same
              // sort of width, measured on a 1080-wide frame.
              ? { backdropFilter: `blur(${(plan.blur * 0.16).toFixed(1)}px)` }
              : {}),
          }}
          onPointerDown={(e) => startDrag(e, 'move')}
        >
          <span className="grab top" onPointerDown={(e) => startDrag(e, 'top')} />
          <span className="grab bottom" onPointerDown={(e) => startDrag(e, 'bottom')} />
        </div>
      </div>

      <div className="subs-controls">
        <p className="hint" style={{ marginBottom: 10 }}>
          Drag the band over the writing. The preview on the right shows the finished thing.
        </p>

        <div className="subs-modes">
          {MODES.map((m) => (
            <button
              key={m.mode}
              className="btn small"
              aria-pressed={cover?.mode === m.mode}
              onClick={() => set({ mode: m.mode })}
              title={m.sub}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="trim" style={{ marginTop: 12 }}>
          <div className="row">
            <label>How far down</label>
            <input
              type="range"
              min={0}
              max={1 - (cover?.height ?? MIN_BAND)}
              step={0.005}
              value={cover?.y ?? 0}
              onChange={(e) => set({ y: Number(e.target.value) })}
              aria-label="How far down the band sits"
            />
            <span className="value">{Math.round((cover?.y ?? 0) * 100)}%</span>
          </div>
          <div className="row">
            <label>How tall</label>
            <input
              type="range"
              min={MIN_BAND}
              max={MAX_BAND}
              step={0.005}
              value={cover?.height ?? MIN_BAND}
              onChange={(e) => set({ height: Number(e.target.value) })}
              aria-label="How tall the band is"
            />
            <span className="value">{Math.round((cover?.height ?? 0) * 100)}%</span>
          </div>
          {canShow && (
            <div className="row">
              <label>Frame shown</label>
              <input
                type="range"
                min={clip.trimStart}
                max={Math.max(clip.trimStart + 0.1, clip.trimEnd)}
                step={0.05}
                value={at}
                onChange={(e) => setAt(Number(e.target.value))}
                aria-label="Which moment of the clip is shown"
              />
              <span className="value">{at.toFixed(1)}s</span>
            </div>
          )}
          {cover?.mode === 'block' && (
            <div className="row">
              <label>Bar colour</label>
              <input
                type="color"
                value={cover.color}
                onChange={(e) => set({ color: e.target.value })}
                aria-label="The colour of the bar"
              />
              <span className="value" />
            </div>
          )}
        </div>

        <p className="hint" style={{ margin: '12px 0 0' }}>{describeCover(cover)}</p>
        {warning && <p className="subs-warn">{warning}</p>}
        {note && <p className="hint" style={{ margin: '6px 0 0' }}>{note}</p>}

        {/* The engine's own picture of the band: as it arrived on top, as it will be below. */}
        {shot && (
          <div className="subs-shot">
            <img src={coverPreviewUrl(shot.picture)} alt="The band before and after" />
            <p className="hint" style={{ margin: '6px 0 0' }}>
              The band as it arrived, and as it will be in the finished video.
            </p>
            {cover?.mode === 'clean' && shot.covered != null && (
              shot.tooBusy ? (
                <p className="subs-warn">
                  Careful with this one. The picture in this band is full of thin lines of its
                  own - the writing is not the only thing being painted over, it is happening
                  right through the band. Look hard at the two pictures above: if the writing
                  has gone and the rest still looks right, keep it. If the picture has gone
                  soft, blur the band or cut it off instead.
                </p>
              ) : (
                <p className="hint" style={{ margin: '4px 0 0', color: 'var(--good)' }}>
                  Only {Math.round(shot.covered * 100)}% of the band is being touched, and it
                  is in the rows the writing is on. The rest is exactly as it arrived.
                </p>
              )
            )}
          </div>
        )}

        <div className="subs-actions">
          <button className="btn small" onClick={findIt} disabled={looking}>
            {looking ? 'Looking...' : 'Find the writing for me'}
          </button>
          <button className="btn small" onClick={drawIt} disabled={drawing || !cover}>
            {drawing ? 'Drawing...' : shot ? 'Show me again' : 'Show me what it will look like'}
          </button>
          <button className="btn small ghost" onClick={() => setOpen(false)}>Done</button>
          <button className="btn small ghost" onClick={turnOff}>No subtitles on this one</button>
        </div>
      </div>
    </div>
  )
}

function clamp(n: number, low: number, high: number): number {
  return Math.max(low, Math.min(high, Number.isFinite(n) ? n : low))
}
