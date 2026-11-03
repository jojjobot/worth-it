// The IMPACT video (src/lib/impact.ts + src/video/ImpactScene.tsx): Earth from several sides, rocks raining in,
// impacts on the song's hits. Needs the engine running (textures come from it).
//
//   node scripts/impact.mjs --stills 0,84,200     frames as PNGs into data/stills/impact-<stamp>/ (no video)
//   node scripts/impact.mjs                       the whole video, the song mixed in, into output/
//   --impactor moon|mars|ceres|vesta|rock        what hits Earth (default rock = the first version)
//   --magnitude                                  the MAGNITUDE video instead (meteors on an earthquake-magnitude gauge)
import { spawn } from 'node:child_process'
import { mkdirSync, realpathSync, rmdirSync, symlinkSync, writeFileSync, rmSync, existsSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { IMPACT_SONG, IMPACTORS } from '../src/lib/impact.ts'
import { MAG_SONG } from '../src/lib/magnitude.ts'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const ENGINE = 'http://localhost:5193'
const stamp = new Date().toISOString().replace(/[:.]/g, '-')

/** The same junction render.js makes: webpack refuses a path with "!" in it. */
function linkedRoot() {
  if (!ROOT.includes('!')) return ROOT
  const link = path.join(process.env.LOCALAPPDATA || os.tmpdir(), 'ScaleMaker', 'app')
  let ok = false
  try { ok = realpathSync(link) === realpathSync(ROOT) } catch { /* not there */ }
  if (!ok) {
    try { rmdirSync(link) } catch { /* none */ }
    mkdirSync(path.dirname(link), { recursive: true })
    symlinkSync(ROOT, link, 'junction')
  }
  return link
}

function run(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { windowsHide: true, ...opts })
    let out = ''
    p.stdout?.on('data', (c) => {
      out += c
      for (const line of String(c).split('\n')) {
        try { const o = JSON.parse(line); if (o.progress !== undefined) console.log(`  ${Math.round(o.progress * 100)}%`); else if (o.phase) console.log(`  ${o.phase}`) } catch { /* not json */ }
      }
    })
    p.stderr?.on('data', (c) => process.stderr.write(c))
    p.on('close', (code) => (code === 0 ? resolve(out) : reject(new Error(`${cmd} failed (${code})`))))
  })
}

const at = process.argv.indexOf('--stills')
const frames = at > 0 ? process.argv[at + 1].split(',').map(Number) : null
const work = path.join(ROOT, 'data', 'render-work')
mkdirSync(work, { recursive: true })
const job = path.join(work, `impact-${stamp}.json`)
const root = linkedRoot()
const ia = process.argv.indexOf('--impactor')
const which = ia > 0 ? process.argv[ia + 1] : 'rock'
if (!IMPACTORS[which]) throw new Error(`Unknown impactor "${which}" - one of ${Object.keys(IMPACTORS).join(', ')}`)
const magnitude = process.argv.includes('--magnitude')
const id = magnitude ? 'MagnitudeVideo' : 'ImpactVideo'
const inputProps = magnitude ? { engine: ENGINE, debug: process.env.IMPACT_DEBUG ?? '' } : { engine: ENGINE, impactor: which }

if (frames) {
  const outDir = path.join(ROOT, 'data', 'stills', `impact-${stamp}`)
  mkdirSync(outDir, { recursive: true })
  writeFileSync(job, JSON.stringify({ id, inputProps, frames, outDir }))
  await run(process.execPath, ['--preserve-symlinks', '--preserve-symlinks-main', path.join(root, 'server', 'impact-worker.mjs'), job], { cwd: root })
  console.log(`Stills in ${outDir}`)
} else {
  const silent = path.join(work, `impact-${stamp}-silent.mp4`)
  writeFileSync(job, JSON.stringify({ id, inputProps, output: silent }))
  const t0 = Date.now()
  await run(process.execPath, ['--preserve-symlinks', '--preserve-symlinks-main', path.join(root, 'server', 'impact-worker.mjs'), job], { cwd: root })
  const song = path.join(ROOT, 'data', 'audio', magnitude ? MAG_SONG.file : IMPACT_SONG.file)
  if (!existsSync(song)) throw new Error(`The song is missing: ${song}`)
  mkdirSync(path.join(ROOT, 'output'), { recursive: true })
  const name = magnitude ? 'METEORS ON THE MAGNITUDE SCALE' : which === 'rock' ? 'WHAT IF GIANT ROCKS RAINED ON EARTH' : `WHAT IF ${IMPACTORS[which].name.toUpperCase()} HIT EARTH`
  const out = path.join(ROOT, 'output', `${name} ${stamp.slice(0, 16).replace('T', ' ')}.mp4`)
  // The song from 0:00 under the picture, levelled to -14 LUFS (it is a clipping -5 LUFS cut), cut to the picture's length.
  await run('ffmpeg', ['-y', '-v', 'error', '-i', silent, '-i', song, '-filter_complex', '[1:a]loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000[a]',
    '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', out])
  rmSync(silent, { force: true })
  console.log(`Made ${out} in ${Math.round((Date.now() - t0) / 1000)} s`)
}
rmSync(job, { force: true })
