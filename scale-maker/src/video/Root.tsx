import { Composition } from 'remotion'
import { FPS, HEIGHT, WIDTH } from '../lib/layout'
import { ScaleScene, type SceneProps } from './ScaleScene'
import { ImpactScene } from './ImpactScene'
import { MagnitudeScene } from './MagnitudeScene'
import { MAG_SONG, type Story } from '../lib/magnitude'
import { IMPACT_SONG } from '../lib/impact'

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
  </>
)
