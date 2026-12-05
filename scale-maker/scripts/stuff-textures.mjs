// Made textures for "EVERYTHING AS ONE BALL" (2026-12-05): a ball of each STUFF rather than a planet - a crowd seen
// from above, plastic litter, crude oil with its rainbow sheen, lake water with caustics, salt crystals, deep ocean,
// and sky with clouds. Equirectangular 2048x1024 like the planet maps, so `sphere3d` wears them. Pixel work is plain
// JS on raw RGB (sampled on the SPHERE, so nothing pinches at the poles); ffmpeg writes the JPEG. Fixed seeds: the
// same file every time. No credit needed - made here.
// node scripts/stuff-textures.mjs [--into <dir>] [--force] [--only crowd]
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const W = 2048, H = 1024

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
function fbm(p, f, octaves, seed, keep = 0.5) {
  let s = 0, a = 1, n = 0
  for (let o = 0; o < octaves; o++) { s += a * noise3(p[0] * f + o * 1.7, p[1] * f, p[2] * f, seed + o * 97); n += a; a *= keep; f *= 2 }
  return s / n
}
/** Ridged fbm: sharp crests (0..1). */
function ridged(p, f, octaves, seed) {
  let s = 0, a = 1, n = 0
  for (let o = 0; o < octaves; o++) { s += a * (1 - Math.abs(noise3(p[0] * f, p[1] * f, p[2] * f, seed + o * 31) * 2 - 1)) ** 2; n += a; a *= 0.5; f *= 2 }
  return s / n
}
/** Worley: nearest and second-nearest distance, the nearest cell's id (0..1) and its offset from the point. */
function worley(x, y, z, seed) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z)
  let d1 = 9, d2 = 9, id = 0, ox = 0, oy = 0, oz = 0
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
    const cx = xi + dx, cy = yi + dy, cz = zi + dz
    const px = cx + hash3(cx, cy, cz, seed), py = cy + hash3(cx, cy, cz, seed + 1), pz = cz + hash3(cx, cy, cz, seed + 2)
    const d = (px - x) ** 2 + (py - y) ** 2 + (pz - z) ** 2
    if (d < d1) { d2 = d1; d1 = d; id = hash3(cx, cy, cz, seed + 3); ox = x - px; oy = y - py; oz = z - pz }
    else if (d < d2) d2 = d
  }
  return { d1: Math.sqrt(d1), d2: Math.sqrt(d2), id, ox, oy, oz }
}

const mix = (a, b, t) => a + (b - a) * t
const clamp01 = (t) => Math.min(1, Math.max(0, t))
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]
const mixc = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]
const scale = (c, k) => [c[0] * k, c[1] * k, c[2] * k]
const pick = (list, u) => list[Math.min(list.length - 1, Math.floor(u * list.length))]
/** Light from the upper left, for a little bump on a round thing: (dx, dy) = offset from its centre, r = its radius. */
const dome = (dx, dy, r) => 1 + 0.35 * clamp01(1 - Math.hypot(dx, dy) / r) * (-dx - dy) / r

function paint(px, fn) {
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const c = fn(pointAt(i, j))
    const o = (j * W + i) * 3
    px[o] = Math.max(0, Math.min(255, c[0])); px[o + 1] = Math.max(0, Math.min(255, c[1])); px[o + 2] = Math.max(0, Math.min(255, c[2]))
  }
}

/** Every human alive: a crowd seen from straight above - heads (hair, a bit of forehead), shoulders in bright shirts. */
function crowd(px) {
  const hair = ['#1a1210', '#2b1b12', '#3d2716', '#140f0d', '#6b4a2b', '#b08a4e', '#d8c08a', '#8a8580', '#4a2c1a', '#0e0c0c'].map(hex)
  const skin = ['#f1c7a5', '#e0a982', '#c68863', '#a0694a', '#7a4b33', '#5a3725', '#f6d6bd'].map(hex)
  const shirt = ['#ff3b5c', '#ffb020', '#2fd3ff', '#3a7bff', '#ffe23a', '#29d17a', '#ff6fd8', '#ffffff', '#ff7a2a', '#8b5cff', '#16c4b0', '#e8e8e8', '#222a3a', '#c41e3a'].map(hex)
  const F = 14 // people big enough to read as people on a ball half the screen wide
  paint(px, (p) => {
    const w = worley(p[0] * F, p[1] * F, p[2] * F, 11)
    // The head: a circle round the cell's point; hair with a sliver of face on one side.
    const head = 0.4 + 0.06 * w.id
    const r = w.d1
    if (r < head) {
      const face = (w.ox * Math.cos(w.id * 40) + w.oy * Math.sin(w.id * 40)) / head
      const h = pick(hair, hash3(Math.floor(w.id * 1e6), 3, 5, 1))
      const s = pick(skin, hash3(Math.floor(w.id * 1e6), 7, 1, 2))
      const c = face > 0.55 ? s : h
      const shine = dome(w.ox, w.oy, head)
      const edge = clamp01((head - r) / 0.05)
      return scale(c, shine * mix(0.55, 1, edge))
    }
    // Shoulders and shirt to the cell's edge, shadowed where people touch.
    const sh = pick(shirt, hash3(Math.floor(w.id * 1e6), 9, 9, 3))
    const gap = w.d2 - w.d1
    const fold = 0.85 + 0.3 * fbm(p, 220, 2, 21)
    const shade = mix(0.12, 0.95, clamp01(gap / 0.3)) * mix(0.55, 1, clamp01((r - head) / 0.2))
    return scale(sh, shade * fold)
  })
}

/** All plastic ever made: a heap of litter - bottles, bags, caps, wrappers in loud colours, crumpled and shiny. */
function plastic(px) {
  const colours = ['#7fd3ff', '#f4f4f4', '#ff3b3b', '#ffd23a', '#36d16f', '#ff8a1f', '#2a6bff', '#ff6fb5', '#b8f0ff', '#ffffff', '#16c4b0', '#a35cff'].map(hex)
  paint(px, (p) => {
    const big = worley(p[0] * 7, p[1] * 16, p[2] * 7, 41) // stretched: long bottles and strips
    const small = worley(p[0] * 34 + 3, p[1] * 34, p[2] * 34, 43)
    const useSmall = small.d1 < 0.42 && small.id > 0.8
    const cell = useSmall ? small : big
    let c = pick(colours, hash3(Math.floor(cell.id * 1e6), 1, 2, 5))
    // Crumples: ridged noise as creases; highlights on the crest, shadow either side.
    const crease = ridged(p, useSmall ? 60 : 26, 3, Math.floor(cell.id * 1000))
    const light = 0.5 + 0.7 * crease
    const spec = clamp01((crease - 0.62) * 3.5)
    c = mixc(scale(c, light), [255, 255, 255], spec)
    // Clear bottle plastic: lighter, a soft label band on some.
    if (cell.id < 0.15) c = mixc(c, [210, 240, 255], 0.35)
    const edge = clamp01((cell.d2 - cell.d1) / 0.12)
    return scale(c, mix(0.22, 1, edge))
  })
}

/** All oil ever pumped: glossy near-black, swirled, with thin-film rainbow sheen where it is spread thin. */
function oil(px) {
  paint(px, (p) => {
    const q = [p[0] + 0.5 * fbm(p, 3, 4, 61), p[1] + 0.5 * fbm(p, 3, 4, 62), p[2] + 0.5 * fbm(p, 3, 4, 63)]
    const swirl = fbm(q, 6, 5, 64)
    const hue = (swirl * 4.5) % 1
    const rainbow = [0.5 + 0.5 * Math.cos(6.283 * (hue + 0.0)), 0.5 + 0.5 * Math.cos(6.283 * (hue + 0.33)), 0.5 + 0.5 * Math.cos(6.283 * (hue + 0.67))].map((v) => v * 255)
    const film = clamp01((fbm(q, 4, 4, 65) - 0.42) * 3.2)
    const base = [9, 9, 14]
    let c = mixc(base, rainbow, film * 0.75)
    // Long glossy streaks.
    const streak = clamp01((ridged(q, 10, 3, 66) - 0.7) * 3.5)
    c = mixc(c, [235, 240, 255], streak * 0.45)
    return c
  })
}

/** All lakes and rivers: emerald fresh water, sunlit caustic network, ripples, glints. */
function lake(px) {
  const deep = hex('#04584f'), mid = hex('#0fa58c'), shallow = hex('#5fe8c8')
  paint(px, (p) => {
    const warp = [p[0] + 0.15 * fbm(p, 8, 3, 81), p[1] + 0.15 * fbm(p, 8, 3, 82), p[2]]
    const depth = fbm(p, 2.5, 4, 83)
    let c = depth < 0.5 ? mixc(deep, mid, depth * 2) : mixc(mid, shallow, (depth - 0.5) * 2)
    const w = worley(warp[0] * 22, warp[1] * 22, warp[2] * 22, 84)
    const w2 = worley(warp[0] * 55 + 5, warp[1] * 55, warp[2] * 55, 87)
    const caustic = Math.max(clamp01(1 - (w.d2 - w.d1) / 0.16) ** 1.6, 0.6 * clamp01(1 - (w2.d2 - w2.d1) / 0.14) ** 2)
    c = mixc(scale(c, 0.85), [200, 255, 235], caustic * 0.7)
    const ripple = 0.95 + 0.1 * noise3(p[0] * 160, p[1] * 160, p[2] * 160, 85)
    c = scale(c, ripple)
    if (hash3(Math.floor(p[0] * 700), Math.floor(p[1] * 700), Math.floor(p[2] * 700), 86) > 0.9985) c = [255, 255, 255]
    return c
  })
}

/** All the salt in the sea: a mass of white cubic crystals, each face its own brightness, faint pink/blue casts, sparkles. */
function salt(px) {
  paint(px, (p) => {
    const a = worley(p[0] * 24, p[1] * 24, p[2] * 24, 101)
    const b = worley(p[0] * 70 + 7, p[1] * 70, p[2] * 70, 103)
    const cell = b.d1 < 0.3 && b.id > 0.5 ? b : a
    const facet = 0.86 + 0.16 * hash3(Math.floor(cell.id * 1e6), Math.sign(cell.ox) + 2, Math.sign(cell.oy) + 2, 7)
    const tint = cell.id < 0.2 ? [255, 228, 236] : cell.id > 0.85 ? [226, 240, 255] : [250, 250, 252]
    let c = scale(tint, facet)
    const edge = clamp01((cell.d2 - cell.d1) / 0.08)
    c = mixc([150, 170, 200], c, mix(0.25, 1, edge ** 0.6))
    const glint = clamp01((cell.ox + cell.oy) * 3 - 0.6) * 0.5
    c = mixc(c, [255, 255, 255], glint)
    if (hash3(Math.floor(p[0] * 900), Math.floor(p[1] * 900), Math.floor(p[2] * 900), 105) > 0.992) c = [255, 255, 255]
    return c
  })
}

/** All the water on Earth: deep ocean blue, wind waves, whitecaps, glints. */
function ocean(px) {
  const deep = hex('#06225e'), mid = hex('#0d4fb8'), light = hex('#2f8bf0')
  paint(px, (p) => {
    const q = [p[0] * 1.0, p[1] * 3.2, p[2] * 1.0] // waves stretched along the latitude lines
    const swell = fbm(p, 3, 4, 121)
    let c = swell < 0.5 ? mixc(deep, mid, swell * 2) : mixc(mid, light, (swell - 0.5) * 2)
    const waves = ridged(q, 22, 4, 122)
    c = scale(c, 0.65 + 0.7 * waves)
    const foam = clamp01((waves - 0.66) * 4) * clamp01((fbm(p, 9, 3, 123) - 0.4) * 3.5)
    c = mixc(c, [240, 248, 255], foam * 0.85)
    if (hash3(Math.floor(p[0] * 800), Math.floor(p[1] * 800), Math.floor(p[2] * 800), 124) > 0.999) c = [255, 255, 255]
    return c
  })
}

/** All the air: a ball of bright sky - blue to pale near the bottom, heaped white clouds with grey undersides. */
function sky(px) {
  const top = hex('#3d9bff'), low = hex('#bfe6ff')
  paint(px, (p) => {
    let c = mixc(low, top, clamp01(0.5 + 0.5 * p[1] + 0.15 * (fbm(p, 2, 3, 141) - 0.5)))
    const q = [p[0] + 0.25 * fbm(p, 4, 3, 142), p[1] * 1.6, p[2] + 0.25 * fbm(p, 4, 3, 143)]
    const cloud = clamp01((fbm(q, 5, 6, 144, 0.55) - 0.47) * 4.2)
    const under = clamp01((fbm([q[0], q[1] - 0.02, q[2]], 5, 6, 144, 0.55) - 0.47) * 4.2)
    const white = mixc([200, 210, 228], [255, 255, 255], clamp01(1.2 - (under - cloud) * 6))
    c = mixc(c, white, cloud)
    return c
  })
}

export const STUFF = [
  { file: 'crowd.jpg', make: crowd },
  { file: 'plastic.jpg', make: plastic },
  { file: 'oil.jpg', make: oil },
  { file: 'lake-water.jpg', make: lake },
  { file: 'salt.jpg', make: salt },
  { file: 'ocean-water.jpg', make: ocean },
  { file: 'sky-air.jpg', make: sky },
]

export function makeStuff(item, out, ffmpeg) {
  const px = Buffer.alloc(W * H * 3)
  item.make(px)
  const r = spawnSync(ffmpeg, ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${W}x${H}`, '-i', '-', '-q:v', '2', out], { input: px })
  if (r.status !== 0) throw new Error(`ffmpeg could not write ${out}: ${r.stderr}`)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
  const into = process.argv.includes('--into') ? process.argv[process.argv.indexOf('--into') + 1] : path.join(root, 'assets', 'textures')
  const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : null
  const force = process.argv.includes('--force')
  const { findFfmpeg } = await import('../server/ffmpeg.js')
  const ffmpeg = findFfmpeg().ffmpegPath
  if (!ffmpeg) throw new Error('ffmpeg is needed to write the textures')
  for (const item of STUFF) {
    if (only && !item.file.startsWith(only)) continue
    const out = path.join(into, item.file)
    if (existsSync(out) && !force) { console.log(`have ${item.file}`); continue }
    const t0 = Date.now()
    makeStuff(item, out, ffmpeg)
    console.log(`made ${item.file} in ${((Date.now() - t0) / 1000).toFixed(1)} s`)
  }
}
