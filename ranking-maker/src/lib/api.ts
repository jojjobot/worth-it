// Every conversation with the local engine. Nothing here leaves your computer.
import type {
  Clip, Health, MusicTrack, OpenerSfxName, Project, ProjectCard, SfxName, Style, SubCover,
  OwnVoice, Template, VoicePreset, VoiceSource,
} from './types'

/** One line the engine has said, and the file it put it in. */
export type SpokenSound = {
  key: string
  /** The file name to play it back with, or null when that line could not be spoken. */
  sound: string | null
  seconds: number
  voice?: string
  problem?: string
}

/** What this computer can speak with. */
export type VoiceReport = {
  canSpeak: boolean
  /** True once a real neural voice is installed, which is what makes these sound close. */
  hasNeural: boolean
  count: number
  presets: {
    name: VoicePreset
    label: string
    note: string
    using: string | null
    neural: boolean
    /** Fetched from ElevenLabs rather than made here: needs a key, costs money, never spoken unasked. */
    online: boolean
    /** Can this voice say anything right now - a local voice exists, or a key is saved. */
    ready: boolean
  }[]
  /** Whether an ElevenLabs key is saved, and its last four characters. Never the key itself. */
  key: { saved: boolean; tail: string | null }
  /** What to tell somebody whose computer only has the old robotic voices. Null once it does not apply. */
  upgrade: string | null
}

/** What came back when a key was put in: whose account it is, and what is left on it. */
export type KeyResult = {
  saved: boolean
  tail: string | null
  tier: string | null
  /** Characters left this month, or null when they do not say. */
  left: number | null
  /** What the voice is called on that account, or null when it is not on it at all. */
  voice: string | null
}

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const body = await res.json().catch(() => null)
    throw new Error(body?.message || 'The app could not reach its own engine. Close the window and start it again.')
  }
  return res.json() as Promise<T>
}

export const api = {
  health: () => fetch('/api/health').then(json<Health>),

  addClips: (files: File[], onProgress?: (pct: number) => void) =>
    new Promise<{ added: Omit<Clip, 'caption' | 'rank'>[]; rejected: { name: string; message: string }[] }>(
      (resolve, reject) => {
        const form = new FormData()
        files.forEach((f) => form.append('files', f))
        const xhr = new XMLHttpRequest()
        xhr.open('POST', '/api/clips')
        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable && onProgress) onProgress(Math.round((e.loaded / e.total) * 100))
        }
        xhr.onload = () => {
          try {
            const body = JSON.parse(xhr.responseText)
            if (xhr.status >= 400) reject(new Error(body?.message || 'Those clips could not be added.'))
            else resolve(body)
          } catch {
            reject(new Error('Those clips could not be added. Try one at a time to find the odd one out.'))
          }
        }
        xhr.onerror = () => reject(new Error('The app lost contact with its own engine. Close the window and start it again.'))
        xhr.send(form)
      },
    ),

  convertClip: (id: string, file: string) =>
    fetch(`/api/clips/${id}/convert`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ file }),
    }).then(json<{ id: string; file: string; duration: number; width: number; height: number; hasAudio: boolean; videoCodec: string }>),

  removeClip: (id: string) => fetch(`/api/clips/${id}`, { method: 'DELETE' }).then(json),

  /** Look through a clip for burned-in subtitles. `band` comes back null when none stand out. */
  findSubtitles: (id: string, file: string, from: number, to: number) =>
    fetch(`/api/clips/${id}/subtitles`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ file, from, to }),
    }).then(json<{ band: { y: number; height: number } | null }>),

  /**
   * One frame of the band, as it arrived and as the finished video will have it, drawn by
   * the engine itself. `covered` is what share of the band the letter mask is painting
   * over, so the page can warn when the picture is too busy for it to work.
   */
  coverPreview: (id: string, body: {
    file: string
    cover: SubCover
    at: number
    from: number
    to: number
  }) =>
    fetch(`/api/clips/${id}/cover-preview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }).then(json<{ picture: string; covered: number | null; spread: number | null; tooBusy: boolean }>),

  /** Drop a finished video in to be taken apart. Comes back with a job to watch. */
  takeApart: (file: File, onProgress?: (pct: number) => void) =>
    new Promise<{ file: string; name: string; job: string }>((resolve, reject) => {
      const form = new FormData()
      form.append('file', file)
      const xhr = new XMLHttpRequest()
      xhr.open('POST', '/api/apart')
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable && onProgress) onProgress(Math.round((e.loaded / e.total) * 100))
      }
      xhr.onload = () => {
        try {
          const body = JSON.parse(xhr.responseText)
          if (xhr.status >= 400) reject(new Error(body?.message || 'That video could not be opened.'))
          else resolve(body)
        } catch {
          reject(new Error('That video could not be opened. Try the MP4 you downloaded.'))
        }
      }
      xhr.onerror = () => reject(new Error('The app lost contact with its own engine. Close the window and start it again.'))
      xhr.send(form)
    }),

  /** How a long job is getting on. Used by looking through and by cutting up. */
  job: <T>(id: string) =>
    fetch(`/api/job/${id}`).then(json<{
      id: string
      status: 'working' | 'done' | 'failed' | 'cancelled'
      percent: number
      result: T | null
      message: string | null
    }>),

  cutApart: (body: unknown) =>
    fetch('/api/apart/cut', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    }).then(json<{ job: string }>),

  /** Put the clips that came out of a video into the one being made. */
  addApart: (clips: { file: string; name: string }[], room: number) =>
    fetch('/api/apart/add', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ clips, room }),
    }).then(json<Clip[]>),

  dropApart: (file: string) =>
    fetch(`/api/apart/${encodeURIComponent(file)}`, { method: 'DELETE' }).then(json),

  /** What this computer can speak with, and which real voice each preset gets here. */
  voices: () => fetch('/api/voice').then(json<VoiceReport>),

  /** Keep an ElevenLabs key on this computer. Checked with them before it is kept. */
  saveVoiceKey: (key: string) =>
    fetch('/api/voice/key', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key }),
    }).then(json<KeyResult>),

  /** Forget the key again. */
  forgetVoiceKey: () => fetch('/api/voice/key', { method: 'DELETE' }).then(json<{ saved: boolean }>),

  /**
   * Bring in speech made somewhere else - an ElevenLabs download, or any other audio file.
   * Several at once is normal: a countdown is a hook, five numbers and an ending.
   */
  bringInVoice: (files: File[]) => {
    const body = new FormData()
    for (const file of files) body.append('files', file)
    return fetch('/api/voice/own', { method: 'POST', body }).then(json<BroughtIn>)
  },

  /** Throw a brought-in recording away again. */
  dropVoice: (sound: string) =>
    fetch(`/api/voice/own/${encodeURIComponent(sound)}`, { method: 'DELETE' }).then(json<{ ok: boolean }>),

  /**
   * Say a batch of lines, and find out how long each one runs.
   *
   * The lengths are why this exists. Nothing can space the lines out, duck the music under
   * them or tell whether the closing line still fits until the words have actually been
   * spoken - it depends on the voice, the speed and the wording. Lines said before cost
   * nothing: the engine finds them on disk by the recipe they were made from.
   */
  speak: (lines: { key: string; text: string; preset: VoicePreset; speed: number }[]) =>
    fetch('/api/voice/lines', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lines }),
    }).then(json<{ lines: SpokenSound[] }>),

  getStyle: () => fetch('/api/style').then(json<Style>),
  putStyle: (style: Style) =>
    fetch('/api/style', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(style) }),
  styleDefaults: () => fetch('/api/style/defaults').then(json<Style>),

  // --- your videos, one saved file each --------------------------------------
  listProjects: () => fetch('/api/projects').then(json<ProjectCard[]>),

  newProject: (body: {
    name?: string
    style?: Style
    title?: string
    titleColors?: Record<string, string>
    subtitle?: string
    strapline?: string
    voiceHook?: string
    voiceOutro?: string
    voiceSource?: VoiceSource
    voiceOwn?: OwnVoice
    clips?: Clip[]
  }) =>
    fetch('/api/projects', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    }).then(json<Project>),

  getProject: (id: string) => fetch(`/api/projects/${encodeURIComponent(id)}`).then(json<Project>),

  putProject: (id: string, project: Partial<Project>) =>
    fetch(`/api/projects/${encodeURIComponent(id)}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(project),
    }).then(json<ProjectCard>),

  renameProject: (id: string, name: string) =>
    fetch(`/api/projects/${encodeURIComponent(id)}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }),
    }).then(json<ProjectCard>),

  copyProject: (id: string) =>
    fetch(`/api/projects/${encodeURIComponent(id)}/copy`, { method: 'POST' }).then(json<ProjectCard>),

  deleteProject: (id: string) =>
    fetch(`/api/projects/${encodeURIComponent(id)}`, { method: 'DELETE' }).then(json<ProjectCard[]>),

  addMusic: (file: File) => {
    const form = new FormData()
    form.append('file', file)
    return fetch('/api/music', { method: 'POST', body: form }).then(json<MusicTrack>)
  },
  removeMusic: (file: string) => fetch(`/api/music/${encodeURIComponent(file)}`, { method: 'DELETE' }).then(json),

  getTemplates: () => fetch('/api/templates').then(json<Template[]>),
  saveTemplate: (entry: Omit<Template, 'id' | 'savedAt'> & { id?: string }) =>
    fetch('/api/templates', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(entry),
    }).then(json<Template>),
  deleteTemplate: (id: string) =>
    fetch(`/api/templates/${encodeURIComponent(id)}`, { method: 'DELETE' }).then(json<Template[]>),

  startRender: (payload: unknown) =>
    fetch('/api/render', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
      .then(json<{ id: string }>),
  renderStatus: (id: string) =>
    fetch(`/api/render/${id}`).then(json<{
      id: string
      status: 'working' | 'done' | 'failed' | 'cancelled'
      percent: number
      file: string | null
      /** How big the finished file is. Null until there is one. */
      bytes: number | null
      message: string | null
    }>),
  cancelRender: (id: string) => fetch(`/api/render/${id}`, { method: 'DELETE' }),

  reveal: (file: string) =>
    fetch('/api/reveal', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ file }) }),
}

export const clipUrl = (clip: { file: string }) => `/api/media/${encodeURIComponent(clip.file)}`
/** A still the engine drew of what hiding the writing will really do to this clip. */
export const coverPreviewUrl = (picture: string) => `/api/preview/${encodeURIComponent(picture)}`
/** The video dropped in to be taken apart, and the ghost picture made of it. */
export const apartUrl = (file: string) => `/api/media/apart/${encodeURIComponent(file)}`
export const thumbUrl = (clip: { id: string }) => `/api/media/thumbs/${encodeURIComponent(clip.id)}.jpg`
export const musicUrl = (track: { file: string }) => `/api/media/music/${encodeURIComponent(track.file)}`
/** The engine makes this sound file, and the export uses the very same one. */
export const sfxUrl = (name: SfxName | OpenerSfxName) => `/api/sfx/${encodeURIComponent(name)}.wav`
/** A recording brought in, once the engine has re-made it at the app's own loudness. */
export type BroughtIn = {
  added: { sound: string; seconds: number; name: string }[]
  rejected: { name: string; message: string }[]
}

/** A line the engine has already spoken. The export uses this very file. */
export const voiceUrl = (sound: string) => `/api/voice/sound/${encodeURIComponent(sound)}`
