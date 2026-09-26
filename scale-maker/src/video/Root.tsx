import { Composition } from 'remotion'
import { FPS, HEIGHT, WIDTH } from '../lib/layout'
import { ScaleScene, type SceneProps } from './ScaleScene'

type RenderProps = SceneProps & { durationInFrames: number }

const Scene = (props: RenderProps) => <ScaleScene {...props} />

export const Root = () => (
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
)
