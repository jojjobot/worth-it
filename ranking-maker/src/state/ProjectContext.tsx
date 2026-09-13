import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode,
} from 'react'
import { api } from '../lib/api'
import { buildTimeline, MIN_CLIP, type Timeline } from '../lib/playback'
import type {
  CaptionStyle, Clip, EndingStyle, GapStyle, Health, MotionStyle, MusicTrack, OpenerStyle,
  PanelStyle, Project, RailStyle, SoundStyle, Style, Template,
} from '../lib/types'

// The engine sends the settings, but a copy of it may still be running from before any of
// these were added. Filling the gaps here means the page never sees a half-built style -
// which would leave the preview blank with no clue why.
const TITLE_BOX: PanelStyle = {
  show: true, color: '#000000', opacity: 1, width: 0.96, height: 0.15, radius: 0,
}
const RAIL: RailStyle = {
  show: true, side: 'left', order: 'countup', fontSize: 64,
  color: '#8d97a6', activeColor: '#ffd400', nameColor: '#ffffff',
  outlineColor: '#000000', outlineWidth: 6,
  panelColor: '#000000', panelOpacity: 0.55,
  y: 0.5, spacing: 1.45, keepRevealed: true,
}
const SUBTITLE: CaptionStyle = {
  fontSize: 52, color: '#ffffff', highlightColor: '#ffd400',
  outlineColor: '#000000', outlineWidth: 8, y: 0.235, allCaps: false, show: false,
}
const STRAP: CaptionStyle = {
  fontSize: 40, color: '#ffffff', highlightColor: '#ffd400',
  outlineColor: '#000000', outlineWidth: 6, y: 0.945, allCaps: true, show: false,
}
const OPENER: OpenerStyle = {
  show: false, kind: 'circle', x: 0.5, y: 0.55, size: 0.42,
  color: '#ffd400', thickness: 24, seconds: 1.2, from: 'below',
}
const MOTION: MotionStyle = { mode: 'alternate', amount: 0 }
const GAP: GapStyle = { kind: 'none', seconds: 0.25 }
const ENDING: EndingStyle = { mode: 'off', seconds: 0.6 }
const SOUND: SoundStyle = {
  musicVolume: 0.25, clipVolume: 1, fadeOut: 1.2, sfx: 'none', sfxVolume: 0.5,
}

const whole = (s: Style): Style => ({
  ...s,
  caption: { ...s.caption, show: s.caption?.show ?? true },
  titleBox: { ...TITLE_BOX, ...(s.titleBox ?? {}) },
  rail: { ...RAIL, ...(s.rail ?? {}) },
  subtitle: { ...SUBTITLE, ...(s.subtitle ?? {}) },
  strap: { ...STRAP, ...(s.strap ?? {}) },
  opener: { ...OPENER, ...(s.opener ?? {}) },
  motion: { ...MOTION, ...(s.motion ?? {}) },
  gap: { ...GAP, ...(s.gap ?? {}) },
  ending: { ...ENDING, ...(s.ending ?? {}) },
  sound: { ...SOUND, ...(s.sound ?? {}) },
})

/** "my_best_goal (2).mp4" -> "my best goal" - the last-resort side-list name. */
function labelFrom(fileName: string): string {
  return String(fileName || '')
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .slice(0, 40)
    .trim()
}

/**
 * Give a clip a name for the side list if it has not got a real one yet.
 * A caption beats a file name every time, and a file-name guess left over from an
 * older save is still only a guess - so it gets upgraded rather than kept.
 */
function withLabel(clip: Clip): Clip {
  const guess = labelFrom(clip.name).trim()
  const own = (clip.label ?? '').trim()
  if (own && own !== guess) return clip                    // the user typed this one
  return { ...clip, label: (clip.caption ?? '').trim().slice(0, 30) || guess }
}

/**
 * Older videos painted every chosen word the one highlight colour. Now each word carries
 * its own colour, so those old choices are read across rather than thrown away.
 */
function colorsFrom(project: Project | null, style: Style): Record<string, string> {
  if (project?.titleColors && typeof project.titleColors === 'object') return project.titleColors
  const old = project?.highlightedWords ?? []
  const paint = style.title.highlightColor || '#ffd400'
  return Object.fromEntries(old.map((index) => [String(index), paint]))
}

type Ctx = {
  ready: boolean
  health: Health | null
  problem: string | null
  setProblem: (message: string | null) => void

  clips: Clip[]
  title: string
  titleColors: Record<string, string>
  subtitle: string
  strapline: string
  music: MusicTrack | null
  rankMode: 'position' | 'clip'
  style: Style | null

  addFiles: (files: File[]) => Promise<void>
  uploading: number | null
  removeClip: (id: string) => void
  /** Take on clips the engine has already imported - the ones cut out of a finished video. */
  takeClips: (added: Clip[]) => void
  updateClip: (id: string, patch: Partial<Clip>) => void
  reorder: (from: number, to: number) => void
  shuffle: () => void
  /** Scramble the reveal order for a bit of suspense, leaving #1 to finish on. */
  mixUpOrder: () => void
  /** Give a clip a specific number, swapping with whoever had it. */
  setRank: (id: string, rank: number) => void

  /** Clips this browser cannot DISPLAY (they still import and export fine). */
  unshowable: string[]
  markUnshowable: (id: string) => void
  /** Re-save one of those in a format the browser can show. */
  convertClip: (id: string) => Promise<void>
  converting: string | null

  setTitle: (title: string) => void
  setTitleColors: (colors: Record<string, string>) => void
  /** Paint some words of the title, or pass null to put them back to plain. */
  paintWords: (indexes: number[], color: string | null) => void
  setSubtitle: (text: string) => void
  setStrapline: (text: string) => void
  setRankMode: (mode: 'position' | 'clip') => void
  updateStyle: (patch: (s: Style) => Style) => void

  addMusic: (file: File) => Promise<void>
  removeMusic: () => void
  loadingMusic: boolean

  templates: Template[]
  saveTemplate: (name: string) => Promise<void>
  applyTemplate: (template: Template) => void
  /** Apply a saved look AND clear the clips, ready for the next video. */
  startFromTemplate: (template: Template) => Promise<void>
  deleteTemplate: (id: string) => Promise<void>

  /** The number shown on a clip's badge, given where it sits now. */
  rankOf: (index: number) => number
  /** Every row of the side list: its number, its name, and where it plays. */
  railEntries: { rank: number; label: string; order: number }[]
  /** When each clip starts, the breaks between them, and how long the whole thing is. */
  timeline: Timeline

  /** Ask the preview to jump to a clip - used when you click a row while captioning. */
  jumpToClip: (index: number) => void
  jumpRequest: { index: number; token: number }
}

const ProjectContext = createContext<Ctx | null>(null)

export function ProjectProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false)
  const [health, setHealth] = useState<Health | null>(null)
  const [problem, setProblem] = useState<string | null>(null)

  const [clips, setClips] = useState<Clip[]>([])
  const [title, setTitle] = useState('')
  const [titleColors, setTitleColors] = useState<Record<string, string>>({})
  const [subtitle, setSubtitle] = useState('')
  const [strapline, setStrapline] = useState('')
  const [music, setMusic] = useState<MusicTrack | null>(null)
  const [loadingMusic, setLoadingMusic] = useState(false)
  const [rankMode, setRankMode] = useState<'position' | 'clip'>('position')
  const [style, setStyle] = useState<Style | null>(null)
  const [templates, setTemplates] = useState<Template[]>([])
  const clipsRef = useRef<Clip[]>([])
  const [uploading, setUploading] = useState<number | null>(null)
  const [jumpRequest, setJumpRequest] = useState({ index: 0, token: 0 })
  const [unshowable, setUnshowable] = useState<string[]>([])
  const [converting, setConverting] = useState<string | null>(null)

  // Load everything that was saved last time.
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const [h, s, p] = await Promise.all([api.health(), api.getStyle(), api.getProject()])
        if (cancelled) return
        const filled = whole(s)
        setHealth(h)
        setStyle(filled)
        if (p) {
          setClips((p.clips ?? []).map(withLabel))
          setTitle(p.title ?? '')
          setTitleColors(colorsFrom(p, filled))
          setSubtitle(p.subtitle ?? '')
          setStrapline(p.strapline ?? '')
          setMusic(p.music ?? null)
          setRankMode(p.rankMode ?? 'position')
        }
        // Saved looks are a nicety - the app works perfectly without any.
        api.getTemplates().then((list) => { if (!cancelled) setTemplates(list) }).catch(() => {})
      } catch (err) {
        if (!cancelled) setProblem((err as Error).message)
      } finally {
        if (!cancelled) setReady(true)
      }
    })()
    return () => { cancelled = true }
  }, [])

  useEffect(() => { clipsRef.current = clips }, [clips])

  // Save the project a moment after any change, so nothing is lost on a refresh.
  const saveTimer = useRef<number | undefined>(undefined)
  useEffect(() => {
    if (!ready) return
    window.clearTimeout(saveTimer.current)
    saveTimer.current = window.setTimeout(() => {
      const project: Project = {
        clips, title, titleColors, subtitle, strapline, music, rankMode,
      }
      api.putProject(project).catch(() => { /* saving is a nicety, never interrupt the user */ })
    }, 400)
    return () => window.clearTimeout(saveTimer.current)
  }, [ready, clips, title, titleColors, subtitle, strapline, music, rankMode])

  // Same for style settings, which should survive between videos.
  const styleTimer = useRef<number | undefined>(undefined)
  useEffect(() => {
    if (!ready || !style) return
    window.clearTimeout(styleTimer.current)
    styleTimer.current = window.setTimeout(() => {
      api.putStyle(style).catch(() => { /* as above */ })
    }, 400)
    return () => window.clearTimeout(styleTimer.current)
  }, [ready, style])

  const addFiles = useCallback(async (files: File[]) => {
    const videos = files.filter((f) => /\.(mp4|mov|webm|m4v)$/i.test(f.name))
    const skipped = files.length - videos.length
    if (!videos.length) {
      setProblem(
        skipped
          ? 'Those files are not videos. Drop MP4, MOV or WebM files in.'
          : 'Nothing was dropped in.',
      )
      return
    }
    setProblem(null)
    setUploading(0)
    try {
      const { added, rejected } = await api.addClips(videos, setUploading)
      setClips((prev) => {
        const room = Math.max(0, 10 - prev.length)
        const fitting = added.slice(0, room)
        const next = [
          ...prev,
          ...fitting.map((c) => ({ ...c, caption: '', label: labelFrom(c.name), rank: null })),  // a caption may replace this later
        ]
        // Numbers that belong to clips start out matching the countdown.
        return next.map((c, i) => ({ ...c, rank: c.rank ?? next.length - i }))
      })
      const overflow = added.length - Math.max(0, 10 - clips.length)
      const notes: string[] = []
      if (rejected.length) notes.push(rejected.map((r) => `"${r.name}": ${r.message}`).join(' '))
      if (overflow > 0) notes.push(`Only 10 clips fit in one video, so ${overflow} were left out.`)
      if (skipped) notes.push(`${skipped} file${skipped > 1 ? 's were' : ' was'} not a video and ${skipped > 1 ? 'were' : 'was'} skipped.`)
      setProblem(notes.length ? notes.join(' ') : null)
    } catch (err) {
      setProblem((err as Error).message)
    } finally {
      setUploading(null)
    }
  }, [clips.length])

  // Clips cut out of a finished video are already in the media folder, so they only have to
  // be taken into the list - the same tidying up as a dropped-in file gets.
  const takeClips = useCallback((added: Clip[]) => {
    setClips((prev) => {
      const room = Math.max(0, 10 - prev.length)
      const next = [
        ...prev,
        ...added.slice(0, room).map((c) => ({ ...c, caption: '', label: labelFrom(c.name), rank: null })),
      ]
      return next.map((c, i) => ({ ...c, rank: c.rank ?? next.length - i }))
    })
  }, [])

  const removeClip = useCallback((id: string) => {
    setClips((prev) => prev.filter((c) => c.id !== id))
    api.removeClip(id).catch(() => { /* the file can linger; the list is what matters */ })
  }, [])

  const updateClip = useCallback((id: string, patch: Partial<Clip>) => {
    setClips((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)))
  }, [])

  const reorder = useCallback((from: number, to: number) => {
    setClips((prev) => {
      if (from === to || from < 0 || to < 0 || from >= prev.length || to >= prev.length) return prev
      const next = prev.slice()
      const [moved] = next.splice(from, 1)
      next.splice(to, 0, moved)
      return next
    })
  }, [])

  const shuffle = useCallback(() => {
    setClips((prev) => {
      const next = prev.slice()
      for (let i = next.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1))
        ;[next[i], next[j]] = [next[j], next[i]]
      }
      return next
    })
  }, [])

  const mixUpOrder = useCallback(() => {
    if (clips.length < 3) return
    // Pin each number to its clip first. Without that, scrambling the order would
    // only renumber the clips - and the whole point is that #4 can play first.
    const numbered = clips.map((c, i) => ({
      ...c,
      rank: rankMode === 'clip' ? c.rank ?? clips.length - i : clips.length - i,
    }))
    const finale = numbered.find((c) => c.rank === 1)
    const rest = numbered.filter((c) => c.rank !== 1)

    let mixed = rest.slice()
    for (let attempt = 0; attempt < 12; attempt++) {
      mixed = rest.slice()
      for (let i = mixed.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1))
        ;[mixed[i], mixed[j]] = [mixed[j], mixed[i]]
      }
      // A mix that leaves every clip where it was does not look mixed at all.
      if (mixed.some((c, i) => c.id !== rest[i].id)) break
    }

    setClips(finale ? [...mixed, finale] : mixed)
    setRankMode('clip')
  }, [clips, rankMode])

  const setRank = useCallback((id: string, rank: number) => {
    setClips((prev) => {
      const taker = prev.find((c) => c.id === id)
      if (!taker) return prev
      const previous = taker.rank
      return prev.map((c) => {
        if (c.id === id) return { ...c, rank }
        if (c.rank === rank) return { ...c, rank: previous }   // the other clip takes the old number
        return c
      })
    })
  }, [])

  const markUnshowable = useCallback((id: string) => {
    setUnshowable((prev) => (prev.includes(id) ? prev : [...prev, id]))
  }, [])

  const convertClip = useCallback(async (id: string) => {
    setConverting(id)
    try {
      const current = clipsRef.current.find((c) => c.id === id)
      if (!current) return
      const fresh = await api.convertClip(id, current.file)
      setClips((prev) => prev.map((c) => (c.id === id ? {
        ...c,
        id: fresh.id,
        file: fresh.file,
        duration: fresh.duration,
        width: fresh.width,
        height: fresh.height,
        hasAudio: fresh.hasAudio,
        videoCodec: fresh.videoCodec,
        // keep the trim the user set, but never past the end of the new file
        trimStart: Math.min(c.trimStart, Math.max(0, fresh.duration - 0.5)),
        trimEnd: Math.min(c.trimEnd, fresh.duration),
      } : c)))
      setUnshowable((prev) => prev.filter((x) => x !== id))
    } catch (err) {
      setProblem((err as Error).message)
    } finally {
      setConverting(null)
    }
  }, [])

  const jumpToClip = useCallback((index: number) => {
    setJumpRequest((prev) => ({ index, token: prev.token + 1 }))
  }, [])

  const updateStyle = useCallback((patch: (s: Style) => Style) => {
    setStyle((prev) => (prev ? patch(prev) : prev))
  }, [])

  const paintWords = useCallback((indexes: number[], color: string | null) => {
    setTitleColors((prev) => {
      const next = { ...prev }
      for (const index of indexes) {
        if (color) next[String(index)] = color
        else delete next[String(index)]
      }
      return next
    })
  }, [])

  // --- the background track ---------------------------------------------------
  const addMusic = useCallback(async (file: File) => {
    setLoadingMusic(true)
    try {
      const track = await api.addMusic(file)
      // Swapping tracks should not leave the old one sitting on the disk forever.
      setMusic((prev) => {
        if (prev?.file && prev.file !== track.file) api.removeMusic(prev.file).catch(() => {})
        return track
      })
      setProblem(null)
    } catch (err) {
      setProblem((err as Error).message)
    } finally {
      setLoadingMusic(false)
    }
  }, [])

  const removeMusic = useCallback(() => {
    setMusic((prev) => {
      if (prev?.file) api.removeMusic(prev.file).catch(() => {})
      return null
    })
  }, [])

  // --- saved looks ------------------------------------------------------------
  const saveTemplate = useCallback(async (name: string) => {
    if (!style) return
    try {
      const saved = await api.saveTemplate({ name, style, title, titleColors, subtitle, strapline })
      setTemplates((prev) => [saved, ...prev.filter((t) => t.id !== saved.id && t.name.toLowerCase() !== saved.name.toLowerCase())])
      setProblem(null)
    } catch (err) {
      setProblem((err as Error).message)
    }
  }, [style, title, titleColors, subtitle, strapline])

  const applyTemplate = useCallback((template: Template) => {
    setStyle(whole(template.style))
    setTitle(template.title ?? '')
    setTitleColors(template.titleColors ?? {})
    setSubtitle(template.subtitle ?? '')
    setStrapline(template.strapline ?? '')
  }, [])

  const startFromTemplate = useCallback(async (template: Template) => {
    applyTemplate(template)
    // The clips belong to the video that has just been finished, not to the look.
    // The music stays - a channel usually keeps one bed across a whole series.
    const going = clipsRef.current
    setClips([])
    setUnshowable([])
    setRankMode('position')
    await Promise.all(going.map((c) => api.removeClip(c.id).catch(() => {})))
  }, [applyTemplate])

  const deleteTemplate = useCallback(async (id: string) => {
    try {
      setTemplates(await api.deleteTemplate(id))
    } catch (err) {
      setProblem((err as Error).message)
    }
  }, [])

  const rankOf = useCallback(
    (index: number) => {
      if (rankMode === 'clip') return clips[index]?.rank ?? clips.length - index
      return clips.length - index
    },
    [clips, rankMode],
  )

  const railEntries = useMemo(
    () => clips.map((c, i) => ({ rank: rankOf(i), label: c.label ?? '', order: i })),
    [clips, rankOf],
  )

  const timeline = useMemo(
    () => buildTimeline(clips, style?.gap, style?.ending),
    [clips, style?.gap, style?.ending],
  )

  const value: Ctx = {
    ready, health, problem, setProblem,
    clips, title, titleColors, subtitle, strapline, music, rankMode, style,
    addFiles, uploading, removeClip, takeClips, updateClip, reorder, shuffle, mixUpOrder, setRank,
    unshowable, markUnshowable, convertClip, converting,
    setTitle, setTitleColors, paintWords, setSubtitle, setStrapline, setRankMode, updateStyle,
    addMusic, removeMusic, loadingMusic,
    templates, saveTemplate, applyTemplate, startFromTemplate, deleteTemplate,
    rankOf, railEntries, timeline, jumpToClip, jumpRequest,
  }

  return <ProjectContext.Provider value={value}>{children}</ProjectContext.Provider>
}

export function useProject() {
  const ctx = useContext(ProjectContext)
  if (!ctx) throw new Error('useProject must be used inside ProjectProvider')
  return ctx
}

export { MIN_CLIP }
