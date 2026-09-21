// The meme sounds - the handful of stingers every ranking video on the internet is built
// out of. A boom on the reveal, a dun-dun-dun on the suspense, a clang on the one that
// hurt.
//
// Unlike the cut sounds next door in sfx.js, ffmpeg cannot MAKE any of these: a vine boom
// is a recording, not a waveform you can describe. So each one is FETCHED ONCE from
// myinstants.com - where it is already public and free to play - and kept in data/memes
// for ever after. That folder is git-ignored, which is the point: somebody else's audio
// must never end up committed to a public repo.
//
// Nothing is fetched behind the user's back. The page asks, on a press; if the computer is
// offline it says so in a sentence there and then, rather than letting a render fail hours
// later with a missing file.
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, renameSync, statSync, rmSync } from 'node:fs'
import path from 'node:path'

import { MEMES_DIR } from './paths.js'
import { probeSeconds } from './probe.js'

export { MEMES_DIR }

/**
 * The five. Chosen for a COUNTDOWN rather than for being funny on their own: something for
 * the reveal, the build-up, the impact, the reaction and the let-down. `what` is what the
 * page shows, because "vine boom" means nothing to somebody who has not made one of these
 * videos before - "the deep boom on a reveal" does.
 *
 * `from` is the page each one lives on, kept so there is always a way back to the source.
 */
export const MEMES = [
  {
    name: 'vine-boom',
    label: 'Vine boom',
    what: 'The deep boom on a reveal. The one every ranking video uses.',
    file: 'vine-boom.mp3',
    from: 'https://www.myinstants.com/en/instant/vine-boom-sound-70972/',
    url: 'https://www.myinstants.com/media/sounds/vine-boom.mp3',
  },
  {
    name: 'dun-dun-dun',
    label: 'Dun dun dunnnn',
    what: 'The dramatic brass sting. Put it just before a number lands.',
    file: 'dun-dun-dun-sound-effect-brass_8nFBccR.mp3',
    from: 'https://www.myinstants.com/en/instant/dun-dun-dunnnnnnnn-68584/',
    url: 'https://www.myinstants.com/media/sounds/dun-dun-dun-sound-effect-brass_8nFBccR.mp3',
  },
  {
    name: 'metal-pipe',
    label: 'Metal pipe',
    what: 'The clang. For the clip where something goes wrong.',
    file: 'metal-pipe-clang.mp3',
    from: 'https://www.myinstants.com/en/instant/metal-pipe-clang-80894/',
    url: 'https://www.myinstants.com/media/sounds/metal-pipe-clang.mp3',
  },
  {
    name: 'bruh',
    label: 'Bruh',
    what: 'The one-word reaction. Short enough to drop anywhere.',
    file: 'movie_1.mp3',
    from: 'https://www.myinstants.com/en/instant/bruh/',
    url: 'https://www.myinstants.com/media/sounds/movie_1.mp3',
  },
  {
    name: 'sad-violin',
    label: 'Sad violin',
    what: 'The tiny violin. For the entry nobody feels sorry for.',
    file: 'tf_nemesis.mp3',
    from: 'https://www.myinstants.com/en/instant/sad-violin-the-meme-one/',
    url: 'https://www.myinstants.com/media/sounds/tf_nemesis.mp3',
  },
]

const BY_NAME = new Map(MEMES.map((meme) => [meme.name, meme]))

/** One this app knows about - which is all the page is ever allowed to ask for by name. */
export const isMemeName = (name) => BY_NAME.has(String(name ?? ''))

/** Where a sound is kept. Always inside the memes folder, whatever was asked for. */
export function memePath(name) {
  const meme = BY_NAME.get(String(name ?? ''))
  if (!meme) throw new Error('UNKNOWN_MEME')
  return path.join(MEMES_DIR, `${meme.name}.mp3`)
}

/** Already here and big enough to be a sound rather than an error page. */
const here = (file) => existsSync(file) && statSync(file).size > 2000

const BROWSER = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
  + ' (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36'

/**
 * **It has to be curl.** The site sits behind Cloudflare, and Cloudflare does not only
 * read the headers - it fingerprints the TLS handshake underneath them. Node's own `fetch`
 * and ffmpeg's http reader both get a flat **403** from this URL with byte-identical
 * browser headers; curl, with the same headers, gets the file. So this is not a preference
 * and it is not laziness: swap it back to `fetch` and every one of these downloads stops
 * working. Windows 10 and 11 ship curl.exe in System32, and macOS and Linux have had it
 * for ever, so it is no more of an ask than ffmpeg already is.
 */
function curlCommand() {
  if (process.platform === 'win32') {
    const system32 = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'curl.exe')
    if (existsSync(system32)) return system32
  }
  return 'curl'                                  // on the PATH everywhere else
}

/**
 * Fetch one, if it is not already on the computer, and hand back where it is.
 *
 * It lands under a temporary name and is only moved into place once ffprobe has agreed it
 * is really a sound. Without that, a Cloudflare block page saved as `vine-boom.mp3` would
 * sit in the cache for ever, quietly ruining every render that used it - and `here()` would
 * cheerfully report it as ready.
 */
export async function ensureMeme(name) {
  const meme = BY_NAME.get(String(name ?? ''))
  if (!meme) throw new Error('UNKNOWN_MEME')

  mkdirSync(MEMES_DIR, { recursive: true })
  const file = memePath(meme.name)
  if (here(file)) return file

  const partly = `${file}.part`
  await new Promise((resolve, reject) => {
    const child = spawn(curlCommand(), [
      '-sS', '--fail', '--location', '--max-time', '30',
      '-A', BROWSER,
      '-e', 'https://www.myinstants.com/',
      '-o', partly,
      meme.url,
    ], { windowsHide: true })
    child.on('error', () => reject(new Error('MEME_OFFLINE')))
    child.on('close', (code) => (code === 0 ? resolve() : reject(new Error('MEME_REFUSED'))))
  }).catch((err) => {
    try { rmSync(partly, { force: true }) } catch { /* nothing to clean up */ }
    throw err
  })

  const seconds = here(partly) ? await probeSeconds(partly) : 0
  if (!seconds) {
    try { rmSync(partly, { force: true }) } catch { /* nothing to clean up */ }
    throw new Error('MEME_REFUSED')
  }
  renameSync(partly, file)
  return file
}

/**
 * The whole list for the page: what each one is, how long it runs, and whether it is
 * already on this computer. Nothing is fetched here - the list has to be readable offline,
 * or the step could not even tell you what it was missing.
 */
export async function listMemes() {
  const list = []
  for (const meme of MEMES) {
    const file = memePath(meme.name)
    const ready = here(file)
    list.push({
      name: meme.name,
      label: meme.label,
      what: meme.what,
      from: meme.from,
      ready,
      seconds: ready ? await probeSeconds(file) : 0,
    })
  }
  return list
}

/**
 * Place every meme hit a video asks for, dropping any whose sound is not on the computer.
 *
 * Same bargain as the spoken lines: a whole video is never worth failing to render over
 * one missing stinger. Nothing is fetched from here either - a render must never wait on
 * the internet.
 */
export async function readyMemes(hits) {
  const made = []
  for (const hit of Array.isArray(hits) ? hits : []) {
    if (!isMemeName(hit?.sound)) continue
    const file = memePath(hit.sound)
    if (!here(file)) continue
    made.push({
      file,
      at: Math.max(0, Number(hit?.at) || 0),
      volume: Math.max(0, Math.min(2, Number(hit?.volume ?? 1) || 0)),
    })
  }
  return made.sort((a, b) => a.at - b.at)
}
