import { thumbUrl } from '../lib/api'
import { clock, seconds } from '../lib/format'
import { useProject } from '../state/ProjectContext'
import { SubtitleCover } from './SubtitleCover'
import { TrimSlider } from './TrimSlider'
import type { Clip } from '../lib/types'

/** One clip in the list: picture, name, how long it is, and its two trim sliders. */
export function ClipCard({ clip, index }: { clip: Clip; index: number }) {
  const { removeClip, rankOf, unshowable } = useProject()
  const isVertical = clip.height > clip.width

  return (
    <div className="clip">
      <div className="thumbwrap">
        <img src={thumbUrl(clip)} alt="" loading="lazy" />
        <span className="badge">#{rankOf(index)}</span>
        <span className="len">{clock(clip.duration)}</span>
      </div>

      <div>
        <div className="name">{clip.name}</div>
        <div className="meta">
          {clip.width}x{clip.height} ({isVertical ? 'upright, fits as-is' : 'wide, will be cropped to fit'})
          {' - '}
          {clip.hasAudio ? 'has sound' : 'no sound'}
          {unshowable.includes(clip.id) && ' - preview not supported by your browser, but it will be in the video'}
          {' - '}
          {seconds(clip.duration)} long
        </div>
        <TrimSlider clip={clip} />
        <SubtitleCover clip={clip} />
      </div>

      <div className="actions">
        <button
          className="btn small ghost"
          onClick={() => removeClip(clip.id)}
          title="Take this clip out of the video"
        >
          Remove
        </button>
      </div>
    </div>
  )
}
