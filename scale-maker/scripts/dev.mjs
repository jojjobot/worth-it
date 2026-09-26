// The one command. Installs anything missing, checks ffmpeg, starts both halves
// of the app, and opens your browser.
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { findFfmpeg, installHelp } from '../server/ffmpeg.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const UI_PORT = 5194
const ENGINE_PORT = 5193

const line = (s = '') => console.log(s)
const rule = () => line('-'.repeat(68))

line()
rule()
line('  SCALE MAKER')
rule()

// 0. Already running? Double-clicking the shortcut twice should not be an error - just
//    bring the app up in the browser again.
//
//    BOTH halves have to be asked. Asking only the engine is what once left this app
//    unopenable: the page had died, the engine was still holding its port, so every click
//    of the shortcut said "already running", opened an address with nothing behind it, and
//    the browser showed an error. Half an app is not a running app - it is a leftover, and
//    the job then is to clear it up and start cleanly, not to hand back a dead address.
async function answering(url) {
  try {
    return (await fetch(url, { signal: AbortSignal.timeout(1500) })).ok
  } catch {
    return false
  }
}

/** Is the engine up, is the page up. Vite sometimes listens on IPv6 only, so the page is asked twice. */
async function whatIsRunning() {
  const engine = await answering(`http://127.0.0.1:${ENGINE_PORT}/api/health`)
  const page =
    (await answering(`http://127.0.0.1:${UI_PORT}/`)) ||
    (await answering(`http://localhost:${UI_PORT}/`))
  return { engine, page }
}

/**
 * Whoever is holding one of our two pinned ports. ONLY ours - whatever else is running on
 * this computer is none of our business.
 */
function whoeverHolds(port) {
  if (process.platform !== 'win32') {
    const out = spawnSync('lsof', ['-ti', `tcp:${port}`, '-sTCP:LISTEN'], { encoding: 'utf8' }).stdout ?? ''
    return [...new Set(out.split('\n').map((l) => l.trim()).filter(Boolean))]
  }
  // All protocols, not `-p TCP`: that one lists IPv4 only, and Vite often listens on IPv6
  // alone ([::1]:5194) - so a leftover page was invisible here and never cleared up.
  const out = spawnSync('netstat', ['-ano'], { encoding: 'utf8' }).stdout ?? ''
  const pids = out
    .split('\n')
    .filter((l) => /^\s*TCP/i.test(l) && /LISTENING/i.test(l) && new RegExp(`[:.]${port}\\s`).test(l))
    .map((l) => l.trim().split(/\s+/).pop())
    .filter((pid) => pid && pid !== '0')
  return [...new Set(pids)]
}

function endIt(pid) {
  if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' })
  else spawnSync('kill', ['-9', String(pid)], { stdio: 'ignore' })
}

const wait = (ms) => new Promise((done) => setTimeout(done, ms))

/**
 * Clear away a half of the app left behind by a window that was closed badly. The engine is
 * asked politely first, because it knows how to stop itself; anything still sitting on one
 * of our ports a second later is ended by force.
 */
async function clearLeftovers(running) {
  if (running.engine) {
    try {
      await fetch(`http://127.0.0.1:${ENGINE_PORT}/api/stop`, {
        method: 'POST',
        signal: AbortSignal.timeout(1500),
      })
    } catch { /* it is going away either way */ }
  }
  for (let go = 0; go < 20; go++) {
    await wait(150)
    const held = [...whoeverHolds(ENGINE_PORT), ...whoeverHolds(UI_PORT)]
    if (held.length === 0) return true
    if (go === 6) held.forEach(endIt)
  }
  return whoeverHolds(ENGINE_PORT).length === 0 && whoeverHolds(UI_PORT).length === 0
}

function openBrowser(url) {
  if (process.platform === 'win32') spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore' }).unref()
  else if (process.platform === 'darwin') spawn('open', [url], { detached: true, stdio: 'ignore' }).unref()
  else spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref()
}

const running = await whatIsRunning()

if (running.engine && running.page) {
  line('  The app is already running - opening it in your browser.')
  line()
  line('  (If you wanted to restart it, close the OTHER black window first.)')
  rule()
  openBrowser(`http://localhost:${UI_PORT}`)
  // Let the browser actually be handed the address before this window goes; leaving at
  // once makes Windows print an alarming assertion at somebody who did nothing wrong.
  await wait(400)
  process.exit(0)
}

if (running.engine || running.page) {
  line('  Half of the app was still running from last time. Clearing that up...')
  if (!(await clearLeftovers(running))) {
    line()
    line('  Something is still holding on to the app and will not let go.')
    line('  Restarting the computer always clears it. Nothing you have made is affected.')
    rule()
    process.exit(1)
  }
  line('  Done - starting it fresh.')
  line()
}

// 1. First run, or the app has grown a new part since last time? Fetch what it is built
//    from. npm writes node_modules/.package-lock.json on every install, so a package.json
//    newer than that means the list changed and the new part is not here yet.
const installed = path.join(ROOT, 'node_modules', '.package-lock.json')
const needsInstall =
  !existsSync(path.join(ROOT, 'node_modules', 'vite')) ||
  !existsSync(installed) ||
  statSync(path.join(ROOT, 'package.json')).mtimeMs > statSync(installed).mtimeMs
if (needsInstall) {
  line('  Downloading the parts the app needs (first start, or after an update).')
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
  line('  !! ffmpeg is missing, so the app cannot add sound to videos yet.')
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

/**
 * Take BOTH halves down together, and do not leave until they are really gone.
 *
 * Exiting the moment the kills were asked for is how the engine used to survive its own
 * launcher: it kept the port, so the next click of the shortcut saw a healthy engine, said
 * "already running" and opened a page that was not there. On Windows a plain kill also
 * leaves a child's own children behind, so the whole tree is ended.
 */
function stopAll() {
  for (const c of children) {
    if (!c.pid || c.exitCode !== null) continue
    try {
      if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(c.pid), '/T', '/F'], { stdio: 'ignore' })
      else c.kill('SIGTERM')
    } catch { /* already gone */ }
  }
  // Nothing may hold 5193 or 5194 once this window has closed.
  for (const port of [ENGINE_PORT, UI_PORT]) whoeverHolds(port).forEach(endIt)
  process.exit(0)
}

process.on('SIGINT', stopAll)
process.on('SIGTERM', stopAll)

start('engine', [path.join(ROOT, 'server', 'index.js')])
start('page', [path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js')])
