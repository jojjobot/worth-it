// Icy moon pictures (src/lib/icy.ts): made once per RECIPE and kept in data/icy under a name made
// from it, so the preview and the export show the very same file. Drawn in a worker thread, at most
// two at a time (a rubble body takes ~10-20 s, a round one ~3 s).
import { existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Worker } from 'node:worker_threads'
import { icyLookFromQuery, icyQuery } from '../src/lib/icy.ts'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const ICY = path.join(ROOT, 'data', 'icy')
const AT_ONCE = 2

const making = new Map() // file -> Promise<file>
const queue = []
let running = 0

function next() {
  while (running < AT_ONCE && queue.length) {
    const { look, file, done, fail } = queue.shift()
    running++
    const w = new Worker(new URL('./icy-worker.js', import.meta.url), { workerData: { look } })
    w.once('message', (png) => {
      mkdirSync(ICY, { recursive: true })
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
export function icyFile(query) {
  const look = icyLookFromQuery(query)
  if (!look) return null
  // The name comes from the normalised recipe, so two spellings of one recipe share a file.
  const file = path.join(ICY, createHash('sha1').update(icyQuery(look)).digest('hex').slice(0, 20) + '.png')
  if (existsSync(file)) return Promise.resolve(file)
  if (!making.has(file)) {
    const p = new Promise((done, fail) => { queue.push({ look, file, done, fail }); next() })
    making.set(file, p)
    p.finally(() => making.delete(file)).catch(() => {})
  }
  return making.get(file)
}
