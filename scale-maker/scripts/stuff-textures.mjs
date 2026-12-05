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

/**
 * Things scattered over the sphere, each lying flat on it: one per cell of a 3D grid (F cells across the unit sphere),
 * each with its own spot, turn, size and stacking height. `shape(u, v, item)` gets the point in the item's own flat
 * coordinates (u along it, v across, in grid cells) and returns a colour or null; the topmost hit wins.
 */
function scatter(p, F, seed, shape) {
  const x = p[0] * F, y = p[1] * F, z = p[2] * F
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z)
  let best = null, bestH = -1
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
    const cx = xi + dx, cy = yi + dy, cz = zi + dz
    let c = [cx + hash3(cx, cy, cz, seed), cy + hash3(cx, cy, cz, seed + 1), cz + hash3(cx, cy, cz, seed + 2)]
    const len = Math.hypot(c[0], c[1], c[2]) || 1
    c = [c[0] / len, c[1] / len, c[2] / len] // its spot ON the sphere
    if (c[0] * p[0] + c[1] * p[1] + c[2] * p[2] < 0.97) continue
    const h = hash3(cx, cy, cz, seed + 3)
    if (h < bestH) continue
    // Flat coordinates on the sphere's surface round its spot, turned by its own angle.
    const up = Math.abs(c[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]
    let e1 = [up[1] * c[2] - up[2] * c[1], up[2] * c[0] - up[0] * c[2], up[0] * c[1] - up[1] * c[0]]
    const l1 = Math.hypot(...e1); e1 = e1.map((v) => v / l1)
    const e2 = [c[1] * e1[2] - c[2] * e1[1], c[2] * e1[0] - c[0] * e1[2], c[0] * e1[1] - c[1] * e1[0]]
    const d = [p[0] - c[0], p[1] - c[1], p[2] - c[2]]
    const a = d[0] * e1[0] + d[1] * e1[1] + d[2] * e1[2], b = d[0] * e2[0] + d[1] * e2[1] + d[2] * e2[2]
    const turn = hash3(cx, cy, cz, seed + 4) * Math.PI * 2
    const u = (a * Math.cos(turn) + b * Math.sin(turn)) * F, v = (-a * Math.sin(turn) + b * Math.cos(turn)) * F
    const hit = shape(u, v, { id: hash3(cx, cy, cz, seed + 5), k: hash3(cx, cy, cz, seed + 6), size: 0.8 + 0.5 * hash3(cx, cy, cz, seed + 7) })
    if (hit) { best = hit; bestH = h }
  }
  return best
}

/**
 * Every human alive: a packed crowd seen from straight above, as in a stadium photo - each person a head of hair
 * (mostly dark) over a pair of shoulders in everyday clothes, packed shoulder to shoulder with dark gaps between.
 */
function crowd(px) {
  const hair = ['#141010', '#1c1512', '#251a14', '#0d0b0b', '#3a2618', '#2a1d16', '#5b3d24', '#8a6a3f', '#b89a62', '#7d7872', '#141010', '#1c1512'].map(hex)
  const skin = ['#e8bf9c', '#d29e78', '#b97f5a', '#8f5c3e', '#6a412b', '#4c2e1f'].map(hex)
  const clothes = ['#1d1f24', '#2b3446', '#4d5563', '#e9e9e6', '#7c8794', '#3f5f8f', '#1b2d4f', '#8c1f28', '#556b3a', '#c9b48f', '#d7d2c8', '#26282c', '#b23a2c', '#2f6f8f', '#e0c341'].map(hex)
  const F = 12 // big enough that each person reads on a ball half the screen wide
  paint(px, (p) => {
    const hit = scatter(p, F, 11, (u, v, it) => {
      const s = it.size * 0.95
      // Shoulders: a wide ellipse; the head: a circle a little forward of their middle.
      const hu = u - 0.16 * s, hd = Math.hypot(hu, v) / (0.3 * s)
      if (hd < 1) {
        const bald = it.k > 0.93
        const c = bald ? pick(skin, it.id) : pick(hair, it.k / 0.93)
        // a parting / crown whorl and light from the upper left
        const strand = bald ? 1 : 0.85 + 0.25 * noise3(u * 40, v * 40, it.id * 50, 3)
        return scale(c, strand * dome(hu, v, 0.3 * s) * mix(0.55, 1, clamp01((1 - hd) / 0.25)))
      }
      const e = ((u + 0.06 * s) / (0.3 * s)) ** 2 + (v / (0.66 * s)) ** 2
      if (e < 1) {
        const c = pick(clothes, it.id)
        const fold = 0.8 + 0.3 * noise3(u * 18, v * 18, it.k * 30, 4)
        return scale(c, fold * mix(0.45, 1, clamp01((1 - e) / 0.35)))
      }
      return null
    })
    return hit ?? [10, 9, 9] // the dark gaps between people
  })
}

/**
 * All plastic ever made: a dump of it seen up close - bottles (clear, green, blue; a label round the middle, a cap),
 * on a bed of crumpled bags and film, white, grey, black and a few coloured ones.
 */
function plastic(px) {
  const bagColours = ['#ecece8', '#d9dad6', '#f4f4f0', '#c9ccd0', '#1e2024', '#e8e6df', '#3a62b8', '#e2d24a', '#d23c3c', '#f0f0ec'].map(hex)
  const bodies = [['#bfe3f2', 0.55], ['#cfeef7', 0.6], ['#8fd0a8', 0.5], ['#7fb4e8', 0.5], ['#e9f6fb', 0.6], ['#9b6a3a', 0.45]].map(([h, a]) => [hex(h), a])
  const labels = ['#d7262e', '#1f5bd6', '#f2f2f2', '#14a34a', '#ff8a1f', '#ffd23a', '#2a2a2a', '#7a2fd0'].map(hex)
  const caps = ['#1f5bd6', '#f2f2f2', '#d7262e', '#14a34a', '#ffd23a', '#2a2a2a'].map(hex)
  const F = 9 // bottles big enough to read as bottles
  paint(px, (p) => {
    // The bed: big crumpled sheets of film, creased, each its own colour.
    const sheet = worley(p[0] * 3.5, p[1] * 3.5, p[2] * 3.5, 41)
    let bed = pick(bagColours, sheet.id)
    const crease = ridged(p, 16, 4, 42)
    bed = scale(bed, 0.55 + 0.6 * crease)
    bed = mixc(bed, [255, 255, 255], clamp01((crease - 0.7) * 3) * 0.6)
    bed = scale(bed, mix(0.45, 1, clamp01((sheet.d2 - sheet.d1) / 0.1)))
    const bottle = scatter(p, F, 43, (u, v, it) => {
      if (it.k < 0.25) return null // gaps: not every cell has a bottle
      const L = 0.62 * it.size, R = 0.17 * it.size
      const au = Math.abs(u)
      let r = R
      if (u > L * 0.55) r = R * mix(1, 0.42, clamp01((u - L * 0.55) / (L * 0.3))) // shoulder into the neck
      if (u > L * 1.02 || u < -L) {
        if (u > L * 1.02 && u < L * 1.18 && Math.abs(v) < R * 0.5) { // the cap
          const cap = pick(caps, it.id)
          return scale(cap, 0.75 + 0.35 * (1 - Math.abs(v) / (R * 0.5)))
        }
        return null
      }
      if (Math.abs(v) > r) return null
      const [body, clear] = pick(bodies, it.id)
      // Round across: dark edges, a bright streak where it catches the light, the bed showing through clear plastic.
      const across = v / r
      const round = Math.sqrt(Math.max(0, 1 - across * across))
      let c = scale(body, 0.55 + 0.5 * round)
      if (Math.abs(u) < L * 0.28 && it.k > 0.4) c = scale(pick(labels, it.k), 0.6 + 0.45 * round) // the label
      c = mixc(c, [255, 255, 255], clamp01(1 - Math.abs(across + 0.45) / 0.14) * 0.85)
      // ridges moulded into the bottle
      if (au < L * 0.55 && Math.abs(u) > L * 0.3) c = scale(c, 0.9 + 0.15 * Math.cos(u * 60))
      return c.map((x, i) => mix(x, bed[i], clear * 0.35))
    })
    return bottle ?? bed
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
    const base = [30, 24, 20] // crude: very dark brown-black (pure black vanished on the night side)
    let c = mixc(base, rainbow, film * 0.32)
    // Long glossy streaks.
    const streak = clamp01((ridged(q, 10, 3, 66) - 0.7) * 3.5)
    c = mixc(c, [235, 240, 255], streak * 0.6)
    return c
  })
}

/** All lakes and rivers: emerald fresh water, sunlit caustic network, ripples, glints. */
function lake(px) {
  const deep = hex('#0a3b3c'), mid = hex('#17696a'), shallow = hex('#3fa398') // natural lake green-blue, not pool teal
  paint(px, (p) => {
    const warp = [p[0] + 0.15 * fbm(p, 8, 3, 81), p[1] + 0.15 * fbm(p, 8, 3, 82), p[2]]
    const depth = fbm(p, 2.5, 4, 83)
    let c = depth < 0.5 ? mixc(deep, mid, depth * 2) : mixc(mid, shallow, (depth - 0.5) * 2)
    const w = worley(warp[0] * 22, warp[1] * 22, warp[2] * 22, 84)
    const w2 = worley(warp[0] * 55 + 5, warp[1] * 55, warp[2] * 55, 87)
    const caustic = Math.max(clamp01(1 - (w.d2 - w.d1) / 0.16) ** 1.6, 0.6 * clamp01(1 - (w2.d2 - w2.d1) / 0.14) ** 2)
    c = mixc(c, [170, 225, 215], caustic * 0.35)
    const ripple = 0.95 + 0.1 * noise3(p[0] * 160, p[1] * 160, p[2] * 160, 85)
    c = scale(c, ripple)
    if (hash3(Math.floor(p[0] * 700), Math.floor(p[1] * 700), Math.floor(p[2] * 700), 86) > 0.9985) c = [255, 255, 255]
    return c
  })
}

/**
 * All the salt in the sea: a heap of salt crystals - little cubes, each seen corner-on so three faces show (bright top,
 * mid left, shaded right), translucent white with grey-blue shadow between them and the odd sparkle on a top face.
 */
function salt(px) {
  const F = 10
  paint(px, (p) => {
    const hit = scatter(p, F, 101, (u, v, it) => {
      const s = 0.5 * it.size
      // A cube corner-on is a hexagon split into three rhombi meeting at the middle.
      const ang = Math.atan2(v, u), r = Math.hypot(u, v)
      const hexR = s / Math.cos(((ang % (Math.PI / 3)) + Math.PI / 3) % (Math.PI / 3) - Math.PI / 6)
      if (r > hexR) return null
      const sector = Math.floor(((ang + Math.PI * 2 + Math.PI / 6) % (Math.PI * 2)) / ((Math.PI * 2) / 3))
      const face = [1.04, 0.9, 0.76][sector]
      const tint = it.id < 0.15 ? [248, 238, 240] : it.id > 0.88 ? [236, 242, 250] : [246, 246, 244]
      let c = scale(tint, face * (0.9 + 0.1 * it.k))
      // edges of the faces a touch darker, the cube's rim darker still
      const rim = clamp01((hexR - r) / (0.08 * s))
      c = mixc([120, 132, 150], c, mix(0.3, 1, rim))
      if (sector === 0 && it.k > 0.9 && r < s * 0.3) c = [255, 255, 255]
      return c
    })
    return hit ?? [92, 100, 112] // shadow down between the grains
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
