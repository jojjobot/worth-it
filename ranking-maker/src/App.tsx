import { useEffect, useState } from 'react'
import { useProject } from './state/ProjectContext'
import { Library } from './components/Library'
import { DropZone } from './components/DropZone'
import { TakeApart } from './components/TakeApart'
import { FindTikToks } from './components/FindTikToks'
import { ClipCard } from './components/ClipCard'
import { RankPaste } from './components/RankPaste'
import { RankCards } from './components/RankCards'
import { OrderList } from './components/OrderList'
import { TitleEditor } from './components/TitleEditor'
import { CaptionEditor } from './components/CaptionEditor'
import { VoicePanel } from './components/VoicePanel'
import { SoundPanel } from './components/SoundPanel'
import { MemePanel } from './components/MemePanel'
import { ExportPanel } from './components/ExportPanel'
import { PhonePreview } from './components/PhonePreview'
import { ErrorNote, EngineMissing } from './components/ErrorNote'

const STEPS = [
  { id: 'rankings', label: 'Rankings' },
  { id: 'clips', label: 'Clips' },
  { id: 'order', label: 'Order' },
  { id: 'title', label: 'Title' },
  { id: 'captions', label: 'Describe' },
  { id: 'voice', label: 'Voice' },
  { id: 'sound', label: 'Sound' },
  // Memes come after Sound and BEFORE saving, for the obvious reason: a step that lives
  // past the Save video button is a step nobody ever gets to.
  { id: 'memes', label: 'Memes' },
  { id: 'export', label: 'Save video' },
] as const

type StepId = (typeof STEPS)[number]['id']

/**
 * The places in the app. "My videos" is the list you start on, "video" is the one you
 * have open, "apart" is taking a finished video back into clips - a job of its own, which
 * is why it is a place rather than a button hidden on the clip list - and "find" is
 * searching TikTok for footage, which you do before a video exists as often as during one.
 */
type Where = 'videos' | 'video' | 'apart' | 'find'

export function App() {
  const { ready, health, clips, projectId, projectName, busyProject, closeProject } = useProject()
  const [where, setWhere] = useState<Where>('videos')
  const [step, setStep] = useState<StepId>('clips')

  // Opening or starting a video takes you into it, wherever you pressed it from.
  useEffect(() => {
    if (projectId) {
      setWhere('video')
      setStep('rankings')
    }
  }, [projectId])

  if (!ready) {
    return <div className="coming">Starting up...</div>
  }

  const inVideo = where === 'video' && projectId

  return (
    <div className="app">
      <header className="topbar">
        <h1>Ranking Video Maker</h1>

        <nav className="places">
          <button
            className="place"
            aria-current={where === 'videos'}
            onClick={async () => {
              if (projectId) await closeProject()
              setWhere('videos')
            }}
          >
            My videos
          </button>
          <button
            className="place"
            aria-current={where === 'apart'}
            onClick={() => setWhere('apart')}
          >
            Take a video apart
          </button>
          <button
            className="place"
            aria-current={where === 'find'}
            onClick={() => setWhere('find')}
          >
            Find TikToks
          </button>
        </nav>

        <span className="spacer" />
        {health?.ok
          ? <span className="engine-ok">Video engine ready</span>
          : <span className="engine-bad">Video engine missing</span>}
      </header>

      {inVideo && (
        <div className="openbar">
          <button
            className="btn small ghost"
            disabled={busyProject}
            onClick={async () => { await closeProject(); setWhere('videos') }}
          >
            All my videos
          </button>
          <strong className="open-name">{projectName}</strong>
          <span className="hint" style={{ margin: 0 }}>
            {clips.length === 0
              ? 'Saved as you work'
              : `${clips.length} clip${clips.length === 1 ? '' : 's'} - saved as you work`}
          </span>
        </div>
      )}

      {inVideo && (
        <nav className="steps">
          {STEPS.map((s, i) => (
            <button
              key={s.id}
              className="step"
              aria-current={step === s.id}
              onClick={() => setStep(s.id)}
            >
              <span className="num">{i + 1}</span>
              {s.label}
            </button>
          ))}
        </nav>
      )}

      <div className={`main${inVideo ? '' : ' solo'}`}>
        <div className="work">
          <ErrorNote />
          {!health?.ok && health?.help && <EngineMissing help={health.help} />}

          {where === 'videos' && <Library onTakeApart={() => setWhere('apart')} />}

          {where === 'apart' && (
            <TakeApart
              onClose={() => setWhere(projectId ? 'video' : 'videos')}
              onStartedVideo={() => setWhere('video')}
            />
          )}

          {where === 'find' && (
            <FindTikToks
              inVideo={Boolean(projectId)}
              onClose={() => setWhere(projectId ? 'video' : 'videos')}
            />
          )}

          {inVideo && (
            <>
              {step === 'rankings' && (
                <>
                  <RankPaste />
                  <RankCards />
                </>
              )}
              {step === 'order' && <OrderList />}
              {step === 'title' && <TitleEditor />}
              {step === 'captions' && <CaptionEditor onEdit={() => setStep('rankings')} />}
              {step === 'voice' && <VoicePanel />}
              {step === 'sound' && <SoundPanel />}
              {step === 'memes' && <MemePanel />}
              {step === 'export' && <ExportPanel />}

              {step === 'clips' && (
                <>
                  <DropZone />
                  <div className="panel apart-offer">
                    <div>
                      <strong>Got a finished ranking video?</strong>
                      <p className="hint" style={{ margin: '2px 0 0' }}>
                        Take the clips back out of it - writing cut away, one file per clip.
                      </p>
                    </div>
                    <button className="btn" onClick={() => setWhere('apart')}>Take it apart</button>
                  </div>
                  {clips.length > 0 && (
                    <div className="clips">
                      {clips.map((clip, i) => (
                        <ClipCard key={clip.id} clip={clip} index={i} />
                      ))}
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </div>

        {inVideo && (
          <aside className="side">
            <PhonePreview />
          </aside>
        )}
      </div>
    </div>
  )
}
