// The engine: says whether ffmpeg is here, remembers your settings, serves the
// silhouettes, holds your sound files and makes the video.
import express from 'express'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { findFfmpeg, installHelp } from './ffmpeg.js'
import { listSilhouettes, SILHOUETTES } from './silhouettes.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const DATA = path.join(ROOT, 'data')
const SETTINGS = path.join(DATA, 'settings.json')
const PORT = 5193

/**
 * Everything the page remembers between sessions. A settings file saved before a newer
 * option existed still comes back with that option's default rather than `undefined`.
 */
const DEFAULTS = {
  paste: '',
  background: '#0b0d12',
  objectColor: '#3ec5ff',
  fontSize: 46,
  duration: 25,
  musicDb: -18,
}

/** What the page may set, and the range each number is held to. Colours must be #rrggbb. */
const RULES = {
  paste: (v) => typeof v === 'string' && v.length < 20000,
  background: (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v),
  objectColor: (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v),
  fontSize: (v) => Number.isFinite(v) && v >= 20 && v <= 110,
  duration: (v) => Number.isFinite(v) && v >= 5 && v <= 180,
  musicDb: (v) => Number.isFinite(v) && v >= -40 && v <= 0,
}

function loadSettings() {
  try {
    return { ...DEFAULTS, ...JSON.parse(readFileSync(SETTINGS, 'utf8')) }
  } catch {
    return { ...DEFAULTS }
  }
}

/** Written to a side file first and then swapped in, so a crash mid-write cannot blank it. */
function saveSettings(next) {
  mkdirSync(DATA, { recursive: true })
  const tmp = SETTINGS + '.tmp'
  writeFileSync(tmp, JSON.stringify(next, null, 2))
  renameSync(tmp, SETTINGS)
}

const app = express()
app.use(express.json({ limit: '1mb' }))

app.get('/api/health', (_req, res) => {
  const ff = findFfmpeg({ refresh: true })
  res.json({ ok: true, ffmpeg: ff.ok, help: ff.ok ? null : installHelp() })
})

app.get('/api/settings', (_req, res) => res.json(loadSettings()))

app.put('/api/settings', (req, res) => {
  const body = req.body && typeof req.body === 'object' ? req.body : {}
  const next = { ...loadSettings() }
  // Only keys the app knows about are kept - nothing else gets written to disk.
  for (const [key, ok] of Object.entries(RULES)) {
    if (key in body && ok(body[key])) next[key] = body[key]
  }
  try {
    saveSettings(next)
    res.json(next)
  } catch {
    res.status(500).json({ error: 'Your settings could not be saved. Check the scale-maker folder is not read-only.' })
  }
})

app.get('/api/silhouettes', (_req, res) => res.json(listSilhouettes()))

// The pictures themselves. Open to any origin: the renderer draws them as a CSS mask, and
// a mask image from another address is only allowed when the file says so.
app.use('/api/silhouettes/file', (_req, res, next) => { res.set('Access-Control-Allow-Origin', '*'); next() },
  express.static(SILHOUETTES, { fallthrough: false }))

// The launcher asks the engine to stop itself when clearing up after a badly closed window.
app.post('/api/stop', (_req, res) => {
  res.json({ ok: true })
  setTimeout(() => process.exit(0), 100)
})

// Anything unexpected becomes a sentence, never a stack trace.
app.use((_err, _req, res, _next) => {
  res.status(500).json({ error: 'Something went wrong in the engine. Close the black window and start the app again.' })
})

if (!existsSync(DATA)) mkdirSync(DATA, { recursive: true })
app.listen(PORT, '127.0.0.1', () => console.log(`Engine ready on port ${PORT}.`))
