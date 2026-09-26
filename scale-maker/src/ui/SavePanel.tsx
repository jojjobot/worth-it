import { useEffect, useState } from 'react'
import { renderState, showInFolder, startRender, type RenderState } from '../lib/api'
import type { SceneProps } from '../video/ScaleScene'

type Props = { scene: SceneProps | null; durationInFrames: number }

/**
 * The render button, the progress bar, and - once it is done - the file: where it is, a
 * button that opens that folder, and the video itself to play right here.
 */
export default function SavePanel({ scene, durationInFrames }: Props) {
  const [jobId, setJobId] = useState<string | null>(null)
  const [state, setState] = useState<RenderState | null>(null)
  const [error, setError] = useState<string | null>(null)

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

  const go = async () => {
    if (!scene) return
    setError(null)
    setState(null)
    try {
      // The preview's own sound is left behind: the engine mixes the real files itself.
      const { audio: _preview, ...drawn } = scene
      const { id } = await startRender({ scene: drawn, durationInFrames })
      setJobId(id)
    } catch (e) {
      setError((e as Error).message)
    }
  }

  return (
    <div className="save">
      <button className="btn big" disabled={!scene || working} onClick={go}>
        {working ? 'Making the video...' : 'Make the video'}
      </button>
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
