// The one command. Installs anything missing, checks ffmpeg, starts both halves
// of the app, and opens your browser.
import { spawn, spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { findFfmpeg, installHelp } from '../server/ffmpeg.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const UI_PORT = 5191
const ENGINE_PORT = 5190

const line = (s = '') => console.log(s)
const rule = () => line('-'.repeat(68))

line()
rule()
line('  RANKING VIDEO MAKER')
rule()

// 0. Already running? Double-clicking the shortcut twice should not be an error -
//    just bring the app up in the browser again.
async function alreadyRunning() {
  try {
    const stop = AbortSignal.timeout(1200)
    // Ask the engine, not the page: Vite sometimes listens on IPv6 only, and this
    // check has to be right every time or the app looks broken on a second click.
    const res = await fetch(`http://127.0.0.1:${ENGINE_PORT}/api/health`, { signal: stop })
    return res.ok
  } catch {
    return false
  }
}

function openBrowser(url) {
  if (process.platform === 'win32') spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore' }).unref()
  else if (process.platform === 'darwin') spawn('open', [url], { detached: true, stdio: 'ignore' }).unref()
  else spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref()
}

if (await alreadyRunning()) {
  line('  The app is already running - opening it in your browser.')
  line()
  line('  (If you wanted to restart it, close the OTHER black window first.)')
  rule()
  openBrowser(`http://localhost:${UI_PORT}`)
  process.exit(0)
}

// 1. First run? Fetch the bits the app is built from. Takes a minute, once.
if (!existsSync(path.join(ROOT, 'node_modules', 'vite'))) {
  line('  First time starting up - downloading the parts the app needs.')
  line('  This happens once and takes a minute or two. Please wait...')
  line()
  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm'
  const install = spawnSync(npm, ['install'], { cwd: ROOT, stdio: 'inherit', shell: process.platform === 'win32' })
  if (install.status !== 0) {
    line()
    line('  Could not download the parts. Check that you are online, then run this again.')
    process.exit(1)
  }
  line()
}

// 2. Is ffmpeg here? Without it nothing can be imported or exported.
const ff = findFfmpeg()
if (ff.ok) {
  line('  Video engine: found. (' + path.basename(ff.ffmpegPath) + ')')
} else {
  line()
  line('  !! ffmpeg is missing, so the app cannot read or make videos yet.')
  line()
  line(installHelp().split('\n').map((l) => '  ' + l).join('\n'))
  line()
  line('  The app will still open, and will tell you the same thing on screen.')
}

line()
line('  Opening your browser at  http://localhost:' + UI_PORT)
line('  Leave this window open while you use the app.')
line('  To stop: close this window, or press Ctrl and C together.')
rule()
line()

// 3. Start the engine and the page together.
const children = []

function start(name, args) {
  const child = spawn(process.execPath, args, { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] })
  const tag = (chunk) => String(chunk).split('\n').filter(Boolean).forEach((l) => console.log(`  ${l}`))
  child.stdout.on('data', tag)
  child.stderr.on('data', tag)
  child.on('exit', (code) => {
    if (code !== 0 && code !== null) {
      console.log(`  The ${name} stopped unexpectedly. Close this window and start the app again.`)
    }
    stopAll()
  })
  children.push(child)
  return child
}

function stopAll() {
  for (const c of children) { try { c.kill() } catch { /* already gone */ } }
  process.exit(0)
}

process.on('SIGINT', stopAll)
process.on('SIGTERM', stopAll)

start('engine', [path.join(ROOT, 'server', 'index.js')])
start('page', [path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js')])
