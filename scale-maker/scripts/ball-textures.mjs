// Made textures for everyday balls that have no photo map (2026-10-07): basketball.jpg (pebbled
// orange, the eight-panel black seams) and fast-dish.jpg (the FAST telescope: a spherical
// surface of aluminium panels, so a silver ball tiled in panels with thin gaps). Equirectangular,
// 2048x1024, the same layout as the planet maps, so `sphere3d` wears them like any planet.
// Pixel work is plain JS on raw RGB; ffmpeg writes the JPEG. Fixed seeds: the same file every time.
// node scripts/ball-textures.mjs [--into <dir>] [--force] [--only basketball]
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
function fbm(p, f, octaves, seed) {
  let s = 0, a = 1, n = 0
  for (let o = 0; o < octaves; o++) { s += a * noise3(p[0] * f, p[1] * f, p[2] * f, seed + o * 97); n += a; a /= 2; f *= 2 }
  return s / n
}

/** Distance to the nearest jittered cell point (Worley F1), in cell units. */
function worley(x, y, z, seed) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z)
  let best = 9
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
    const cx = xi + dx, cy = yi + dy, cz = zi + dz
    const px = cx + hash3(cx, cy, cz, seed), py = cy + hash3(cx, cy, cz, seed + 1), pz = cz + hash3(cx, cy, cz, seed + 2)
    const d = (px - x) ** 2 + (py - y) ** 2 + (pz - z) ** 2
    if (d < best) best = d
  }
  return Math.sqrt(best)
}

const mix = (a, b, t) => a + (b - a) * t
const clamp01 = (t) => Math.min(1, Math.max(0, t))

/**
 * A basketball. Seams: two great circles at right angles (x = 0, y = 0) and the two curved ones
 * round the left/right axis - they cross the horizontal seam but never the vertical one, as on a
 * real ball - bent a little so they read as curves. Leather: orange, a big soft fBm for wear,
 * and ~40,000 pebbles (Worley bumps) lit from the upper left, a hair darker between them.
 */
function basketball(px) {
  const base = [205, 92, 28], seam = [24, 17, 14]
  const SEAM = 0.011
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const p = pointAt(i, j)
    const [x, y, z] = p
    const curve = Math.abs(Math.abs(x) - (0.66 - 0.22 * z * z))
    const d = Math.min(Math.abs(x), Math.abs(y), curve) // ~ distance to the nearest seam, in radii
    const wear = fbm(p, 2.5, 4, 11)
    const pebble = worley(x * 70, y * 70, z * 70, 23) // 0 at a pebble's top, ~0.6-0.9 between
    const bump = 1 - clamp01(pebble / 0.75)
    let k = 0.86 + 0.16 * wear + 0.13 * bump * bump - 0.05
    // A groove either side of each seam: the leather dips into it and darkens.
    k *= 1 - 0.28 * clamp01(1 - (d - SEAM) / (SEAM * 2.2))
    const on = clamp01((SEAM - d) / (SEAM * 0.35) + 0.5)
    const o = (j * W + i) * 3
    for (let c = 0; c < 3; c++) px[o + c] = Math.round(mix(base[c] * k, seam[c] * (0.9 + 0.2 * wear), on))
  }
}

/** Fibonacci points on the sphere: near-even spacing, so the panels come out near-equal. */
function fibonacci(n) {
  const pts = [], g = Math.PI * (3 - Math.sqrt(5))
  for (let k = 0; k < n; k++) {
    const y = 1 - (2 * (k + 0.5)) / n, r = Math.sqrt(1 - y * y)
    pts.push([Math.cos(g * k) * r, y, Math.sin(g * k) * r])
  }
  return pts
}

/**
 * The FAST dish: aluminium panels (spherical Voronoi on 1,800 near-even points), each a slightly
 * different brightness and with a faint sheen across it, thin dark gaps between them, and the
 * steel net's darker nodes where three panels meet.
 */
function fastDish(px) {
  const pts = fibonacci(1800)
  // Buckets by latitude/longitude so each texel only measures its neighbourhood.
  const BL = 48, BO = 96, buckets = Array.from({ length: BL * BO }, () => [])
  const cell = (p) => {
    const lat = Math.asin(Math.max(-1, Math.min(1, p[1]))), lon = Math.atan2(p[2], p[0])
    return [Math.min(BL - 1, Math.floor(((lat + Math.PI / 2) / Math.PI) * BL)), Math.min(BO - 1, Math.floor(((lon + Math.PI) / (2 * Math.PI)) * BO))]
  }
  pts.forEach((p, k) => { const [a, b] = cell(p); buckets[a * BO + b].push(k) })
  const shade = pts.map((_, k) => 0.9 + 0.12 * hash3(k, 7, 3, 41))
  const base = [196, 204, 211], gap = [58, 64, 70]
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const p = pointAt(i, j)
    const [a, b] = cell(p)
    let d1 = 9, d2 = 9, k1 = 0
    // Near the poles a bucket is narrow in longitude: look further round there.
    const reach = Math.min(BO / 2, Math.ceil(2 / Math.max(0.08, Math.cos(((a + 0.5) / BL - 0.5) * Math.PI))))
    for (let da = -2; da <= 2; da++) {
      const aa = a + da
      if (aa < 0 || aa >= BL) continue
      for (let db = -reach; db <= reach; db++) {
        for (const k of buckets[aa * BO + ((b + db + BO) % BO)]) {
          const q = pts[k]
          const d = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2
          if (d < d1) { d2 = d1; d1 = d; k1 = k } else if (d < d2) d2 = d
        }
      }
    }
    const edge = Math.sqrt(d2) - Math.sqrt(d1) // ~0 on a gap between two panels
    const on = clamp01(1 - (edge - 0.0016) / 0.0018)
    const sheen = 0.94 + 0.1 * (0.5 + 0.5 * p[1]) + 0.04 * fbm(p, 6, 3, 5)
    const k = shade[k1] * sheen
    const o = (j * W + i) * 3
    for (let c = 0; c < 3; c++) px[o + c] = Math.round(Math.min(255, mix(base[c] * k, gap[c], on)))
  }
}

export const BALLS = [
  { name: 'basketball', file: 'basketball.jpg', make: basketball },
  { name: 'fast-dish', file: 'fast-dish.jpg', make: fastDish },
]

/** Makes one ball's texture at `out` with ffmpeg. */
export function makeBall(ball, out, ffmpeg) {
  const px = new Uint8Array(W * H * 3)
  ball.make(px)
  const r = spawnSync(ffmpeg, ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${W}x${H}`, '-i', '-', '-q:v', '2', out], { input: px })
  if (r.status !== 0) throw new Error(`ffmpeg could not write ${out}: ${r.stderr}`)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { findFfmpeg } = await import('../server/ffmpeg.js')
  const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
  const at = process.argv.indexOf('--into')
  const dir = at > 0 ? path.resolve(process.argv[at + 1]) : path.join(ROOT, 'assets', 'textures')
  const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : null
  const ff = findFfmpeg()
  if (!ff.ffmpegPath) throw new Error("ffmpeg is needed to write the textures")
  const ffmpeg = ff.ffmpegPath
  for (const ball of BALLS) {
    if (only && ball.name !== only) continue
    const out = path.join(dir, ball.file)
    if (existsSync(out) && !process.argv.includes('--force')) { console.log(`${ball.file}: already there`); continue }
    const t = Date.now()
    makeBall(ball, out, ffmpeg)
    console.log(`${ball.file}: made in ${((Date.now() - t) / 1000).toFixed(1)} s`)
  }
}
