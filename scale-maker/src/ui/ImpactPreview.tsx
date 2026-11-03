// The IMPACT video in the page (open http://localhost:5194/?impact): the same ImpactScene the export draws, with the
// song, in a Remotion Player. Preview only - making the MP4 is `node scripts/impact.mjs`.
import { Player } from '@remotion/player'
import { Audio } from 'remotion'
import { ImpactScene } from '../video/ImpactScene'
import { IMPACT_SONG } from '../lib/impact'
import { FPS, HEIGHT, WIDTH } from '../lib/layout'

// The page talks to the engine through Vite's /api proxy, so the engine address is just "".
const WithSong = () => (
  <>
    <ImpactScene engine="" />
    <Audio src={`/api/sound/file/${encodeURIComponent(IMPACT_SONG.file)}`} />
  </>
)

export function ImpactPreview() {
  const h = Math.min(window.innerHeight - 110, 900)
  return (
    <div style={{ minHeight: '100vh', background: '#0b0d12', color: '#fff', fontFamily: '"Segoe UI", Arial, sans-serif', display: 'flex', flexDirection: 'column', alignItems: 'center', padding: 16, boxSizing: 'border-box' }}>
      <div style={{ display: 'flex', gap: 16, alignItems: 'baseline', marginBottom: 10 }}>
        <strong style={{ letterSpacing: '0.08em' }}>IMPACT VIDEO - WHAT IF GIANT ROCKS RAINED ON EARTH</strong>
        <a href="/" style={{ color: '#3ec5ff' }}>back to Scale Maker</a>
      </div>
      <Player
        component={WithSong}
        durationInFrames={Math.round(IMPACT_SONG.seconds * FPS)}
        fps={FPS}
        compositionWidth={WIDTH}
        compositionHeight={HEIGHT}
        style={{ height: h, width: (h * WIDTH) / HEIGHT }}
        controls
        loop
        clickToPlay
      />
      <p style={{ opacity: 0.6, fontSize: 13, marginTop: 10 }}>Press play (sound on). The first play can stutter while the pictures load; play it again for smooth playback.</p>
    </div>
  )
}
