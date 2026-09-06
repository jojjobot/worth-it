// The small engine behind the page. It talks to ffmpeg and saves your settings.
// Nothing here reaches the internet.
import express from 'express'
import multer from 'multer'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { existsSync, unlinkSync } from 'node:fs'
import { spawn } from 'node:child_process'

import { findFfmpeg, installHelp } from './ffmpeg.js'
import { MEDIA_DIR, THUMB_DIR, OUTPUT_DIR, ensureFolders } from './paths.js'
import { inspect, makeThumbnail } from './probe.js'
import { loadStyle, saveStyle, loadProject, saveProject, DEFAULT_STYLE } from './store.js'
import { friendly } from './errors.js'
import { startRender } from './render.js'
import { convertToH264 } from './convert.js'
import { createJob, getJob, updateJob, setCancel, forgetOldJobs } from './jobs.js'

const PORT = 5190
const ALLOWED = new Set(['.mp4', '.mov', '.webm', '.m4v'])

ensureFolders()

const app = express()
app.use(express.json({ limit: '25mb' }))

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

// Serving the clip itself, so the preview can play and scrub it.
app.use('/api/media', express.static(MEDIA_DIR, { acceptRanges: true, maxAge: 0 }))

// --- saved settings -----------------------------------------------------------
app.get('/api/style', (_req, res) => res.json(loadStyle()))
app.put('/api/style', (req, res) => { saveStyle(req.body); res.json({ ok: true }) })
app.get('/api/style/defaults', (_req, res) => res.json(DEFAULT_STYLE))

app.get('/api/project', (_req, res) => res.json(loadProject()))
app.put('/api/project', (req, res) => { saveProject(req.body); res.json({ ok: true }) })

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

app.get('/api/render/:id', (req, res) => {
  const job = getJob(req.params.id)
  if (!job) return res.status(404).json(friendly('NO_JOB'))
  res.json({ id: job.id, status: job.status, percent: job.percent, file: job.file, message: job.message })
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
