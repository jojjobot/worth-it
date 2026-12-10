// Paints the BACKGROUND ART skies (2026-12-08, the user: "make some background art so it's not just plain
// background"): nebula-violet.jpg and nebula-ember.jpg in assets/textures, 1080x1920 (the frame), fixed seeds,
// no credit needed. Domain-warped fbm clouds in two colour ramps, dark dust lanes, a dense star field, a few
// big stars with diffraction spikes and one far spiral galaxy. Kept darker in the middle band where the
// objects stand so they stay the brightest thing on screen. Needs ffmpeg (raw RGB -> JPEG).
// node scripts/backdrop-art.mjs [--only violet|ember] [--into <dir>]
import { spawnSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2)
const into = args.includes('--into') ? args[args.indexOf('--into') + 1] : join(HERE, '..', 'assets', 'textures')
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null
const W = 1080, H = 1920

function rng(seed) {
  let a = seed >>> 0
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
function noise2(seed) {
  const r = rng(seed), P = new Uint8Array(512), G = new Float32Array(256)
  for (let i = 0; i < 256; i++) { P[i] = i; G[i] = r() }
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [P[i], P[j]] = [P[j], P[i]] }
  for (let i = 0; i < 256; i++) P[i + 256] = P[i]
  const s = (t) => t * t * (3 - 2 * t)
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, X = xi & 255, Y = yi & 255
    const a = G[P[P[X] + Y]], b = G[P[P[X + 1] + Y]], c = G[P[P[X] + Y + 1]], d = G[P[P[X + 1] + Y + 1]]
    const u = s(xf), v = s(yf)
    return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v
  }
}
const fbm = (n, oct) => (x, y) => { let s = 0, a = 0.5, f = 1, t = 0; for (let i = 0; i < oct; i++) { s += a * n(x * f, y * f); t += a; a *= 0.55; f *= 2.03 } return s / t }
const mix = (a, b, t) => a + (b - a) * t
const clamp = (v) => (v < 0 ? 0 : v > 1 ? 1 : v)
const smooth = (e0, e1, v) => { const t = clamp((v - e0) / (e1 - e0)); return t * t * (3 - 2 * t) }
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
function ramp(stops, t) {
  t = clamp(t)
  for (let i = 1; i < stops.length; i++) if (t <= stops[i][0]) {
    const [t0, c0] = stops[i - 1], [t1, c1] = stops[i], u = (t - t0) / (t1 - t0)
    return [0, 1, 2].map((k) => mix(c0[k], c1[k], u))
  }
  return stops[stops.length - 1][1]
}

const LOOKS = {
  violet: {
    seed: 7101, file: 'nebula-violet.jpg',
    a: [[0, hex('#000000')], [0.35, hex('#1a0838')], [0.6, hex('#5a1a8c')], [0.8, hex('#c03aa8')], [1, hex('#ffb0e8')]],
    b: [[0, hex('#000000')], [0.4, hex('#04223a')], [0.7, hex('#0e7a9a')], [1, hex('#8ff0ff')]],
    galaxy: [0.78, 0.12, hex('#ffd8f0')], stars: hex('#e8e0ff'),
  },
  ember: {
    seed: 4242, file: 'nebula-ember.jpg',
    a: [[0, hex('#000000')], [0.35, hex('#2a0804')], [0.6, hex('#8a2208')], [0.8, hex('#ff6a1a')], [1, hex('#ffe0a0')]],
    b: [[0, hex('#000000')], [0.4, hex('#1a0a24')], [0.7, hex('#6a1a50')], [1, hex('#ff7aa8')]],
    galaxy: [0.2, 0.1, hex('#fff0d0')], stars: hex('#fff0e0'),
  },
  cobalt: {
    seed: 9137, lift: 0.5, file: 'nebula-cobalt.jpg',
    a: [[0, hex('#000000')], [0.35, hex('#06103e')], [0.6, hex('#1638a8')], [0.8, hex('#4a8cff')], [1, hex('#cfe4ff')]],
    b: [[0, hex('#000000')], [0.4, hex('#1e1206')], [0.7, hex('#8a5a16')], [1, hex('#ffd98a')]],
    galaxy: [0.8, 0.13, hex('#ffe6b8')], stars: hex('#e6eeff'),
  },
  aurora: {
    seed: 5573, lift: 0.22, file: 'nebula-aurora.jpg',
    a: [[0, hex('#000000')], [0.35, hex('#03261f')], [0.6, hex('#0a7a5c')], [0.8, hex('#2fe0a0')], [1, hex('#d4ffe6')]],
    b: [[0, hex('#000000')], [0.4, hex('#1a0838')], [0.7, hex('#6a2ab0')], [1, hex('#ff9af0')]],
    galaxy: [0.2, 0.12, hex('#e0fff2')], stars: hex('#e6fff6'),
  },
  // 2026-12-10: the Hubble palette (gold dust on teal gas) and a deep red on steel blue
  pillars: {
    seed: 3319, lift: 0.55, file: 'nebula-pillars.jpg',
    a: [[0, hex('#000000')], [0.35, hex('#2a1604')], [0.6, hex('#8c5410')], [0.8, hex('#f0aa3a')], [1, hex('#fff0c4')]],
    b: [[0, hex('#000000')], [0.35, hex('#032a30')], [0.65, hex('#0c7a80')], [1, hex('#7af0e6')]],
    galaxy: [0.8, 0.14, hex('#fff2d6')], stars: hex('#f4fffb'),
  },
  crimson: {
    seed: 6607, lift: 0.3, file: 'nebula-crimson.jpg',
    a: [[0, hex('#000000')], [0.35, hex('#2c040c')], [0.6, hex('#96122e')], [0.8, hex('#f0486a')], [1, hex('#ffd0d4')]],
    b: [[0, hex('#000000')], [0.35, hex('#081838')], [0.65, hex('#24509a')], [1, hex('#a8d0ff')]],
    galaxy: [0.2, 0.13, hex('#ffe0e0')], stars: hex('#ffeef0'),
  },
}

function paint(look) {
  const n1 = noise2(look.seed), n2 = noise2(look.seed + 1), n3 = noise2(look.seed + 2), n4 = noise2(look.seed + 3)
  const f1 = fbm(n1, 7), f2 = fbm(n2, 5), f3 = fbm(n3, 6), dust = fbm(n4, 6)
  const img = new Float32Array(W * H * 3)
  const S = 1 / 420
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const px = x * S, py = y * S
    // domain warp twice: the swirls nebula photos have
    const wx = f2(px + 3.1, py + 1.7) * 2.2, wy = f2(px + 8.3, py + 4.2) * 2.2
    const d1 = f1(px + wx, py + wy)
    const d2 = f3(px * 1.3 - wy, py * 1.3 + wx + 5)
    const lane = smooth(0.48, 0.62, dust(px * 2.1 + wx * 0.5, py * 2.1))
    // a diagonal glowing band, brightest across the top third, quieter where objects stand (y 30-70%)
    const band = Math.exp(-(((x / W) * 0.6 + (y / H) - 0.28) ** 2) / 0.05)
    const lower = Math.exp(-(((x / W) * -0.5 + (y / H) - 0.93) ** 2) / 0.012) * 0.5
    const mid = 1 - 0.45 * Math.exp(-(((y / H) - 0.48) ** 2) / 0.02)
    const amt = clamp((band + lower) * 1.25 + 0.15 + (look.lift ?? 0)) * mid
    const ca = ramp(look.a, smooth(0.35, 0.78, d1) * amt * (1 - lane * 0.85))
    const cb = ramp(look.b, smooth(0.42, 0.8, d2) * amt * 0.9 * (1 - lane * 0.7))
    const i = (y * W + x) * 3
    for (let k = 0; k < 3; k++) img[i + k] = 1 - (1 - ca[k]) * (1 - cb[k]) // screen
  }
  const r = rng(look.seed + 99)
  const add = (x, y, c, a) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const i = ((y | 0) * W + (x | 0)) * 3; for (let k = 0; k < 3; k++) img[i + k] += c[k] * a }
  // far galaxy: tilted spiral of soft dots
  const [gx, gy, gc] = look.galaxy
  for (let s = 0; s < 9000; s++) {
    const arm = s % 2, t = r() * 6, rad = t * 11 + r() * 8, ang = t * 1.1 + arm * Math.PI + (r() - 0.5) * 0.6
    const ex = Math.cos(ang) * rad, ey = Math.sin(ang) * rad * 0.42
    const c = Math.cos(-0.5), sn = Math.sin(-0.5)
    add(gx * W + ex * c - ey * sn, gy * H + ex * sn + ey * c, gc, 0.05 * (1.3 - t / 6))
  }
  for (let yy = -14; yy <= 14; yy++) for (let xx = -22; xx <= 22; xx++) add(gx * W + xx, gy * H + yy, gc, 0.5 * Math.exp(-(xx * xx / 70 + yy * yy / 18)))
  // star field: many faint, some bright, coloured a little
  const tints = [look.stars, hex('#aecbff'), hex('#ffd2a0'), hex('#ffffff')]
  for (let s = 0; s < 9000; s++) {
    const x = r() * W, y = r() * H, b = Math.pow(r(), 5) * 1.6 + 0.06, c = tints[Math.floor(r() * 4)]
    const rad = b > 0.6 ? 2 : 1
    for (let yy = -rad; yy <= rad; yy++) for (let xx = -rad; xx <= rad; xx++) add(x + xx, y + yy, c, b * Math.exp(-(xx * xx + yy * yy) / (0.5 * rad)))
  }
  // a handful of big stars with diffraction spikes
  for (let s = 0; s < 9; s++) {
    const x = r() * W, y = r() < 0.5 ? r() * H * 0.3 : H * (0.72 + r() * 0.28), c = tints[Math.floor(r() * 4)], b = 0.8 + r() * 0.8
    for (let yy = -40; yy <= 40; yy++) for (let xx = -40; xx <= 40; xx++) {
      const d2 = xx * xx + yy * yy
      const glow = Math.exp(-d2 / 30) * 1.2 + Math.exp(-d2 / 400) * 0.18
      const spike = (Math.exp(-yy * yy / 0.8) + Math.exp(-xx * xx / 0.8)) * Math.exp(-Math.sqrt(d2) / 14) * 0.7
      add(x + xx, y + yy, c, b * (glow + spike))
    }
  }
  const out = Buffer.alloc(W * H * 3)
  for (let i = 0; i < img.length; i++) out[i] = Math.round(255 * Math.pow(clamp(img[i]), 1 / 1.05))
  return out
}

mkdirSync(into, { recursive: true })
for (const [name, look] of Object.entries(LOOKS)) {
  if (only && only !== name) continue
  const t = Date.now()
  const raw = paint(look)
  const res = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${W}x${H}`, '-i', '-', '-q:v', '2', join(into, look.file)], { input: raw })
  if (res.status !== 0) throw new Error(String(res.stderr))
  console.log(`${look.file} (${((Date.now() - t) / 1000).toFixed(1)} s)`)
}
