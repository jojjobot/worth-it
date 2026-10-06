// Crater pictures (src/lib/crater.ts): made once per RECIPE and kept in data/craters under a name
// made from it, so the preview and the export show the very same file, and a crater made today
// is the same picture next month. Each one is drawn in a worker thread, at most two at a time.
import { existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Worker } from 'node:worker_threads'
import { craterQuery, GROUND_MAP, lookFromQuery } from '../src/lib/crater.ts'
import { findFfmpeg } from './ffmpeg.js'
import { TEXTURES } from './silhouettes.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const CRATERS = path.join(ROOT, 'data', 'craters')
const AT_ONCE = 2

const making = new Map() // file -> Promise<file>
const queue = []
let running = 0

function next() {
  while (running < AT_ONCE && queue.length) {
    const { look, file, done, fail } = queue.shift()
    running++
    const w = new Worker(new URL('./crater-worker.js', import.meta.url), { workerData: { look, ffmpeg: findFfmpeg().ffmpegPath, textures: TEXTURES } })
    w.once('message', (png) => {
      mkdirSync(CRATERS, { recursive: true })
      const tmp = file + '.part'
      writeFileSync(tmp, Buffer.from(png))
      renameSync(tmp, file)
      done(file)
    })
    w.once('error', fail)
    w.once('exit', () => { running--; next() })
  }
}

/** The PNG file for this query (made first if it is not there yet), or null when the query is off. */
export function craterFile(query) {
  const look = lookFromQuery(query)
  if (!look) return null
  // The name comes from the normalised recipe, so two spellings of one recipe share a file.
  const file = path.join(CRATERS, createHash('sha1').update(craterQuery(look) + '&ground=' + (existsSync(path.join(TEXTURES, GROUND_MAP[look.style])) ? GROUND_MAP[look.style] : 'none')).digest('hex').slice(0, 20) + '.png')
  if (existsSync(file)) return Promise.resolve(file)
  if (!making.has(file)) {
    const p = new Promise((done, fail) => { queue.push({ look, file, done, fail }); next() })
    making.set(file, p)
    p.finally(() => making.delete(file)).catch(() => {})
  }
  return making.get(file)
}
