import { useMemo, useState } from 'react'
import { memeUrl, thumbUrl } from '../lib/api'
import { MAX_MEMES, MAX_MEME_VOLUME, groupMemeSounds } from '../lib/memes'
import { useProject } from '../state/ProjectContext'

/**
 * The meme sounds: a boom on the reveal, a clang on the one that hurt.
 *
 * A step of its own rather than a corner of the Sound step, because it is a different job.
 * Sound is set once for the whole video - how loud the music is, what every cut sounds
 * like. This is per MOMENT: you pick the beat, the way you would in a real editor.
 */
/**
 * What was picked and what was searched for, kept OUTSIDE the component.
 *
 * Leaving the step unmounts the panel, and losing a search you typed by hand because you
 * went to look at the preview is the kind of small rudeness that makes an app tiring. It
 * lives here rather than on the project because it is not part of the video: it is where
 * you had got to, and it should not follow the file to another computer.
 */
let lastPicked: string | null = null
let lastLook = ''

export function MemePanel() {
  const {
    memeSounds, getMemeSounds, gettingMemes, memes, addMeme, updateMeme, removeMeme,
    memePlacements, clips, rankOf, timeline, jumpToClip, setProblem,
  } = useProject()

  const [picked, choose] = useState<string | null>(lastPicked)
  const [look, search] = useState(lastLook)
  const setPicked = (name: string | null) => { lastPicked = name; choose(name) }
  const setLook = (text: string) => { lastLook = text; search(text) }
  const missing = memeSounds.filter((sound) => !sound.ready).length
  const full = memes.length >= MAX_MEMES

  /**
   * What the list shows: everything, under its headings, unless somebody is searching.
   *
   * Searching looks at the NAME and at what the sound is for, because half the time you
   * know the moment ("wrong", "reveal") and not what the sound is called. A search flattens
   * the headings rather than leaving six of them mostly empty.
   */
  const groups = useMemo(() => {
    const want = look.trim().toLowerCase()
    const found = !want ? memeSounds : memeSounds.filter((sound) => (
      `${sound.label} ${sound.what} ${sound.useLabel}`.toLowerCase().includes(want)
    ))
    return groupMemeSounds(found)
  }, [memeSounds, look])
  const labelFor = (name: string) =>
    memeSounds.find((sound) => sound.name === name)?.label ?? name

  /**
   * Play the very file that goes into the video - never a stand-in.
   *
   * Only a sound that really is missing is worth a message. A browser refuses to play for
   * all sorts of reasons that are none of the user's business - no sound device, a tab that
   * has not been clicked in yet - and blaming the download for those sends somebody off
   * fetching files they already have.
   */
  function hear(name: string) {
    if (memeSounds.some((sound) => sound.name === name && !sound.ready)) {
      setProblem('That sound is not on this computer yet. Press "Get the sounds" above.')
      return
    }
    const audio = new Audio(memeUrl(name))
    audio.play().catch(() => { /* not being able to play it is not worth interrupting anybody */ })
  }

  return (
    <>
      <div className="panel">
        <h2>Meme sounds</h2>
        <p className="hint">
          The stingers every ranking video is built out of{memeSounds.length
            ? ` - ${memeSounds.length} of them`
            : ''}. Pick one, then pick the moment it goes off - on the reveal, just before a
          number lands, on the clip that hurt. They sit on top of everything else, so the
          music and your clips carry on underneath.
        </p>

        <p className="hint">
          They are grouped by the moment they are FOR, and each one says how long it runs.
          That matters: a sound is never cut short, so a ten-second riser dropped on a
          four-second clip plays straight over the next one - sometimes what you want, never
          a nice surprise.
        </p>

        <p className="hint">
          They come from <strong>myinstants.com</strong>, where they are free to play. The
          app fetches each one <strong>once</strong> and keeps it on your computer, so this
          is the only part of the app that needs the internet - and only until you have them.
        </p>

        {missing > 0 && (
          <div className="field">
            <button className="btn primary" disabled={gettingMemes} onClick={getMemeSounds}>
              {gettingMemes ? 'Fetching them...' : `Get the sounds (${missing} to go)`}
            </button>
          </div>
        )}

        {memeSounds.length > 8 && (
          <div className="field">
            <label htmlFor="meme-look">
              Find a sound
              <span className="sub">
                {' '}By name, or by the moment it is for - try "wrong", "reveal", "ending".
              </span>
            </label>
            <input
              id="meme-look"
              className="text-input"
              type="search"
              value={look}
              placeholder={`Search all ${memeSounds.length} sounds`}
              onChange={(e) => setLook(e.target.value)}
            />
          </div>
        )}

        {groups.map((group) => (
          <div className="sound-group" key={group.use}>
            <h3>{group.label}</h3>
            <div className="sounds">
              {group.sounds.map((sound) => (
                <button
                  key={sound.name}
                  className="sound"
                  aria-pressed={picked === sound.name}
                  onClick={() => { setPicked(sound.name); hear(sound.name) }}
                >
                  <span className="name">{sound.label}</span>
                  <span className="meta">{sound.what}</span>
                  <span className="meta">
                    {sound.ready ? `${sound.seconds.toFixed(1)} sec` : 'not on this computer yet'}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ))}

        {!memeSounds.length && (
          <p className="hint" style={{ marginBottom: 0 }}>
            Looking for the sounds...
          </p>
        )}

        {!!memeSounds.length && !groups.length && (
          <p className="hint" style={{ marginBottom: 0 }}>
            Nothing here is called that. Clear the search to see all {memeSounds.length} again.
          </p>
        )}

        {picked && (
          <div className="field" style={{ marginTop: 16 }}>
            <label>
              Which clip does <strong>{labelFor(picked)}</strong> go on?
              <span className="sub">
                {' '}It lands at the start of that clip; move it to the exact moment below.
              </span>
            </label>
            {clips.length ? (
              <div className="intro-pick">
                {clips.map((clip, i) => (
                  <button
                    key={clip.id}
                    className="intro-clip"
                    title={clip.label || clip.name}
                    disabled={full}
                    onClick={() => { addMeme(picked, clip.id); jumpToClip(i) }}
                  >
                    <img src={thumbUrl(clip)} alt="" loading="lazy" />
                    <span className="badge">#{rankOf(i)}</span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="hint" style={{ margin: 0 }}>
                Add some clips first and they will appear here.
              </p>
            )}
            {full && (
              <p className="problem" style={{ marginBottom: 0 }}>
                That is {MAX_MEMES} sounds in one video - past this it stops being editing
                and starts being a soundboard. Remove one below to add another.
              </p>
            )}
          </div>
        )}
      </div>

      <div className="panel">
        <h3 style={{ marginTop: 0 }}>
          {memePlacements.length
            ? `${memePlacements.length} sound${memePlacements.length === 1 ? '' : 's'} in this video`
            : 'Nothing dropped in yet'}
        </h3>

        {!memePlacements.length ? (
          <p className="hint" style={{ marginBottom: 0 }}>
            Pick a sound above, then pick the clip it goes on. They are listed here in the
            order they go off, so you can see the rhythm of the video at a glance.
          </p>
        ) : (
          <div className="meme-hits">
            {memePlacements.map((placed) => {
              const hit = memes.find((m) => m.id === placed.key)
              if (!hit) return null
              const length = timeline.lengths[placed.index] ?? 0
              return (
                <div className="meme-hit" key={placed.key}>
                  <div className="meme-hit-top">
                    <span className="badge">#{rankOf(placed.index)}</span>
                    <strong>{labelFor(hit.sound)}</strong>
                    <span className="hint" style={{ margin: 0 }}>
                      {placed.into.toFixed(1)}s into that clip
                      {' '}&middot;{' '}{placed.at.toFixed(1)}s into the video
                    </span>
                    <span className="spacer" />
                    <button className="btn small ghost" onClick={() => hear(hit.sound)}>
                      Hear it
                    </button>
                    <button
                      className="btn small ghost"
                      onClick={() => jumpToClip(placed.index)}
                    >
                      Show me
                    </button>
                    <button className="btn small ghost" onClick={() => removeMeme(hit.id)}>
                      Remove
                    </button>
                  </div>

                  <div className="slider-row">
                    <label htmlFor={`meme-at-${hit.id}`} style={{ minWidth: 92 }}>Goes off at</label>
                    <input
                      id={`meme-at-${hit.id}`}
                      type="range"
                      min={0}
                      max={Math.max(0.1, length)}
                      step={0.05}
                      value={placed.into}
                      onChange={(e) => updateMeme(hit.id, { at: Number(e.target.value) })}
                      onMouseUp={() => jumpToClip(placed.index)}
                      onTouchEnd={() => jumpToClip(placed.index)}
                    />
                    <span className="value">{placed.into.toFixed(2)}s</span>
                  </div>

                  <div className="slider-row">
                    <label htmlFor={`meme-vol-${hit.id}`} style={{ minWidth: 92 }}>How loud</label>
                    <input
                      id={`meme-vol-${hit.id}`}
                      type="range"
                      min={0}
                      max={MAX_MEME_VOLUME}
                      step={0.05}
                      value={hit.volume}
                      onChange={(e) => updateMeme(hit.id, { volume: Number(e.target.value) })}
                    />
                    <span className="value">{Math.round(hit.volume * 100)}%</span>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {memes.length > memePlacements.length && (
          <p className="problem" style={{ marginBottom: 0 }}>
            {memes.length - memePlacements.length} sound
            {memes.length - memePlacements.length === 1 ? ' was' : 's were'} on a clip that is
            no longer in this video, so {memes.length - memePlacements.length === 1 ? 'it is' : 'they are'}
            {' '}not played. Add that clip back, or leave it - nothing else is affected.
          </p>
        )}
      </div>
    </>
  )
}
