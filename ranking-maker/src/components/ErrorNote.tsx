import { useProject } from '../state/ProjectContext'

/** A plain sentence about what went wrong. Never a stack trace. */
export function ErrorNote() {
  const { problem, setProblem } = useProject()
  if (!problem) return null
  return (
    <div className="problem" role="status">
      <span>{problem}</span>
      <button className="btn small ghost close" onClick={() => setProblem(null)}>
        Got it
      </button>
    </div>
  )
}

/** Shown when ffmpeg is missing, with the exact line to paste. */
export function EngineMissing({ help }: { help: string }) {
  return (
    <div className="panel">
      <h2>One thing is missing</h2>
      <p className="hint">
        The app needs a free helper program before it can read or make videos.
        Follow the steps below once, then start the app again.
      </p>
      <pre className="path" style={{ whiteSpace: 'pre-wrap' }}>{help}</pre>
    </div>
  )
}
