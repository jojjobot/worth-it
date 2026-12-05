import { Composition } from 'remotion'
import { FPS, HEIGHT, WIDTH } from '../lib/layout'
import { ScaleScene, type SceneProps } from './ScaleScene'
import { ImpactScene } from './ImpactScene'
import { MagnitudeScene } from './MagnitudeScene'
import { MAG_SONG, type Story } from '../lib/magnitude'
import { IMPACT_SONG } from '../lib/impact'
import { RankingScene } from './RankingScene'
import { RANK_FPS, RANK_FRAMES, RANK_SIZE } from '../lib/ranking'
import { DefeatScene } from './DefeatScene'
import { FillScene } from './FillScene'
import { FILL_FPS, storySeconds, type FillStory } from '../lib/fill'
import { DEFEAT_FPS, DEFEAT_FRAMES, DEFEAT_H, DEFEAT_W } from '../lib/defeat'

type RenderProps = SceneProps & { durationInFrames: number }

const Scene = (props: RenderProps) => <ScaleScene {...props} />

export const Root = () => (
  <>
  <Composition
    id="ScaleVideo"
    component={Scene}
    width={WIDTH}
    height={HEIGHT}
    fps={FPS}
    durationInFrames={25 * FPS}
    defaultProps={{
      things: [],
      shapes: {},
      photos: {},
      textures: {},
      threeD: true,
      look: { background: '#0b0d12', objectColor: '#3ec5ff', fontSize: 46 },
      still: false,
      durationInFrames: 25 * FPS,
    }}
    // The length comes from the page: the narration's length, or the length you set.
    calculateMetadata={({ props }) => ({ durationInFrames: props.durationInFrames })}
  />
  {/* IMPACT videos (src/lib/impact.ts, 2026-11-03): not a size row - rendered by scripts/impact.mjs. */}
  <Composition id="ImpactVideo" component={ImpactScene} width={WIDTH} height={HEIGHT} fps={FPS}
    durationInFrames={Math.round(IMPACT_SONG.seconds * FPS)} defaultProps={{ engine: 'http://localhost:5193', impactor: 'rock' }} />
  {/* MAGNITUDE video (src/lib/magnitude.ts, 2026-11-03): meteors on an earthquake-magnitude gauge. scripts/impact.mjs --magnitude. */}
  <Composition id="MagnitudeVideo" component={MagnitudeScene} width={WIDTH} height={HEIGHT} fps={FPS}
    durationInFrames={Math.round(MAG_SONG.seconds * FPS)} defaultProps={{ engine: 'http://localhost:5193', story: null as Story | null }}
    calculateMetadata={({ props }) => ({ durationInFrames: Math.round((props.story?.song.seconds ?? MAG_SONG.seconds) * FPS) })} />
  {/* RANKING video (src/lib/ranking.ts, 2026-11-08): TOP 11 BIGGEST BLACK HOLES, a square copy of a JJK ranking Short. */}
  <Composition id="RankingVideo" component={RankingScene} width={RANK_SIZE} height={RANK_SIZE} fps={RANK_FPS}
    durationInFrames={RANK_FRAMES} defaultProps={{ engine: 'http://localhost:5193' }} />
  {/* DEFEAT video (src/lib/defeat.ts, 2026-11-15): WHAT CAN DEFEAT A BLACK HOLE?, a copy of ANIME_FLOW's Sukuna Short. */}
  <Composition id="DefeatVideo" component={DefeatScene} width={DEFEAT_W} height={DEFEAT_H} fps={DEFEAT_FPS}
    durationInFrames={DEFEAT_FRAMES} defaultProps={{ engine: 'http://localhost:5193' }} />
  {/* FILL video (src/lib/fill.ts, 2026-12-05): how many X fit inside Y, a pile filling a sliced container. scripts/impact.mjs --fill. */}
  <Composition id="FillVideo" component={FillScene} width={WIDTH} height={HEIGHT} fps={FILL_FPS}
    durationInFrames={300} defaultProps={{ engine: 'http://localhost:5193', story: null as unknown as FillStory }}
    calculateMetadata={({ props }) => ({ durationInFrames: Math.round(storySeconds(props.story) * FILL_FPS) })} />
  </>
)
