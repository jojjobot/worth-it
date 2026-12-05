// The IMPACT video (src/lib/impact.ts + src/video/ImpactScene.tsx): Earth from several sides, rocks raining in,
// impacts on the song's hits. Needs the engine running (textures come from it).
//
//   node scripts/impact.mjs --stills 0,84,200     frames as PNGs into data/stills/impact-<stamp>/ (no video)
//   node scripts/impact.mjs                       the whole video, the song mixed in, into output/
//   --impactor moon|mars|ceres|vesta|rock        what hits Earth (default rock = the first version)
//   --magnitude                                  the MAGNITUDE video instead (meteors on an earthquake-magnitude gauge)
//   --story stories/<name>.json                  a MAGNITUDE video from a story file (implies --magnitude)
//   --ranking                                    the TOP 11 BIGGEST BLACK HOLES ranking video instead
//   --defeat                                     WHAT CAN DEFEAT A BLACK HOLE? (src/lib/defeat.ts) instead
//   --story stories/<name>.json --check          only check the story and print its timeline - draws nothing
import { spawn } from 'node:child_process'
import { mkdirSync, realpathSync, rmdirSync, symlinkSync, writeFileSync, rmSync, existsSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { IMPACT_SONG, IMPACTORS } from '../src/lib/impact.ts'
import { MAG_SONG, setStory, storyProblems, STEPS, FACTS, timeOf, INSERTS } from '../src/lib/magnitude.ts'
import { readFileSync } from 'node:fs'
import { RANK_SONG } from '../src/lib/ranking.ts'
import { DEFEAT_SONG } from '../src/lib/defeat.ts'
import { fillStoryProblems, storySeconds } from '../src/lib/fill.ts'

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
// --fill stories/<name>.json: a FILL video (src/lib/fill.ts) - how many X fit inside Y.
const fi = process.argv.indexOf('--fill')
const fillStory = fi > 0 ? JSON.parse(readFileSync(path.resolve(process.argv[fi + 1]), 'utf8')) : null
if (fillStory) {
  const problems = fillStoryProblems(fillStory)
  if (!existsSync(path.join(ROOT, 'data', 'audio', fillStory.song.file))) problems.push(`The song file is not in data/audio: ${fillStory.song.file}`)
  for (const st of fillStory.steps) for (const f of [st.texture, st.fillerTexture]) if (!existsSync(path.join(ROOT, 'assets', 'textures', f))) problems.push(`The texture ${f} (${st.container}) is not in assets/textures.`)
  if (problems.length) { console.log('The fill story has problems - nothing drawn:'); for (const p of problems) console.log('  - ' + p); process.exit(1) }
  console.log(`Fill story "${fillStory.name}" - ${storySeconds(fillStory).toFixed(2)} s`)
}
const si = process.argv.indexOf('--story')
const story = si > 0 ? JSON.parse(readFileSync(path.resolve(process.argv[si + 1]), 'utf8')) : null
if (story) {
  const problems = storyProblems(story)
  const songPath = path.join(ROOT, 'data', 'audio', story.song.file)
  if (!existsSync(songPath)) problems.push(`The song file is not in data/audio: ${story.song.file}`)
  for (const s of story.steps) if (s.texture && !existsSync(path.join(ROOT, 'assets', 'textures', s.texture))) problems.push(`The texture ${s.texture} (${s.label}) is not in assets/textures.`)
  if (problems.length) { console.log('The story has problems - nothing drawn:'); for (const p of problems) console.log('  - ' + p); process.exit(1) }
  setStory(story)
  console.log(`Story "${story.name}" - ${story.song.seconds} s, song ${story.song.file}`)
  console.log(`  hill scene 2.8 - ${INSERTS[0].to.toFixed(2)} s (rungs 1-5 seen from the hill)`)
  STEPS.forEach((s, k) => console.log(`  ${String(k + 1).padStart(2)}. ${s.t.toFixed(2).padStart(6)} s  M ${s.m.toFixed(2).padStart(5)}  ${s.kind.padEnd(6)} ${s.label}  - "${s.caption}"`))
  FACTS.forEach((f) => console.log(`  fact  ${timeOf(f.m).toFixed(2).padStart(6)} s  M ${f.m.toFixed(2).padStart(5)}  ${f.text}`))
  if (process.argv.includes('--check')) process.exit(0)
}
const magnitude = !!story || process.argv.includes('--magnitude')
// --ranking: the TOP 11 BIGGEST BLACK HOLES ranking video (src/lib/ranking.ts).
const ranking = process.argv.includes('--ranking')
const defeat = process.argv.includes('--defeat')
const id = fillStory ? 'FillVideo' : defeat ? 'DefeatVideo' : ranking ? 'RankingVideo' : magnitude ? 'MagnitudeVideo' : 'ImpactVideo'
const inputProps = fillStory ? { engine: ENGINE, story: fillStory } : defeat || ranking ? { engine: ENGINE } : magnitude ? { engine: ENGINE, debug: process.env.IMPACT_DEBUG ?? '', story } : { engine: ENGINE, impactor: which }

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
  const song = path.join(ROOT, 'data', 'audio', fillStory ? fillStory.song.file : defeat ? DEFEAT_SONG.file : ranking ? RANK_SONG.file : story ? story.song.file : magnitude ? MAG_SONG.file : IMPACT_SONG.file)
  if (!existsSync(song)) throw new Error(`The song is missing: ${song}`)
  mkdirSync(path.join(ROOT, 'output'), { recursive: true })
  const name = fillStory ? fillStory.name.replace(/[<>:"/\\|?*]/g, '') : defeat ? 'WHAT CAN DEFEAT A BLACK HOLE (MONTAGEM GLORIA)' : ranking ? 'TOP 11 BIGGEST BLACK HOLES (VAI SENTAR - NEAR DEATH)' : story ? story.name.replace(/[<>:"/\|?*]/g, '') : magnitude ? 'METEORS ON THE MAGNITUDE SCALE' : which === 'rock' ? 'WHAT IF GIANT ROCKS RAINED ON EARTH' : `WHAT IF ${IMPACTORS[which].name.toUpperCase()} HIT EARTH`
  const out = path.join(ROOT, 'output', `${name} ${stamp.slice(0, 16).replace('T', ' ')}.mp4`)
  // The song from 0:00 under the picture, levelled to -14 LUFS (it is a clipping -5 LUFS cut), cut to the picture's length.
  await run('ffmpeg', ['-y', '-v', 'error', '-i', silent, '-i', song, '-filter_complex', '[1:a]loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000[a]',
    '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', out])
  rmSync(silent, { force: true })
  console.log(`Made ${out} in ${Math.round((Date.now() - t0) / 1000)} s`)
}
rmSync(job, { force: true })
