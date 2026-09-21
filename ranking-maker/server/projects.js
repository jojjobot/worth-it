// Every video you have made or are still making, each one saved in its own file under
// data/projects. The app opens on a list of these, so finishing one video and starting the
// next no longer means throwing the first one away.
//
// A project owns its clips, its wording AND its look. style.json is no longer the look of
// "the video" - it is only the look a BRAND NEW project starts from, i.e. the last one you
// used. That is what lets an old project come back on screen exactly as you left it.
import { existsSync, mkdirSync, readdirSync, unlinkSync } from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'

import { DATA_DIR, MEDIA_DIR, THUMB_DIR, MUSIC_DIR, VOICE_DIR } from './paths.js'
import { readJson, writeJson, loadStyle, withDefaults, DEFAULT_STYLE } from './store.js'
import { isMemeName } from './memes.js'

const PROJECTS_DIR = path.join(DATA_DIR, 'projects')
const LEGACY_FILE = path.join(DATA_DIR, 'project.json')
// Written once the old single project has been brought across, so it is never brought
// across twice. The old file itself is left exactly where it is, untouched.
const MIGRATED_FILE = path.join(PROJECTS_DIR, '.brought-across.json')

const MAX_NAME = 60

function folder() {
  mkdirSync(PROJECTS_DIR, { recursive: true })
  return PROJECTS_DIR
}

/** Only ever look at a file we made ourselves, whatever the page asks for. */
function fileFor(id) {
  const safe = String(id ?? '').replace(/[^a-zA-Z0-9-]/g, '')
  if (!safe || safe.length > 64) throw new Error('NO_PROJECT')
  return path.join(folder(), `${safe}.json`)
}

/**
 * The recordings brought in for a video, read back defensively.
 *
 * Every field is checked because these name FILES: a project file edited by hand, or written
 * by an older version, must not be able to point the engine at something that is not one of
 * its own imported lines.
 */
function readOwnLine(line) {
  const sound = String(line?.sound ?? '')
  const seconds = Number(line?.seconds)
  if (!/^own-[a-f0-9-]{36}\.wav$/.test(sound) || !(seconds > 0)) return null
  return { sound, seconds, name: String(line?.name ?? '') }
}

function readOwnVoice(own) {
  const clips = {}
  for (const [id, line] of Object.entries(own?.clips ?? {})) {
    const kept = readOwnLine(line)
    if (kept) clips[String(id)] = kept
  }
  return { hook: readOwnLine(own?.hook), outro: readOwnLine(own?.outro), clips }
}

function tidyName(name, fallback = 'Untitled video') {
  const clean = String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME)
  return clean || fallback
}

/** A name nobody else is using, so two videos are never impossible to tell apart. */
function freeName(wanted) {
  const taken = new Set(listProjects().map((p) => p.name.toLowerCase()))
  const base = tidyName(wanted)
  if (!taken.has(base.toLowerCase())) return base
  for (let n = 2; n < 500; n++) {
    const tried = `${base} ${n}`
    if (!taken.has(tried.toLowerCase())) return tried
  }
  return `${base} ${Date.now()}`
}

/**
 * The pasted ranking, read back off the disk. Anything that is not a usable entry is
 * dropped rather than trusted: a half-written card would put a blank number on a video.
 */
function readEntries(entries) {
  if (!Array.isArray(entries)) return []
  return entries
    .filter((e) => e && Number.isFinite(Number(e.rank)))
    .map((e, i) => ({
      id: String(e.id || randomUUID()),
      rank: Number(e.rank),
      order: Number.isFinite(Number(e.order)) ? Number(e.order) : i,
      title: String(e.title ?? ''),
      fact: String(e.fact ?? ''),
      clipId: e.clipId ? String(e.clipId) : null,
    }))
}

/**
 * Which moment the cold open shows, read back off the disk. A clip that is no longer in
 * the video simply means "the opening", which is what it meant before this existed.
 */
function readIntroFrom(from) {
  const clipId = String(from?.clipId ?? '')
  const at = Number(from?.at)
  if (!clipId || !Number.isFinite(at) || at < 0) return null
  return { clipId, at }
}

/**
 * The meme stingers dropped on a video, read back off the disk.
 *
 * A hit names a SOUND and a CLIP, so both are checked: the sound against the list this app
 * actually keeps (a name it does not know is dropped, not passed on to ffmpeg), and the
 * clip only for being a plausible id - a hit whose clip has since gone is left alone here
 * and quietly ignored by `placeMemes` on the page, which is where that decision belongs.
 */
function readMemes(memes) {
  if (!Array.isArray(memes)) return []
  return memes
    .filter((hit) => hit && isMemeName(hit.sound) && hit.clipId)
    .slice(0, 12)
    .map((hit) => ({
      id: String(hit.id || randomUUID()),
      sound: String(hit.sound),
      clipId: String(hit.clipId),
      at: Math.max(0, Number(hit.at) || 0),
      volume: Math.max(0, Math.min(2, Number(hit.volume ?? 1) || 0)),
    }))
}

/**
 * The clip brought in for the cold open - the one that plays under the hook and is never
 * seen again - read back off the disk.
 *
 * It names a FILE, so every field is checked rather than trusted, exactly as the brought-in
 * recordings are. Anything that is not a usable clip comes back as "no opening clip", which
 * is how every video behaved before this existed. It never carries words or a number: it is
 * in no countdown, and a number on it would turn up on the side list.
 */
function readIntroClip(clip) {
  if (!clip || typeof clip !== 'object') return null
  const file = path.basename(String(clip.file ?? ''))
  const duration = Number(clip.duration)
  if (!file || file === '.' || !(duration > 0)) return null

  const asked = Number(clip.trimStart)
  const from = Number.isFinite(asked) ? Math.min(Math.max(0, asked), duration) : 0
  const wanted = Number(clip.trimEnd)
  const to = Number.isFinite(wanted) ? Math.min(Math.max(from, wanted), duration) : duration
  return {
    id: String(clip.id ?? '').replace(/[^a-zA-Z0-9-]/g, '') || path.basename(file, path.extname(file)),
    file,
    name: String(clip.name ?? file),
    duration,
    width: Number(clip.width) || 0,
    height: Number(clip.height) || 0,
    hasAudio: Boolean(clip.hasAudio),
    videoCodec: clip.videoCodec ? String(clip.videoCodec) : undefined,
    trimStart: from,
    // A clip trimmed down to nothing would leave the cold open with no picture at all.
    trimEnd: to - from >= 0.1 ? to : Math.min(duration, from + 0.1),
    caption: '',
    label: '',
    rank: null,
  }
}

/** Fill in anything a project saved before an option existed is missing. */
function whole(saved, id) {
  const now = new Date().toISOString()
  return {
    id: String(saved?.id || id),
    name: tidyName(saved?.name),
    createdAt: saved?.createdAt || now,
    updatedAt: saved?.updatedAt || now,
    clips: Array.isArray(saved?.clips) ? saved.clips : [],
    title: String(saved?.title ?? ''),
    titleColors: saved?.titleColors && typeof saved.titleColors === 'object' ? saved.titleColors : {},
    subtitle: String(saved?.subtitle ?? ''),
    strapline: String(saved?.strapline ?? ''),
    voiceHook: String(saved?.voiceHook ?? ''),
    voiceOutro: String(saved?.voiceOutro ?? ''),
    voiceOwn: readOwnVoice(saved?.voiceOwn),
    introFrom: readIntroFrom(saved?.introFrom),
    // The extra clip the cold open plays, if one was brought in. It sits outside `clips`,
    // so nothing that counts or numbers clips has ever had to learn about it.
    introClip: readIntroClip(saved?.introClip),
    memes: readMemes(saved?.memes),
    music: saved?.music ?? null,
    rankMode: saved?.rankMode === 'clip' ? 'clip' : 'position',
    // The pasted ranking. A video saved before the paste box existed comes back with an
    // empty list, which is exactly how it behaved then: clips carry their own words.
    entries: readEntries(saved?.entries),
    pasteText: String(saved?.pasteText ?? ''),
    sortByRank: saved?.sortByRank !== false,
    style: withDefaults(saved?.style),
    // Old projects painted every chosen word one colour. The page reads this across.
    highlightedWords: Array.isArray(saved?.highlightedWords) ? saved.highlightedWords : undefined,
  }
}

/** The short version for the list screen - never the whole clip list. */
function card(project) {
  const clips = project.clips ?? []
  const seconds = clips.reduce(
    (total, c) => total + Math.max(0, Number(c?.trimEnd ?? 0) - Number(c?.trimStart ?? 0)),
    0,
  )
  return {
    id: project.id,
    name: project.name,
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
    clipCount: clips.length,
    seconds,
    title: project.title ?? '',
    // The first clip's thumbnail stands in for the whole video on the list screen.
    cover: clips[0]?.id ?? null,
  }
}

// --- the list -----------------------------------------------------------------

export function listProjects() {
  const dir = folder()
  const cards = []
  for (const name of readdirSync(dir)) {
    if (!name.endsWith('.json') || name.startsWith('.')) continue
    const saved = readJson(path.join(dir, name), null)
    if (!saved) continue                          // a damaged file is skipped, never fatal
    cards.push(card(whole(saved, path.basename(name, '.json'))))
  }
  // Most recently worked on first - that is nearly always the one being opened.
  return cards.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))
}

export function readProject(id) {
  const file = fileFor(id)
  if (!existsSync(file)) throw new Error('NO_PROJECT')
  return whole(readJson(file, null) ?? {}, id)
}

export function writeProject(id, incoming) {
  const file = fileFor(id)
  if (!existsSync(file)) throw new Error('NO_PROJECT')
  const before = whole(readJson(file, null) ?? {}, id)
  const next = whole({
    ...before,
    ...incoming,
    id: before.id,
    // The name is changed by renaming, not by the autosave, so a stale page cannot
    // put an old name back over one you have just typed.
    name: before.name,
    createdAt: before.createdAt,
    updatedAt: new Date().toISOString(),
  }, id)
  writeJson(file, next)
  return card(next)
}

export function createProject({
  name, style, title, titleColors, subtitle, strapline, voiceHook, voiceOutro,
  voiceOwn, clips, entries, pasteText, sortByRank, introFrom, introClip, memes,
} = {}) {
  const now = new Date().toISOString()
  const project = whole({
    id: randomUUID(),
    name: freeName(name || 'Untitled video'),
    createdAt: now,
    updatedAt: now,
    // A new video starts from the look you were last using, unless a saved look was picked.
    style: style ?? loadStyle(),
    title: title ?? '',
    titleColors: titleColors ?? {},
    subtitle: subtitle ?? '',
    strapline: strapline ?? '',
    voiceHook: voiceHook ?? '',
    voiceOutro: voiceOutro ?? '',
    voiceOwn: readOwnVoice(voiceOwn),
    introFrom: readIntroFrom(introFrom),
    introClip: readIntroClip(introClip),
    memes: readMemes(memes),
    clips: Array.isArray(clips) ? clips : [],
    entries: entries ?? [],
    pasteText: pasteText ?? '',
    sortByRank: sortByRank !== false,
  })
  writeJson(fileFor(project.id), project)
  return project
}

export function renameProject(id, name) {
  const project = readProject(id)
  const wanted = tidyName(name, project.name)
  // Renaming to the name it already has must not turn into "My video 2".
  const next = {
    ...project,
    name: wanted.toLowerCase() === project.name.toLowerCase() ? project.name : freeName(wanted),
    updatedAt: new Date().toISOString(),
  }
  writeJson(fileFor(id), next)
  return card(next)
}

export function copyProject(id) {
  const project = readProject(id)
  // The clips are shared with the original rather than copied on disk: deleting either
  // video checks every other one before it removes a file, so neither can break the other.
  const copy = createProject({
    name: `${project.name} copy`,
    style: project.style,
    title: project.title,
    titleColors: project.titleColors,
    subtitle: project.subtitle,
    strapline: project.strapline,
    voiceHook: project.voiceHook,
    voiceOutro: project.voiceOutro,
    voiceOwn: project.voiceOwn,
    introFrom: project.introFrom,
    // The copy shares the opening clip's file too, on the same terms as the countdown's.
    introClip: project.introClip,
    // The stingers come too - they point at the same clips, which the copy also shares.
    memes: project.memes,
    clips: project.clips,
    // The copy keeps the ranking. Its clips are the same files, so the cards still point
    // at something real.
    entries: project.entries,
    pasteText: project.pasteText,
    sortByRank: project.sortByRank,
  })
  const withMusic = { ...copy, music: project.music, rankMode: project.rankMode }
  writeJson(fileFor(copy.id), withMusic)
  return card(withMusic)
}

/**
 * Throw a video away, and with it any clip or music file no OTHER video is using.
 * The finished MP4s in the output folder are yours and are never touched.
 */
export function deleteProject(id) {
  const going = readProject(id)
  const file = fileFor(id)

  const stillWanted = new Set()
  for (const other of listProjects()) {
    if (other.id === going.id) continue
    const project = readProject(other.id)
    for (const clip of [...(project.clips ?? []), project.introClip]) {
      if (clip?.file) stillWanted.add(String(clip.file))
    }
    if (project.music?.file) stillWanted.add(String(project.music.file))
    for (const line of ownLinesOf(project)) stillWanted.add(line.sound)
  }

  for (const clip of [...(going.clips ?? []), going.introClip]) {
    if (!clip?.file || stillWanted.has(String(clip.file))) continue
    remove(path.join(MEDIA_DIR, path.basename(String(clip.file))))
    if (clip.id) remove(path.join(THUMB_DIR, `${path.basename(String(clip.id))}.jpg`))
  }
  if (going.music?.file && !stillWanted.has(String(going.music.file))) {
    remove(path.join(MUSIC_DIR, path.basename(String(going.music.file))))
  }
  // The speech brought in for this video. Same rule as the clips: gone with the video, unless
  // another video is using the very same recording (which duplicating a video makes normal).
  for (const line of ownLinesOf(going)) {
    if (!stillWanted.has(line.sound)) remove(path.join(VOICE_DIR, path.basename(line.sound)))
  }

  remove(file)
  return listProjects()
}

/** Every recording brought in for one video: the hook, each clip's, and the closing line. */
function ownLinesOf(project) {
  const own = project?.voiceOwn ?? {}
  return [own.hook, own.outro, ...Object.values(own.clips ?? {})].filter((line) => line?.sound)
}

function remove(file) {
  if (!existsSync(file)) return
  try { unlinkSync(file) } catch { /* in use by something else; leaving it costs nothing */ }
}

// --- the one project that existed before this screen did -----------------------

/**
 * Bring the old single saved project across the first time the app starts with this
 * screen in it, so nobody loses the video they were in the middle of. The old
 * data/project.json is READ and left exactly where it is.
 */
export function bringOldProjectAcross() {
  folder()
  if (existsSync(MIGRATED_FILE)) return null
  const old = readJson(LEGACY_FILE, null)
  if (!old || !Array.isArray(old.clips) || old.clips.length === 0) {
    // Nothing worth keeping. Note that we looked, so an empty old file is not re-read
    // every single launch.
    writeJson(MIGRATED_FILE, { at: new Date().toISOString(), broughtAcross: null })
    return null
  }

  const name = tidyName(String(old.title || '').replace(/\s+/g, ' ').trim(), 'My first video')
  const project = createProject({
    name,
    style: loadStyle(),
    title: old.title ?? '',
    titleColors: old.titleColors ?? {},
    subtitle: old.subtitle ?? '',
    strapline: old.strapline ?? '',
    voiceHook: old.voiceHook ?? '',
    voiceOutro: old.voiceOutro ?? '',
    voiceOwn: readOwnVoice(null),
    clips: old.clips,
  })
  const filled = { ...project, music: old.music ?? null, rankMode: old.rankMode ?? 'position' }
  if (old.highlightedWords) filled.highlightedWords = old.highlightedWords
  writeJson(fileFor(project.id), filled)
  writeJson(MIGRATED_FILE, { at: new Date().toISOString(), broughtAcross: project.id, from: 'data/project.json' })
  return card(filled)
}

export { DEFAULT_STYLE }
