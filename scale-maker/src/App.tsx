import { useEffect, useMemo, useRef, useState } from 'react'
import { parseThings } from './lib/parse'
import { loadSettings, saveSettings, checkEngine, type EngineState } from './lib/api'
import PasteBox from './ui/PasteBox'
import ThingList from './ui/ThingList'

export default function App() {
  const [paste, setPaste] = useState('')
  const [loaded, setLoaded] = useState(false)
  const [engine, setEngine] = useState<EngineState>({ kind: 'checking' })
  const [saveError, setSaveError] = useState<string | null>(null)

  // Bring back what was in the box last time.
  useEffect(() => {
    checkEngine().then(setEngine)
    loadSettings()
      .then((s) => setPaste(s.paste))
      .catch(() => { /* the engine banner already says it is not running */ })
      .finally(() => setLoaded(true))
  }, [])

  // Keep the box saved as you type - a moment after you stop, not on every key.
  const timer = useRef<number>()
  useEffect(() => {
    if (!loaded) return
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      saveSettings({ paste }).then(() => setSaveError(null), (e: Error) => setSaveError(e.message))
    }, 600)
    return () => window.clearTimeout(timer.current)
  }, [paste, loaded])

  const result = useMemo(() => parseThings(paste), [paste])

  return (
    <div className="app">
      <header className="topbar">
        <h1>Scale Maker</h1>
        <div className="spacer" />
        {engine.kind === 'ok' && <span className="badge good">Ready</span>}
        {engine.kind === 'no-ffmpeg' && <span className="badge warn">ffmpeg missing - needed later for sound</span>}
        {engine.kind === 'down' && <span className="badge warn">The app is not running</span>}
      </header>

      {engine.kind === 'down' && (
        <div className="banner">
          The app's engine is not running, so nothing you type will be remembered. Close this tab,
          then double-click <b>Start Scale Maker</b> in the games folder.
        </div>
      )}
      {saveError && <div className="banner">{saveError}</div>}

      <main className="columns">
        <section className="panel">
          <h2>1. Paste your objects</h2>
          <PasteBox value={paste} onChange={setPaste} problemLines={result.problems.map((p) => p.line)} />
        </section>
        <section className="panel">
          <h2>What the app read</h2>
          <ThingList result={result} empty={!paste.trim()} />
        </section>
      </main>
    </div>
  )
}
