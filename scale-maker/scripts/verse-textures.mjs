// Made textures for the "verses" video (2026-10-25, copying An-Ki's "How Big is the Outerverse" Short):
//   cmb.jpg        - the cosmic microwave background as a pale speckle (white, gold, sky-blue) - Observable Universe
//   cmb-blue.jpg   - the same leaning blue-white - Universe
//   cmb-dark.jpg   - the same speckle in deep blue with red-orange - the Larger Universe
//   megaverse.jpg  - green filaments with purple patches and yellow sparks
//   hyperverse.jpg - a purple lattice of cells with a few gold threads
//   omniverse.jpg  - soft pink-and-white bubbles
//   outerverse.jpg - small bubbles in purple, pink, blue and white with bright rims
//   verse-ring-blue.png / verse-ring-orange.png - the two glowing ring strips (inner edge left, outer right, like saturn-ring.png)
// Imaginary things, so nothing to photograph: drawn here. Equirectangular 2048x1024 like the planet maps, so
// `sphere3d` wears them like any planet. Plain JS on raw pixels; ffmpeg writes the files. Fixed seeds: the same
// files every time, no credit needed.
// node scripts/verse-textures.mjs [--into <dir>] [--force] [--only cmb]
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const W = 2048, H = 1024

/** Every texel's point on the unit sphere (y up), in three's SphereGeometry layout. */
function pointAt(i, j) {
  const lon = ((i + 0.5) / W) * 2 * Math.PI - Math.PI
  const lat = Math.PI / 2 - ((j + 0.5) / H) * Math.PI
  return [Math.cos(lat) * Math.cos(lon), Math.sin(lat), -Math.cos(lat) * Math.sin(lon)]
}

function hash3(x, y, z, seed) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1440662683) ^ Math.imul(seed, 2246822519)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295
}

const smooth = (t) => t * t * (3 - 2 * t)
function noise3(x, y, z, seed) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z)
  const u = smooth(x - xi), v = smooth(y - yi), w = smooth(z - zi)
  let out = 0
  for (let c = 0; c < 8; c++) {
    const dx = c & 1, dy = (c >> 1) & 1, dz = (c >> 2) & 1
    out += hash3(xi + dx, yi + dy, zi + dz, seed) * (dx ? u : 1 - u) * (dy ? v : 1 - v) * (dz ? w : 1 - w)
  }
  return out
}
/** Sum of octaves, each `gain` of the one before; the result centred on 0. */
function fbm(p, f, octaves, seed, gain = 0.5) {
  let s = 0, a = 1, n = 0
  for (let o = 0; o < octaves; o++) { s += a * (noise3(p[0] * f, p[1] * f, p[2] * f, seed + o * 97) - 0.5); n += a; a *= gain; f *= 2 }
  return s / n
}
/** Sharp bright ridges where the noise crosses its middle - filaments. */
function ridged(p, f, octaves, seed) {
  let s = 0, a = 1, n = 0
  for (let o = 0; o < octaves; o++) { s += a * (1 - Math.abs(2 * noise3(p[0] * f, p[1] * f, p[2] * f, seed + o * 131) - 1)) ** 3; n += a; a *= 0.55; f *= 2.1 }
  return s / n
}

/** Nearest and second-nearest jittered cell points (Worley F1, F2) and the nearest cell's id. */
function worley(x, y, z, seed) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z)
  let f1 = 9, f2 = 9, id = 0
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
    const cx = xi + dx, cy = yi + dy, cz = zi + dz
    const px = cx + hash3(cx, cy, cz, seed), py = cy + hash3(cx, cy, cz, seed + 1), pz = cz + hash3(cx, cy, cz, seed + 2)
    const d = (px - x) ** 2 + (py - y) ** 2 + (pz - z) ** 2
    if (d < f1) { f2 = f1; f1 = d; id = hash3(cx, cy, cz, seed + 3) } else if (d < f2) f2 = d
  }
  return { f1: Math.sqrt(f1), f2: Math.sqrt(f2), id }
}

const clamp01 = (t) => Math.min(1, Math.max(0, t))
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]
const mixRgb = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
/** A colour ramp: stops [[at, '#hex'], ...] in rising order. */
function ramp(stops) {
  const s = stops.map(([at, c]) => [at, hex(c)])
  return (v) => {
    if (v <= s[0][0]) return s[0][1]
    for (let k = 1; k < s.length; k++) if (v <= s[k][0]) return mixRgb(s[k - 1][1], s[k][1], (v - s[k - 1][0]) / (s[k][0] - s[k - 1][0]))
    return s[s.length - 1][1]
  }
}

/** Fills `px` with field(p) for every texel, then colours it after normalising by its own mean and spread. */
function paintNormalised(px, field, colour) {
  const v = new Float32Array(W * H)
  let sum = 0, sq = 0
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = field(pointAt(i, j)); v[j * W + i] = x; sum += x; sq += x * x }
  const mean = sum / v.length, sd = Math.sqrt(Math.max(1e-12, sq / v.length - mean * mean))
  for (let k = 0; k < v.length; k++) { const c = colour((v[k] - mean) / sd); px[k * 3] = c[0]; px[k * 3 + 1] = c[1]; px[k * 3 + 2] = c[2] }
}

// The microwave background, copied from An-Ki's spheres (the real Planck map, zoomed in on their frames, 2026-10-25):
// HIGH-KEY - most of it near-white, pastel gold and sky-blue worm-shaped blobs with white between them (that is what
// makes the colours melt into one glow), a few deeper orange flecks; whole regions lean gold or blue.
// Small blobs (the first octave ~1/38 of the radius) plus a slow regional lean.
const cmbField = (p, lean = 0) => fbm(p, 38, 3, 7101, 0.55) + 0.45 * fbm(p, 2.6, 3, 7303) + lean
const PALE = ramp([[-2.5, '#3a92da'], [-1.6, '#6cb6e8'], [-1.0, '#a6d6f2'], [-0.45, '#dcf0f8'], [0.0, '#fdfaf1'],
  [0.5, '#f8e4ab'], [1.05, '#f0b866'], [1.75, '#e18e3a'], [2.6, '#c35e25']])
function cmb(px) {
  paintNormalised(px, (p) => cmbField(p), PALE)
}
// The Universe's: the same map turned another way, leaning blue-white (An-Ki's second sphere is bluer than the first).
function cmbBlue(px) {
  paintNormalised(px, (p) => cmbField([p[2], p[0], p[1]]) - 0.012, (z) => PALE(z - 0.35))
}
// The Larger Universe's: royal blue with a fine darker grain and light-cyan specks, orange-red blobs with a thin DARK
// outline where blue meets orange (it makes the orange stand out), yellow at their hottest.
function cmbDark(px) {
  paintNormalised(px, (p) => cmbField([p[1], p[2], p[0]]) + 0.25 * fbm(p, 120, 2, 7404), ramp([
    [-2.4, '#8fe3ff'], [-1.9, '#3f8cff'], [-1.2, '#2a44ec'], [-0.2, '#2236d8'], [0.45, '#1b26b0'],
    [0.7, '#140c3a'], [0.82, '#5a140c'], [0.95, '#f2461b'], [1.6, '#ff6a22'], [2.4, '#ffc24a']]))
}

function megaverse(px) {
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const p = pointAt(i, j)
    const fil = ridged(p, 4, 5, 3301)
    const patch = clamp01((fbm(p, 2.2, 3, 3402) + 0.08) * 4)
    const core = Math.exp(-(((p[0] - 0.2) ** 2 + (p[1] + 0.1) ** 2 + (p[2] - 0.95) ** 2) / 0.12))
    let c = mixRgb(hex('#081408'), hex('#3fbf3a'), clamp01(fil * 1.6))
    c = mixRgb(c, hex('#9a2fb8'), patch * 0.55 * (1 - clamp01(fil * 1.4)))
    c = mixRgb(c, hex('#f4f07a'), clamp01(core * 1.2 + (fil > 0.62 ? (fil - 0.62) * 2.5 : 0)))
    const spark = hash3(Math.floor(p[0] * 300), Math.floor(p[1] * 300), Math.floor(p[2] * 300), 3503)
    if (spark > 0.9965) c = hex('#fff6b0')
    px.set(c.map(Math.round), (j * W + i) * 3)
  }
}

function hyperverse(px) {
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const p = pointAt(i, j)
    const w = worley(p[0] * 9, p[1] * 9, p[2] * 9, 4401)
    const edge = clamp01(1 - (w.f2 - w.f1) * 9)
    const inside = clamp01(1 - w.f1 * 1.4)
    let c = mixRgb(hex('#3d1466'), hex('#9a5ad6'), inside * (0.6 + 0.4 * w.id))
    c = mixRgb(c, hex('#ead6ff'), edge ** 2)
    const gold = ridged(p, 1.6, 3, 4502)
    if (gold > 0.7) c = mixRgb(c, hex('#f2c45a'), clamp01((gold - 0.7) * 6))
    px.set(c.map(Math.round), (j * W + i) * 3)
  }
}

function omniverse(px) {
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const p = pointAt(i, j)
    const w = worley(p[0] * 7, p[1] * 7, p[2] * 7, 5501)
    const r = clamp01(w.f1 / Math.max(1e-6, (w.f1 + w.f2) / 2))
    let c = mixRgb(hex('#fff4fa'), hex('#e9a6c8'), smooth(clamp01(r * 1.1)))
    c = mixRgb(c, hex('#a85c86'), clamp01((r - 0.85) * 5))
    c = mixRgb(c, hex('#f7d9a8'), 0.25 * w.id)
    px.set(c.map(Math.round), (j * W + i) * 3)
  }
}

function outerverse(px) {
  const palette = ['#b04ad8', '#e05ab8', '#7a6cf0', '#f6f0ff', '#5ac8e8', '#ff7ad6', '#9b7bff'].map(hex)
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const p = pointAt(i, j)
    const w = worley(p[0] * 10, p[1] * 10, p[2] * 10, 6601)
    const r = clamp01(w.f1 / Math.max(1e-6, (w.f1 + w.f2) / 2))
    const own = palette[Math.floor(w.id * palette.length) % palette.length]
    let c = mixRgb(mixRgb(own, hex('#ffffff'), 0.35), own, smooth(r))
    c = mixRgb(c, hex('#ffffff'), clamp01((r - 0.78) * 6) * (1 - clamp01((r - 0.93) * 12)))
    c = mixRgb(c, hex('#2a0c3e'), clamp01((r - 0.93) * 12))
    px.set(c.map(Math.round), (j * W + i) * 3)
  }
}

// ---- rings: 1024 x 64 strips, RGBA, inner edge on the left ----
const RW = 1024, RH = 64
function ringStrip(px, at) {
  for (let i = 0; i < RW; i++) {
    const [r, g, b, a] = at((i + 0.5) / RW)
    for (let y = 0; y < RH; y++) px.set([r, g, b, Math.round(clamp01(a) * 255)].map(Math.round), (y * RW + i) * 4)
  }
}
const edgeFade = (u) => smooth(clamp01(u / 0.05)) * smooth(clamp01((1 - u) / 0.05))
/** An-Ki's Universe ring: one broad, bright blue band with a thin lighter line near the inside and a faint gap. */
function ringBlue(px) {
  ringStrip(px, (u) => {
    let c = mixRgb(hex('#3f7cf0'), hex('#8cc6ff'), 0.5 + 0.5 * Math.sin(u * 18))
    if (Math.abs(u - 0.22) < 0.02) c = hex('#cfe8ff')
    const gap = Math.abs(u - 0.62) < 0.015 ? 0.35 : 1
    return [...c, 0.92 * edgeFade(u) * gap]
  })
}
/** The Larger Universe's rings: orange and yellow bands, two dark lanes, a red outer band. */
function ringOrange(px) {
  ringStrip(px, (u) => {
    let c = u < 0.55 ? mixRgb(hex('#f7b24a'), hex('#ffd27a'), u / 0.55) : mixRgb(hex('#ff9a3a'), hex('#e23a22'), (u - 0.55) / 0.45)
    let a = 0.95
    if (Math.abs(u - 0.5) < 0.025) a = 0.15
    if (Math.abs(u - 0.78) < 0.012) { c = hex('#4a1408'); a = 0.8 }
    return [...c, a * edgeFade(u)]
  })
}

export const VERSE_TEXTURES = [
  { name: 'cmb', file: 'cmb.jpg', make: cmb },
  { name: 'cmb-blue', file: 'cmb-blue.jpg', make: cmbBlue },
  { name: 'cmb-dark', file: 'cmb-dark.jpg', make: cmbDark },
  { name: 'megaverse', file: 'megaverse.jpg', make: megaverse },
  { name: 'hyperverse', file: 'hyperverse.jpg', make: hyperverse },
  { name: 'omniverse', file: 'omniverse.jpg', make: omniverse },
  { name: 'outerverse', file: 'outerverse.jpg', make: outerverse },
  { name: 'ring-blue', file: 'verse-ring-blue.png', make: ringBlue, ring: true },
  { name: 'ring-orange', file: 'verse-ring-orange.png', make: ringOrange, ring: true },
]

/** Makes one texture at `out` with ffmpeg. */
export function makeVerse(t, out, ffmpeg) {
  const px = new Uint8Array(t.ring ? RW * RH * 4 : W * H * 3)
  t.make(px)
  const args = t.ring
    ? ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${RW}x${RH}`, '-i', '-', out]
    : ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${W}x${H}`, '-i', '-', '-q:v', '2', out]
  const r = spawnSync(ffmpeg, args, { input: px })
  if (r.status !== 0) throw new Error(`ffmpeg could not write ${out}: ${r.stderr}`)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { findFfmpeg } = await import('../server/ffmpeg.js')
  const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
  const at = process.argv.indexOf('--into')
  const dir = at > 0 ? path.resolve(process.argv[at + 1]) : path.join(ROOT, 'assets', 'textures')
  const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : null
  const ff = findFfmpeg()
  if (!ff.ffmpegPath) throw new Error('ffmpeg is needed to write the textures')
  for (const t of VERSE_TEXTURES) {
    if (only && t.name !== only) continue
    const out = path.join(dir, t.file)
    if (existsSync(out) && !process.argv.includes('--force')) { console.log(`${t.file}: already there`); continue }
    const started = Date.now()
    makeVerse(t, out, ff.ffmpegPath)
    console.log(`${t.file}: made in ${((Date.now() - started) / 1000).toFixed(1)} s`)
  }
}
