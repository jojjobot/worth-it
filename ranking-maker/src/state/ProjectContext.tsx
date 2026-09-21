import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode,
} from 'react'
import { api } from '../lib/api'
import { buildTimeline, introSeconds, MIN_CLIP, type Timeline } from '../lib/playback'
import { MAX_MEMES, placeMemes, type MemeHit, type MemePlacement, type MemeSound } from '../lib/memes'
import { parseRankings, type PasteResult } from '../lib/rankparse'
import { EMPTY_OWN_VOICE } from '../lib/types'
import type {
  CaptionStyle, Clip, EndingStyle, GapStyle, Health, MotionStyle, MusicTrack, OpenerStyle,
  IntroFrom, IntroStyle, OwnVoice, PanelStyle, Project, ProjectCard, RailStyle, RankEntry, SoundStyle,
  Style, Template, TitleFitStyle, VoiceStyle,
} from '../lib/types'
import { useSpokenLines, type SpokenState } from './useSpokenLines'

// The engine sends the settings, but a copy of it may still be running from before any of
// these were added. Filling the gaps here means the page never sees a half-built style -
// which would leave the preview blank with no clue why.
const TITLE_BOX: PanelStyle = {
  show: true, color: '#000000', opacity: 1, width: 0.96, height: 0.15, radius: 0,
}
const RAIL: RailStyle = {
  show: true, side: 'left', order: 'countup', fontSize: 64,
  // On by default: the list fitting itself into the room the title leaves is what stops a
  // longer title costing you the countdown. The numbers below are what it falls back to
  // the moment you switch it off, so nothing you set by hand is lost either way.
  autoFit: true, maxFontSize: 96, nameScale: 0.6, widthShare: 0.68,
  color: '#8d97a6', activeColor: '#ffd400', nameColor: '#ffffff',
  outlineColor: '#000000', outlineWidth: 6,
  panelColor: '#000000', panelOpacity: 0.55,
  y: 0.5, spacing: 1.45, keepRevealed: true,
}
const TITLE_FIT: TitleFitStyle = { on: true, maxLines: 2 }
const INTRO: IntroStyle = {
  on: false, background: 'clip', scramble: true, pixels: 46, length: 'voice', seconds: 3,
  subs: {
    show: true, words: 3, fontSize: 64, color: '#ffffff', highlightColor: '#ffd400',
    outlineColor: '#000000', outlineWidth: 10, y: 0.62, allCaps: true,
  },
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
  // On by default: the whole point of the mark is to arrive.
  pop: true, sound: 'swoosh-up', soundVolume: 0.6,
}
const MOTION: MotionStyle = { mode: 'alternate', amount: 0 }
const GAP: GapStyle = { kind: 'none', seconds: 0.25 }
const ENDING: EndingStyle = { mode: 'off', seconds: 0.6 }
const SOUND: SoundStyle = {
  musicVolume: 0.25, clipVolume: 1, fadeOut: 1.2, sfx: 'none', sfxVolume: 0.5,
}
const VOICE: VoiceStyle = { on: false, volume: 1, duck: 0.55 }

const whole = (s: Style): Style => ({
  ...s,
  caption: { ...s.caption, show: s.caption?.show ?? true },
  titleFit: { ...TITLE_FIT, ...(s.titleFit ?? {}) },
  // The subtitles are a section inside a section, so they are filled in on their own -
  // an intro saved before they existed would otherwise come back with no writing at all.
  intro: { ...INTRO, ...(s.intro ?? {}), subs: { ...INTRO.subs, ...(s.intro?.subs ?? {}) } },
  titleBox: { ...TITLE_BOX, ...(s.titleBox ?? {}) },
  rail: { ...RAIL, ...(s.rail ?? {}) },
  subtitle: { ...SUBTITLE, ...(s.subtitle ?? {}) },
  strap: { ...STRAP, ...(s.strap ?? {}) },
  opener: { ...OPENER, ...(s.opener ?? {}) },
  motion: { ...MOTION, ...(s.motion ?? {}) },
  gap: { ...GAP, ...(s.gap ?? {}) },
  ending: { ...ENDING, ...(s.ending ?? {}) },
  sound: { ...SOUND, ...(s.sound ?? {}) },
  voice: { ...VOICE, ...(s.voice ?? {}) },
})

/** The most clips one video can hold. Everything that adds clips checks against this. */
export const MAX_CLIPS = 10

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
 * Clips the engine has just imported, tidied up and given their countdown numbers.
 * Used by dropping files in, by clips cut out of a finished video, and by starting a
 * whole new video from those clips - all three have to agree.
 */
function settle(before: Clip[], added: Partial<Clip>[]): Clip[] {
  const room = Math.max(0, MAX_CLIPS - before.length)
  const next: Clip[] = [
    ...before,
    ...added.slice(0, room).map((c) => ({
      ...(c as Clip),
      caption: c.caption ?? '',
      label: c.label || labelFrom(c.name ?? ''),   // a caption may replace this later
      rank: c.rank ?? null,
    })),
  ]
  // Numbers that belong to clips start out matching the countdown.
  return next.map((c, i) => ({ ...c, rank: c.rank ?? next.length - i }))
}

/** A fresh id for a pasted card. Only ever used inside this browser. */
function freshId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `e${Date.now()}${Math.random().toString(16).slice(2)}`
}

// --- where the pasted ranking meets the clips ---------------------------------------
// ENTRIES OWN THE WORDS AND THE NUMBERS; CLIPS OWN THE PICTURE. The three little functions
// below are the ONLY place the two meet. Everything downstream - the overlay, the side
// list, the voice, the render - goes on reading clips exactly as it always has, which is
// why a paste box could be added without touching a line of the export.

/**
 * No two clips may wear the same number. A clip whose card has gone keeps the number it
 * had if it is still free, and is given the lowest free one if it is not - because the
 * badge and the side list both read this, and a video with two number ones is broken in a
 * way nobody would think to look for.
 */
function unclash(clips: Clip[]): Clip[] {
  const taken = new Set<number>()
  return clips.map((clip) => {
    if (clip.rank !== null && clip.rank !== undefined && !taken.has(clip.rank)) {
      taken.add(clip.rank)
      return clip
    }
    let free = 1
    while (taken.has(free)) free += 1
    taken.add(free)
    return { ...clip, rank: free }
  })
}

/** Put each entry's title, fact and number onto the clip that entry has been given. */
function writeWords(entries: RankEntry[], clips: Clip[]): Clip[] {
  if (!entries.length) return clips
  const cards = new Map<string, RankEntry>()
  for (const entry of entries) if (entry.clipId) cards.set(entry.clipId, entry)
  const written = clips.map((clip) => {
    const entry = cards.get(clip.id)
    if (!entry) return clip
    const label = entry.title.trim().slice(0, 60)
    const caption = entry.fact.trim()
    if (clip.label === label && clip.caption === caption && clip.rank === entry.rank) return clip
    return { ...clip, label, caption, rank: entry.rank }
  })
  // Carded clips come first, so a clash is always settled in favour of the card.
  return unclash(written)
}

/**
 * A clip taken off a card gives the card's WORDS back - they belonged to the entry, not to
 * the clip. Its number stays with it, so it keeps its place in the video until something
 * else claims that number; `unclash` sorts it out if anything does.
 */
function forget(clips: Clip[], clipId: string | null): Clip[] {
  if (!clipId) return clips
  return clips.map((c) => (
    c.id === clipId ? { ...c, caption: '', label: labelFrom(c.name) } : c
  ))
}

/** Clips in card order, with any clip that is on no card left in its own order behind. */
function inCardOrder(entries: RankEntry[], clips: Clip[]): Clip[] {
  const place = new Map<string, number>()
  entries.forEach((entry, i) => { if (entry.clipId) place.set(entry.clipId, i) })
  const carded = clips
    .filter((c) => place.has(c.id))
    .sort((a, b) => (place.get(a.id) ?? 0) - (place.get(b.id) ?? 0))
  return [...carded, ...clips.filter((c) => !place.has(c.id))]
}

/**
 * Slot one clip into the play order, right behind whatever is on the nearest card above
 * it. Only that one clip moves - so a countdown you have deliberately scrambled in step 3
 * survives you filling in the card you had not got to yet.
 */
function placed(entries: RankEntry[], clips: Clip[], clipId: string, card: number): Clip[] {
  const moving = clips.find((c) => c.id === clipId)
  if (!moving) return clips
  const rest = clips.filter((c) => c.id !== clipId)
  let above: string | null = null
  for (let i = card - 1; i >= 0; i--) {
    const id = entries[i].clipId
    if (id && id !== clipId && rest.some((c) => c.id === id)) { above = id; break }
  }
  const at = above ? rest.findIndex((c) => c.id === above) + 1 : 0
  return [...rest.slice(0, at), moving, ...rest.slice(at)]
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

  // --- your videos ------------------------------------------------------------
  /** Every saved video, newest worked-on first. */
  projects: ProjectCard[]
  /** The one open right now, or null while you are on the list screen. */
  projectId: string | null
  projectName: string
  /** True while a video is being opened or made, so the screen can say so. */
  busyProject: boolean
  openProject: (id: string) => Promise<void>
  /** Start a fresh video. Returns its id, so the caller can go straight into it. */
  newProject: (opts?: { name?: string; template?: Template; clips?: Clip[] }) => Promise<string | null>
  /** Put the open video away and go back to the list. */
  closeProject: () => Promise<void>
  renameProject: (id: string, name: string) => Promise<void>
  copyProject: (id: string) => Promise<void>
  deleteProject: (id: string) => Promise<void>
  refreshProjects: () => Promise<void>

  clips: Clip[]
  title: string
  titleColors: Record<string, string>
  subtitle: string
  strapline: string
  /**
   * The hook and the closing line IN WORDS. Nothing here says them - they are what you take
   * to ElevenLabs, and what the cold open writes on screen while the recording plays.
   */
  voiceHook: string
  voiceOutro: string
  /** The recordings brought in: the hook, one per clip, and the line at the end. */
  voiceOwn: OwnVoice
  setVoiceOwn: (own: OwnVoice | ((was: OwnVoice) => OwnVoice)) => void
  /**
   * Which moment of the video the cold open shows behind its scramble, or null for the
   * opening. Kept by clip id, so re-ordering the countdown carries it along.
   */
  introFrom: IntroFrom | null
  setIntroFrom: (from: IntroFrom | null) => void
  /**
   * The extra clip that plays under the hook and is never seen again, or null when the cold
   * open shows a moment of the countdown instead. It is NOT one of `clips`: it has no
   * number, no card and no row on the side list, and it does not use up one of the ten.
   */
  // --- the meme sounds --------------------------------------------------------
  /** The five on offer, as the engine describes them. Empty until they have been asked for. */
  memeSounds: MemeSound[]
  /** Fetch the ones that are not on this computer yet. The one thing here that needs the net. */
  getMemeSounds: () => Promise<void>
  /** True while that is happening, so the step can say so. */
  gettingMemes: boolean
  /** Every stinger dropped on this video, by clip id. */
  memes: MemeHit[]
  /** Drop one on a clip. `at` is seconds into that clip. */
  addMeme: (sound: string, clipId: string, at?: number) => void
  updateMeme: (id: string, patch: Partial<MemeHit>) => void
  removeMeme: (id: string) => void
  /** Where each one really lands in the finished video. The preview and the export read this. */
  memePlacements: MemePlacement[]

  introClip: Clip | null
  /** Bring one in. The first video among the files wins; anything else is ignored. */
  addOpeningClip: (files: File[]) => Promise<void>
  /** Trim it, or change anything else about it. */
  updateOpeningClip: (patch: Partial<Clip>) => void
  /** Take it out again - the cold open goes back to showing a bit of the video. */
  removeOpeningClip: () => void
  /**
   * What the cold open really shows, resolved: the opening clip if there is one, otherwise
   * the chosen moment of the countdown. `own` is true when it is the opening clip, and
   * `index` then means nothing - that clip is in no countdown.
   */
  introShows: { index: number; clip: Clip | null; at: number; own: boolean }
  music: MusicTrack | null
  rankMode: 'position' | 'clip'
  style: Style | null

  // --- the pasted ranking -----------------------------------------------------
  /** One card per entry: its number, its words, and the clip it has been given. */
  entries: RankEntry[]
  /** The block of text as it was pasted, so the box still holds it tomorrow. */
  pasteText: string
  /** Cards in countdown order (highest number first) rather than the order pasted. */
  sortByRank: boolean
  setSortByRank: (on: boolean) => void
  /**
   * Read a pasted list and, if every line of it can be read, build the cards from it.
   * A clip already sitting on a number STAYS on that number. Nothing is applied while
   * there is a problem: the result carries the problems for the page to show.
   */
  pasteRankings: (text: string) => PasteResult
  /** Keep the text in the box without building anything from it yet. */
  setPasteText: (text: string) => void
  /** Tweak one card's title or fact after the paste. It reaches the clip immediately. */
  updateEntry: (id: string, patch: Partial<Pick<RankEntry, 'title' | 'fact'>>) => void
  /** Put a clip on a card, or pass null to take the one that is there off it. */
  assignClip: (entryId: string, clipId: string | null) => void
  /** Throw the cards away and go back to writing on the clips themselves. */
  clearEntries: () => void
  /** Make a card for every clip already in this video, from what it already says. */
  buildEntriesFromClips: () => void

  addFiles: (files: File[], toEntry?: string) => Promise<void>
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
  setVoiceHook: (text: string) => void
  setVoiceOutro: (text: string) => void
  setRankMode: (mode: 'position' | 'clip') => void
  updateStyle: (patch: (s: Style) => Style) => void

  addMusic: (file: File) => Promise<void>
  removeMusic: () => void
  loadingMusic: boolean

  templates: Template[]
  saveTemplate: (name: string) => Promise<void>
  applyTemplate: (template: Template) => void
  /** Start a brand new video from a saved look. The one you are on is left alone. */
  startFromTemplate: (template: Template) => Promise<void>
  deleteTemplate: (id: string) => Promise<void>

  /** The number shown on a clip's badge, given where it sits now. */
  rankOf: (index: number) => number
  /** Every row of the side list: its number, its name, and where it plays. */
  railEntries: { rank: number; label: string; order: number }[]
  /** When each clip starts, the breaks between them, and how long the whole thing is. */
  timeline: Timeline
  /**
   * Every spoken line, at the moment it really starts and with the length it really runs -
   * which is only knowable once the engine has actually said it. The preview plays these
   * and the export is handed these, so the two cannot disagree.
   */
  spoken: SpokenState

  /** Ask the preview to jump to a clip - used when you click a row while captioning. */
  jumpToClip: (index: number) => void
  /** Ask it to go to the very top of the video - the cold open included, when there is one. */
  jumpToStart: () => void
  jumpRequest: { index: number; token: number }
}

const ProjectContext = createContext<Ctx | null>(null)

export function ProjectProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false)
  const [health, setHealth] = useState<Health | null>(null)
  const [problem, setProblem] = useState<string | null>(null)

  const [projects, setProjects] = useState<ProjectCard[]>([])
  const [projectId, setProjectId] = useState<string | null>(null)
  const [projectName, setProjectName] = useState('')
  const [busyProject, setBusyProject] = useState(false)

  const [clips, setClips] = useState<Clip[]>([])
  const [title, setTitle] = useState('')
  const [titleColors, setTitleColors] = useState<Record<string, string>>({})
  const [subtitle, setSubtitle] = useState('')
  const [strapline, setStrapline] = useState('')
  const [voiceHook, setVoiceHook] = useState('')
  const [voiceOutro, setVoiceOutro] = useState('')
  // Where this video's voice comes from, and the recordings brought in for it. Both belong to
  // the VIDEO rather than to the look: they are what it says, not how it looks, so a saved
  // look can never arrive carrying somebody else's recordings.
  const [voiceOwn, setVoiceOwn] = useState<OwnVoice>(EMPTY_OWN_VOICE)
  const [introFrom, setIntroFrom] = useState<IntroFrom | null>(null)
  // The opening clip lives beside the countdown rather than in it, which is the whole point
  // of it: nothing that counts clips, numbers them or writes words onto them ever sees it.
  const [introClip, setIntroClip] = useState<Clip | null>(null)
  // The stingers belong to the VIDEO, not to the look: they are what happens in it, and a
  // saved look must never arrive carrying somebody else's booms. The catalogue beside them
  // is the engine's, and is shared by every video.
  const [memes, setMemes] = useState<MemeHit[]>([])
  const [memeSounds, setMemeSounds] = useState<MemeSound[]>([])
  const [gettingMemes, setGettingMemes] = useState(false)
  const [music, setMusic] = useState<MusicTrack | null>(null)
  const [loadingMusic, setLoadingMusic] = useState(false)
  const [rankMode, setRankMode] = useState<'position' | 'clip'>('position')
  const [entries, setEntries] = useState<RankEntry[]>([])
  const [pasteText, setPasteText] = useState('')
  const [sortByRank, setSortByRankState] = useState(true)
  const [style, setStyle] = useState<Style | null>(null)
  const [templates, setTemplates] = useState<Template[]>([])
  const clipsRef = useRef<Clip[]>([])
  const [uploading, setUploading] = useState<number | null>(null)
  const [jumpRequest, setJumpRequest] = useState({ index: 0, token: 0 })
  const [unshowable, setUnshowable] = useState<string[]>([])
  const [converting, setConverting] = useState<string | null>(null)

  // The look a BRAND NEW video starts from - the last one you were using. Each saved video
  // carries its own look, so this is only ever a starting point.
  const lastLook = useRef<Style | null>(null)

  // Load the list of videos, and the look the next new one would start from. No video is
  // opened: the app now begins on the list screen.
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const [h, s, list] = await Promise.all([api.health(), api.getStyle(), api.listProjects()])
        if (cancelled) return
        setHealth(h)
        lastLook.current = whole(s)
        setProjects(list)
        // Saved looks are a nicety - the app works perfectly without any.
        api.getTemplates().then((t) => { if (!cancelled) setTemplates(t) }).catch(() => {})
      } catch (err) {
        if (!cancelled) setProblem((err as Error).message)
      } finally {
        if (!cancelled) setReady(true)
      }
    })()
    return () => { cancelled = true }
  }, [])

  useEffect(() => { clipsRef.current = clips }, [clips])

  // --- saving the open video ---------------------------------------------------
  // The change is held for a moment and then written to that video's own file. Whatever is
  // waiting to be written is kept in a ref as well, so closing or switching videos can
  // write it out FIRST - otherwise the last few keystrokes would go with the screen.
  const saveTimer = useRef<number | undefined>(undefined)
  const waiting = useRef<{ id: string; project: Partial<Project> } | null>(null)

  const flush = useCallback(async () => {
    window.clearTimeout(saveTimer.current)
    const job = waiting.current
    waiting.current = null
    if (!job) return
    try {
      const card = await api.putProject(job.id, job.project)
      setProjects((prev) => prev.map((p) => (p.id === card.id ? card : p)))
    } catch {
      /* saving is a nicety, never interrupt the user */
    }
  }, [])

  useEffect(() => {
    if (!ready || !projectId || !style) return
    waiting.current = {
      id: projectId,
      project: {
        clips, title, titleColors, subtitle, strapline, voiceHook, voiceOutro,
        voiceOwn, introFrom, introClip, memes, music, rankMode, style, entries, pasteText, sortByRank,
      },
    }
    window.clearTimeout(saveTimer.current)
    saveTimer.current = window.setTimeout(() => { flush() }, 400)
    return () => window.clearTimeout(saveTimer.current)
  }, [ready, projectId, clips, title, titleColors, subtitle, strapline, voiceHook, voiceOutro,
    voiceOwn, introFrom, introClip, memes, entries, pasteText, sortByRank,
      music, rankMode, style, flush])

  // The look is also kept on its own, as the one the NEXT new video starts from.
  const styleTimer = useRef<number | undefined>(undefined)
  useEffect(() => {
    if (!ready || !style) return
    lastLook.current = style
    window.clearTimeout(styleTimer.current)
    styleTimer.current = window.setTimeout(() => {
      api.putStyle(style).catch(() => { /* as above */ })
    }, 400)
    return () => window.clearTimeout(styleTimer.current)
  }, [ready, style])

  // Anything the user might close the window on is written out first.
  useEffect(() => {
    const leaving = () => { flush() }
    window.addEventListener('beforeunload', leaving)
    return () => window.removeEventListener('beforeunload', leaving)
  }, [flush])

  // --- which video is open -----------------------------------------------------
  const takeOn = useCallback((project: Project) => {
    const filled = whole(project.style ?? lastLook.current ?? ({} as Style))
    setStyle(filled)
    setClips((project.clips ?? []).map(withLabel))
    setTitle(project.title ?? '')
    setTitleColors(colorsFrom(project, filled))
    setSubtitle(project.subtitle ?? '')
    setStrapline(project.strapline ?? '')
    setVoiceHook(project.voiceHook ?? '')
    setVoiceOutro(project.voiceOutro ?? '')
    setVoiceOwn(project.voiceOwn ?? EMPTY_OWN_VOICE)
    setIntroFrom(project.introFrom ?? null)
    setIntroClip(project.introClip ?? null)
    setMemes(project.memes ?? [])
    setMusic(project.music ?? null)
    setRankMode(project.rankMode ?? 'position')
    setEntries(project.entries ?? [])
    setPasteText(project.pasteText ?? '')
    setSortByRankState(project.sortByRank !== false)
    setUnshowable([])
    setProjectId(project.id)
    setProjectName(project.name)
    setJumpRequest((prev) => ({ index: 0, token: prev.token + 1 }))
  }, [])

  const refreshProjects = useCallback(async () => {
    try {
      setProjects(await api.listProjects())
    } catch (err) {
      setProblem((err as Error).message)
    }
  }, [])

  const openProject = useCallback(async (id: string) => {
    await flush()                       // whatever was open is written out before it goes
    setBusyProject(true)
    setProblem(null)
    try {
      takeOn(await api.getProject(id))
    } catch (err) {
      setProblem((err as Error).message)
      refreshProjects()                 // it has probably been deleted in another window
    } finally {
      setBusyProject(false)
    }
  }, [flush, takeOn, refreshProjects])

  const newProject = useCallback(async (opts?: {
    name?: string; template?: Template; clips?: Clip[]
  }): Promise<string | null> => {
    await flush()
    setBusyProject(true)
    setProblem(null)
    try {
      const look = opts?.template ? whole(opts.template.style) : lastLook.current ?? undefined
      const created = await api.newProject({
        name: opts?.name || opts?.template?.name || 'Untitled video',
        style: look,
        title: opts?.template?.title ?? '',
        titleColors: opts?.template?.titleColors ?? {},
        subtitle: opts?.template?.subtitle ?? '',
        strapline: opts?.template?.strapline ?? '',
        voiceHook: opts?.template?.voiceHook ?? '',
        voiceOutro: opts?.template?.voiceOutro ?? '',
        // A saved look never carries recordings, so a new video can never start halfway
        // into somebody else's voice.
        voiceOwn: EMPTY_OWN_VOICE,
        // Clips handed in (cut out of a finished video) get their numbers and their
        // side-list names here, exactly as dropped-in files do.
        clips: settle([], opts?.clips ?? []),
      })
      takeOn(created)
      refreshProjects()
      return created.id
    } catch (err) {
      setProblem((err as Error).message)
      return null
    } finally {
      setBusyProject(false)
    }
  }, [flush, takeOn, refreshProjects])

  const closeProject = useCallback(async () => {
    await flush()
    setProjectId(null)
    setProjectName('')
    setClips([])
    setTitle('')
    setTitleColors({})
    setSubtitle('')
    setStrapline('')
    setMusic(null)
    setIntroFrom(null)
    setRankMode('position')
    setEntries([])
    setPasteText('')
    setSortByRankState(true)
    setUnshowable([])
    setProblem(null)
    await refreshProjects()
  }, [flush, refreshProjects])

  const renameProject = useCallback(async (id: string, name: string) => {
    try {
      const card = await api.renameProject(id, name)
      setProjects((prev) => prev.map((p) => (p.id === card.id ? card : p)))
      if (card.id === projectId) setProjectName(card.name)
    } catch (err) {
      setProblem((err as Error).message)
    }
  }, [projectId])

  const copyProject = useCallback(async (id: string) => {
    if (id === projectId) await flush()   // copy what is on screen, not what was last written
    try {
      await api.copyProject(id)
      await refreshProjects()
    } catch (err) {
      setProblem((err as Error).message)
    }
  }, [projectId, flush, refreshProjects])

  const deleteProject = useCallback(async (id: string) => {
    try {
      // Nothing waiting to be written must be allowed to put a deleted video back.
      if (waiting.current?.id === id) {
        window.clearTimeout(saveTimer.current)
        waiting.current = null
      }
      const left = await api.deleteProject(id)
      setProjects(left)
      if (id === projectId) {
        setProjectId(null)
        setProjectName('')
        setClips([])
        setTitle('')
        setTitleColors({})
        setSubtitle('')
        setStrapline('')
        setIntroFrom(null)
        setIntroClip(null)
        setMemes([])
        setMusic(null)
        setRankMode('position')
        setUnshowable([])
      }
    } catch (err) {
      setProblem((err as Error).message)
    }
  }, [projectId])

  // --- the pasted ranking --------------------------------------------------------
  const pasteRankings = useCallback((text: string): PasteResult => {
    const result = parseRankings(text, { sortByRank })
    setPasteText(text)
    // A paste that cannot be read entirely is not applied at all. Half a countdown, with
    // the entry it choked on quietly missing, is worse than one that refuses to load.
    if (result.problems.length) return result

    // Re-pasting keeps a clip on the NUMBER it was given, not on the card it was given:
    // the cards are all new, the numbers are what the user thinks in.
    const kept = new Map<number, string>()
    for (const entry of entries) if (entry.clipId) kept.set(entry.rank, entry.clipId)

    const next: RankEntry[] = result.entries.map((e) => ({
      id: freshId(),
      rank: e.rank,
      order: e.order,
      title: e.title,
      fact: e.fact,
      clipId: kept.get(e.rank) ?? null,
    }))
    setEntries(next)
    setClips((prev) => {
      // A clip whose number has gone comes off its card and gives back its words.
      const orphans = [...kept.entries()]
        .filter(([rank]) => !next.some((e) => e.rank === rank))
        .map(([, clipId]) => clipId)
      const freed = orphans.reduce((list, clipId) => forget(list, clipId), prev)
      return writeWords(next, inCardOrder(next, freed))
    })
    // The numbers now come from the paste, so they have to be stuck to the clips.
    if (next.length) setRankMode('clip')
    return result
  }, [entries, sortByRank])

  const setSortByRank = useCallback((on: boolean) => {
    setSortByRankState(on)
    // Sorting the cards is an instruction about the video too: the clips already placed
    // follow their cards into the new order.
    const next = [...entries].sort((a, b) => (on ? b.rank - a.rank : a.order - b.order))
    setEntries(next)
    setClips((prev) => inCardOrder(next, prev))
  }, [entries])

  const updateEntry = useCallback((id: string, patch: Partial<RankEntry>) => {
    const next = entries.map((e) => (e.id === id ? { ...e, ...patch } : e))
    setEntries(next)
    setClips((prev) => writeWords(next, prev))
  }, [entries])

  const assignClip = useCallback((entryId: string, clipId: string | null) => {
    const card = entries.findIndex((e) => e.id === entryId)
    if (card < 0) return
    const held = entries[card].clipId
    if (held === clipId) return

    // A clip can only be on one card. Dragging one from another card swaps the two over,
    // so nothing is ever silently left with nothing.
    const next = entries.map((e) => {
      if (e.id === entryId) return { ...e, clipId }
      if (clipId && e.clipId === clipId) return { ...e, clipId: held }
      return e
    })
    setEntries(next)
    setClips((prev) => {
      const swapped = next.some((e) => e.clipId === held)
      const freed = held && !swapped ? forget(prev, held) : prev
      const moved = clipId ? placed(next, freed, clipId, card) : freed
      return writeWords(next, moved)
    })
    if (clipId) setRankMode('clip')
  }, [entries])

  const clearEntries = useCallback(() => {
    setEntries([])
    setPasteText('')
  }, [])

  const buildEntriesFromClips = useCallback(() => {
    if (!clips.length) return
    const made: RankEntry[] = clips.map((clip, i) => ({
      id: freshId(),
      rank: rankMode === 'clip' ? clip.rank ?? clips.length - i : clips.length - i,
      order: i,
      title: (clip.label ?? '').trim(),
      fact: (clip.caption ?? '').trim(),
      clipId: clip.id,
    }))
    const next = sortByRank ? [...made].sort((a, b) => b.rank - a.rank) : made
    setEntries(next)
    // The box is filled in with what the cards now say, so from here on the list can be
    // edited as text like any other - which is the whole point of the box.
    setPasteText(
      next.map((e) => `#${e.rank} - ${e.title}${e.fact ? `\n${e.fact}` : ''}`).join('\n\n'),
    )
    setClips((prev) => writeWords(next, inCardOrder(next, prev)))
    setRankMode('clip')
  }, [clips, rankMode, sortByRank])

  // --- clips -------------------------------------------------------------------
  const addFiles = useCallback(async (files: File[], toEntry?: string) => {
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
      const taken = added.slice(0, Math.max(0, MAX_CLIPS - clips.length)) as Clip[]

      // With cards on the page, a dropped clip goes STRAIGHT onto one: the card it was
      // dropped on first, then any card still waiting, from the top. Dropping five clips
      // onto a pasted list is then the whole job done, and nobody has to match them up
      // twice.
      let next = entries
      if (entries.length && taken.length) {
        const dropped = toEntry ? entries.findIndex((e) => e.id === toEntry) : -1
        const waiting = [
          ...(dropped >= 0 ? [entries[dropped].id] : []),
          ...entries.filter((e, i) => !e.clipId && i !== dropped).map((e) => e.id),
        ]
        const going = new Map<string, string>()
        taken.forEach((clip, i) => { if (waiting[i]) going.set(waiting[i], clip.id) })
        const losing = entries.filter((e) => going.has(e.id)).map((e) => e.clipId)
        next = entries.map((e) => (going.has(e.id) ? { ...e, clipId: going.get(e.id)! } : e))
        setEntries(next)
        setClips((prev) => {
          // A card that already had a clip on it gives that clip back its own name.
          const freed = losing.reduce((list, clipId) => forget(list, clipId), prev)
          return writeWords(next, inCardOrder(next, settle(freed, taken)))
        })
        setRankMode('clip')
      } else {
        setClips((prev) => settle(prev, taken))
      }

      const overflow = added.length - Math.max(0, MAX_CLIPS - clips.length)
      const notes: string[] = []
      if (rejected.length) notes.push(rejected.map((r) => `"${r.name}": ${r.message}`).join(' '))
      if (overflow > 0) notes.push(`Only ${MAX_CLIPS} clips fit in one video, so ${overflow} were left out.`)
      if (skipped) notes.push(`${skipped} file${skipped > 1 ? 's were' : ' was'} not a video and ${skipped > 1 ? 'were' : 'was'} skipped.`)
      setProblem(notes.length ? notes.join(' ') : null)
    } catch (err) {
      setProblem((err as Error).message)
    } finally {
      setUploading(null)
    }
  }, [clips.length, entries])

  // --- the meme sounds -------------------------------------------------------------
  // The catalogue is the engine's and is the same for every video; what is DROPPED on a
  // video belongs to that video. Nothing is fetched on page load: the one part of this app
  // that touches the internet waits to be asked.
  const getMemeSounds = useCallback(async () => {
    setGettingMemes(true)
    setProblem(null)
    try {
      setMemeSounds(await api.getMemes())
    } catch (err) {
      setProblem((err as Error).message)
    } finally {
      setGettingMemes(false)
    }
  }, [])

  // Which ones are already here, though, is worth knowing without asking anybody - it is
  // read off the disk and it is what lets the step say "four of five are on your computer".
  useEffect(() => {
    if (!ready || !projectId) return
    api.memes().then(setMemeSounds).catch(() => { /* the step offers to fetch them */ })
  }, [ready, projectId])

  const addMeme = useCallback((sound: string, clipId: string, at = 0) => {
    setMemes((was) => (
      was.length >= MAX_MEMES
        ? was
        : [...was, { id: freshId(), sound, clipId, at: Math.max(0, at), volume: 1 }]
    ))
  }, [])

  const updateMeme = useCallback((id: string, patch: Partial<MemeHit>) => {
    setMemes((was) => was.map((hit) => (hit.id === id ? { ...hit, ...patch } : hit)))
  }, [])

  const removeMeme = useCallback((id: string) => {
    setMemes((was) => was.filter((hit) => hit.id !== id))
  }, [])

  // --- the opening clip ----------------------------------------------------------
  // A piece of footage that plays under the hook and is never seen again. It is brought in
  // through the very same door as any other clip - the engine copies it into the media
  // folder, measures it and makes its thumbnail - and then kept OUTSIDE the countdown, so
  // nothing that numbers clips, writes words onto them or counts them to ten ever sees it.
  const addOpeningClip = useCallback(async (files: File[]) => {
    const videos = files.filter((f) => /\.(mp4|mov|webm|m4v)$/i.test(f.name))
    if (!videos.length) {
      setProblem('That is not a video. Drop an MP4, MOV or WebM file in.')
      return
    }
    setProblem(null)
    setUploading(0)
    try {
      // Only one piece of footage can be behind the opening, so only the first is taken.
      const { added, rejected } = await api.addClips(videos.slice(0, 1), setUploading)
      const taken = added[0] as Clip | undefined
      if (!taken) {
        setProblem(rejected[0]
          ? `"${rejected[0].name}": ${rejected[0].message}`
          : 'That clip could not be added.')
        return
      }
      // Whatever was there before goes, file and all - one opening, one clip.
      setIntroClip((was) => {
        if (was) api.removeClip(was.id).catch(() => { /* the file can linger */ })
        return { ...taken, caption: '', label: '', rank: null }
      })
      if (videos.length > 1) {
        setProblem('The opening shows one clip, so only the first of those was taken.')
      }
    } catch (err) {
      setProblem((err as Error).message)
    } finally {
      setUploading(null)
    }
  }, [])

  const updateOpeningClip = useCallback((patch: Partial<Clip>) => {
    setIntroClip((was) => (was ? { ...was, ...patch } : was))
  }, [])

  const removeOpeningClip = useCallback(() => {
    setIntroClip((was) => {
      if (was) api.removeClip(was.id).catch(() => { /* the file can linger */ })
      return null
    })
  }, [])

  // Clips cut out of a finished video are already in the media folder, so they only have to
  // be taken into the list - the same tidying up as a dropped-in file gets.
  const takeClips = useCallback((added: Clip[]) => {
    setClips((prev) => settle(prev, added))
  }, [])

  const removeClip = useCallback((id: string) => {
    setClips((prev) => prev.filter((c) => c.id !== id))
    // The cold open cannot show a clip that is not in the video any more.
    setIntroFrom((was) => (was?.clipId === id ? null : was))
    // Its card stays - the entry is the words, and those are still wanted. It simply goes
    // back to being empty, waiting for another clip.
    setEntries((was) => (
      was.some((e) => e.clipId === id) ? was.map((e) => (e.clipId === id ? { ...e, clipId: null } : e)) : was
    ))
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

  /** -1 means the very start of the video rather than the start of a clip. */
  const jumpToStart = useCallback(() => {
    setJumpRequest((prev) => ({ index: -1, token: prev.token + 1 }))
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
      const saved = await api.saveTemplate({
        name, style, title, titleColors, subtitle, strapline, voiceHook, voiceOutro,
      })
      setTemplates((prev) => [saved, ...prev.filter((t) => t.id !== saved.id && t.name.toLowerCase() !== saved.name.toLowerCase())])
      setProblem(null)
    } catch (err) {
      setProblem((err as Error).message)
    }
  }, [style, title, titleColors, subtitle, strapline, voiceHook, voiceOutro])

  const applyTemplate = useCallback((template: Template) => {
    setStyle(whole(template.style))
    setTitle(template.title ?? '')
    setTitleColors(template.titleColors ?? {})
    setSubtitle(template.subtitle ?? '')
    setStrapline(template.strapline ?? '')
    setVoiceHook(template.voiceHook ?? '')
    setVoiceOutro(template.voiceOutro ?? '')
  }, [])

  // A saved look now starts a whole new video rather than emptying this one. The video you
  // were on stays exactly as it is, in the list, with its clips.
  const startFromTemplate = useCallback(async (template: Template) => {
    await newProject({ name: template.name, template })
  }, [newProject])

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

  // How long the spoken hook really runs. The cold open is as long as that line takes, and
  // a line's length is only knowable once the engine has actually said it - so it is kept
  // here and fed back into the timeline the next time round. It settles in one go: the
  // length does not depend on where the line sits, only on the words and the voice.
  const [hookSeconds, setHookSeconds] = useState(0)
  const intro = introSeconds(style?.intro, hookSeconds)

  const timeline = useMemo(
    () => buildTimeline(clips, style?.gap, style?.ending, intro),
    [clips, style?.gap, style?.ending, intro],
  )

  // The written lines, actually spoken. Everything that needs to know how LONG a line runs
  // reads this - the preview, the ducking, and what gets handed to the export.
  const spoken = useSpokenLines({ clips, timeline, style, own: voiceOwn, rankOf })

  /**
   * The chosen moment, resolved against the clips as they stand. Everything that has to
   * SHOW it - the preview, the export, the picker itself - reads this rather than the raw
   * choice, so a clip that has been taken out of the video quietly means "the opening"
   * instead of a black screen or a crash.
   */
  const introShows = useMemo(() => {
    // A clip brought in for the opening wins outright: it was imported for this one job,
    // and its own trim IS the choice of moment, so there is nothing further to resolve.
    if (introClip) return { index: 0, clip: introClip, at: 0, own: true }
    const index = introFrom ? clips.findIndex((c) => c.id === introFrom.clipId) : -1
    const clip = index >= 0 ? clips[index] : clips[0] ?? null
    if (!clip) return { index: 0, clip: null, at: 0, own: false }
    const room = Math.max(0, clip.trimEnd - clip.trimStart)
    const at = index >= 0 ? Math.max(0, Math.min(introFrom?.at ?? 0, room)) : 0
    return { index: index >= 0 ? index : 0, clip, at, own: false }
  }, [clips, introFrom, introClip])

  /**
   * Where every meme stinger really lands. Worked out once, here, and read by the preview
   * AND handed to the export - so a boom cannot go off on one beat on screen and a
   * different one in the MP4. A hit whose clip has been taken out quietly disappears.
   */
  const memePlacements = useMemo(
    () => placeMemes(memes, clips, timeline),
    [memes, clips, timeline],
  )

  const saidHook = spoken.lines.find((line) => line.part === 'hook')?.seconds ?? 0
  useEffect(() => {
    setHookSeconds((was) => (Math.abs(was - saidHook) > 0.02 ? saidHook : was))
  }, [saidHook])

  const value: Ctx = {
    ready, health, problem, setProblem,
    projects, projectId, projectName, busyProject,
    openProject, newProject, closeProject, renameProject, copyProject, deleteProject, refreshProjects,
    clips, title, titleColors, subtitle, strapline, voiceHook, voiceOutro,
    voiceOwn, setVoiceOwn, introFrom, setIntroFrom, introShows, music, rankMode, style,
    introClip, addOpeningClip, updateOpeningClip, removeOpeningClip,
    memeSounds, getMemeSounds, gettingMemes, memes, addMeme, updateMeme, removeMeme,
    memePlacements,
    entries, pasteText, sortByRank, setSortByRank, pasteRankings, setPasteText, updateEntry,
    assignClip, clearEntries, buildEntriesFromClips,
    addFiles, uploading, removeClip, takeClips, updateClip, reorder, shuffle, mixUpOrder, setRank,
    unshowable, markUnshowable, convertClip, converting,
    setTitle, setTitleColors, paintWords, setSubtitle, setStrapline, setVoiceHook, setVoiceOutro,
    setRankMode, updateStyle,
    addMusic, removeMusic, loadingMusic,
    templates, saveTemplate, applyTemplate, startFromTemplate, deleteTemplate,
    rankOf, railEntries, timeline, spoken, jumpToClip, jumpToStart, jumpRequest,
  }

  return <ProjectContext.Provider value={value}>{children}</ProjectContext.Provider>
}

export function useProject() {
  const ctx = useContext(ProjectContext)
  if (!ctx) throw new Error('useProject must be used inside ProjectProvider')
  return ctx
}

export { MIN_CLIP }
