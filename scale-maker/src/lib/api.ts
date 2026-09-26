// Every call the page makes to the engine, with every failure turned into a sentence.

export type Settings = {
  paste: string
  background: string
  objectColor: string
  fontSize: number
  duration: number
  musicDb: number
}

export const DEFAULT_SETTINGS: Settings = {
  paste: '',
  background: '#0b0d12',
  objectColor: '#3ec5ff',
  fontSize: 46,
  duration: 25,
  musicDb: -18,
}

export type Silhouettes = { found: Record<string, { file: string; aspect: number }>; unreadable: string[] }

export type EngineState = { kind: 'checking' } | { kind: 'ok' } | { kind: 'no-ffmpeg'; help: string } | { kind: 'down' }

export const NOT_RUNNING = 'The app is not running. Double-click Start Scale Maker in the games folder, then try again.'

export async function ask<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(url, init)
  } catch {
    throw new Error(NOT_RUNNING)
  }
  // Vite answers 5xx with an empty body when the engine behind it is gone.
  let body: any = null
  try { body = await res.json() } catch { /* not JSON */ }
  if (!res.ok || body === null) throw new Error(body?.error ?? NOT_RUNNING)
  return body as T
}

export async function checkEngine(): Promise<EngineState> {
  try {
    const h = await ask<{ ffmpeg: boolean; help: string | null }>('/api/health')
    return h.ffmpeg ? { kind: 'ok' } : { kind: 'no-ffmpeg', help: h.help ?? '' }
  } catch {
    return { kind: 'down' }
  }
}

export const loadSettings = () => ask<Settings>('/api/settings')

export const saveSettings = (s: Partial<Settings>) =>
  ask<Settings>('/api/settings', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(s),
  })

export const loadSilhouettes = () => ask<Silhouettes>('/api/silhouettes')

export const silhouetteUrl = (file: string, base = '') => `${base}/api/silhouettes/file/${encodeURIComponent(file)}`
