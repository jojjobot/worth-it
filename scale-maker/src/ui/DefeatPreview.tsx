// The DEFEAT video in the page (open http://localhost:5194/?defeat): the same DefeatScene the export draws, with
// the song, in a Remotion Player. Preview only - making the MP4 is `node scripts/impact.mjs --defeat`.
import { Player } from '@remotion/player'
import { Audio } from 'remotion'
import { DefeatScene } from '../video/DefeatScene'
import { DEFEAT_FPS, DEFEAT_FRAMES, DEFEAT_W, DEFEAT_H, DEFEAT_SONG } from '../lib/defeat'

const WithSong = () => (
  <>
    <DefeatScene engine="" />
    <Audio src={`/api/sound/file/${encodeURIComponent(DEFEAT_SONG.file)}`} />
  </>
)

export function DefeatPreview() {
  const h = Math.min(window.innerHeight - 130, 900)
  return (
    <div style={{ minHeight: '100vh', background: '#0b0d12', color: '#fff', fontFamily: '"Segoe UI", Arial, sans-serif', display: 'flex', flexDirection: 'column', alignItems: 'center', padding: 16, boxSizing: 'border-box' }}>
      <div style={{ display: 'flex', gap: 16, alignItems: 'baseline', marginBottom: 10 }}>
        <strong style={{ letterSpacing: '0.08em' }}>WHAT CAN DEFEAT A BLACK HOLE?</strong>
        <a href="/" style={{ color: '#3ec5ff' }}>back to Scale Maker</a>
      </div>
      <Player component={WithSong} durationInFrames={DEFEAT_FRAMES} fps={DEFEAT_FPS} compositionWidth={DEFEAT_W} compositionHeight={DEFEAT_H}
        style={{ height: h, width: h * DEFEAT_W / DEFEAT_H }} controls loop clickToPlay />
      <p style={{ opacity: 0.6, fontSize: 13, marginTop: 10 }}>Press play (sound on). The first play can stutter while the shaders compile; play it again for smooth playback.</p>
    </div>
  )
}
