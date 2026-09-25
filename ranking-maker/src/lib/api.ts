// Every conversation with the local engine. Nothing here leaves your computer.
import type {
  Clip, Health, MusicTrack, OpenerSfxName, Project, ProjectCard, SfxName, Style, SubCover,
  OwnVoice, Template,
} from './types'
import type { MemeSound } from './memes'
import type { SearchKey, TikTokSearch } from './tiktok'

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const body = await res.json().catch(() => null)
    throw new Error(body?.message || 'The app could not reach its own engine. Close the window and start it again.')
  }
  return res.json() as Promise<T>
}

/**
 * fetch, but a lost engine comes back as a sentence. When the engine is not running - the
 * black window was closed, or this tab outlived the app - the browser rejects with its own
 * "Failed to fetch", which means nothing to anyone. Every call below goes through here.
 */
function reach(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  return fetch(input, init).catch(() => {
    throw new Error('The app is not running any more, so this page cannot reach it. Close this tab and double-click Start Ranking Maker to open it again.')
  })
}

export const api = {
  health: () => reach('/api/health').then(json<Health>),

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
    reach(`/api/clips/${id}/convert`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ file }),
    }).then(json<{ id: string; file: string; duration: number; width: number; height: number; hasAudio: boolean; videoCodec: string }>),

  removeClip: (id: string) => reach(`/api/clips/${id}`, { method: 'DELETE' }).then(json),

  // --- the meme sounds -------------------------------------------------------
  // They are FILES, fetched once from myinstants.com and kept. The page only ever asks by
  // name; the engine decides what that name means, which is why nothing here takes a URL.
  memes: () => reach('/api/memes').then(json<MemeSound[]>),

  /** Fetch whichever of them are not on this computer yet. The one thing here that needs the internet. */
  getMemes: () => reach('/api/memes', { method: 'POST' }).then(json<MemeSound[]>),

  // --- finding TikToks -------------------------------------------------------
  // The engine holds the key and does the asking; the page is only ever told whether a key
  // is there (and its last four characters), never the key itself.
  searchKey: () => reach('/api/tiktok/key').then(json<SearchKey & { when: Record<string, string>; wanted: number }>),

  saveSearchKey: (key: string) =>
    reach('/api/tiktok/key', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key }),
    }).then(json<SearchKey>),

  forgetSearchKey: () => reach('/api/tiktok/key', { method: 'DELETE' }).then(json<SearchKey>),

  /** One search. Costs one ScrapeCreators credit (two for a thin answer), none if kept. */
  searchTikTok: (query: string, when: string, fresh = false) =>
    reach('/api/tiktok/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, when, fresh }),
    }).then(json<TikTokSearch>),

  /** Look through a clip for burned-in subtitles. `band` comes back null when none stand out. */
  findSubtitles: (id: string, file: string, from: number, to: number) =>
    reach(`/api/clips/${id}/subtitles`, {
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
    reach(`/api/clips/${id}/cover-preview`, {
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
    reach(`/api/job/${id}`).then(json<{
      id: string
      status: 'working' | 'done' | 'failed' | 'cancelled'
      percent: number
      result: T | null
      message: string | null
    }>),

  cutApart: (body: unknown) =>
    reach('/api/apart/cut', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    }).then(json<{ job: string }>),

  /** Put the clips that came out of a video into the one being made. */
  addApart: (clips: { file: string; name: string }[], room: number) =>
    reach('/api/apart/add', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ clips, room }),
    }).then(json<Clip[]>),

  dropApart: (file: string) =>
    reach(`/api/apart/${encodeURIComponent(file)}`, { method: 'DELETE' }).then(json),

  /**
   * Bring in speech made somewhere else - an ElevenLabs download, or any other audio file.
   * Several at once is normal: a countdown is a hook, five numbers and an ending.
   */
  bringInVoice: (files: File[]) => {
    const body = new FormData()
    for (const file of files) body.append('files', file)
    return reach('/api/voice/own', { method: 'POST', body }).then(json<BroughtIn>)
  },

  /** Throw a brought-in recording away again. */
  dropVoice: (sound: string) =>
    reach(`/api/voice/own/${encodeURIComponent(sound)}`, { method: 'DELETE' }).then(json<{ ok: boolean }>),

  getStyle: () => reach('/api/style').then(json<Style>),
  putStyle: (style: Style) =>
    reach('/api/style', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(style) }),
  styleDefaults: () => reach('/api/style/defaults').then(json<Style>),

  // --- your videos, one saved file each --------------------------------------
  listProjects: () => reach('/api/projects').then(json<ProjectCard[]>),

  newProject: (body: {
    name?: string
    style?: Style
    title?: string
    titleColors?: Record<string, string>
    subtitle?: string
    strapline?: string
    voiceHook?: string
    voiceOutro?: string
    voiceOwn?: OwnVoice
    clips?: Clip[]
  }) =>
    reach('/api/projects', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    }).then(json<Project>),

  getProject: (id: string) => reach(`/api/projects/${encodeURIComponent(id)}`).then(json<Project>),

  putProject: (id: string, project: Partial<Project>) =>
    reach(`/api/projects/${encodeURIComponent(id)}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(project),
    }).then(json<ProjectCard>),

  renameProject: (id: string, name: string) =>
    reach(`/api/projects/${encodeURIComponent(id)}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }),
    }).then(json<ProjectCard>),

  copyProject: (id: string) =>
    reach(`/api/projects/${encodeURIComponent(id)}/copy`, { method: 'POST' }).then(json<ProjectCard>),

  deleteProject: (id: string) =>
    reach(`/api/projects/${encodeURIComponent(id)}`, { method: 'DELETE' }).then(json<ProjectCard[]>),

  addMusic: (file: File) => {
    const form = new FormData()
    form.append('file', file)
    return reach('/api/music', { method: 'POST', body: form }).then(json<MusicTrack>)
  },
  removeMusic: (file: string) => reach(`/api/music/${encodeURIComponent(file)}`, { method: 'DELETE' }).then(json),

  getTemplates: () => reach('/api/templates').then(json<Template[]>),
  saveTemplate: (entry: Omit<Template, 'id' | 'savedAt'> & { id?: string }) =>
    reach('/api/templates', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(entry),
    }).then(json<Template>),
  deleteTemplate: (id: string) =>
    reach(`/api/templates/${encodeURIComponent(id)}`, { method: 'DELETE' }).then(json<Template[]>),

  startRender: (payload: unknown) =>
    reach('/api/render', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
      .then(json<{ id: string }>),
  renderStatus: (id: string) =>
    reach(`/api/render/${id}`).then(json<{
      id: string
      status: 'working' | 'done' | 'failed' | 'cancelled'
      percent: number
      file: string | null
      /** How big the finished file is. Null until there is one. */
      bytes: number | null
      message: string | null
    }>),
  cancelRender: (id: string) => reach(`/api/render/${id}`, { method: 'DELETE' }),

  reveal: (file: string) =>
    reach('/api/reveal', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ file }) }),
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
/** The very file that goes into the video, so choosing one is hearing the real thing. */
export const memeUrl = (name: string) => `/api/memes/${encodeURIComponent(name)}.mp3`
/** A recording brought in, once the engine has re-made it at the app's own loudness. */
export type BroughtIn = {
  added: { sound: string; seconds: number; name: string }[]
  rejected: { name: string; message: string }[]
}

/** A line brought in and re-made at the app's own loudness. The export uses this very file. */
export const voiceUrl = (sound: string) => `/api/voice/sound/${encodeURIComponent(sound)}`
