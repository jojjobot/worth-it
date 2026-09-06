// The one command. Checks the two helper programs, starts the page, opens your browser.
// Saves a link as an MP4 (the video) or an MP3 (just the sound).
import { spawn } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { findTools, installHelp } from './tools.js'

const ROOT = path.dirname(fileURLToPath(import.meta.url))
const PORT = 5192
const URL = `http://localhost:${PORT}`

const line = (s = '') => console.log(s)
const rule = () => line('-'.repeat(66))

function openBrowser() {
  if (process.platform === 'win32') spawn('cmd', ['/c', 'start', '', URL], { detached: true, stdio: 'ignore' }).unref()
  else if (process.platform === 'darwin') spawn('open', [URL], { detached: true, stdio: 'ignore' }).unref()
  else spawn('xdg-open', [URL], { detached: true, stdio: 'ignore' }).unref()
}

line()
rule()
line('  TIKTOK SAVER')
rule()

// Already running? Just bring it back up rather than showing an error.
try {
  const res = await fetch(`${URL}/api/health`, { signal: AbortSignal.timeout(1200) })
  if (res.ok) {
    line('  It is already running - opening it in your browser.')
    line()
    line('  (To restart it, close the OTHER black window first.)')
    rule()
    openBrowser()
    process.exit(0)
  }
} catch {
  /* not running yet, which is what we expect */
}

const tools = findTools()
if (tools.ok) {
  line('  Downloader: found.')
  line('  Sound converter: found.')
} else {
  line()
  line(installHelp(tools).split('\n').map((l) => '  ' + l).join('\n'))
  line()
  line('  The page will still open and will tell you the same thing.')
}

line()
line(`  Opening your browser at  ${URL}`)
line('  Leave this window open while you use it.')
line('  To stop: close this window.')
rule()
line()

const child = spawn(process.execPath, [path.join(ROOT, 'server.js')], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] })
const show = (chunk) => String(chunk).split('\n').filter(Boolean).forEach((l) => console.log('  ' + l))
child.stdout.on('data', show)
child.stderr.on('data', show)
child.on('exit', () => process.exit(0))

process.on('SIGINT', () => { child.kill(); process.exit(0) })

setTimeout(openBrowser, 900)
