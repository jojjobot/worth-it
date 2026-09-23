// Finds the two small programs this needs, and explains how to get them if missing.
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import path from 'node:path'
import os from 'node:os'

const isWin = process.platform === 'win32'
const exeName = (name) => (isWin ? `${name}.exe` : name)

// winget drops programs in one of these two places, and neither is on the PATH
// of a terminal that was already open when they were installed.
function wingetPlaces(name) {
  const local = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local')
  const exe = exeName(name)
  const places = [path.join(local, 'Microsoft', 'WinGet', 'Links', exe)]
  const packages = path.join(local, 'Microsoft', 'WinGet', 'Packages')
  try {
    for (const pkg of readdirSync(packages)) {
      if (!pkg.toLowerCase().includes(name.toLowerCase())) continue
      const dir = path.join(packages, pkg)
      places.push(path.join(dir, exe))
      for (const inner of readdirSync(dir)) {
        places.push(path.join(dir, inner, exe), path.join(dir, inner, 'bin', exe))
      }
    }
  } catch {
    /* no winget here, that is fine */
  }
  return places
}

// They disagree about how to be asked their version: ffmpeg wants one dash, yt-dlp two.
const VERSION_FLAG = { ffmpeg: '-version', 'yt-dlp': '--version' }

function works(command, name) {
  try {
    const r = spawnSync(command, [VERSION_FLAG[name] || '--version'], { encoding: 'utf8', windowsHide: true })
    if (r.status === 0) return true
  } catch { /* not here */ }
  return false
}

/** The full path the shell would run for a bare program name, or null. */
function onPath(name) {
  try {
    const r = spawnSync(isWin ? 'where' : 'which', [name], { encoding: 'utf8', windowsHide: true })
    const first = r.status === 0 ? r.stdout.split(/\r?\n/).map((l) => l.trim()).find(Boolean) : null
    return first && existsSync(first) ? first : null
  } catch {
    return null
  }
}

/** Where a program lives, or null. */
export function find(name) {
  // Found on the PATH by bare name: hand back the FULL path. yt-dlp is given
  // ffmpeg's folder, and the folder of a bare "ffmpeg" is "." - which made every
  // MP3 fail with "ffprobe and ffmpeg not found".
  if (works(name, name)) return onPath(name) || name
  const extra = isWin
    ? wingetPlaces(name)
    : ['/opt/homebrew/bin/' + name, '/usr/local/bin/' + name, '/usr/bin/' + name]
  for (const p of extra) {
    if (existsSync(p) && works(p, name)) return p
  }
  return null
}

let cached = null

export function findTools({ refresh = false } = {}) {
  if (cached && !refresh) return cached
  const ytDlp = find('yt-dlp')
  const ffmpeg = find('ffmpeg')
  cached = { ytDlp, ffmpeg, ok: Boolean(ytDlp && ffmpeg) }
  return cached
}

export function installHelp({ ytDlp, ffmpeg }) {
  const missing = []
  if (!ytDlp) missing.push('yt-dlp')
  if (!ffmpeg) missing.push('ffmpeg')

  const lines = [
    `This needs ${missing.join(' and ')} installed. It is free and takes a minute.`,
    '',
    'ON WINDOWS',
    '  1. Click Start, type  powershell  and press Enter.',
    '  2. Paste in the line below and press Enter:',
    '',
  ]
  if (!ytDlp) lines.push('       winget install yt-dlp.yt-dlp')
  if (!ffmpeg) lines.push('       winget install Gyan.FFmpeg')
  lines.push(
    '',
    '  3. Close that window, then start this again.',
    '',
    'ON A MAC',
    '  Open Terminal and paste:',
    '',
    `       brew install ${missing.join(' ')}`,
    '',
    'Already installed it? Close every black window and start this again - a terminal',
    'only notices new programs when it opens.',
  )
  return lines.join('\n')
}
