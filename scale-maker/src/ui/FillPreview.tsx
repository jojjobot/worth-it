// The FILL video in the page: http://localhost:5194/?fill=<story name> (a file in scale-maker/stories/, without .json).
// The same FillScene the export draws, with the song. Making the MP4: node scripts/impact.mjs --fill stories/<name>.json
import { useEffect, useState } from 'react'
import { Player } from '@remotion/player'
import { Audio } from 'remotion'
import { FillScene } from '../video/FillScene'
import { FILL_FPS, fillStoryProblems, storySeconds, type FillStory } from '../lib/fill'
import { HEIGHT, WIDTH } from '../lib/layout'

const WithSong = ({ story }: { story: FillStory }) => (
  <>
    <FillScene engine="" story={story} />
    <Audio src={`/api/sound/file/${encodeURIComponent(story.song.file)}`} />
  </>
)

export function FillPreview() {
  const name = new URLSearchParams(window.location.search).get('fill') || 'fill-each-fills-the-next'
  const [story, setStory] = useState<FillStory | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    fetch(`/stories/${encodeURIComponent(name)}.json?t=${Date.now()}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`stories/${name}.json not found`))))
      .then((s: FillStory) => { const p = fillStoryProblems(s); if (p.length) setError(p.join('\n')); else setStory(s) })
      .catch((e) => setError(String(e.message ?? e)))
  }, [name])
  const h = Math.min(window.innerHeight - 130, 960)
  return (
    <div style={{ minHeight: '100vh', background: '#0b0d12', color: '#fff', fontFamily: '"Segoe UI", Arial, sans-serif', display: 'flex', flexDirection: 'column', alignItems: 'center', padding: 16, boxSizing: 'border-box' }}>
      <div style={{ display: 'flex', gap: 16, alignItems: 'baseline', marginBottom: 10 }}>
        <strong style={{ letterSpacing: '0.08em' }}>FILL VIDEO - {story?.name ?? name}</strong>
        <a href="/" style={{ color: '#3ec5ff' }}>back to Scale Maker</a>
      </div>
      {error && <pre style={{ color: '#ff6b6b', whiteSpace: 'pre-wrap' }}>{error}</pre>}
      {story && (
        <Player component={WithSong} inputProps={{ story }} durationInFrames={Math.round(storySeconds(story) * FILL_FPS)} fps={FILL_FPS}
          compositionWidth={WIDTH} compositionHeight={HEIGHT} style={{ height: h, width: (h * WIDTH) / HEIGHT }} controls loop clickToPlay />
      )}
      <p style={{ opacity: 0.6, fontSize: 13, marginTop: 10 }}>Press play (sound on). Edit the story file and press F5 to see the change.</p>
    </div>
  )
}
