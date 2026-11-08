// The RANKING video in the page (open http://localhost:5194/?ranking): the same RankingScene the export draws, with
// the song, in a Remotion Player. Preview only - making the MP4 is `node scripts/impact.mjs --ranking`.
import { Player } from '@remotion/player'
import { Audio } from 'remotion'
import { RankingScene } from '../video/RankingScene'
import { RANK_FPS, RANK_FRAMES, RANK_SIZE, RANK_SONG } from '../lib/ranking'

const WithSong = () => (
  <>
    <RankingScene engine="" />
    <Audio src={`/api/sound/file/${encodeURIComponent(RANK_SONG.file)}`} />
  </>
)

export function RankingPreview() {
  const h = Math.min(window.innerHeight - 130, 900)
  return (
    <div style={{ minHeight: '100vh', background: '#0b0d12', color: '#fff', fontFamily: '"Segoe UI", Arial, sans-serif', display: 'flex', flexDirection: 'column', alignItems: 'center', padding: 16, boxSizing: 'border-box' }}>
      <div style={{ display: 'flex', gap: 16, alignItems: 'baseline', marginBottom: 10 }}>
        <strong style={{ letterSpacing: '0.08em' }}>TOP 11 BIGGEST BLACK HOLES - RANKING VIDEO</strong>
        <a href="/" style={{ color: '#3ec5ff' }}>back to Scale Maker</a>
      </div>
      <Player component={WithSong} durationInFrames={RANK_FRAMES} fps={RANK_FPS} compositionWidth={RANK_SIZE} compositionHeight={RANK_SIZE}
        style={{ height: h, width: h }} controls loop clickToPlay />
      <p style={{ opacity: 0.6, fontSize: 13, marginTop: 10 }}>Press play (sound on). The first play can stutter while the black holes compile; play it again for smooth playback.</p>
    </div>
  )
}
