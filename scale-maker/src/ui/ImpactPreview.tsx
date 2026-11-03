// The IMPACT video in the page (open http://localhost:5194/?impact): the same ImpactScene the export draws, with the
// song, in a Remotion Player. Preview only - making the MP4 is `node scripts/impact.mjs`.
import { Player } from '@remotion/player'
import { Audio } from 'remotion'
import { ImpactScene } from '../video/ImpactScene'
import { MagnitudeScene } from '../video/MagnitudeScene'
import { MAG_SONG } from '../lib/magnitude'
import { useState } from 'react'
import { IMPACT_SONG, IMPACTORS } from '../lib/impact'
import { FPS, HEIGHT, WIDTH } from '../lib/layout'

// The page talks to the engine through Vite's /api proxy, so the engine address is just "".
// The magnitude video (meteors on an earthquake-magnitude gauge), with its own song.
const Magnitude = (_: { impactor: string }) => (
  <>
    <MagnitudeScene engine="" />
    <Audio src={`/api/sound/file/${encodeURIComponent(MAG_SONG.file)}`} />
  </>
)

const WithSong = ({ impactor }: { impactor: string }) => (
  <>
    <ImpactScene engine="" impactor={impactor} />
    <Audio src={`/api/sound/file/${encodeURIComponent(IMPACT_SONG.file)}`} />
  </>
)

export function ImpactPreview() {
  const h = Math.min(window.innerHeight - 150, 900)
  const [which, setWhich] = useState(new URLSearchParams(window.location.search).has('magnitude') ? 'magnitude' : 'moon')
  const mag = which === 'magnitude'
  return (
    <div style={{ minHeight: '100vh', background: '#0b0d12', color: '#fff', fontFamily: '"Segoe UI", Arial, sans-serif', display: 'flex', flexDirection: 'column', alignItems: 'center', padding: 16, boxSizing: 'border-box' }}>
      <div style={{ display: 'flex', gap: 16, alignItems: 'baseline', marginBottom: 10 }}>
        <strong style={{ letterSpacing: '0.08em' }}>IMPACT VIDEO - WHAT IF ... HIT EARTH</strong>
        <a href="/" style={{ color: '#3ec5ff' }}>back to Scale Maker</a>
      </div>
      <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
        {Object.values(IMPACTORS).map((im) => (
          <button key={im.key} onClick={() => setWhich(im.key)}
            style={{ padding: '6px 14px', background: which === im.key ? '#3ec5ff' : '#1b2030', color: which === im.key ? '#0b0d12' : '#fff', border: 0, fontWeight: 700, cursor: 'pointer' }}>
            {im.key === 'rock' ? 'Giant rocks' : im.name}
          </button>
        ))}
        <button onClick={() => setWhich('magnitude')}
          style={{ padding: '6px 14px', background: mag ? '#ffcf8a' : '#1b2030', color: mag ? '#0b0d12' : '#fff', border: 0, fontWeight: 700, cursor: 'pointer' }}>
          Magnitude 18
        </button>
      </div>
      <Player
        key={which}
        component={mag ? Magnitude : WithSong}
        inputProps={{ impactor: which }}
        durationInFrames={Math.round((mag ? MAG_SONG.seconds : IMPACT_SONG.seconds) * FPS)}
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
