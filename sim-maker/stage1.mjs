// Sim Maker stage 1: run the hard-coded test in Blender (background), then ffmpeg the PNG frames into a SILENT
// vertical MP4 in output/. Prints how long each part took.
//   node stage1.mjs [frames=450] [mode=full|bake|still:<frame>]
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const frames = Number(process.argv[2] ?? 450)
const mode = process.argv[3] ?? 'full'

function findBlender() {
  const base = 'C:\\Program Files\\Blender Foundation'
  if (existsSync(base)) {
    for (const d of readdirSync(base).sort().reverse()) {
      const exe = join(base, d, 'blender.exe')
      if (existsSync(exe)) return exe
    }
  }
  return 'blender'
}

const work = join(process.env.LOCALAPPDATA ?? HERE, 'SimMaker', 'working', 'stage1') // out of OneDrive
rmSync(work, { recursive: true, force: true })
mkdirSync(work, { recursive: true })

const t0 = Date.now()
const b = spawnSync(findBlender(), ['--background', '--factory-startup', '--python', join(HERE, 'sim', 'stage1.py'), '--', work, String(frames), mode],
  { encoding: 'utf8', maxBuffer: 1 << 28 })
const blenderS = (Date.now() - t0) / 1000
const line = (b.stdout || '').split('\n').find((l) => l.startsWith('SIMREPORT'))
if (!line) { console.error(b.stdout?.slice(-3000), b.stderr?.slice(-3000)); process.exit(1) }
const report = JSON.parse(line.slice(10))
report.blender_wall_s = blenderS

if (mode === 'full') {
  mkdirSync(join(HERE, 'output'), { recursive: true })
  const d = new Date(), p = (n) => String(n).padStart(2, '0')
  const out = join(HERE, 'output', `stage1-test ${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}-${p(d.getMinutes())}.mp4`)
  const t1 = Date.now()
  const f = spawnSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-framerate', '30', '-i', join(work, 'f_%04d.png'),
    '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', '-an', '-movflags', '+faststart', out], { encoding: 'utf8' })
  if (f.status !== 0) { console.error(f.stderr); process.exit(1) }
  report.ffmpeg_s = (Date.now() - t1) / 1000
  report.output = out
}
report.total_wall_s = (Date.now() - t0) / 1000
console.log(JSON.stringify(report, null, 1))
