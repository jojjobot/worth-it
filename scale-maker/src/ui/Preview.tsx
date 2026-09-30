import { Player } from '@remotion/player'
import { FPS, HEIGHT, WIDTH } from '../lib/layout'
import { FIRST_SECONDS } from '../lib/hook'
import { ScaleScene, type SceneProps } from '../video/ScaleScene'

type Props = {
  scene: SceneProps | null
  durationInFrames: number
  mode: 'video' | 'still'
  onMode: (m: 'video' | 'still') => void
  /** Play only the first 3 seconds, round and round - for checking the hook. */
  firstOnly: boolean
  onFirstOnly: (on: boolean) => void
}

/**
 * The live preview: Remotion's Player running the very scene the export renders, so what
 * you scrub here is what ends up in the MP4.
 */
export default function Preview({ scene, durationInFrames, mode, onMode, firstOnly, onFirstOnly }: Props) {
  const loopFirst = firstOnly && mode === 'video' && durationInFrames > FIRST_SECONDS * FPS
  return (
    <div className="preview">
      <div className="seg" role="tablist">
        <button className={mode === 'video' ? 'on' : ''} onClick={() => onMode('video')}>Play the video</button>
        <button className={mode === 'still' ? 'on' : ''} onClick={() => onMode('still')}>See the whole line-up</button>
      </div>
      <div className="phone">
        {scene ? (
          <Player
            component={ScaleScene}
            // A new key when the loop is switched, so the Player starts again from the top.
            key={loopFirst ? 'first' : 'all'}
            inputProps={{ ...scene, still: mode === 'still' }}
            inFrame={loopFirst ? 0 : undefined}
            outFrame={loopFirst ? FIRST_SECONDS * FPS - 1 : undefined}
            autoPlay={loopFirst}
            durationInFrames={durationInFrames}
            fps={FPS}
            compositionWidth={WIDTH}
            compositionHeight={HEIGHT}
            style={{ width: '100%', height: '100%' }}
            controls={mode === 'video'}
            loop
            clickToPlay={mode === 'video'}
          />
        ) : (
          <div className="phone-empty">The preview appears once your list has at least two objects and no lines to fix.</div>
        )}
      </div>
      {mode === 'video' && scene && (
        <>
          <p className="muted small center">Drag the bar under the picture to move through the video.</p>
          <label className="check">
            <input type="checkbox" checked={firstOnly} onChange={(e) => onFirstOnly(e.target.checked)} />
            <span><b>Loop the first 3 seconds</b> - to check the hook without watching the whole video.</span>
          </label>
        </>
      )}
    </div>
  )
}
