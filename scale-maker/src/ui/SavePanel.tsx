import { useEffect, useState } from 'react'
import { is3D } from '../lib/parse'
import { currentRender, loadTimings, renderState, showInFolder, startRender, type RenderState, type Timings } from '../lib/api'
import type { SceneProps } from '../video/ScaleScene'
import { FIRST_SECONDS } from '../lib/hook'
import { FPS } from '../lib/layout'
import type { SfxPlan } from '../lib/sfx'

type Props = {
  scene: SceneProps | null
  durationInFrames: number
  hasSound: boolean
  /** Seconds into the video of the punch-in, where the whoosh goes; null = no punch-in. */
  whooshAt: number | null
  /** The sound effects' plan (src/lib/sfx.ts), or null when they are off - the engine synthesises and mixes it. */
  sfx?: SfxPlan | null
  /** Pictures the list asks for that are not on disk, one sentence each. Any = no export. */
  missing: string[]
}

/** "about 40 seconds" / "about 2 minutes". Rounded, because it is an estimate. */
function roughly(seconds: number): string {
  if (seconds < 55) return `about ${Math.max(10, Math.round(seconds / 5) * 5)} seconds`
  const m = Math.round(seconds / 30) / 2
  return `about ${m === 1 ? '1 minute' : `${m} minutes`}`
}

/**
 * The render button, the progress bar, and - once it is done - the file: where it is, a
 * button that opens that folder, and the video itself to play right here.
 */
export default function SavePanel({ scene, durationInFrames, hasSound, whooshAt, sfx = null, missing }: Props) {
  const [jobId, setJobId] = useState<string | null>(null)
  const [state, setState] = useState<RenderState | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [timings, setTimings] = useState<Timings | null>(null)

  // A video already being made (the page was reloaded, or `npm run today` started it): follow it,
  // so the page shows its progress instead of a button that only says "already being made".
  useEffect(() => { currentRender().then(({ id }) => { if (id) setJobId(id) }, () => {}) }, [])

  // Re-read after every finished render: the engine learns from each one.
  useEffect(() => { loadTimings().then(setTimings, () => {}) }, [state?.done])

  useEffect(() => {
    if (!jobId) return
    let alive = true
    const tick = async () => {
      try {
        const s = await renderState(jobId)
        if (!alive) return
        setState(s)
        if (!s.done) window.setTimeout(tick, 700)
      } catch (e) {
        if (alive) setError((e as Error).message)
      }
    }
    tick()
    return () => { alive = false }
  }, [jobId])

  const working = !!jobId && !!state && !state.done
  const finished = state?.done && state.file ? state : null

  const threeD = !!scene?.things.some(is3D)
  const t = timings ? (threeD ? timings.threeD : timings.flat) : null
  const estimate = t ? t.prep + t.perFrame * durationInFrames + (hasSound ? 3 : 1) : null

  const firstFrames = Math.min(durationInFrames, FIRST_SECONDS * FPS)

  /** The whole video, or (`first`) only its first 3 seconds - drawn exactly as in the whole one. */
  const go = async (first: boolean) => {
    if (!scene) return
    setError(null)
    setState(null)
    try {
      // The preview's own sound is left behind: the engine mixes the real files itself.
      const { audio: _preview, ...drawn } = scene
      const { id } = await startRender(first
        ? { scene: { ...drawn, planSeconds: durationInFrames / FPS }, durationInFrames: firstFrames, firstOnly: true, whooshAt, sfx }
        : { scene: drawn, durationInFrames, whooshAt, sfx })
      setJobId(id)
    } catch (e) {
      // Busy after all (made from elsewhere since the page loaded): show that one's progress.
      const busy = await currentRender().catch(() => ({ id: null }))
      if (busy.id) setJobId(busy.id)
      else setError((e as Error).message)
    }
  }

  return (
    <div className="save">
      <div className="row tight">
        <button className="btn big" disabled={!scene || working || missing.length > 0} onClick={() => go(false)}>
          {working ? 'Making the video...' : 'Make the video'}
        </button>
        <button className="btn ghost" disabled={!scene || working || missing.length > 0} onClick={() => go(true)}
          title="A real 3-second video with the real 3D planets - quick, for checking the hook">
          Test the first 3 seconds
        </button>
      </div>
      {missing.length > 0 && !working && (
        <div className="warn-text small">
          <p>Not making the video: {missing.length === 1 ? 'a picture is' : `${missing.length} pictures are`} missing, and a stand-in would be drawn without anyone noticing.</p>
          <ul>{missing.map((m) => <li key={m}>{m}</li>)}</ul>
          <p>Add the file (then "Look for new pictures"), or change the line.</p>
        </div>
      )}
      {scene && estimate !== null && !working && (
        <p className="muted small">
          This one takes {roughly(estimate)} to make{threeD ? ' - the 3D planets are drawn frame by frame, which is the slow part' : ''}.
          {t!.samples === 0 && ' (A first guess - it gets more exact after each video you make.)'}
        </p>
      )}
      {!scene && <p className="muted small">Fix the list first - the video needs at least 2 objects and no lines to fix.</p>}

      {working && state && (
        <div className="progress">
          <div className="progress-bar"><div style={{ width: `${Math.round(state.progress * 100)}%` }} /></div>
          <div className="small">
            {state.phase} · <b>{Math.round(state.progress * 100)}%</b>
          </div>
          <p className="muted small">Keep the black window open until it is finished.</p>
        </div>
      )}

      {(error || state?.error) && <div className="problem">{error ?? state?.error}</div>}

      {finished && (
        <div className="finished">
          <p className="good-text"><b>Your video is ready.</b></p>
          <p className="small">
            It is saved as <code>{finished.file}</code> in <code className="path">{finished.folder}</code>
          </p>
          <div className="row tight">
            <button className="btn" onClick={() => showInFolder(finished.file!).catch((e) => setError(e.message))}>
              Show it in its folder
            </button>
            <a className="btn ghost linkbtn" href={`/api/output/${encodeURIComponent(finished.file!)}`} download>
              Download a copy
            </a>
          </div>
          <video className="result" src={`/api/output/${encodeURIComponent(finished.file!)}`} controls playsInline />
        </div>
      )}
    </div>
  )
}
