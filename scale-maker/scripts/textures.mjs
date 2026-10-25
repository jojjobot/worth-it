// What is in assets/textures, and what each one looks like - without starting the app or rendering
// a video (2026-10-25, a brief that had guessed at texture names for ten days).
//
//   npm run textures              the inventory: every file, its size in pixels and on disk, and
//                                 which files in src/ name it. Also written to assets/TEXTURES.md.
//   npm run textures -- --sheet   one full-frame still (1080x1920) per texture in data/texture-sheet/:
//                                 the globe from the front and the back, north pole and south pole
//                                 tipped towards you (seams and filled poles show there), and the flat
//                                 map under them. Plus contact-NN.png pages of 24 to look through.
//                                 Ring strips are shown stretched over a checkerboard (their see-through
//                                 parts show). Drawn here in plain JS, lit from the upper left like the
//                                 app - NOT the app's own drawing (no Punch, no turning).
//
// Reads only assets/textures and src/; writes only assets/TEXTURES.md and data/texture-sheet/.
import { spawnSync } from 'node:child_process'
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const TEX = path.join(ROOT, 'assets', 'textures')
const SRC = path.join(ROOT, 'src')
const SHEET = path.join(ROOT, 'data', 'texture-sheet')
const PICTURE = /\.(jpe?g|png|webp)$/i

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { maxBuffer: 1 << 29, windowsHide: true, ...opts })
  if (r.error) throw new Error(`${cmd} could not be started - is it installed? (${r.error.message})`)
  return r
}

function dims(file) {
  const r = run('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', file], { encoding: 'utf8' })
  const [w, h] = r.stdout.trim().split(',').map(Number)
  return w && h ? { w, h } : null
}

function sourceFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name)
    return e.isDirectory() ? sourceFiles(p) : /\.(tsx?|mjs|js)$/.test(e.name) ? [p] : []
  })
}

const files = readdirSync(TEX).filter((f) => PICTURE.test(f) && statSync(path.join(TEX, f)).isFile()).sort()

// ---- inventory -------------------------------------------------------------------------------
const sources = sourceFiles(SRC).map((p) => ({ rel: path.relative(ROOT, p).replace(/\\/g, '/'), text: readFileSync(p, 'utf8').toLowerCase() }))
const rows = files.map((f) => {
  const full = path.join(TEX, f)
  const d = dims(full)
  const usedIn = sources.filter((s) => s.text.includes(f.toLowerCase())).map((s) => s.rel)
  return { f, d, kb: Math.round(statSync(full).size / 1024), usedIn }
})
const line = (r) => `| ${r.f} | ${r.d ? `${r.d.w} x ${r.d.h}` : 'unreadable'} | ${r.kb.toLocaleString('en')} KB | ${r.usedIn.join(', ') || '-'} |`
const head = '| File | Pixels | On disk | Named in src/ |\n|---|---|---|---|'
const referenced = rows.filter((r) => r.usedIn.length)
const unused = rows.filter((r) => !r.usedIn.length)
const md = [
  '# Textures in assets/textures',
  '',
  `Made by \`npm run textures\` on ${new Date().toISOString().slice(0, 10)} - run it again after adding or removing a file.`,
  `${rows.length} pictures. Who made or supplied each one, and its licence: \`assets/textures/ATTRIBUTION.txt\`.`,
  '',
  '"Present but unused" means no file in src/ names it - NOT that a video cannot use it. A list line',
  'finds its texture by the name it gives (`| sphere3d | triton.jpg`) or, with none, by the object\'s',
  'name (`Mars | ... | sphere3d` finds mars.jpg or 2k_mars.jpg). A missing one is refused by',
  '`npm run today` and greys out "Make the video" on the page, naming the file and the line.',
  '',
  `## Referenced somewhere in src/ (${referenced.length})`,
  '',
  head, ...referenced.map(line),
  '',
  `## Present but unused by src/ (${unused.length})`,
  '',
  head, ...unused.map(line),
  '',
].join('\n')
writeFileSync(path.join(ROOT, 'assets', 'TEXTURES.md'), md)
console.log(md)
console.log('Written to assets/TEXTURES.md')

if (!process.argv.includes('--sheet')) process.exit(0)

// ---- contact sheet ---------------------------------------------------------------------------
const FW = 1080, FH = 1920, TW = 2048, TH = 1024
const GLOBE = 500 // diameter of each of the four globes
const BG = [12, 12, 16]

function decode(file, w, h, fmt = 'rgb24') {
  const r = run('ffmpeg', ['-v', 'error', '-i', file, '-vf', `scale=${w}:${h}:flags=lanczos`, '-f', 'rawvideo', '-pix_fmt', fmt, '-'])
  if (r.status !== 0) return null
  return r.stdout
}

function savePng(buf, w, h, dest) {
  const r = run('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${w}x${h}`, '-i', '-', dest], { input: buf })
  if (r.status !== 0) throw new Error(`could not save ${dest}`)
}

/** A globe at (cx, cy): turned `turn` (0 = the map's middle faces you), north tipped towards you by `tilt` degrees. */
function globe(frame, tex, cx, cy, turn, tilt) {
  const R = GLOBE / 2 - 2, a = (tilt * Math.PI) / 180
  for (let py = -R; py < R; py++) for (let px = -R; px < R; px++) {
    const x = (px + 0.5) / R, y = -(py + 0.5) / R, r2 = x * x + y * y
    if (r2 > 1) continue
    const z = Math.sqrt(1 - r2)
    const y2 = y * Math.cos(a) + z * Math.sin(a), z2 = -y * Math.sin(a) + z * Math.cos(a)
    const lat = Math.asin(Math.max(-1, Math.min(1, y2))), lon = Math.atan2(x, z2) + turn * 2 * Math.PI
    const u = ((Math.floor((lon / (2 * Math.PI) + 0.5) * TW) % TW) + TW) % TW
    const v = Math.min(TH - 1, Math.floor((0.5 - lat / Math.PI) * TH))
    const light = Math.min(1.2, Math.max(0.12, -0.35 * x + 0.45 * y + 0.8 * z))
    const o = 3 * ((cy + py) * FW + cx + px), t = 3 * (v * TW + u)
    for (let c = 0; c < 3; c++) frame[o + c] = Math.min(255, tex[t + c] * light)
  }
}

function frameFor(file) {
  const frame = Buffer.alloc(FW * FH * 3)
  for (let p = 0; p < FW * FH; p++) frame.set(BG, 3 * p)
  const d = dims(file)
  if (!d) return null
  const wide = d.w / d.h
  if (Math.abs(wide - 2) < 0.05) {
    const tex = decode(file, TW, TH)
    if (!tex) return null
    const q = GLOBE / 2 + 20
    globe(frame, tex, FW / 2 - q + 10, 40 + GLOBE / 2, 0, 25)      // front, north
    globe(frame, tex, FW / 2 + q - 10, 40 + GLOBE / 2, 0.5, 25)    // back (the seam), north
    globe(frame, tex, FW / 2 - q + 10, 80 + 1.5 * GLOBE, 0, -25)   // front, south
    globe(frame, tex, FW / 2 + q - 10, 80 + 1.5 * GLOBE, 0.5, -25) // back, south
    const mw = FW - 40, mh = mw / 2, map = decode(file, mw, mh)
    const top = 120 + 2 * GLOBE
    for (let y = 0; y < mh; y++) map.copy(frame, 3 * ((top + y) * FW + 20), 3 * y * mw, 3 * (y + 1) * mw)
    return frame
  }
  // Anything else (ring strips, odd shapes): stretched to fit, over a checkerboard so see-through shows.
  const w = FW - 40, h = Math.min(FH - 80, Math.round(wide > 4 ? 400 : w / wide))
  const px = decode(file, w, h, 'rgba')
  if (!px) return null
  const top = Math.round((FH - h) / 2)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const s = 4 * (y * w + x), al = px[s + 3] / 255
    const chk = ((x >> 4) + (y >> 4)) % 2 ? 70 : 40
    const o = 3 * ((top + y) * FW + 20 + x)
    for (let c = 0; c < 3; c++) frame[o + c] = Math.round(px[s + c] * al + chk * (1 - al))
  }
  return frame
}

mkdirSync(SHEET, { recursive: true })
const SW = 216, SH = 384, PER_ROW = 6, PER_PAGE = 24
const small = []
for (const f of files) {
  const frame = frameFor(path.join(TEX, f))
  if (!frame) { console.log(`  could not read ${f}`); continue }
  savePng(frame, FW, FH, path.join(SHEET, f.replace(/\.\w+$/, '.png')))
  const s = Buffer.alloc(SW * SH * 3), k = FW / SW
  for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) for (let c = 0; c < 3; c++) {
    let sum = 0
    for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) sum += frame[3 * ((y * k + j) * FW + x * k + i) + c]
    s[3 * (y * SW + x) + c] = sum / (k * k)
  }
  small.push(s)
  process.stdout.write('.')
}
console.log()
for (let p = 0; p * PER_PAGE < small.length; p++) {
  const tiles = small.slice(p * PER_PAGE, (p + 1) * PER_PAGE)
  const rowsN = Math.ceil(tiles.length / PER_ROW), W = SW * PER_ROW, H = SH * rowsN
  const page = Buffer.alloc(W * H * 3)
  tiles.forEach((t, i) => {
    const ox = (i % PER_ROW) * SW, oy = Math.floor(i / PER_ROW) * SH
    for (let y = 0; y < SH; y++) t.copy(page, 3 * ((oy + y) * W + ox), 3 * y * SW, 3 * (y + 1) * SW)
  })
  savePng(page, W, H, path.join(SHEET, `contact-${String(p + 1).padStart(2, '0')}.png`))
}
const order = files.map((f, i) => `${String(Math.floor(i / PER_PAGE) + 1).padStart(2, '0')}/${(i % PER_PAGE) + 1} ${f}`)
writeFileSync(path.join(SHEET, 'contact-order.txt'), order.join('\n') + '\n')
console.log(`${small.length} stills + ${Math.ceil(small.length / PER_PAGE)} contact pages in data/texture-sheet (tile order: contact-order.txt)`)
