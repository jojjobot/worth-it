import { useState } from 'react'
import { useProject } from './state/ProjectContext'
import { DropZone } from './components/DropZone'
import { ClipCard } from './components/ClipCard'
import { OrderList } from './components/OrderList'
import { TitleEditor } from './components/TitleEditor'
import { CaptionEditor } from './components/CaptionEditor'
import { SoundPanel } from './components/SoundPanel'
import { ExportPanel } from './components/ExportPanel'
import { PhonePreview } from './components/PhonePreview'
import { ErrorNote, EngineMissing } from './components/ErrorNote'

const STEPS = [
  { id: 'clips', label: 'Clips' },
  { id: 'order', label: 'Order' },
  { id: 'title', label: 'Title' },
  { id: 'captions', label: 'Describe' },
  { id: 'sound', label: 'Sound' },
  { id: 'export', label: 'Save video' },
] as const

type StepId = (typeof STEPS)[number]['id']

const BUILT: Record<StepId, boolean> = {
  clips: true,
  order: true,
  title: true,
  captions: true,
  sound: true,
  export: true,
}

export function App() {
  const { ready, health, clips } = useProject()
  const [step, setStep] = useState<StepId>('clips')

  if (!ready) {
    return <div className="coming">Starting up...</div>
  }

  return (
    <div className="app">
      <header className="topbar">
        <h1>Ranking Video Maker</h1>
        <span className="spacer" />
        {health?.ok
          ? <span className="engine-ok">Video engine ready</span>
          : <span className="engine-bad">Video engine missing</span>}
      </header>

      <nav className="steps">
        {STEPS.map((s, i) => (
          <button
            key={s.id}
            className="step"
            aria-current={step === s.id}
            disabled={!BUILT[s.id]}
            onClick={() => setStep(s.id)}
          >
            <span className="num">{i + 1}</span>
            {s.label}
            {!BUILT[s.id] && <span style={{ fontSize: 12 }}>(next)</span>}
          </button>
        ))}
      </nav>

      <div className="main">
        <div className="work">
          <ErrorNote />
          {!health?.ok && health?.help && <EngineMissing help={health.help} />}

          {step === 'order' && <OrderList />}
          {step === 'title' && <TitleEditor />}
          {step === 'captions' && <CaptionEditor />}
          {step === 'sound' && <SoundPanel />}
          {step === 'export' && <ExportPanel />}

          {step === 'clips' && (
            <>
              <DropZone />
              {clips.length > 0 && (
                <div className="clips">
                  {clips.map((clip, i) => (
                    <ClipCard key={clip.id} clip={clip} index={i} />
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        <aside className="side">
          <PhonePreview />
        </aside>
      </div>
    </div>
  )
}
