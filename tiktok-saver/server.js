// A tiny local web server. You paste a link, it saves the video (MP4) or just the
// sound (MP3) onto this computer.
// No dependencies at all - plain Node, so there is nothing to install and nothing to build.
import http from 'node:http'
import { spawn, spawnSync } from 'node:child_process'
import {
  readFileSync, readdirSync, statSync, mkdirSync, existsSync, unlinkSync, createReadStream, renameSync, rmSync, copyFileSync,
} from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomUUID } from 'node:crypto'

import { findTools, installHelp } from './tools.js'

export const PORT = 5192

const ROOT = path.dirname(fileURLToPath(import.meta.url))
const OUT_DIR = path.join(ROOT, 'downloads')
const WORK_DIR = path.join(ROOT, '.working')   // each job downloads here first
mkdirSync(OUT_DIR, { recursive: true })
mkdirSync(WORK_DIR, { recursive: true })

const KEEP = ['.mp3', '.mp4', '.m4a', '.webm', '.mkv']
const TYPES = { '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mkv': 'video/x-matroska' }

/**
 * Is this link pointing back at this very app? Parsed rather than pattern-matched:
 * a template literal turns  into a backspace character, not a word boundary.
 */
function isOwnAddress(link) {
  try {
    const parsed = new URL(link)
    const host = parsed.hostname.replace(/^\[|\]$/g, '')
    const samePlace = host === 'localhost' || host === '127.0.0.1' || host === '::1'
    return samePlace && parsed.port === String(PORT)
  } catch {
    return false
  }
}

const jobs = new Map()   // id -> what is happening with one link
let updateState = { running: false, message: null, version: null }

/** The sites this downloads from change often; this pulls the newest downloader. */
function runUpdate() {
  if (updateState.running) return
  const { ytDlp } = findTools()
  if (!ytDlp) return
  updateState = { running: true, message: 'Updating...', version: null }

  const child = spawn(ytDlp, ['--update-to', 'nightly'], { windowsHide: true })
  let out = ''
  child.stdout.on('data', (c) => { out += String(c) })
  child.stderr.on('data', (c) => { out += String(c) })
  child.on('error', () => {
    updateState = { running: false, message: 'The update could not run. Check your internet and try again.', version: null }
  })
  child.on('close', () => {
    const already = /is up to date/i.test(out)
    const updated = /Updated yt-dlp to (\S+)/i.exec(out)
    updateState = {
      running: false,
      version: null,
      message: updated ? 'Updated. Try your link again.'
        : already ? 'Already up to date.'
        : 'The update did not finish. Check your internet and try again.',
    }
    findTools({ refresh: true })
  })
}

/** Ask the downloader what version it is. */
function downloaderVersion() {
  const { ytDlp } = findTools()
  if (!ytDlp) return null
  try {
    const r = spawnSync(ytDlp, ['--version'], { encoding: 'utf8', windowsHide: true })
    return r.status === 0 ? r.stdout.trim() : null
  } catch {
    return null
  }
}

// Does a video file carry a sound track? Asked of ffprobe once per file version,
// not on every poll - the page asks for this list several times a second.
const soundCache = new Map()   // name -> { key, sound }
function hasSound(file, info) {
  const key = `${info.size}:${info.mtimeMs}`
  const known = soundCache.get(file)
  if (known && known.key === key) return known.sound
  const { ffmpeg } = findTools()
  let sound = true   // cannot check -> do not cry wolf
  if (ffmpeg) {
    const probe = path.join(path.dirname(ffmpeg), process.platform === 'win32' ? 'ffprobe.exe' : 'ffprobe')
    if (existsSync(probe)) {
      const r = spawnSync(probe, ['-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=index', '-of', 'csv=p=0', path.join(OUT_DIR, file)],
        { encoding: 'utf8', windowsHide: true })
      if (r.status === 0) sound = r.stdout.trim() !== ''
    }
  }
  soundCache.set(file, { key, sound })
  return sound
}

function listFiles() {
  return readdirSync(OUT_DIR)
    .filter((f) => KEEP.includes(path.extname(f).toLowerCase()))
    .map((f) => {
      const info = statSync(path.join(OUT_DIR, f))
      return {
        name: f,
        size: info.size,
        at: info.mtimeMs,
        kind: path.extname(f).toLowerCase() === '.mp3' ? 'mp3' : 'mp4',
        sound: path.extname(f).toLowerCase() === '.mp3' ? true : hasSound(f, info),
      }
    })
    .sort((a, b) => b.at - a.at)
}

/**
 * Names that came off a caption can carry characters Windows and browsers handle
 * badly - full-width quotes, odd punctuation, emoji. Keep it readable, keep it safe.
 */
function tidyName(name) {
  const ext = path.extname(name)
  const base = path.basename(name, ext)
    .replace(/[＂“”‘’]/g, "'")   // full-width and curly quotes
    .replace(/[^\p{L}\p{N} \-_.,()\[\]&+']/gu, '')       // drop anything else exotic
    .replace(/\s+/g, ' ')
    .replace(/^[ .]+|[ .]+$/g, '')
    .slice(0, 120)
  return (base || 'download') + ext
}

/** Never overwrite a file you already have: "name.mp4" -> "name (2).mp4". */
function freeName(name) {
  const ext = path.extname(name)
  const base = path.basename(name, ext)
  let candidate = name
  let n = 2
  while (existsSync(path.join(OUT_DIR, candidate))) {
    candidate = `${base} (${n}).${ext.replace(/^\./, '')}`
    n += 1
  }
  return candidate
}

/**
 * Where a saved file came from, rebuilt from the id in [brackets] in its name:
 * all digits is a TikTok, eleven letters/digits/-/_ is a YouTube video.
 */
function linkFor(name) {
  const id = /\[([\w-]+)\]/.exec(name)
  if (!id) return null
  if (/^\d+$/.test(id[1])) return `https://www.tiktok.com/@/video/${id[1]}`
  if (/^[\w-]{11}$/.test(id[1])) return `https://www.youtube.com/watch?v=${id[1]}`
  return null
}

/** Anything that is not a normal web address is not worth handing to the downloader. */
function tidyUrl(raw) {
  const text = String(raw || '').trim()
  return /^https?:\/\/\S+$/i.test(text) ? text : null
}

/** Turn whatever the downloader complained about into a sentence. */
function explain(text) {
  const lower = text.toLowerCase()
  if (lower.includes('unsupported url')) {
    return 'That link is not one this can download. Check you copied the whole address.'
  }
  if (lower.includes('private') || lower.includes('login') || lower.includes('sign in')) {
    return 'That video is private, or it wants you to be logged in, so it cannot be fetched.'
  }
  // Before "not found": a missing converter says "ffmpeg not found", which is not a missing video.
  if (lower.includes('ffmpeg') || lower.includes('ffprobe')) {
    return 'The file could not be converted. ffmpeg may need reinstalling.'
  }
  if (lower.includes('unavailable') || lower.includes('404') || lower.includes('not found')) {
    return 'That video is not there any more, or it has been taken down.'
  }
  if (lower.includes('getaddrinfo') || lower.includes('timed out') || lower.includes('network')) {
    return 'Could not reach the internet. Check your connection and try again.'
  }
  if (lower.includes('unexpected response') || lower.includes('report this issue')
      || lower.includes('unable to extract') || lower.includes('failed to parse')) {
    return 'TikTok has changed something since the downloader was last updated. '
      + 'Press "Update the downloader" at the bottom of this page, then try again.'
  }
  return 'That one did not work. Try opening the link in your browser first to check it still plays.'
}

/** The two recipes: sound only, or the whole video. */
function recipe(kind, ffmpegDir, template) {
  const shared = [
    '--no-playlist',
    '--newline',
    '--no-warnings',
    '--ffmpeg-location', ffmpegDir,
    '-o', template,
  ]
  if (kind === 'mp3') {
    return [...shared, '-x', '--audio-format', 'mp3', '--audio-quality', '0']
  }
  return [
    ...shared,
    '-f', 'bv*+ba/b',                       // best picture plus best sound, or whatever single file exists
    '-S', 'vcodec:h264,res,acodec:aac',     // prefer the formats every phone and editor understands
    '--merge-output-format', 'mp4',
    '--remux-video', 'mp4',                 // if it arrives as something else, repackage it as MP4
  ]
}

function start(job) {
  const { ytDlp, ffmpeg } = findTools()

  // Download into a folder of this job's own. Two jobs on the SAME link would
  // otherwise share a filename, and asking for the MP3 of something you already
  // saved as MP4 would quietly delete that MP4 when yt-dlp cleans up after itself.
  const jobDir = path.join(WORK_DIR, job.id)
  mkdirSync(jobDir, { recursive: true })
  const template = path.join(jobDir, '%(uploader,channel,creator|Unknown)s - %(title).50B [%(id)s].%(ext)s')

  const child = spawn(ytDlp, [...recipe(job.kind, path.dirname(ffmpeg), template), job.url], { windowsHide: true })
  const errors = []

  child.stdout.on('data', (chunk) => {
    for (const line of String(chunk).split('\n')) {
      const pct = /\[download\]\s+([\d.]+)%/.exec(line)
      if (pct) {
        job.status = 'downloading'
        job.percent = Math.min(94, Math.round(Number(pct[1])))
      }
      if (line.includes('[ExtractAudio]') || line.includes('[Merger]') || line.includes('[VideoRemuxer]')) {
        job.status = 'converting'
        job.percent = 96
      }
    }
  })

  child.stderr.on('data', (chunk) => {
    errors.push(String(chunk))
    if (errors.length > 20) errors.shift()
  })

  child.on('error', () => {
    job.status = 'failed'
    job.message = 'The downloader could not be started. Close the black window and start it again.'
  })

  const giveUp = setTimeout(() => {
    try { child.kill() } catch { /* already gone */ }
    job.status = 'failed'
    job.message = 'That took too long, so it was stopped. Check the link works in your browser, then try again.'
  }, 15 * 60 * 1000)

  child.on('close', (code) => {
    clearTimeout(giveUp)
    if (job.status === 'failed' && job.message && job.message.startsWith('That took too long')) return
    const wanted = job.kind === 'mp3' ? ['.mp3', '.m4a'] : ['.mp4', '.mkv', '.webm']
    const made = (existsSync(jobDir) ? readdirSync(jobDir) : [])
      .filter((f) => wanted.includes(path.extname(f).toLowerCase()))

    if (code === 0 && made.length) {
      const finalName = freeName(tidyName(made[0]))
      const from = path.join(jobDir, made[0])
      const to = path.join(OUT_DIR, finalName)
      try {
        renameSync(from, to)
      } catch {
        copyFileSync(from, to)   // different drive; copy instead
      }
      job.status = 'done'
      job.percent = 100
      job.file = finalName
      job.title = finalName.replace(/\.[^.]+$/, '')
      // Fetched to fix a silent video: only once the new copy HAS sound does the old one go.
      if (job.replaces && hasSound(finalName, statSync(to))) {
        try { unlinkSync(path.join(OUT_DIR, job.replaces)) } catch { /* open elsewhere; harmless */ }
      }
    } else {
      job.status = 'failed'
      job.percent = 0
      job.message = explain(errors.join(''))
    }
    try { rmSync(jobDir, { recursive: true, force: true }) } catch { /* tidy-up only */ }
  })
}

/**
 * The sound of a video you ALREADY saved. It is inside the MP4, so it is pulled
 * out right here with ffmpeg - no link, no internet, nothing to find again.
 */
function soundFrom(job, videoName) {
  const { ffmpeg } = findTools()
  const jobDir = path.join(WORK_DIR, job.id)
  mkdirSync(jobDir, { recursive: true })
  const base = path.basename(videoName, path.extname(videoName))
  const made = path.join(jobDir, base + '.mp3')

  const child = spawn(ffmpeg, [
    '-hide_banner', '-nostdin', '-y',
    '-i', path.join(OUT_DIR, videoName),
    '-vn', '-map', '0:a:0', '-c:a', 'libmp3lame', '-q:a', '0',
    made,
  ], { windowsHide: true })
  const errors = []
  child.stderr.on('data', (chunk) => {
    errors.push(String(chunk))
    if (errors.length > 20) errors.shift()
  })
  child.on('error', () => {
    job.status = 'failed'
    job.message = 'The sound converter could not be started. Close the black window and start it again.'
  })
  child.on('close', (code) => {
    if (job.status === 'failed') return
    if (code === 0 && existsSync(made)) {
      const finalName = freeName(tidyName(base + '.mp3'))
      try {
        renameSync(made, path.join(OUT_DIR, finalName))
      } catch {
        copyFileSync(made, path.join(OUT_DIR, finalName))
      }
      job.status = 'done'
      job.percent = 100
      job.file = finalName
      job.title = base
    } else {
      job.status = 'failed'
      job.percent = 0
      job.message = /matches no streams|does not contain any stream/i.test(errors.join(''))
        ? 'That video has no sound in it, so there is nothing to save.'
        : 'The sound could not be taken out of that video.'
    }
    try { rmSync(jobDir, { recursive: true, force: true }) } catch { /* tidy-up only */ }
  })
}

function json(res, code, body) {
  const text = JSON.stringify(body)
  res.writeHead(code, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(text) })
  res.end(text)
}

function readBody(req) {
  return new Promise((resolve) => {
    let data = ''
    req.on('data', (c) => { data += c; if (data.length > 1e6) req.destroy() })
    req.on('end', () => { try { resolve(JSON.parse(data || '{}')) } catch { resolve({}) } })
  })
}

const server = http.createServer(async (req, res) => {
  const route = new URL(req.url, 'http://localhost').pathname

  try {
    if (route === '/' || route === '/index.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
      return res.end(readFileSync(path.join(ROOT, 'public', 'index.html')))
    }

    if (route === '/api/health') {
      const tools = findTools({ refresh: true })
      return json(res, 200, {
        ok: tools.ok,
        help: tools.ok ? null : installHelp(tools),
        version: downloaderVersion(),
      })
    }

    if (route === '/api/grab' && req.method === 'POST') {
      if (!findTools().ok) return json(res, 503, { message: 'The downloader is not installed yet.' })

      const body = await readBody(req)
      // 'both' means you want the video AND a separate sound file from the same link.
      const asked = ['mp3', 'mp4', 'both'].includes(body.kind) ? body.kind : 'mp4'
      const kinds = asked === 'both' ? ['mp4', 'mp3'] : [asked]
      const all = String(body.urls || '').split(/[\r\n]+/).map(tidyUrl).filter(Boolean)

      // Pasting our own address back in is asking the app to download from itself.
      if (all.some((u) => isOwnAddress(u))) {
        return json(res, 400, {
          message: 'That is this app\'s own address, so there is nothing to fetch - '
            + 'that file is already saved. Find it in the list below and press \"Save to my computer\".',
        })
      }

      const urls = all.slice(0, 20)

      if (!urls.length) {
        return json(res, 400, {
          message: 'That does not look like a link. Paste the whole address, starting with https://',
        })
      }

      const made = []
      for (const url of urls) {
        for (const kind of kinds) {
          const job = { id: randomUUID(), url, kind, status: 'starting', percent: 0, title: null, file: null, message: null }
          jobs.set(job.id, job)
          start(job)
          made.push(job)
        }
      }
      return json(res, 200, { jobs: made })
    }

    if (route === '/api/sound' && req.method === 'POST') {
      if (!findTools().ffmpeg) return json(res, 503, { message: 'The sound converter is not installed yet.' })
      const body = await readBody(req)
      const name = path.basename(String(body.name || ''))
      if (!name || !existsSync(path.join(OUT_DIR, name))) {
        return json(res, 404, { message: 'That video is not here any more.' })
      }
      const job = {
        id: randomUUID(), url: name, kind: 'mp3', status: 'converting', percent: 50,
        title: name.replace(/\.[^.]+$/, ''), file: null, message: null,
      }
      jobs.set(job.id, job)
      soundFrom(job, name)
      return json(res, 200, { job })
    }

    // Fetch a saved file again, its link rebuilt from the id in [brackets] in its name
    // (see linkFor). TikTok only needs the number, not the person's handle.
    if (route === '/api/again' && req.method === 'POST') {
      if (!findTools().ok) return json(res, 503, { message: 'The downloader is not installed yet.' })
      const body = await readBody(req)
      const name = path.basename(String(body.name || ''))
      const url = linkFor(name)
      if (!url) return json(res, 400, { message: 'That file does not say where it came from, so it cannot be fetched again.' })
      // A video with no sound is fetched again as a VIDEO, and replaces the silent copy.
      const fix = body.fix === true && existsSync(path.join(OUT_DIR, name))
      const made = (fix ? ['mp4'] : ['mp4', 'mp3']).map((kind) => {
        const job = {
          id: randomUUID(), url, kind, status: 'starting', percent: 0, title: null, file: null, message: null,
          replaces: fix && kind === 'mp4' ? name : null,
        }
        jobs.set(job.id, job)
        start(job)
        return job
      })
      return json(res, 200, { jobs: made })
    }

    if (route === '/api/update' && req.method === 'POST') {
      runUpdate()
      return json(res, 200, { ok: true })
    }

    if (route === '/api/update-state') {
      return json(res, 200, updateState)
    }

    if (route === '/api/jobs') {
      return json(res, 200, { jobs: [...jobs.values()] })
    }

    if (route === '/api/clear-jobs' && req.method === 'POST') {
      for (const [id, job] of jobs) {
        if (job.status === 'done' || job.status === 'failed') jobs.delete(id)
      }
      return json(res, 200, { ok: true })
    }

    if (route === '/api/files') {
      return json(res, 200, { folder: OUT_DIR, files: listFiles() })
    }

    // Playing a file back in the page. Streamed, so a big MP4 does not sit in memory.
    if (route.startsWith('/api/file/')) {
      const name = path.basename(decodeURIComponent(route.slice('/api/file/'.length)))
      const file = path.join(OUT_DIR, name)
      if (!existsSync(file)) return json(res, 404, { message: 'That file is not here any more.' })
      const size = statSync(file).size
      const type = TYPES[path.extname(name).toLowerCase()] || 'application/octet-stream'
      const range = req.headers.range

      // ?save=1 means "put this in my Downloads folder" rather than "play it here".
      if (new URL(req.url, 'http://localhost').searchParams.get('save')) {
        const plain = name.replace(/[^ -~]/g, '').replace(/["\\]/g, '') || 'download'
        res.writeHead(200, {
          'Content-Type': 'application/octet-stream',
          'Content-Length': size,
          'Content-Disposition': `attachment; filename="${plain}"; filename*=UTF-8''${encodeURIComponent(name)}`,
        })
        return createReadStream(file).pipe(res)
      }

      if (range) {
        const [startStr, endStr] = range.replace(/bytes=/, '').split('-')
        const start = Number(startStr) || 0
        const end = endStr ? Number(endStr) : size - 1
        res.writeHead(206, {
          'Content-Type': type,
          'Content-Range': `bytes ${start}-${end}/${size}`,
          'Accept-Ranges': 'bytes',
          'Content-Length': end - start + 1,
        })
        return createReadStream(file, { start, end }).pipe(res)
      }

      res.writeHead(200, { 'Content-Type': type, 'Content-Length': size, 'Accept-Ranges': 'bytes' })
      return createReadStream(file).pipe(res)
    }

    if (route === '/api/delete' && req.method === 'POST') {
      const body = await readBody(req)
      const file = path.join(OUT_DIR, path.basename(String(body.name || '')))
      if (file.startsWith(OUT_DIR) && existsSync(file)) {
        try { unlinkSync(file) } catch { /* something has it open; harmless */ }
      }
      return json(res, 200, { ok: true })
    }

    if (route === '/api/reveal' && req.method === 'POST') {
      const body = await readBody(req)
      const target = body.name ? path.join(OUT_DIR, path.basename(String(body.name))) : OUT_DIR
      if (process.platform === 'win32') {
        spawn('explorer.exe', body.name ? ['/select,', target] : [OUT_DIR], { detached: true }).unref()
      } else if (process.platform === 'darwin') {
        spawn('open', body.name ? ['-R', target] : [OUT_DIR], { detached: true }).unref()
      } else {
        spawn('xdg-open', [OUT_DIR], { detached: true }).unref()
      }
      return json(res, 200, { ok: true })
    }

    json(res, 404, { message: 'Not found.' })
  } catch {
    json(res, 500, { message: 'Something went wrong. Close the black window and start it again.' })
  }
})

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.log('This is already running in another window. Use that one, or close it first.')
  } else {
    console.log('It could not start. Close this window and try again.')
  }
  process.exit(1)
})

server.listen(PORT, '127.0.0.1', () => {
  console.log(`ready on http://localhost:${PORT}`)
})
