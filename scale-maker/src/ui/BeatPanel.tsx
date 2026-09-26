import { useCallback, useEffect, useRef, useState } from 'react'
import { guess } from 'web-audio-beat-detector'
import { loadWaveform, soundUrl, type Settings, type Waveform } from '../lib/api'
import { doubled, gridFrom, halved, nudged, shiftedHalf, tidy, typicalGap, withBeat, without } from '../lib/beats'

type Props = { settings: Settings; onChange: (patch: Partial<Settings>) => void }

const fmt = (t: number) => t.toFixed(2)
const NUDGE = 0.01

/**
 * The beats of your music: its waveform with a marker per beat, a way to find them
 * automatically, to TAP them in by hand while it plays, and to fix them one by one.
 * The beats are saved against the music FILE, so a different track starts with none.
 */
export default function BeatPanel({ settings, onChange }: Props) {
  const music = settings.music!
  const beats = settings.beatsFor === music.file ? settings.beats : []
  const [wave, setWave] = useState<Waveform | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [now, setNow] = useState(0)
  const [picked, setPicked] = useState<number | null>(null)
  const [taps, setTaps] = useState<number[] | null>(null) // null = not tapping
  const audio = useRef<HTMLAudioElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const seconds = wave?.seconds ?? music.seconds

  const save = useCallback((next: number[]) => onChange({ beats: tidy(next, seconds), beatsFor: music.file }), [onChange, music.file, seconds])

  useEffect(() => {
    setWave(null)
    loadWaveform().then(setWave, (e: Error) => setError(e.message))
  }, [music.file])

  // The playhead, while playing.
  useEffect(() => {
    if (!playing) return
    let id = 0
    const tick = () => { setNow(audio.current?.currentTime ?? 0); id = requestAnimationFrame(tick) }
    id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  }, [playing])

  // Draw: the outline, a line per beat (the picked one brighter), taps as they come, the playhead.
  useEffect(() => {
    const c = canvas.current
    if (!c || !wave) return
    const w = (c.width = c.clientWidth * devicePixelRatio)
    const h = (c.height = c.clientHeight * devicePixelRatio)
    const g = c.getContext('2d')!
    g.clearRect(0, 0, w, h)
    g.fillStyle = '#3a4454'
    const bw = w / wave.peaks.length
    wave.peaks.forEach((p, i) => {
      const bh = Math.max(1, p * h * 0.9)
      g.fillRect(i * bw, (h - bh) / 2, Math.max(1, bw - 0.5), bh)
    })
    const x = (t: number) => (t / wave.seconds) * w
    const shown = taps ?? beats
    shown.forEach((t, i) => {
      g.fillStyle = taps ? '#4ce1b6' : i === picked ? '#ffffff' : '#ffd166'
      g.fillRect(x(t) - devicePixelRatio / 2, 0, Math.max(1, devicePixelRatio), h)
    })
    g.fillStyle = '#ff5c7a'
    g.fillRect(x(now) - devicePixelRatio, 0, devicePixelRatio * 2, h)
  }, [wave, beats, taps, now, picked])

  const play = () => {
    const a = audio.current
    if (!a) return
    if (a.paused) a.play().then(() => setPlaying(true), () => setError('The music could not be played in the page.'))
    else { a.pause(); setPlaying(false) }
  }

  const seek = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!wave || !audio.current || taps) return
    const r = e.currentTarget.getBoundingClientRect()
    const t = ((e.clientX - r.left) / r.width) * wave.seconds
    audio.current.currentTime = t
    setNow(t)
    // Clicking right on a marker picks that beat, so it can be nudged or removed.
    const near = beats.findIndex((b) => Math.abs(b - t) < (wave.seconds / r.width) * 6)
    setPicked(near >= 0 ? near : null)
  }

  const detect = async () => {
    setBusy(true); setError(null); setNote(null)
    try {
      const bytes = await (await fetch(soundUrl(music))).arrayBuffer()
      const ctx = new AudioContext()
      const buffer = await ctx.decodeAudioData(bytes)
      ctx.close()
      const { bpm, offset } = await guess(buffer)
      const grid = gridFrom(bpm, offset, buffer.duration)
      save(grid)
      setNote(`Found ${Math.round(bpm)} beats per minute - ${grid.length} beats. Play it and check: if the markers come twice as fast as the beat, press ÷2; half as fast, ×2; in between the beats, "half a beat later".`)
    } catch {
      setError('No steady beat could be found in this track. Tap it in instead - it is often the better way anyway.')
    } finally {
      setBusy(false)
    }
  }

  // Tap-along: the track plays from the start and every Space press is a beat.
  const startTapping = () => {
    const a = audio.current
    if (!a) return
    setTaps([]); setPicked(null); setNote(null)
    a.currentTime = 0
    a.play().then(() => setPlaying(true), () => setError('The music could not be played in the page.'))
  }
  const stopTapping = useCallback((keep: boolean) => {
    audio.current?.pause()
    setPlaying(false)
    setTaps((t) => {
      if (keep && t && t.length >= 2) {
        save(t)
        setNote(`${t.length} beats tapped in. Most people tap a little late - the offset setting will fix that.`)
      } else if (keep) setNote('Fewer than 2 taps, so the beats were left as they were.')
      return null
    })
  }, [save])

  useEffect(() => {
    if (!taps) return
    const key = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault() // no scrolling, and no pressing whichever button has focus
        if (!e.repeat) { const t = audio.current?.currentTime ?? 0; setTaps((old) => (old ? [...old, t] : old)) }
      } else if (e.code === 'Escape') stopTapping(false)
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [taps !== null, stopTapping])

  const gap = typicalGap(beats)
  return (
    <div className="beats">
      <audio ref={audio} src={soundUrl(music)} preload="auto" onEnded={() => (taps ? stopTapping(true) : setPlaying(false))} />
      <canvas ref={canvas} className="wave" onClick={seek} />
      <div className="small muted wave-legend">
        <span>{fmt(now)} s of {fmt(seconds)} s</span>
        <span>{beats.length ? `${beats.length} beats${gap ? ` · about ${Math.round(60 / gap)} per minute` : ''}` : 'No beats yet'}</span>
      </div>

      {taps ? (
        <div className="tapping">
          <p><b>Tap Space on every beat.</b> {taps.length} so far.</p>
          <div className="row">
            <button className="btn" onClick={() => stopTapping(true)}>Done - use my taps</button>
            <button className="btn ghost" onClick={() => stopTapping(false)}>Cancel (Esc)</button>
          </div>
        </div>
      ) : (
        <>
          <div className="row">
            <button className="btn" onClick={play}>{playing ? 'Pause' : 'Play'}</button>
            <button className="btn" onClick={startTapping}>Tap along</button>
            <button className="btn ghost" onClick={detect} disabled={busy}>{busy ? 'Listening...' : 'Find the beats for me'}</button>
          </div>
          {beats.length > 1 && (
            <div className="row tight">
              <button className="btn ghost" onClick={() => save(doubled(beats))} title="Twice as many beats">×2</button>
              <button className="btn ghost" onClick={() => save(halved(beats))} title="Every other beat">÷2</button>
              <button className="btn ghost" onClick={() => save(shiftedHalf(beats, seconds))}>Half a beat later</button>
              <button className="btn ghost" onClick={() => save(withBeat(beats, now, seconds))}>Add a beat at {fmt(now)} s</button>
              <button className="btn ghost" onClick={() => { save([]); setPicked(null) }}>Clear</button>
            </div>
          )}
          {beats.length <= 1 && (
            <button className="btn ghost" onClick={() => save(withBeat(beats, now, seconds))}>Add a beat at {fmt(now)} s</button>
          )}
        </>
      )}

      {note && <p className="small good-text">{note}</p>}
      {error && <div className="problem">{error}</div>}

      {beats.length > 0 && !taps && (
        <div className="beat-list">
          {beats.map((t, i) => (
            <div key={i} className={'beat' + (i === picked ? ' on' : '')}>
              <button className="beat-t" onClick={() => { setPicked(i); if (audio.current) { audio.current.currentTime = t; setNow(t) } }}>{fmt(t)}</button>
              <button onClick={() => save(nudged(beats, i, -NUDGE, seconds))} title="10 ms earlier">−</button>
              <button onClick={() => save(nudged(beats, i, NUDGE, seconds))} title="10 ms later">+</button>
              <button onClick={() => { save(without(beats, i)); setPicked(null) }} title="Remove this beat">×</button>
            </div>
          ))}
        </div>
      )}
      <p className="muted small">Click the waveform to jump there (right on a marker picks that beat). ± moves a beat by 10 ms.</p>
    </div>
  )
}
