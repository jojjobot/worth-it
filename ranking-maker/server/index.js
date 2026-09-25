// The small engine behind the page. It talks to ffmpeg and saves your settings.
// Nothing here reaches the internet.
import express from 'express'
import multer from 'multer'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { existsSync, readdirSync, statSync, unlinkSync } from 'node:fs'
import { spawn } from 'node:child_process'

import { findFfmpeg, installHelp } from './ffmpeg.js'
import { MEDIA_DIR, THUMB_DIR, MUSIC_DIR, APART_DIR, OUTPUT_DIR, TMP_DIR, VOICE_DIR, ensureFolders } from './paths.js'
import { inspect, makeThumbnail } from './probe.js'
import {
  loadStyle, saveStyle, DEFAULT_STYLE,
  loadTemplates, saveTemplate, deleteTemplate,
} from './store.js'
import {
  listProjects, readProject, writeProject, createProject,
  renameProject, copyProject, deleteProject, bringOldProjectAcross,
} from './projects.js'
import { friendly } from './errors.js'
import { startRender } from './render.js'
import { convertToH264 } from './convert.js'
import { findBand, coverPreview, measureCover } from './subtitles.js'
import { lookThrough, cutUp, adopt } from './takeapart.js'
import { ensureSfx, isSfxName, SFX_NAMES } from './sfx.js'
import { ensureMeme, isMemeName, listMemes, memePath, MEMES } from './memes.js'
import { bringInOwnLine, isOwnSound, ownPath, MAX_OWN_SECONDS, OWN_AUDIO } from './voice.js'
import { keyStatus, saveKey, forgetKey, searchTikTok, WHEN, WANTED } from './tiktok.js'
import { createJob, getJob, updateJob, setCancel, forgetOldJobs } from './jobs.js'

const PORT = 5190
const ALLOWED = new Set(['.mp4', '.mov', '.webm', '.m4v'])
const ALLOWED_MUSIC = new Set(['.mp3', '.m4a', '.wav', '.ogg', '.aac', '.flac'])

ensureFolders()
// If this computer has the one video from before this app kept a list of them, it becomes
// the first entry in that list. Nothing is deleted either way.
try {
  const brought = bringOldProjectAcross()
  if (brought) console.log(`[engine] your last video is now saved as "${brought.name}"`)
} catch (err) {
  console.error('[engine] could not bring the old project across', err)
}

const app = express()
// The page posts the overlays as pictures, and a cold open is one more picture per frame
// on top of those - so the ceiling is generous. It is all local; nothing leaves the machine.
app.use(express.json({ limit: '96mb' }))

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, MEDIA_DIR),
    filename: (_req, file, cb) => cb(null, `${randomUUID()}${path.extname(file.originalname).toLowerCase()}`),
  }),
  limits: { fileSize: 4 * 1024 * 1024 * 1024 }, // 4 GB per clip is plenty
})

// --- is everything installed? -------------------------------------------------
app.get('/api/health', (_req, res) => {
  const ff = findFfmpeg({ refresh: true })
  res.json({ ...ff, help: ff.ok ? null : installHelp() })
})

// Only the launcher asks for this, and only to clear up an engine left behind by a window
// that was closed badly. A page that has gone while the engine still holds its port is what
// makes the app look broken for ever, because the shortcut then believes it is running.
// The server only ever listens on 127.0.0.1, so nothing off this computer can reach it.
app.post('/api/stop', (_req, res) => {
  res.json({ ok: true })
  setTimeout(() => process.exit(0), 50)
})

// --- clips --------------------------------------------------------------------
app.post('/api/clips', upload.array('files'), async (req, res) => {
  const ff = findFfmpeg()
  if (!ff.ok) return res.status(503).json(friendly('NO_FFMPEG'))

  const added = []
  const rejected = []
  for (const file of req.files ?? []) {
    const ext = path.extname(file.filename).toLowerCase()
    try {
      if (!ALLOWED.has(ext)) throw new Error('UNSUPPORTED_TYPE')
      const info = await inspect(file.path)
      const id = path.basename(file.filename, ext)
      await makeThumbnail(file.path, id, info.duration)
      added.push({
        id,
        file: file.filename,
        name: file.originalname,
        ...info,
        trimStart: 0,
        trimEnd: info.duration,
      })
    } catch (err) {
      try { unlinkSync(file.path) } catch { /* already gone */ }
      rejected.push({ name: file.originalname, ...friendly(err) })
    }
  }
  res.json({ added, rejected })
})

app.delete('/api/clips/:id', (req, res) => {
  const id = path.basename(req.params.id)
  for (const dir of [MEDIA_DIR, THUMB_DIR]) {
    for (const ext of [...ALLOWED, '.jpg']) {
      const p = path.join(dir, id + ext)
      if (existsSync(p)) { try { unlinkSync(p) } catch { /* in use, leave it */ } }
    }
  }
  res.json({ ok: true })
})

// Some clips (usually HEVC from a phone or a downloader) import and export perfectly
// but cannot be DISPLAYED by the browser. This re-saves one in a format it can show.
app.post('/api/clips/:id/convert', async (req, res, next) => {
  try {
    if (!findFfmpeg().ok) return res.status(503).json(friendly('NO_FFMPEG'))
    res.json(await convertToH264(String(req.body?.file || '')))
  } catch (err) {
    next(err)
  }
})

// Has somebody burned subtitles into this clip, and if so, where are they? The answer may
// well be "nothing obvious" - the page then asks you to drag the band over them yourself.
app.post('/api/clips/:id/subtitles', async (req, res, next) => {
  try {
    if (!findFfmpeg().ok) return res.status(503).json(friendly('NO_FFMPEG'))
    const file = path.join(MEDIA_DIR, path.basename(String(req.body?.file || '')))
    if (!existsSync(file)) return res.status(404).json(friendly('CLIP_MISSING'))
    const band = await findBand(file, { from: Number(req.body?.from), to: Number(req.body?.to) })
    res.json({ band })
  } catch (err) {
    next(err)
  }
})

// Taking the writing OUT is real image work - erosions, a letter mask, the picture crept
// into the letters - and a browser has no way to run any of it. So the only honest preview
// is a still made by the very thing that will make the video: one frame of the band, as it
// arrived and as it will be, one above the other.
app.post('/api/clips/:id/cover-preview', async (req, res, next) => {
  try {
    if (!findFfmpeg().ok) return res.status(503).json(friendly('NO_FFMPEG'))
    const file = path.join(MEDIA_DIR, path.basename(String(req.body?.file || '')))
    if (!existsSync(file)) return res.status(404).json(friendly('CLIP_MISSING'))

    const id = path.basename(req.params.id)
    // One picture per clip, overwritten each time, named so the browser cannot serve a
    // stale one back after the band has been moved.
    const name = `${id}-cover-${Date.now().toString(36)}.png`
    await coverPreview(file, req.body?.cover, Number(req.body?.at) || 0, path.join(TMP_DIR, name))
    for (const old of readdirSync(TMP_DIR)) {
      if (old.startsWith(`${id}-cover-`) && old !== name) {
        try { unlinkSync(path.join(TMP_DIR, old)) } catch { /* in use, leave it */ }
      }
    }

    // Only worth measuring for the mode that can be defeated by a busy picture.
    let measured = null
    if (req.body?.cover?.mode === 'clean') {
      try {
        measured = await measureCover(file, req.body.cover, {
          from: Number(req.body?.from) || 0,
          to: Number(req.body?.to) || 0,
        })
      } catch { /* the picture is still worth showing without the numbers */ }
    }
    res.json({
      picture: name,
      covered: measured?.covered ?? null,
      spread: measured?.spread ?? null,
      tooBusy: measured?.tooMuch ?? false,
    })
  } catch (err) {
    next(err)
  }
})

// Those stills. They live in the same throwaway folder the render uses for its overlays.
app.use('/api/preview', express.static(TMP_DIR, { maxAge: 0 }))

// Serving the clip itself, so the preview can play and scrub it.
app.use('/api/media', express.static(MEDIA_DIR, { acceptRanges: true, maxAge: 0 }))

// --- taking a finished video apart --------------------------------------------
// Drop in a ranking video somebody already made and get the clips back out of it: the app
// works out which part of the screen is picture rather than painted-on writing, finds every
// cut, and saves each piece as its own file.
const uploadApart = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, APART_DIR),
    filename: (_req, file, cb) => cb(null, `${randomUUID()}${path.extname(file.originalname).toLowerCase()}`),
  }),
  limits: { fileSize: 4 * 1024 * 1024 * 1024 },
})

app.post('/api/apart', uploadApart.single('file'), (req, res) => {
  if (!findFfmpeg().ok) return res.status(503).json(friendly('NO_FFMPEG'))
  if (!req.file) return res.status(400).json(friendly('NOT_A_VIDEO_FILE'))
  if (!ALLOWED.has(path.extname(req.file.filename).toLowerCase())) {
    try { unlinkSync(req.file.path) } catch { /* already gone */ }
    return res.status(400).json(friendly('UNSUPPORTED_TYPE'))
  }

  // Looking through a whole video takes a while, so it runs as a job with a progress bar.
  const id = createJob()
  lookThrough(req.file.path, (percent) => updateJob(id, { percent }))
    .then((result) => updateJob(id, { status: 'done', percent: 100, result }))
    .catch((err) => updateJob(id, { status: 'failed', message: friendly(err).message }))
    .finally(forgetOldJobs)

  res.json({ file: req.file.filename, name: req.file.originalname, job: id })
})

app.post('/api/apart/cut', (req, res) => {
  if (!findFfmpeg().ok) return res.status(503).json(friendly('NO_FFMPEG'))
  const id = createJob()
  try {
    const { promise, cancel } = cutUp(req.body ?? {}, (percent) => updateJob(id, { percent }))
    setCancel(id, cancel)
    promise
      .then((result) => updateJob(id, { status: 'done', percent: 100, result }))
      .catch((err) => updateJob(id, {
        status: err.message === 'CANCELLED' ? 'cancelled' : 'failed',
        message: err.message === 'CANCELLED' ? 'You stopped it.' : friendly(err).message,
      }))
      .finally(forgetOldJobs)
    res.json({ job: id })
  } catch (err) {
    updateJob(id, { status: 'failed', message: friendly(err).message })
    res.status(400).json({ job: id, ...friendly(err) })
  }
})

// Put the clips that were just cut out into the video being made.
app.post('/api/apart/add', async (req, res, next) => {
  try {
    const room = Math.max(0, Math.min(10, Number(req.body?.room ?? 10)))
    res.json(await adopt(Array.isArray(req.body?.clips) ? req.body.clips : [], room))
  } catch (err) {
    res.status(400).json(friendly(err))
  }
})

// The dropped-in video is only needed while it is being taken apart.
app.delete('/api/apart/:file', (req, res) => {
  const base = path.basename(String(req.params.file))
  for (const name of [base, `${path.basename(base, path.extname(base))}-ghost.png`]) {
    const file = path.join(APART_DIR, name)
    if (existsSync(file)) { try { unlinkSync(file) } catch { /* in use, leave it */ } }
  }
  res.json({ ok: true })
})

// How a long-running job is getting on. Used by both looking through and cutting up.
app.get('/api/job/:id', (req, res) => {
  const job = getJob(req.params.id)
  if (!job) return res.status(404).json(friendly('NO_JOB'))
  res.json({
    id: job.id,
    status: job.status,
    percent: job.percent,
    result: job.result ?? null,
    message: job.message,
  })
})

// --- the background track -----------------------------------------------------
const uploadMusic = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, MUSIC_DIR),
    filename: (_req, file, cb) => cb(null, `${randomUUID()}${path.extname(file.originalname).toLowerCase()}`),
  }),
  limits: { fileSize: 200 * 1024 * 1024 },
})

app.post('/api/music', uploadMusic.single('file'), async (req, res, next) => {
  try {
    if (!findFfmpeg().ok) return res.status(503).json(friendly('NO_FFMPEG'))
    if (!req.file) return res.status(400).json(friendly('NO_MUSIC_FILE'))

    const ext = path.extname(req.file.filename).toLowerCase()
    try {
      if (!ALLOWED_MUSIC.has(ext)) throw new Error('BAD_MUSIC')
      // A picture is optional in a music file, so this only asks how long it is.
      const { duration } = await inspect(req.file.path, { audioOnly: true })
      res.json({ file: req.file.filename, name: req.file.originalname, duration })
    } catch (err) {
      try { unlinkSync(req.file.path) } catch { /* already gone */ }
      res.status(400).json(friendly(err?.message === 'BAD_MUSIC' ? 'BAD_MUSIC' : err))
    }
  } catch (err) {
    next(err)
  }
})

app.delete('/api/music/:file', (req, res) => {
  const file = path.join(MUSIC_DIR, path.basename(req.params.file))
  if (existsSync(file)) { try { unlinkSync(file) } catch { /* in use, leave it */ } }
  res.json({ ok: true })
})

// --- the little sound on each cut ---------------------------------------------
// Made by ffmpeg the first time it is asked for, then kept. The page plays this exact
// file in the preview, so what you hear there is what lands in the MP4.
app.get('/api/sfx', (_req, res) => res.json({ names: SFX_NAMES }))

app.get('/api/sfx/:name', async (req, res, next) => {
  try {
    // The page asks for "whoosh.wav" so the browser gets a sensible file type back.
    const name = String(req.params.name).replace(/\.wav$/i, '')
    if (!isSfxName(name)) return res.status(404).json(friendly('UNKNOWN_SOUND'))
    if (!findFfmpeg().ok) return res.status(503).json(friendly('NO_FFMPEG'))
    const file = await ensureSfx(name)
    res.sendFile(file)
  } catch (err) {
    next(err)
  }
})

// --- the meme sounds ----------------------------------------------------------
// The one part of this app that needs the internet, and only ever when asked. Each sound
// is fetched once from myinstants.com and kept in data/memes; from then on everything here
// works offline for ever, and the page plays the very file the render will use.
app.get('/api/memes', async (_req, res, next) => {
  try {
    res.json(await listMemes())
  } catch (err) {
    next(err)
  }
})

// Fetch whichever ones are missing. One press, never a debounce and never on page load:
// nothing in this app reaches the internet without somebody asking it to.
//
// Forty of them one after another is most of a minute of somebody watching a button say
// "Fetching them...", and nearly all of that time is spent waiting on the other end rather
// than doing anything. So a few are in the air at once - a FEW, because forty at once is
// how a site decides it is being scraped and starts refusing. Whichever ones come, come.
const AT_ONCE = 5

app.post('/api/memes', async (_req, res, next) => {
  try {
    let refused = null
    const queue = [...MEMES]
    const fetcher = async () => {
      for (let meme = queue.shift(); meme; meme = queue.shift()) {
        // One that will not come is not allowed to lose the thirty-nine that did.
        try { await ensureMeme(meme.name) } catch (err) { refused = refused ?? err }
      }
    }
    await Promise.all(Array.from({ length: AT_ONCE }, fetcher))
    const sounds = await listMemes()
    if (refused && !sounds.some((sound) => sound.ready)) {
      return res.status(503).json(friendly(refused))
    }
    res.json(sounds)
  } catch (err) {
    next(err)
  }
})

app.get('/api/memes/:name', async (req, res, next) => {
  try {
    // Asked for as "vine-boom.mp3", so the browser gets a sensible file type back.
    const name = String(req.params.name).replace(/\.mp3$/i, '')
    if (!isMemeName(name)) return res.status(404).json(friendly('UNKNOWN_MEME'))
    await ensureMeme(name)
    res.sendFile(memePath(name))
  } catch (err) {
    next(err)
  }
})

// --- finding TikToks to use --------------------------------------------------------
// The second thing here that needs the internet, and the only one that can cost money:
// every search is one ScrapeCreators credit. So it happens on a press and nothing else,
// and an answer is kept for a few hours so the same search twice costs nothing.
// See server/tiktok.js for why this is ScrapeCreators and not TikTok itself.
app.get('/api/tiktok/key', (_req, res) => res.json({ ...keyStatus(), when: WHEN, wanted: WANTED }))

app.put('/api/tiktok/key', (req, res) => {
  try {
    res.json(saveKey(req.body?.key))
  } catch (err) {
    res.status(400).json(friendly(err))
  }
})

app.delete('/api/tiktok/key', (_req, res) => res.json(forgetKey()))

app.post('/api/tiktok/search', async (req, res) => {
  try {
    res.json(await searchTikTok({
      query: req.body?.query,
      when: req.body?.when,
      fresh: req.body?.fresh === true,
    }))
  } catch (err) {
    if (!err?.code) console.error('[engine] tiktok search', err)
    else if (err.detail) console.log('[engine] tiktok search:', err.code, err.detail)
    const status = err?.code === 'NO_SEARCH_KEY' || err?.code?.startsWith?.('SEARCH_TOO') ? 400 : 502
    res.status(status).json(friendly(err))
  }
})

// --- the spoken lines ---------------------------------------------------------
// This app no longer speaks. There is no voice to report, no line to say and no key to
// keep: every line is a file the user made somewhere else and brought in, which is what
// the routes below are for. See server/voice.js for why.

// --- lines you recorded somewhere else ----------------------------------------------------
// Made in ElevenLabs, or anywhere else, downloaded, and dropped in here. The file is re-made
// at the app's own loudness on the way in (voice.js), so an imported line and a spoken one
// behave identically from that point on - same folder, same serving, same ducking.
const uploadOwnVoice = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, TMP_DIR),
    filename: (_req, file, cb) => cb(null, `${randomUUID()}${path.extname(file.originalname).toLowerCase()}`),
  }),
  limits: { fileSize: 60 * 1024 * 1024 }, // a spoken line is seconds long; this is generous
})

app.post('/api/voice/own', uploadOwnVoice.array('files'), async (req, res, next) => {
  try {
    if (!findFfmpeg().ok) return res.status(503).json(friendly('NO_FFMPEG'))
    const files = req.files ?? []
    if (!files.length) return res.status(400).json(friendly('NO_RECORDING'))

    const added = []
    const rejected = []
    for (const file of files) {
      try {
        if (!OWN_AUDIO.has(path.extname(file.filename).toLowerCase())) throw new Error('BAD_RECORDING')
        const { sound, seconds } = await bringInOwnLine(file.path)
        if (seconds > MAX_OWN_SECONDS) {
          try { unlinkSync(ownPath(sound)) } catch { /* already gone */ }
          throw new Error('LONG_RECORDING')
        }
        added.push({ sound, seconds, name: file.originalname })
      } catch (err) {
        rejected.push({ name: file.originalname, message: friendly(err).message })
      } finally {
        try { unlinkSync(file.path) } catch { /* the scratch copy is no loss */ }
      }
    }

    res.json({ added, rejected })
  } catch (err) {
    next(err)
  }
})

/** Throw one away again. Only ever a file this app made from an import. */
app.delete('/api/voice/own/:file', (req, res) => {
  const name = path.basename(String(req.params.file))
  if (isOwnSound(name) && existsSync(ownPath(name))) {
    try { unlinkSync(ownPath(name)) } catch { /* in use, leave it */ }
  }
  res.json({ ok: true })
})

/** One brought-in line, for the preview to play - the very file the video will use. */
app.get('/api/voice/sound/:file', (req, res) => {
  const name = path.basename(String(req.params.file))
  if (!isOwnSound(name)) return res.status(404).json(friendly('NO_SOUND_FILE'))
  const file = path.join(VOICE_DIR, name)
  if (!existsSync(file)) return res.status(404).json(friendly('NO_SOUND_FILE'))
  res.sendFile(file)
})

// --- saved settings -----------------------------------------------------------
app.get('/api/style', (_req, res) => res.json(loadStyle()))
app.put('/api/style', (req, res) => { saveStyle(req.body); res.json({ ok: true }) })
app.get('/api/style/defaults', (_req, res) => res.json(DEFAULT_STYLE))

// --- your videos --------------------------------------------------------------
// One file each under data/projects. The page opens on this list, so starting the next
// video no longer means losing the last one.
app.get('/api/projects', (_req, res) => res.json(listProjects()))

app.post('/api/projects', (req, res) => {
  try {
    res.json(createProject(req.body ?? {}))
  } catch (err) {
    res.status(400).json(friendly(err))
  }
})

app.get('/api/projects/:id', (req, res) => {
  try {
    res.json(readProject(req.params.id))
  } catch (err) {
    res.status(404).json(friendly(err))
  }
})

app.put('/api/projects/:id', (req, res) => {
  try {
    res.json(writeProject(req.params.id, req.body ?? {}))
  } catch (err) {
    res.status(404).json(friendly(err))
  }
})

app.patch('/api/projects/:id', (req, res) => {
  try {
    res.json(renameProject(req.params.id, req.body?.name))
  } catch (err) {
    res.status(404).json(friendly(err))
  }
})

app.post('/api/projects/:id/copy', (req, res) => {
  try {
    res.json(copyProject(req.params.id))
  } catch (err) {
    res.status(404).json(friendly(err))
  }
})

app.delete('/api/projects/:id', (req, res) => {
  try {
    res.json(deleteProject(req.params.id))
  } catch (err) {
    res.status(404).json(friendly(err))
  }
})

// --- saved looks --------------------------------------------------------------
app.get('/api/templates', (_req, res) => res.json(loadTemplates()))

app.post('/api/templates', (req, res) => {
  try {
    res.json(saveTemplate(req.body ?? {}))
  } catch (err) {
    res.status(400).json(friendly(err))
  }
})

app.delete('/api/templates/:id', (req, res) => {
  res.json(deleteTemplate(req.params.id))
})

// --- making the video ---------------------------------------------------------
app.post('/api/render', (req, res) => {
  if (!findFfmpeg().ok) return res.status(503).json(friendly('NO_FFMPEG'))

  const id = createJob()
  try {
    const { promise, cancel } = startRender(req.body ?? {}, (percent) => updateJob(id, { percent }))
    setCancel(id, cancel)
    promise
      .then((file) => updateJob(id, { status: 'done', percent: 100, file }))
      .catch((err) => {
        const { message } = friendly(err)
        updateJob(id, {
          status: err.message === 'CANCELLED' ? 'cancelled' : 'failed',
          message: err.message === 'CANCELLED' ? 'You stopped the render.' : message,
        })
      })
      .finally(forgetOldJobs)
    res.json({ id })
  } catch (err) {
    const { message } = friendly(err)
    updateJob(id, { status: 'failed', message })
    res.status(400).json({ id, ...friendly(err) })
  }
})

/** How big a finished file is, or null while there is not one yet. */
function fileSize(file) {
  try {
    return file ? statSync(file).size : null
  } catch {
    return null    // a file the user has already moved or deleted is not an error here
  }
}

app.get('/api/render/:id', (req, res) => {
  const job = getJob(req.params.id)
  if (!job) return res.status(404).json(friendly('NO_JOB'))
  res.json({
    id: job.id,
    status: job.status,
    percent: job.percent,
    file: job.file,
    bytes: fileSize(job.file),
    message: job.message,
  })
})

app.delete('/api/render/:id', (req, res) => {
  const job = getJob(req.params.id)
  if (job?.cancel) job.cancel()
  res.json({ ok: true })
})

// --- finished videos ----------------------------------------------------------
app.use('/api/output', express.static(OUTPUT_DIR, { acceptRanges: true }))

// Opens the output folder in Explorer / Finder with the video highlighted.
app.post('/api/reveal', (req, res) => {
  const file = path.resolve(String(req.body?.file || OUTPUT_DIR))
  if (!file.startsWith(OUTPUT_DIR)) return res.status(400).json(friendly('UNKNOWN'))
  try {
    if (process.platform === 'win32') spawn('explorer.exe', ['/select,', file], { detached: true }).unref()
    else if (process.platform === 'darwin') spawn('open', ['-R', file], { detached: true }).unref()
    else spawn('xdg-open', [OUTPUT_DIR], { detached: true }).unref()
    res.json({ ok: true })
  } catch {
    res.json({ ok: false })
  }
})

// Last line of defence: never send a stack trace to the page.
app.use((err, _req, res, _next) => {
  console.error('[engine]', err)
  res.status(500).json(friendly(err))
})

const server = app.listen(PORT, '127.0.0.1', () => {
  console.log(`[engine] ready on http://127.0.0.1:${PORT}`)
})

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.log('The app is already running in another window. Use that one, or close it first.')
  } else {
    console.log('The engine could not start. Close this window and try again.')
  }
  process.exit(1)
})
