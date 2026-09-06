// The one command. Installs anything missing, checks ffmpeg, starts both halves
// of the app, and opens your browser.
import { spawn, spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { findFfmpeg, installHelp } from '../server/ffmpeg.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const UI_PORT = 5191

const line = (s = '') => console.log(s)
const rule = () => line('-'.repeat(68))

line()
rule()
line('  RANKING VIDEO MAKER')
rule()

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
