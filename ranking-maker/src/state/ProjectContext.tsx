import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode,
} from 'react'
import { api } from '../lib/api'
import type { Clip, Health, Project, Style } from '../lib/types'

const MIN_CLIP = 0.5 // a clip shorter than this is not really a clip

type Ctx = {
  ready: boolean
  health: Health | null
  problem: string | null
  setProblem: (message: string | null) => void

  clips: Clip[]
  title: string
  highlightedWords: number[]
  rankMode: 'position' | 'clip'
  style: Style | null

  addFiles: (files: File[]) => Promise<void>
  uploading: number | null
  removeClip: (id: string) => void
  updateClip: (id: string, patch: Partial<Clip>) => void
  reorder: (from: number, to: number) => void
  shuffle: () => void
  /** Give a clip a specific number, swapping with whoever had it. */
  setRank: (id: string, rank: number) => void

  /** Clips this browser cannot DISPLAY (they still import and export fine). */
  unshowable: string[]
  markUnshowable: (id: string) => void
  /** Re-save one of those in a format the browser can show. */
  convertClip: (id: string) => Promise<void>
  converting: string | null

  setTitle: (title: string) => void
  setHighlightedWords: (words: number[]) => void
  setRankMode: (mode: 'position' | 'clip') => void
  updateStyle: (patch: (s: Style) => Style) => void

  /** The number shown on a clip's badge, given where it sits now. */
  rankOf: (index: number) => number
  /** Start time of each clip inside the finished video, plus the total length. */
  timeline: { starts: number[]; lengths: number[]; total: number }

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
  const [highlightedWords, setHighlightedWords] = useState<number[]>([])
  const [rankMode, setRankMode] = useState<'position' | 'clip'>('position')
  const [style, setStyle] = useState<Style | null>(null)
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
        setHealth(h)
        setStyle(s)
        if (p) {
          setClips(p.clips ?? [])
          setTitle(p.title ?? '')
          setHighlightedWords(p.highlightedWords ?? [])
          setRankMode(p.rankMode ?? 'position')
        }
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
      const project: Project = { clips, title, highlightedWords, rankMode }
      api.putProject(project).catch(() => { /* saving is a nicety, never interrupt the user */ })
    }, 400)
    return () => window.clearTimeout(saveTimer.current)
  }, [ready, clips, title, highlightedWords, rankMode])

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
          ...fitting.map((c) => ({ ...c, caption: '', rank: null })),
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

  const rankOf = useCallback(
    (index: number) => {
      if (rankMode === 'clip') return clips[index]?.rank ?? clips.length - index
      return clips.length - index
    },
    [clips, rankMode],
  )

  const timeline = useMemo(() => {
    const lengths = clips.map((c) => Math.max(MIN_CLIP, c.trimEnd - c.trimStart))
    const starts: number[] = []
    let acc = 0
    for (const len of lengths) { starts.push(acc); acc += len }
    return { starts, lengths, total: acc }
  }, [clips])

  const value: Ctx = {
    ready, health, problem, setProblem,
    clips, title, highlightedWords, rankMode, style,
    addFiles, uploading, removeClip, updateClip, reorder, shuffle, setRank,
    unshowable, markUnshowable, convertClip, converting,
    setTitle, setHighlightedWords, setRankMode, updateStyle,
    rankOf, timeline, jumpToClip, jumpRequest,
  }

  return <ProjectContext.Provider value={value}>{children}</ProjectContext.Provider>
}

export function useProject() {
  const ctx = useContext(ProjectContext)
  if (!ctx) throw new Error('useProject must be used inside ProjectProvider')
  return ctx
}
