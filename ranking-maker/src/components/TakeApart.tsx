import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api, apartUrl } from '../lib/api'
import {
  byTheWriting, coveredInside, cropPixels, DEFAULTS, edgesFrom, joinAt, KEEN_HIGH, KEEN_LOW,
  keptShare, MOST_CLIPS, piecesFrom, scrapsFrom, splitAt, touchedByHand,
  type Box, type Look, type Piece, type Settings,
} from '../lib/takeapart'
import type { Clip } from '../lib/types'
import { MAX_CLIPS, useProject } from '../state/ProjectContext'

type Cut = { folder: string; clips: { file: string; name: string; seconds: number }[] }

type Stage =
  | { kind: 'waiting' }
  | { kind: 'sending'; percent: number }
  | { kind: 'looking'; percent: number }
  | { kind: 'ready' }
  | { kind: 'cutting'; percent: number }
  | { kind: 'done'; cut: Cut; added: number }

/** "top 5 facts [7648590].mp4" -> "Clips from top 5 facts" - a name for the new video. */
function nameFor(fileName?: string): string {
  const base = String(fileName || '')
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  // Cut it at a word, not in the middle of one: "...the deep se" reads like a mistake.
  const short = base.length <= 40 ? base : base.slice(0, 40).replace(/\s+\S*$/, '')
  return short ? `Clips from ${short}` : 'Clips from a video'
}

const EDGES = ['top', 'right', 'bottom', 'left'] as const
type Edge = (typeof EDGES)[number] | 'middle'

/**
 * Taking a finished ranking video back apart into the clips it was made from.
 *
 * The engine works out which part of the screen is picture rather than painted-on writing,
 * and where every cut is. This screen shows both, lets them be corrected by hand, and then
 * saves each piece as its own file.
 *
 * It is a place of its own in the app, reachable whether or not a video is open, so the
 * clips that come out can either join the video you are making or start a new one.
 */
export function TakeApart({ onClose, onStartedVideo }: {
  onClose: () => void
  /** Called once clips have started a NEW video, so the app can go into it. */
  onStartedVideo?: () => void
}) {
  const { clips, takeClips, setProblem, projectId, projectName, newProject } = useProject()
  const [stage, setStage] = useState<Stage>({ kind: 'waiting' })
  const [over, setOver] = useState(false)
  const [source, setSource] = useState<{ file: string; name: string } | null>(null)
  const [look, setLook] = useState<Look | null>(null)
  const [box, setBox] = useState<Box | null>(null)
  const [settings, setSettings] = useState<Settings>(DEFAULTS)
  const [dropped, setDropped] = useState<number[]>([])
  const [sound, setSound] = useState(true)
  const [upright, setUpright] = useState(false)
  const [showGhost, setShowGhost] = useState(true)
  const [showMap, setShowMap] = useState(true)
  /** Where in the video the little player is, so a split can land exactly there. */
  const [watching, setWatching] = useState(0)

  const fileInput = useRef<HTMLInputElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const frameRef = useRef<HTMLDivElement>(null)
  const stopAt = useRef<number | null>(null)
  const drag = useRef<{ edge: Edge; fromX: number; fromY: number; box: Box } | null>(null)

  const pieces = useMemo(() => piecesFrom(look, settings), [look, settings])
  const edges = useMemo(() => edgesFrom(look, settings), [look, settings])
  const kept = useMemo(
    () => pieces.filter((_, i) => !dropped.includes(i)),
    [pieces, dropped],
  )
  const scraps = useMemo(() => scrapsFrom(look, settings), [look, settings])
  const pixels = cropPixels(look, box)
  const leftOver = coveredInside(look, box)
  // How many more clips the OPEN video could take. A brand new one always has room for all.
  const room = projectId ? Math.max(0, MAX_CLIPS - clips.length) : 0
  const backLabel = projectId ? 'Back to my clips' : 'Back to my videos'

  // --- dropping the video in ----------------------------------------------------
  const send = useCallback(async (file: File) => {
    if (!/\.(mp4|mov|webm|m4v)$/i.test(file.name)) {
      setProblem('That is not a video file. Drop in the MP4 you downloaded.')
      return
    }
    setProblem(null)
    setStage({ kind: 'sending', percent: 0 })
    try {
      const started = await api.takeApart(file, (percent) => setStage({ kind: 'sending', percent }))
      setSource({ file: started.file, name: started.name })
      setStage({ kind: 'looking', percent: 0 })

      // Looking through a whole video takes a while, so the engine does it as a job.
      for (;;) {
        await new Promise((r) => setTimeout(r, 400))
        const job = await api.job<Look>(started.job)
        if (job.status === 'working') {
          setStage({ kind: 'looking', percent: job.percent })
          continue
        }
        if (job.status !== 'done' || !job.result) throw new Error(job.message || 'That video could not be looked through.')
        setLook(job.result)
        setBox(job.result.crop ?? job.result.wide ?? { x: 0, y: 0, w: 1, h: 1 })
        setDropped([])
        setSound(job.result.hasAudio)
        setStage({ kind: 'ready' })
        return
      }
    } catch (err) {
      setProblem((err as Error).message)
      setStage({ kind: 'waiting' })
    }
  }, [setProblem])

  // --- dragging the edges of the crop -------------------------------------------
  function at(event: React.PointerEvent) {
    const frame = frameRef.current?.getBoundingClientRect()
    if (!frame) return { x: 0, y: 0 }
    return { x: (event.clientX - frame.left) / frame.width, y: (event.clientY - frame.top) / frame.height }
  }

  function startDrag(event: React.PointerEvent, edge: Edge) {
    if (!box) return
    event.stopPropagation()
    event.currentTarget.setPointerCapture(event.pointerId)
    const where = at(event)
    drag.current = { edge, fromX: where.x, fromY: where.y, box }
  }

  function onDrag(event: React.PointerEvent) {
    const going = drag.current
    if (!going) return
    const where = at(event)
    const dx = where.x - going.fromX
    const dy = where.y - going.fromY
    const was = going.box
    const least = 0.1
    let next = { ...was }

    if (going.edge === 'middle') {
      next.x = Math.max(0, Math.min(1 - was.w, was.x + dx))
      next.y = Math.max(0, Math.min(1 - was.h, was.y + dy))
    } else if (going.edge === 'left') {
      const x = Math.max(0, Math.min(was.x + was.w - least, was.x + dx))
      next = { ...was, x, w: was.x + was.w - x }
    } else if (going.edge === 'right') {
      next = { ...was, w: Math.max(least, Math.min(1 - was.x, was.w + dx)) }
    } else if (going.edge === 'top') {
      const y = Math.max(0, Math.min(was.y + was.h - least, was.y + dy))
      next = { ...was, y, h: was.y + was.h - y }
    } else {
      next = { ...was, h: Math.max(least, Math.min(1 - was.y, was.h + dy)) }
    }
    setBox(next)
  }

  const endDrag = () => { drag.current = null }

  // --- watching one piece --------------------------------------------------------
  function play(piece: Piece) {
    const video = videoRef.current
    if (!video) return
    setShowGhost(false)
    stopAt.current = piece.end
    video.currentTime = piece.start
    video.play().catch(() => { /* the browser may refuse this format; the file is still fine */ })
  }

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    function watch() {
      setWatching(video!.currentTime)
      if (stopAt.current != null && video!.currentTime >= stopAt.current) {
        video!.pause()
        stopAt.current = null
      }
    }
    video.addEventListener('timeupdate', watch)
    video.addEventListener('seeked', watch)
    return () => {
      video.removeEventListener('timeupdate', watch)
      video.removeEventListener('seeked', watch)
    }
  }, [stage.kind, showGhost])

  // --- putting the cuts right by hand ---------------------------------------------
  // Nothing can tell a ranking video's own cuts from cuts that were already inside
  // somebody's stock footage, so the last word belongs to whoever is watching it.
  function splitHere() {
    setSettings((was) => splitAt(look, was, watching))
    setDropped([])
  }

  function join(index: number) {
    setSettings((was) => joinAt(look, was, index))
    setDropped([])
  }

  function askFor(want: number | null) {
    setSettings((was) => ({ ...was, want, added: [], removed: [] }))
    setDropped([])
  }

  // --- cutting it up -------------------------------------------------------------
  async function cutItUp() {
    if (!look || !source || !kept.length) return
    setStage({ kind: 'cutting', percent: 0 })
    try {
      const { job } = await api.cutApart({
        file: source.file,
        name: source.name,
        width: look.width,
        height: look.height,
        hasAudio: look.hasAudio,
        crop: box,
        pieces: kept,
        sound,
        upright,
      })
      for (;;) {
        await new Promise((r) => setTimeout(r, 500))
        const status = await api.job<Cut>(job)
        if (status.status === 'working') {
          setStage({ kind: 'cutting', percent: status.percent })
          continue
        }
        if (status.status !== 'done' || !status.result) throw new Error(status.message || 'Those clips could not be cut out.')
        setStage({ kind: 'done', cut: status.result, added: 0 })
        return
      }
    } catch (err) {
      setProblem((err as Error).message)
      setStage({ kind: 'ready' })
    }
  }

  /**
   * Take the clips that just came out into a video. Either the one already open, or a
   * brand new one of their own - which is the usual way round when you have just opened
   * the app, dropped a video in, and have nothing else on the go.
   */
  async function useThem(cut: Cut, where: 'open' | 'new') {
    try {
      const added: Clip[] = await api.addApart(
        cut.clips.map((c) => ({ file: c.file, name: c.name })),
        where === 'new' ? MAX_CLIPS : room,
      )
      if (where === 'new') {
        const made = await newProject({ name: nameFor(source?.name), clips: added })
        if (!made) return                     // the message is already on screen
        setStage({ kind: 'done', cut, added: added.length })
        onStartedVideo?.()
        return
      }
      takeClips(added)
      setStage({ kind: 'done', cut, added: added.length })
    } catch (err) {
      setProblem((err as Error).message)
    }
  }

  function startAgain() {
    if (source) api.dropApart(source.file).catch(() => { /* it will be cleared next time */ })
    setSource(null)
    setLook(null)
    setBox(null)
    setSettings(DEFAULTS)
    setDropped([])
    setStage({ kind: 'waiting' })
  }

  // --- what is on screen ---------------------------------------------------------
  if (stage.kind === 'waiting' || stage.kind === 'sending' || stage.kind === 'looking') {
    return (
      <div className="panel">
        <h2>Take a finished video apart</h2>
        <p className="hint">
          Drop in a ranking video you downloaded and the app will work out which part of the
          screen is picture rather than writing, find every cut, and hand you the clips back
          one by one - ready to use in a video of your own.
        </p>

        {stage.kind === 'waiting' ? (
          <div
            className={`drop${over ? ' over' : ''}`}
            onDragOver={(e) => { e.preventDefault(); setOver(true) }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => {
              e.preventDefault()
              setOver(false)
              const file = e.dataTransfer.files?.[0]
              if (file) send(file)
            }}
          >
            <h3>Drop the finished video here</h3>
            <p>One MP4, MOV or WebM - the whole Short, exactly as you downloaded it.</p>
            <button className="btn primary" onClick={() => fileInput.current?.click()}>
              Choose the video
            </button>
            <input
              ref={fileInput}
              type="file"
              accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm,.m4v"
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) send(file)
                e.target.value = ''
              }}
            />
          </div>
        ) : (
          <div className="working">
            <h3>{stage.kind === 'sending' ? 'Copying the video in...' : 'Looking through it...'}</h3>
            <div className="bar"><div style={{ width: `${stage.percent}%` }} /></div>
            <p className="hint" style={{ marginTop: 10 }}>
              {stage.kind === 'sending'
                ? `${stage.percent}% copied.`
                : 'Working out what is painted on the screen and where the cuts are. '
                  + 'A minute-long video takes a few seconds.'}
            </p>
          </div>
        )}

        <div style={{ marginTop: 18 }}>
          <button className="btn ghost" onClick={onClose}>{backLabel}</button>
        </div>
      </div>
    )
  }

  if (stage.kind === 'done') {
    const { cut, added } = stage
    return (
      <div className="panel">
        <h2>{cut.clips.length} clip{cut.clips.length === 1 ? '' : 's'} saved</h2>
        <p className="hint">
          They are in a folder of their own, as ordinary MP4 files - yours to use anywhere.
        </p>
        <ul className="did">
          {cut.clips.map((c) => (
            <li key={c.file}>{c.name} - {c.seconds.toFixed(1)} sec</li>
          ))}
        </ul>

        {added > 0 && (
          <p className="hint" style={{ color: 'var(--good)' }}>
            {added} of them {added === 1 ? 'is' : 'are'} now in the video you are making.
            {' '}If somebody's subtitles are still burned into one, open it on the clip card
            and press "Take it out" - that paints over the letters alone and leaves the rest
            of the picture as sharp as it arrived.
          </p>
        )}

        <div className="subs-actions">
          <button
            className="btn primary"
            disabled={added > 0}
            onClick={() => useThem(cut, 'new')}
          >
            Start a new video with these
          </button>
          {projectId && (
            <button
              className="btn"
              disabled={added > 0 || room === 0}
              onClick={() => useThem(cut, 'open')}
            >
              {room === 0
                ? `"${projectName}" is full (${MAX_CLIPS} clips)`
                : `Add them to "${projectName}"`}
            </button>
          )}
          <button className="btn" onClick={() => api.reveal(cut.clips[0]?.file ?? cut.folder)}>
            Open the folder
          </button>
          <button className="btn ghost" onClick={startAgain}>Take another video apart</button>
          <button className="btn ghost" onClick={onClose}>{backLabel}</button>
        </div>
      </div>
    )
  }

  // --- the review screen ---------------------------------------------------------
  const busy = stage.kind === 'cutting'
  const ghostFile = look?.ghost

  return (
    <div className="panel apart">
      <h2>What the app found in {source?.name}</h2>
      <p className="hint">
        Drag the box to say which part of the screen is picture. Everything outside it -
        the title, the list down the side, the caption - is cut away.
      </p>

      <div className="apart-work">
        <div>
          <div
            className="apart-frame"
            ref={frameRef}
            onPointerMove={onDrag}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
          >
            {showGhost && ghostFile ? (
              <img src={apartUrl(ghostFile)} alt="" />
            ) : (
              source && <video ref={videoRef} src={apartUrl(source.file)} playsInline controls={false} />
            )}

            {/* The engine's own map of what is painted on, so you can see what it saw. */}
            {showMap && look && (
              <div
                className="apart-map"
                style={{
                  gridTemplateColumns: `repeat(${look.cells.cols}, 1fr)`,
                  gridTemplateRows: `repeat(${look.cells.rows}, 1fr)`,
                }}
              >
                {look.cells.dirty.map((bad, i) => (
                  <span key={i} className={bad ? 'on' : ''} />
                ))}
              </div>
            )}

            {box && (
              <div
                className="apart-box"
                style={{
                  left: `${box.x * 100}%`,
                  top: `${box.y * 100}%`,
                  width: `${box.w * 100}%`,
                  height: `${box.h * 100}%`,
                }}
                onPointerDown={(e) => startDrag(e, 'middle')}
              >
                {EDGES.map((edge) => (
                  <span key={edge} className={`grip ${edge}`} onPointerDown={(e) => startDrag(e, edge)} />
                ))}
              </div>
            )}
          </div>

          <div className="apart-under">
            <span>
              Keeping {keptShare(box)}% of the screen
              {pixels && ` - ${pixels.w} x ${pixels.h}`}
            </span>
            <div className="subs-modes" style={{ marginTop: 10 }}>
              <button
                className="btn small"
                disabled={!look?.crop}
                aria-pressed={!!look?.crop && sameBox(box, look.crop)}
                onClick={() => look?.crop && setBox(look.crop)}
              >
                Nothing written on it
              </button>
              <button
                className="btn small"
                disabled={!look?.wide}
                aria-pressed={!!look?.wide && sameBox(box, look.wide)}
                onClick={() => look?.wide && setBox(look.wide)}
              >
                Keep the full width
              </button>
              <button className="btn small ghost" onClick={() => setBox({ x: 0, y: 0, w: 1, h: 1 })}>
                The whole screen
              </button>
            </div>
            <div className="subs-modes" style={{ marginTop: 10 }}>
              <button className="btn small ghost" aria-pressed={showGhost} onClick={() => setShowGhost(!showGhost)}>
                {showGhost ? 'Showing what is painted on' : 'Showing the video'}
              </button>
              <button className="btn small ghost" aria-pressed={showMap} onClick={() => setShowMap(!showMap)}>
                {showMap ? 'Hide the red marks' : 'Show the red marks'}
              </button>
            </div>
            {leftOver > 0.02 && (
              <p className="subs-warn">
                About {Math.round(leftOver * 100)}% of what you are keeping still has writing
                on it. Either pull the box in, or blur it on the clip card afterwards.
              </p>
            )}
          </div>
        </div>

        <div>
          <h3 className="apart-count">
            {pieces.length} clip{pieces.length === 1 ? '' : 's'} found
            {scraps > 0 && <span className="hint"> - {scraps} scrap{scraps === 1 ? '' : 's'} too short to keep</span>}
          </h3>

          {/* The control that needs no guessing. A top 5 is five clips; told that, the app
              takes the five best-spaced, strongest pieces and stops. It matters because a
              stock clip can hold its own cuts, which look exactly like a clip boundary. */}
          <div className="apart-count-pick">
            <label>How many clips is it made of?</label>
            <div className="subs-modes">
              <button
                className="btn small"
                aria-pressed={settings.want == null}
                onClick={() => askFor(null)}
              >
                Let the app decide
              </button>
              {[3, 4, 5, 6, 7, 8, 10].filter((n) => n <= MOST_CLIPS).map((n) => (
                <button
                  key={n}
                  className="btn small"
                  aria-pressed={settings.want === n}
                  onClick={() => askFor(n)}
                >
                  {n}
                </button>
              ))}
            </div>
            <p className="hint" style={{ margin: '8px 0 0' }}>
              Most ranking Shorts say so in the title. If the pieces below are not the right
              ones, join or split them by hand - that always wins.
            </p>
          </div>

          <div className="trim" style={{ marginBottom: 14 }}>
            {settings.want == null && (
              <div className="row">
                <label>Split at</label>
                <input
                  type="range"
                  min={KEEN_LOW}
                  max={KEEN_HIGH}
                  step={0.01}
                  value={settings.keenness}
                  onChange={(e) => {
                    setSettings({ ...settings, keenness: Number(e.target.value) })
                    setDropped([])
                  }}
                  aria-label="How keen to split the video"
                />
                <span className="value">{settings.keenness <= 0.22 ? 'every change' : settings.keenness >= 0.5 ? 'big cuts only' : 'normal'}</span>
              </div>
            )}
            <div className="row">
              <label>Trim each end</label>
              <input
                type="range"
                min={0}
                max={0.5}
                step={0.05}
                value={settings.trim}
                onChange={(e) => setSettings({ ...settings, trim: Number(e.target.value) })}
                aria-label="How much to take off both ends of every clip"
              />
              <span className="value">{settings.trim.toFixed(2)}s</span>
            </div>
          </div>
          <p className="hint">
            If the video had a swoosh, a flash or a freeze between clips, trim a tenth of a
            second off each end and it goes with it.
          </p>

          <div className="apart-hand">
            <button className="btn small" onClick={splitHere} disabled={showGhost}>
              Split here ({watching.toFixed(1)}s)
            </button>
            <span className="hint" style={{ margin: 0 }}>
              {showGhost
                ? 'Press Watch on a piece first, then pause where a clip really starts.'
                : 'Wherever the little player is paused.'}
            </span>
            {touchedByHand(settings) && (
              <button className="btn small ghost" onClick={() => askFor(null)}>
                Undo my changes
              </button>
            )}
          </div>

          <div className="apart-list">
            {pieces.map((piece, i) => {
              const out = dropped.includes(i)
              // Was the writing on the screen - the rank, the side list - what said this
              // piece starts here? That is the strongest sign there is of a real boundary.
              const sure = byTheWriting(look, edges[i - 1] ?? -1)
              return (
                <div key={i} className={`apart-piece${out ? ' out' : ''}`}>
                  <span className="num">{i + 1}</span>
                  <span className="when">
                    {piece.start.toFixed(1)}s - {piece.end.toFixed(1)}s
                    <span className="len"> ({(piece.end - piece.start).toFixed(1)} sec)</span>
                    {sure && <span className="len by-writing"> the rank changed here</span>}
                  </span>
                  <button className="btn small ghost" onClick={() => play(piece)}>Watch</button>
                  {i < pieces.length - 1 && (
                    <button
                      className="btn small ghost"
                      title="These two are really one clip - put them back together"
                      onClick={() => join(i)}
                    >
                      Join to next
                    </button>
                  )}
                  <button
                    className="btn small ghost"
                    onClick={() => setDropped(out ? dropped.filter((n) => n !== i) : [...dropped, i])}
                  >
                    {out ? 'Put back' : 'Leave out'}
                  </button>
                </div>
              )
            })}
          </div>

          <div className="field" style={{ marginTop: 16 }}>
            <div className="toggle">
              <button className="btn small" aria-pressed={sound} onClick={() => setSound(true)} disabled={!look?.hasAudio}>
                Keep the sound
              </button>
              <button className="btn small" aria-pressed={!sound} onClick={() => setSound(false)}>
                Leave the sound behind
              </button>
            </div>
            <p className="hint" style={{ marginTop: 8 }}>
              A finished video usually has music playing over everything, and that comes with
              the clips - there is no way to take it back off.
            </p>
          </div>

          <div className="field">
            <div className="toggle">
              <button className="btn small" aria-pressed={!upright} onClick={() => setUpright(false)}>
                Keep the picture as cut
              </button>
              <button className="btn small" aria-pressed={upright} onClick={() => setUpright(true)}>
                Make them upright again
              </button>
            </div>
            <p className="hint" style={{ marginTop: 8 }}>
              Either is fine for reusing here - this app fits any shape of clip to the
              upright frame itself when it makes the video.
            </p>
          </div>

          {busy ? (
            <div className="working">
              <h3>Cutting them out...</h3>
              <div className="bar"><div style={{ width: `${stage.percent}%` }} /></div>
            </div>
          ) : (
            <div className="subs-actions">
              <button className="btn primary" disabled={!kept.length} onClick={cutItUp}>
                Cut out {kept.length} clip{kept.length === 1 ? '' : 's'}
              </button>
              <button className="btn ghost" onClick={startAgain}>Use a different video</button>
              <button className="btn ghost" onClick={onClose}>{backLabel}</button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function sameBox(a: Box | null, b: Box | null): boolean {
  if (!a || !b) return false
  return ['x', 'y', 'w', 'h'].every((k) => Math.abs((a as never)[k] - (b as never)[k]) < 0.001)
}
