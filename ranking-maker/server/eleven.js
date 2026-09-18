// The voices that are not on this computer.
//
// Everything else in this app happens on your own machine, and that is deliberate. This one
// file is the exception: a voice like Snap is a performance that Windows cannot do, and the
// only way to have it is to ask ElevenLabs for it. So the words of a line - and only the
// words of a line - go to their servers and come back as sound.
//
// Three rules keep that honest:
//   1. Nothing goes anywhere until somebody has put their own key in. No key, no requests.
//   2. A line that has been said once is kept, filed under its recipe like every other
//      spoken line (voice.js), so the same words are never paid for twice.
//   3. The page never speaks one of these by itself. Windows costs nothing, so the app can
//      say a line every time you stop typing; this costs money, so it waits to be asked.
//      That rule lives in the page (useSpokenLines.ts) - this file only makes it cheap to
//      obey by never re-fetching what it already has.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import { DATA_DIR, ensureFolders } from './paths.js'

const KEY_FILE = path.join(DATA_DIR, 'elevenlabs.json')
const API = 'https://api.elevenlabs.io/v1'

/**
 * The model each line is spoken with. `multilingual_v2` is their best-sounding one rather
 * than their fastest - a line here is a few seconds of somebody's video, so quality is worth
 * far more than the second or two the quick models save.
 */
const MODEL = 'eleven_multilingual_v2'
/** mp3 at 128k. The line is re-shaped and re-encoded by ffmpeg straight afterwards anyway. */
const FORMAT = 'mp3_44100_128'

/** Long enough for a slow line on a slow connection, short enough not to hang the app. */
const TIMEOUT = 30000

// --- the key ------------------------------------------------------------------------------

/**
 * The key lives in `data/`, which is git-ignored, and is never sent back to the page - only
 * its last four characters, so somebody can see WHICH key is saved without it being on
 * screen for a screen recording to pick up.
 */
export function readKey() {
  try {
    if (!existsSync(KEY_FILE)) return ''
    return String(JSON.parse(readFileSync(KEY_FILE, 'utf8'))?.key ?? '').trim()
  } catch {
    return ''
  }
}

export function saveKey(key) {
  ensureFolders()
  mkdirSync(DATA_DIR, { recursive: true })
  const value = String(key ?? '').trim()
  const tmp = `${KEY_FILE}.tmp`
  writeFileSync(tmp, JSON.stringify({ key: value }, null, 2), 'utf8')
  renameSync(tmp, KEY_FILE)
}

export function forgetKey() {
  saveKey('')
}

/** What the page is allowed to know about the key. */
export function keyState() {
  const key = readKey()
  return { saved: Boolean(key), tail: key ? key.slice(-4) : null }
}

// --- talking to them ----------------------------------------------------------------------

/**
 * Their errors arrive as JSON with the reason buried in `detail`. Turned into one of this
 * app's own codes here, so `errors.js` can answer in a sentence instead of a status number.
 */
async function reasonFor(res) {
  let detail = null
  try {
    const body = await res.json()
    detail = body?.detail ?? null
  } catch { /* an error with no body is still an error */ }

  const status = String(detail?.status ?? detail?.code ?? '')
  if (/quota|credit|limit/i.test(status)) return 'NO_CREDITS'

  if (res.status === 401 || res.status === 403) return 'BAD_KEY'
  if (res.status === 404) return 'ELEVEN_NO_VOICE'
  if (res.status === 422) return 'ELEVEN_REFUSED'
  if (res.status === 429) return 'NO_CREDITS'
  return 'ELEVEN_FAILED'
}

async function ask(pathname, { key, method = 'GET', body } = {}) {
  if (!key) throw new Error('NO_KEY')

  let res
  try {
    res = await fetch(`${API}${pathname}`, {
      method,
      headers: {
        'xi-api-key': key,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(TIMEOUT),
    })
  } catch {
    // No internet, no DNS, a firewall, or they are down. All the same thing to somebody
    // sitting in front of the app.
    throw new Error('ELEVEN_OFFLINE')
  }

  if (!res.ok) throw new Error(await reasonFor(res))
  return res
}

/**
 * Is this key any good, and is there anything left on it. Used when a key is first put in,
 * so somebody finds out there and then rather than when a video will not speak.
 */
export async function checkKey(key) {
  const res = await ask('/user/subscription', { key })
  const plan = await res.json().catch(() => ({}))

  const used = Number(plan?.character_count ?? 0)
  const limit = Number(plan?.character_limit ?? 0)
  return {
    ok: true,
    tier: String(plan?.tier ?? '').trim() || null,
    /** Characters left this month, or null when they do not say. */
    left: limit > 0 ? Math.max(0, limit - used) : null,
  }
}

/** Is a voice really on this account, and what is it called there. */
export async function voiceNamed(voiceId, key = readKey()) {
  const res = await ask(`/voices/${encodeURIComponent(voiceId)}`, { key })
  const voice = await res.json().catch(() => ({}))
  return String(voice?.name ?? '').trim() || null
}

/**
 * One line, spoken. Comes back as mp3 bytes; voice.js hands them to ffmpeg exactly as it
 * hands Windows' wav, so from there on an online voice and a local one are the same thing.
 *
 * The settings are the ones that suit a countdown rather than an audiobook: `stability` a
 * little low so the reading has some life in it, `style` lifted for the same reason, and
 * speaker boost on because this is going under music.
 */
export async function speakLine({ text, voiceId, key = readKey(), settings }) {
  const words = String(text ?? '').trim()
  if (!words) throw new Error('NO_TEXT')
  if (!voiceId) throw new Error('UNKNOWN_VOICE')

  const res = await ask(`/text-to-speech/${encodeURIComponent(voiceId)}?output_format=${FORMAT}`, {
    key,
    method: 'POST',
    body: {
      text: words,
      model_id: MODEL,
      voice_settings: {
        stability: 0.4,
        similarity_boost: 0.8,
        style: 0.35,
        use_speaker_boost: true,
        ...(settings ?? {}),
      },
    },
  })

  const audio = Buffer.from(await res.arrayBuffer())
  // A "successful" empty body would otherwise reach ffmpeg and fail there, where the error
  // would be about a broken file rather than about the voice.
  if (audio.length < 1000) throw new Error('ELEVEN_FAILED')
  return audio
}
