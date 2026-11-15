// Sim Maker: today.txt -> one silent vertical MP4 in output/.
//   node make.mjs                 check, simulate + render every test, join into one MP4
//   node make.mjs --check         only read today.txt and say what it found
//   node make.mjs --bake          run the physics only and print each result (fast, no picture)
//   node make.mjs --stills 40,200 the physics + those frames of every test as PNGs (in .working/)
//   --file <path>                 another today.txt
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync, rmSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseToday } from './sim/parse.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const argv = process.argv.slice(2)
const flag = (k) => argv.includes(k)
const val = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null }
const file = resolve(val('--file') ?? join(HERE, 'today.txt'))
const materials = JSON.parse(readFileSync(join(HERE, 'sim', 'materials.json'), 'utf8'))
const settings = JSON.parse(readFileSync(join(HERE, 'sim', 'settings.json'), 'utf8'))

const today = parseToday(readFileSync(file, 'utf8'), materials)
if (today.problems.length) {
  console.log(`STOPPED - ${file} has problems (nothing was changed):`)
  for (const p of today.problems) console.log('  ' + p)
  process.exit(1)
}
const n = today.tests.length
const ts = settings.testSeconds
const perTest = Math.max(ts.min, Math.min(ts.max, ts.videoTarget / n))
const frames = Math.round(perTest * 30)
console.log(`BANNER: ${today.banner}\nHOOK: ${today.hook}\nSOURCE: ${today.source ?? '(none)'}`)
if (today.preset) console.log(`PRESET: ${today.preset} (read, but presets do nothing yet)`)
for (const t of today.tests) {
  const m = materials[t.material]
  const edge = Math.cbrt(t.massKg / m.densityKgM3)
  console.log(`  line ${t.line}: ${t.name} | ${t.material} | ${t.massKg} kg | ${t.speedKmh} km/h -> a ${edge.toFixed(2)} m block` +
    (edge < 0.12 ? '  (WARNING: under 12 cm - pieces this small can pass through each other at speed)' : ''))
}
console.log(`${n} tests x ${perTest.toFixed(1)} s = ${(n * perTest).toFixed(1)} s`)
if (flag('--check')) process.exit(0)

function findBlender() {
  const base = 'C:\\Program Files\\Blender Foundation'
  if (existsSync(base)) for (const d of readdirSync(base).sort().reverse()) {
    const exe = join(base, d, 'blender.exe')
    if (existsSync(exe)) return exe
  }
  return 'blender'
}
const blender = findBlender()
const mode = flag('--bake') ? 'bake' : val('--stills') ? `still:${val('--stills')}` : 'full'
const d = new Date(), p = (x) => String(x).padStart(2, '0')
const stamp = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}-${p(d.getMinutes())}`
// Frames are big (~3 MB each, 2 GB for one video) - kept OUT of OneDrive, whose free plan is 5 GB.
const work = join(process.env.LOCALAPPDATA ?? HERE, 'SimMaker', 'working', stamp.replace(' ', '_'))
mkdirSync(work, { recursive: true })

function runBlender(args) {
  return new Promise((ok, fail) => {
    const ch = spawn(blender, args)
    let out = ''
    ch.stdout.on('data', (b) => { out += b })
    ch.stderr.on('data', (b) => { out += b })
    ch.on('close', () => {
      const m = /SIMRESULT (\{.*\})/.exec(out)
      m ? ok(JSON.parse(m[1])) : fail(new Error(out.slice(-4000)))
    })
  })
}

const t0 = Date.now()
const results = []
for (const [k, test] of today.tests.entries()) {
  const dir = join(work, `test${k + 1}`)
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'spec.json'), JSON.stringify({ test, material: materials[test.material], settings, frames }, null, 1))
  const t1 = Date.now()
  process.stdout.write(`test ${k + 1}/${n} ${test.name} ... `)
  const r = await runBlender(['--background', '--factory-startup', '--python', join(HERE, 'sim', 'run_test.py'), '--', join(dir, 'spec.json'), dir, mode])
  r.wall_s = (Date.now() - t1) / 1000
  results.push(r)
  console.log(`${r.survived ? 'SURVIVED' : 'DESTROYED'} (biggest piece ${(r.kept_share * 100).toFixed(0)}% of the mass, ${r.pieces} pieces, ${r.wall_s.toFixed(0)} s)`)
}
writeFileSync(join(work, 'results.json'), JSON.stringify({ file, today, settings, results }, null, 1))
const last = results[results.length - 1]
if (!last.survived) console.log('NOTE: the LAST test was DESTROYED by the physics - the video has no survivor ending. Reported, not changed.')

if (mode === 'full') {
  mkdirSync(join(HERE, 'output'), { recursive: true })
  const slug = today.banner.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  const out = join(HERE, 'output', `${slug} ${stamp}.mp4`)
  const list = today.tests.map((_, k) => {
    const seg = join(work, `test${k + 1}.mp4`)
    const f = spawnSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-framerate', '30', '-i', join(work, `test${k + 1}`, 'f_%04d.png'),
      '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', '-an', seg], { encoding: 'utf8' })
    if (f.status !== 0) { console.error(f.stderr); process.exit(1) }
    for (const png of readdirSync(join(work, `test${k + 1}`)).filter((x) => /^f_\d+\.png$/.test(x))) rmSync(join(work, `test${k + 1}`, png))
    return `file '${seg.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`
  })
  writeFileSync(join(work, 'list.txt'), list.join('\n'))
  const c = spawnSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', join(work, 'list.txt'),
    '-c', 'copy', '-an', '-movflags', '+faststart', out], { encoding: 'utf8' })
  if (c.status !== 0) { console.error(c.stderr); process.exit(1) }
  console.log(`\nVIDEO: ${out}`)
}
console.log(`total ${((Date.now() - t0) / 1000).toFixed(0)} s   (details: ${join(work, 'results.json')})`)
