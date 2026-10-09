// Finds ffmpeg/ffprobe (the one hard requirement) and runs them.
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import path from 'node:path'
import os from 'node:os'

const isWin = process.platform === 'win32'
const exeName = (name) => (isWin ? `${name}.exe` : name)

// winget drops programs here, and they are not on the PATH of a terminal that
// was already open when they were installed.
function wingetPlaces(name) {
  const local = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local')
  const exe = exeName(name)
  const places = [path.join(local, 'Microsoft', 'WinGet', 'Links', exe)]
  const packages = path.join(local, 'Microsoft', 'WinGet', 'Packages')
  try {
    for (const pkg of readdirSync(packages)) {
      if (!pkg.toLowerCase().includes('ffmpeg')) continue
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

function works(command) {
  try {
    return spawnSync(command, ['-version'], { encoding: 'utf8', windowsHide: true }).status === 0
  } catch {
    return false
  }
}

function find(name) {
  if (works(name)) return name
  const extra = isWin ? wingetPlaces(name) : ['/opt/homebrew/bin/' + name, '/usr/local/bin/' + name, '/usr/bin/' + name]
  return extra.find((p) => existsSync(p) && works(p)) || null
}

export function findFfmpeg() {
  const ffmpeg = find('ffmpeg')
  const ffprobe = find('ffprobe')
  return ffmpeg && ffprobe ? { ffmpeg, ffprobe } : null
}

export const FFMPEG_HELP = `
ffmpeg is not installed, and this tool cannot work without it.

To install it on Windows:
  1. Press the Windows key, type  PowerShell  and open it.
  2. Paste this line and press Enter:
         winget install Gyan.FFmpeg
  3. When it says "Successfully installed", close that window,
     open a NEW terminal, and run the analyse command again.
`

/** Runs a program to the end. Resolves { code, stdout, stderr }; never throws on a bad exit. */
export function run(command, args, { cwd } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, windowsHide: true })
    const out = []
    const err = []
    child.stdout.on('data', (d) => out.push(d))
    child.stderr.on('data', (d) => err.push(d))
    child.on('error', reject)
    child.on('close', (code) =>
      resolve({ code, stdout: Buffer.concat(out).toString('utf8'), stderr: Buffer.concat(err).toString('utf8') }),
    )
  })
}

/** Runs a program and hands back its raw stdout bytes (decoded pictures, sound). Throws on a bad exit. */
export function runBytes(command, args, what, { stdin } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { windowsHide: true })
    if (stdin) child.stdin.end(stdin)
    const out = []
    const err = []
    child.stdout.on('data', (d) => out.push(d))
    child.stderr.on('data', (d) => err.push(d))
    child.on('error', reject)
    child.on('close', (code) => {
      if (code === 0) return resolve(Buffer.concat(out))
      const tail = Buffer.concat(err).toString('utf8').trim().split(/\r?\n/).slice(-3).join('\n')
      reject(new Error(`${what} failed.\n${tail}`))
    })
  })
}

/** Runs and throws a short message if the exit code is not 0. */
export async function mustRun(command, args, what, opts) {
  const r = await run(command, args, opts)
  if (r.code !== 0) {
    const tail = r.stderr.trim().split(/\r?\n/).slice(-3).join('\n')
    throw new Error(`${what} failed.\n${tail}`)
  }
  return r
}
