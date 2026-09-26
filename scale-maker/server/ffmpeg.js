// Finds ffmpeg and ffprobe on this computer, and explains how to install them if missing.
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import path from 'node:path'
import os from 'node:os'

// Places ffmpeg commonly ends up, beyond the normal PATH.
function candidates(name) {
  const exe = process.platform === 'win32' ? `${name}.exe` : name
  const home = os.homedir()
  const list = [name] // whatever is already on PATH
  if (process.platform === 'win32') {
    list.push(
      path.join(process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local'), 'Microsoft', 'WinGet', 'Links', exe),
      path.join('C:', 'Program Files', 'ffmpeg', 'bin', exe),
      path.join('C:', 'ffmpeg', 'bin', exe),
      path.join(process.env.ProgramData || 'C:\\ProgramData', 'chocolatey', 'bin', exe),
      ...wingetPackageBins(exe),
    )
  } else {
    list.push('/opt/homebrew/bin/' + exe, '/usr/local/bin/' + exe, '/usr/bin/' + exe)
  }
  return list
}

// winget unpacks ffmpeg into a folder whose name contains the version number,
// so look inside rather than guessing it.
function wingetPackageBins(exe) {
  const root = path.join(
    process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'),
    'Microsoft', 'WinGet', 'Packages',
  )
  const out = []
  try {
    for (const pkg of readdirSync(root)) {
      if (!pkg.toLowerCase().includes('ffmpeg')) continue
      const pkgDir = path.join(root, pkg)
      out.push(path.join(pkgDir, exe))
      for (const inner of readdirSync(pkgDir)) {
        out.push(path.join(pkgDir, inner, 'bin', exe))
      }
    }
  } catch {
    /* no winget on this machine, that is fine */
  }
  return out
}

function tryRun(cmd) {
  try {
    const r = spawnSync(cmd, ['-version'], { encoding: 'utf8', windowsHide: true })
    if (r.status === 0 && r.stdout) {
      const first = r.stdout.split('\n')[0].trim()
      return { path: cmd, version: first }
    }
  } catch {
    /* not here, try the next one */
  }
  return null
}

function locate(name, override) {
  if (override) {
    const found = tryRun(override)
    if (found) return found
  }
  for (const c of candidates(name)) {
    if (c !== name && !existsSync(c)) continue
    const found = tryRun(c)
    if (found) return found
  }
  return null
}

let cached = null

/** Where ffmpeg and ffprobe live, or nulls if they are not installed. */
export function findFfmpeg({ refresh = false } = {}) {
  if (cached && !refresh) return cached
  const ffmpeg = locate('ffmpeg', process.env.FFMPEG_PATH)
  const ffprobe = locate('ffprobe', process.env.FFPROBE_PATH)
  cached = {
    ok: Boolean(ffmpeg && ffprobe),
    ffmpegPath: ffmpeg?.path ?? null,
    ffprobePath: ffprobe?.path ?? null,
    version: ffmpeg?.version ?? null,
  }
  return cached
}

/** Plain-English install instructions, for the terminal and for the page. */
export function installHelp() {
  return [
    'This app needs a free program called ffmpeg. It is what puts the sound into the video file.',
    '',
    'ON WINDOWS',
    '  1. Click the Start button and type:  powershell',
    '  2. Open it, then copy this line in and press Enter:',
    '',
    '       winget install Gyan.FFmpeg',
    '',
    '  3. When it finishes, CLOSE that window and close this one too.',
    '  4. Start the app again. That is it.',
    '',
    'ON A MAC',
    '  1. Open the Terminal app.',
    '  2. If you have never used Homebrew, paste this in first and press Enter:',
    '',
    '       /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"',
    '',
    '  3. Then paste this and press Enter:',
    '',
    '       brew install ffmpeg',
    '',
    '  4. Close the Terminal, then start the app again.',
    '',
    'Already installed it and still seeing this? Close every terminal window and try again -',
    'a terminal only notices new programs when it starts up.',
  ].join('\n')
}
