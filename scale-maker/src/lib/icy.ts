/**
 * Icy moons (`Name | size | icy | <colour> | <variant>`, 2026-10-08): a 3D body with a surface made
 * entirely in code - no picture files. Four variants:
 *
 *   cratered - bright ice, a crater field with radii on a power law (small ones far outnumber big
 *              ones), a few large basins with brighter rims (Rhea, Dione).
 *   cracked  - bright and smooth, long thin darker lineae crossing in several directions, a
 *              scattering of small craters, low contrast (Enceladus, Europa).
 *   rubble   - a small irregular body: NOT a sphere. A lumpy ellipsoid with the line's real axes
 *              (`axes:137x81x56`), dusty, low contrast, a few shallow craters (Prometheus, Pan).
 *   hazy     - a thick atmosphere: no surface at all, a soft limb, a glow just past it and a lighter
 *              band near one pole (Titan).
 *
 * Like the craters (crater.ts), every surface is a HEIGHT FIELD whose normals are worked out from
 * it, lit by the planets' own sun (CRATER_SUN, upper left) - relief that is lit, never painted.
 * Everything comes from the name (the seed), the colour, the variant and the axes, so a moon is the
 * same picture in the preview, the export and next month's video. The ENGINE makes each picture once
 * (server/icy.js) and both the preview and the export show that one file.
 *
 * Sizes: a round variant fills its box exactly (the size typed is its diameter). A rubble body's box
 * is its LONG x MIDDLE axis (we look down its short one), so a mean of 85.6 km with axes 137 x 81 x 56
 * is drawn 137 km long - the true shape, whose mean is the number in the caption.
 *
 * Plain TS, no imports from the page, so node runs it (the engine makes the picture, scripts test it).
 */
import { CRATER_SUN } from './crater.ts'

export type IcyStyle = 'cratered' | 'cracked' | 'rubble' | 'hazy'
export const ICY_STYLES: IcyStyle[] = ['cratered', 'cracked', 'rubble', 'hazy']

/** Bump when the drawing changes: every icy picture made before is then made again. */
export const ICY_VERSION = 1

const STYLE_WORDS: Record<string, IcyStyle> = {
  cratered: 'cratered',
  cracked: 'cracked', lineae: 'cracked', fractured: 'cracked',
  rubble: 'rubble', irregular: 'rubble', potato: 'rubble', lumpy: 'rubble',
  hazy: 'hazy', haze: 'hazy', atmosphere: 'hazy',
}
export function readIcyStyle(raw: string): IcyStyle | null {
  return STYLE_WORDS[raw.trim().toLowerCase()] ?? null
}

/** A rubble line with no axes: gets this made-up potato (long : middle : short), its mean = the size. */
export const RUBBLE_DEFAULT: [number, number, number] = [1.6, 1.2, 1]
/** How far the picture reaches past the body's box, as a multiple of it: only a hazy moon's glow does. */
export const ICY_REACH: Record<IcyStyle, number> = { cratered: 1, cracked: 1, rubble: 1, hazy: 1.16 }
/** The picture's long side across the BODY, in px: sharp at any arrival size. */
export const ICY_PX = 1024
/** No colour on the line: clean, faintly blue ice. */
const ICE = '#dfe6ec'

export type IcyLook = {
  style: IcyStyle
  /** sRGB 0-1. */
  colour: [number, number, number]
  /** From the name: its own craters, cracks, lumps and mottling. */
  seed: number
  /** The axes over the long one: [1, middle, short]. [1, 1, 1] for a round variant. */
  shape: [number, number, number]
}

function hashOf(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}
const hex = (c: string | null): [number, number, number] => {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c ?? ICE) ?? /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(ICE)!
  return [parseInt(m[1], 16) / 255, parseInt(m[2], 16) / 255, parseInt(m[3], 16) / 255]
}

/** The axes in metres, longest first; a rubble line without them gets RUBBLE_DEFAULT scaled to the size as its mean. */
export function icyAxes(style: IcyStyle, metres: number, axes: [number, number, number] | null): [number, number, number] {
  if (style !== 'rubble') return [metres, metres, metres]
  if (axes) return [...axes].sort((a, b) => b - a) as [number, number, number]
  const k = metres / Math.cbrt(RUBBLE_DEFAULT[0] * RUBBLE_DEFAULT[1] * RUBBLE_DEFAULT[2])
  return RUBBLE_DEFAULT.map((v) => v * k) as [number, number, number]
}

/** The room the body takes in the row, in metres: long x middle axis (we look down the short one). */
export function icyBox(style: IcyStyle, metres: number, axes: [number, number, number] | null): { w: number; h: number } {
  const [a, b] = icyAxes(style, metres, axes)
  return { w: a, h: b }
}

export function icyLook(style: IcyStyle, name: string, colour: string | null, metres: number, axes: [number, number, number] | null): IcyLook {
  const [a, b, c] = icyAxes(style, metres, axes)
  const r = (v: number) => Math.round((v / a) * 1000) / 1000
  return { style, colour: hex(colour), seed: hashOf('icy:' + name.trim().toLowerCase()), shape: [1, r(b), r(c)] }
}

/** The recipe as a query string: everything the picture depends on, and nothing else. */
export function icyQuery(look: IcyLook): string {
  const c = look.colour.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')
  return `style=${look.style}&colour=${c}&seed=${look.seed}&b=${look.shape[1]}&c=${look.shape[2]}&v=${ICY_VERSION}`
}

/** The look back from that query (the engine's side); null when anything is off. */
export function icyLookFromQuery(q: Record<string, unknown>): IcyLook | null {
  const style = readIcyStyle(String(q.style ?? ''))
  const c = /^[0-9a-f]{6}$/i.exec(String(q.colour ?? ''))
  const seed = Number(q.seed)
  const b = Number(q.b), cc = Number(q.c)
  if (!style || !c || !Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) return null
  if (!(b > 0.1 && b <= 1 && cc > 0.1 && cc <= 1)) return null
  return { style, colour: hex('#' + c[0]), seed, shape: [1, b, cc] }
}

/** The picture's size in px: the body ICY_PX on its long side, plus a hazy moon's glow. */
export function icyPictureSize(look: IcyLook): { w: number; h: number } {
  const reach = ICY_REACH[look.style]
  return { w: Math.round(ICY_PX * reach), h: Math.round(ICY_PX * look.shape[1] * reach) }
}

// ---------------------------------------------------------------------------------------------
// Seeded noise: a small PRNG for placing things, 3D gradient noise for anything ON the surface
// (sampled at the point's direction, so nothing is stretched at the poles or seamed round the back).

function prng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const GRAD = [[1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0], [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1], [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1]]
function makeNoise(seed: number) {
  const rnd = prng(seed)
  const p = Array.from({ length: 256 }, (_, i) => i)
  for (let i = 255; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [p[i], p[j]] = [p[j], p[i]] }
  const perm = new Uint8Array(512)
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255]
  const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)
  const g = (h: number, x: number, y: number, z: number) => { const v = GRAD[h % 12]; return v[0] * x + v[1] * y + v[2] * z }
  /** About -1..1. */
  const noise = (x: number, y: number, z: number) => {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z)
    const xf = x - xi, yf = y - yi, zf = z - zi
    const X = xi & 255, Y = yi & 255, Z = zi & 255
    const u = fade(xf), v = fade(yf), w = fade(zf)
    const A = perm[X] + Y, AA = perm[A] + Z, AB = perm[A + 1] + Z, B = perm[X + 1] + Y, BA = perm[B] + Z, BB = perm[B + 1] + Z
    const l = (a: number, b: number, t: number) => a + (b - a) * t
    return l(
      l(l(g(perm[AA], xf, yf, zf), g(perm[BA], xf - 1, yf, zf), u), l(g(perm[AB], xf, yf - 1, zf), g(perm[BB], xf - 1, yf - 1, zf), u), v),
      l(l(g(perm[AA + 1], xf, yf, zf - 1), g(perm[BA + 1], xf - 1, yf, zf - 1), u), l(g(perm[AB + 1], xf, yf - 1, zf - 1), g(perm[BB + 1], xf - 1, yf - 1, zf - 1), u), v),
      w,
    )
  }
  /** Fractional Brownian motion, about -1..1 (normalised by the root of the summed squares). */
  const fbm = (x: number, y: number, z: number, oct: number) => {
    let s = 0, a = 1, f = 1, n = 0
    for (let i = 0; i < oct; i++) { s += a * noise(x * f + i * 17.3, y * f - i * 9.1, z * f + i * 5.7); n += a * a; a *= 0.55; f *= 2.03 }
    return (1.6 * s) / Math.sqrt(n)
  }
  return { noise, fbm }
}
type Noise = ReturnType<typeof makeNoise>

const smoothstep = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
const toLin = (c: number) => Math.pow(c, 2.2)
const toSrgb = (c: number) => Math.pow(Math.min(1, Math.max(0, c)), 1 / 2.2)

// ---------------------------------------------------------------------------------------------
// Craters on a sphere of directions. A crater = a centre (unit vector), an angular radius, a depth
// and how bright its rim is; looked up through a coarse latitude/longitude grid of cells.

type Crater = { x: number; y: number; z: number; r: number; depth: number; rim: number }

function randomDir(rnd: () => number): [number, number, number] {
  const z = rnd() * 2 - 1, a = rnd() * Math.PI * 2, s = Math.sqrt(1 - z * z)
  return [s * Math.cos(a), s * Math.sin(a), z]
}

/** Radii from a power law (N(>r) ~ r^-2): small craters far outnumber big ones. */
function powerLaw(rnd: () => number, lo: number, hi: number, slope = 2): number {
  const u = rnd()
  const a = Math.pow(lo, -slope), b = Math.pow(hi, -slope)
  return Math.pow(a + u * (b - a), -1 / slope)
}

const LON = 72, LAT = 36
function cellOf(x: number, y: number, z: number): number {
  const lon = Math.atan2(z, x) // -pi..pi
  const lat = Math.asin(Math.max(-1, Math.min(1, y)))
  const i = Math.min(LON - 1, Math.floor(((lon + Math.PI) / (2 * Math.PI)) * LON))
  const j = Math.min(LAT - 1, Math.floor(((lat + Math.PI / 2) / Math.PI) * LAT))
  return j * LON + i
}
/** Each cell's list of craters that can reach into it. */
function gridOf(craters: Crater[]): Crater[][] {
  const cells: Crater[][] = Array.from({ length: LON * LAT }, () => [])
  const centres: [number, number, number][] = []
  for (let j = 0; j < LAT; j++) {
    for (let i = 0; i < LON; i++) {
      const lat = -Math.PI / 2 + ((j + 0.5) / LAT) * Math.PI
      const lon = -Math.PI + ((i + 0.5) / LON) * 2 * Math.PI
      centres.push([Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon)])
    }
  }
  const half = Math.hypot(Math.PI / LAT, Math.PI / LON) * 0.75 // a cell's half-diagonal, generously
  for (const c of craters) {
    const reach = Math.cos(Math.min(Math.PI, c.r * 1.7 + half))
    centres.forEach((d, k) => { if (d[0] * c.x + d[1] * c.y + d[2] * c.z > reach) cells[k].push(c) })
  }
  return cells
}

/** Height (in body radii) and brightness change the craters make at direction (x, y, z). */
function craterAt(cells: Crater[][], x: number, y: number, z: number): { h: number; alb: number } {
  let h = 0, alb = 0
  for (const c of cells[cellOf(x, y, z)]) {
    const dx = x - c.x, dy = y - c.y, dz = z - c.z
    const chord = Math.sqrt(dx * dx + dy * dy + dz * dz)
    const d = (2 * Math.asin(Math.min(1, chord / 2))) / c.r
    if (d >= 1.7) continue
    if (d < 1) h += -c.depth * (1 - d * d) + c.depth * 0.32 * Math.pow(d, 6)
    else h += c.depth * 0.32 * (1 - smoothstep(1, 1.7, d))
    alb += c.rim * Math.exp(-Math.pow((d - 1) / 0.16, 2))
  }
  return { h, alb }
}

// ---------------------------------------------------------------------------------------------
// Each variant: height (body radii) and albedo (x the base colour) at a direction on the body.

type Surface = (x: number, y: number, z: number) => { h: number; alb: number; tint?: number }

const RELIEF: Record<IcyStyle, number> = { cratered: 1, cracked: 1, rubble: 1, hazy: 0 }

const SURFACES: Record<IcyStyle, (n: Noise, rnd: () => number) => Surface> = {
  cratered(n, rnd) {
    const craters: Crater[] = []
    // A few big basins with bright rims, shallow for their size.
    const basins = 3 + Math.floor(rnd() * 3)
    for (let i = 0; i < basins; i++) {
      const [x, y, z] = randomDir(rnd)
      const r = 0.22 + rnd() * 0.18
      craters.push({ x, y, z, r, depth: r * 0.03, rim: 0.16 + rnd() * 0.08 })
    }
    // The crater field: many, power-law radii, deeper for their size, rims a touch bright.
    for (let i = 0; i < 900; i++) {
      const [x, y, z] = randomDir(rnd)
      const r = powerLaw(rnd, 0.012, 0.16, 2)
      craters.push({ x, y, z, r, depth: r * (0.15 + rnd() * 0.08), rim: 0.05 * rnd() })
    }
    const cells = gridOf(craters)
    return (x, y, z) => {
      const c = craterAt(cells, x, y, z)
      return {
        h: c.h + 0.002 * n.fbm(x * 9, y * 9, z * 9, 4),
        alb: (1 + 0.07 * n.fbm(x * 2.6 + 3, y * 2.6, z * 2.6, 5)) * (1 + c.alb),
      }
    }
  },

  cracked(n, rnd) {
    const craters: Crater[] = []
    for (let i = 0; i < 70; i++) {
      const [x, y, z] = randomDir(rnd)
      const r = powerLaw(rnd, 0.01, 0.05, 2.2)
      craters.push({ x, y, z, r, depth: r * 0.18, rim: 0.03 })
    }
    const cells = gridOf(craters)
    // Lineae: families of long parallel-ish cracks (small circles round one pole each, at several
    // offsets), the families crossing each other. Each is broken into long segments by noise.
    const lines: { nx: number; ny: number; nz: number; at: number; w: number; s: number }[] = []
    const families = 4
    for (let f = 0; f < families; f++) {
      const [px, py, pz] = randomDir(rnd)
      const count = 5 + Math.floor(rnd() * 4)
      for (let k = 0; k < count; k++) {
        // Tip each line's pole a little, so the family is not ruler-parallel.
        const [jx, jy, jz] = randomDir(rnd)
        const t = 0.08
        const lx = px + jx * t, ly = py + jy * t, lz = pz + jz * t
        const l = Math.hypot(lx, ly, lz)
        lines.push({ nx: lx / l, ny: ly / l, nz: lz / l, at: (rnd() * 2 - 1) * 0.85, w: 0.004 + rnd() * 0.005, s: rnd() * 100 })
      }
    }
    return (x, y, z) => {
      const c = craterAt(cells, x, y, z)
      const wob = 0.02 * n.fbm(x * 5 + 11, y * 5, z * 5, 3)
      let dark = 0, h = c.h + 0.0015 * n.fbm(x * 8, y * 8, z * 8, 4)
      for (const L of lines) {
        const d = x * L.nx + y * L.ny + z * L.nz - L.at + wob
        if (Math.abs(d) > L.w * 4) continue
        // Long segments: the crack fades in and out along its length.
        const on = smoothstep(-0.25, 0.15, n.noise(x * 2.2 + L.s, y * 2.2, z * 2.2 - L.s))
        if (on <= 0) continue
        const g = Math.exp(-Math.pow(d / L.w, 2))
        dark = Math.max(dark, g * on)
        // A trough with a ridge either side (the double ridges of Europa and Enceladus).
        h += on * L.w * 0.3 * (-g + 0.55 * Math.exp(-Math.pow((Math.abs(d) - 1.6 * L.w) / L.w, 2)))
      }
      return {
        h,
        alb: (1 + 0.04 * n.fbm(x * 2.2 + 7, y * 2.2, z * 2.2, 5)) * (1 - 0.24 * dark) * (1 + c.alb),
        tint: dark,
      }
    }
  },

  rubble(n, rnd) {
    const craters: Crater[] = []
    for (let i = 0; i < 6; i++) {
      const [x, y, z] = randomDir(rnd)
      const r = 0.14 + rnd() * 0.22
      craters.push({ x, y, z, r, depth: r * 0.1, rim: 0 })
    }
    for (let i = 0; i < 40; i++) {
      const [x, y, z] = randomDir(rnd)
      const r = powerLaw(rnd, 0.025, 0.12, 2)
      craters.push({ x, y, z, r, depth: r * 0.14, rim: 0 })
    }
    const cells = gridOf(craters)
    return (x, y, z) => {
      const c = craterAt(cells, x, y, z)
      return {
        h: c.h + 0.005 * n.fbm(x * 5, y * 5, z * 5, 5),
        // Dusty: a blotchy, low-contrast surface.
        alb: 1 + 0.1 * n.fbm(x * 3.4 + 5, y * 3.4, z * 3.4, 5),
      }
    }
  },

  hazy() {
    // No surface at all: only a lighter band round the north (upper) pole, ~60 degrees up.
    return (_x, y) => {
      const lat = Math.asin(Math.max(-1, Math.min(1, -y)))
      return { h: 0, alb: 1 + 0.11 * Math.exp(-Math.pow((lat - 1.05) / 0.14, 2)) }
    }
  },
}

/** Rubble's lumps: how far the surface strays from the ellipsoid, as a share of it. */
const LUMPS = 0.13
const AMBIENT = 0.04
/** Lunar-Lambert: how much of the light is the flat Lommel-Seeliger law (icy bodies look evenly lit, bright to the edge). */
const LS_SHARE = 0.45
/** How much the relief tips the light (1 = as is); exaggerated, or a moon's craters vanish from afar. */
const RELIEF_TIP = 2.2

/**
 * The moon as an RGBA picture (icyPictureSize). Same look -> the same bytes, every time.
 *
 * Drawn at 2x on a working grid with an orthographic camera looking down the short axis, then
 * resampled so the body's outline fills its box exactly (a rubble body's lumps included) - which is
 * also what smooths its edge.
 */
/** A grid point's normal from its neighbours' positions (one-sided at an edge, the outline's direction on it). */
function normalAt(X: Float32Array, Y: Float32Array, Z: Float32Array, k: number, kl: number, kr: number, ku: number, kd: number): [number, number, number] {
  if (kl === kr || ku === kd) {
    const l = Math.hypot(X[k], Y[k], Z[k]) || 1
    return [X[k] / l, Y[k] / l, Z[k] / l]
  }
  const ax = X[kr] - X[kl], ay = Y[kr] - Y[kl], az = Z[kr] - Z[kl]
  const bx = X[kd] - X[ku], by = Y[kd] - Y[ku], bz = Z[kd] - Z[ku]
  let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx
  const l = Math.hypot(nx, ny, nz) || 1
  nx /= l; ny /= l; nz /= l
  return nz < 0 ? [-nx, -ny, -nz] : [nx, ny, nz]
}

export function drawIcy(look: IcyLook): Uint8ClampedArray {
  const n = makeNoise(look.seed)
  const rnd = prng(look.seed ^ 0x9e3779b9)
  const surface = SURFACES[look.style](n, rnd)
  const relief = RELIEF[look.style] * RELIEF_TIP
  const lumpy = look.style === 'rubble'
  const [, sb, sc] = look.shape
  const [lx, ly, lz] = CRATER_SUN

  // 1. The working grid: body units (long semi-axis = 1), with room for the lumps.
  const out = icyPictureSize(look)
  const reach = ICY_REACH[look.style]
  const bodyW = out.w / reach, bodyH = out.h / reach
  const margin = lumpy ? 1 + LUMPS * 1.6 : 1
  const ppu = bodyW // px per body unit at 2x (the long axis is 2 units)
  const GW = Math.ceil(2 * margin * ppu) + 2, GH = Math.ceil(2 * margin * sb * ppu) + 2
  const ox = GW / 2, oy = GH / 2
  const hit = new Uint8Array(GW * GH)
  const PX = new Float32Array(GW * GH), PY = new Float32Array(GW * GH), PZ = new Float32Array(GW * GH)
  // The same points WITHOUT the relief: the body's own shape, which decides where night falls.
  const QX = new Float32Array(GW * GH), QY = new Float32Array(GW * GH), QZ = new Float32Array(GW * GH)
  const ALB = new Float32Array(GW * GH), TINT = new Float32Array(GW * GH)

  // A rubble body is star-shaped in its own (axis-scaled) space: radius 1 + lumps along each direction.
  const lumpAt = (qx: number, qy: number, qz: number) => 1 + LUMPS * n.fbm(qx * 0.9 + 31, qy * 0.9 - 4, qz * 0.9 + 17, 3)
  const inside = (x: number, y: number, z: number) => {
    const qx = x, qy = y / sb, qz = z / sc
    const q = Math.hypot(qx, qy, qz)
    return q < 1e-9 || q <= lumpAt(qx / q, qy / q, qz / q)
  }

  for (let j = 0; j < GH; j++) {
    for (let i = 0; i < GW; i++) {
      const x = (i + 0.5 - ox) / ppu, y = (j + 0.5 - oy) / ppu
      let z: number
      if (!lumpy) {
        const r2 = x * x + y * y
        if (r2 >= 1) continue
        z = Math.sqrt(1 - r2)
      } else {
        // March in from the front along the view, then narrow the crossing down.
        const zMax = sc * (1 + LUMPS * 1.7)
        if ((x * x) / (margin * margin) + (y * y) / (margin * margin * sb * sb) > 1) continue
        const step = sc * 0.09
        let zi = zMax, found = false
        while (zi > -zMax) {
          if (inside(x, y, zi)) { found = true; break }
          zi -= step
        }
        if (!found) continue
        let a = zi, b = zi + step
        for (let k = 0; k < 11; k++) { const m = (a + b) / 2; if (inside(x, y, m)) a = m; else b = m }
        z = a
      }
      // Its direction in the body's own space: where everything on the surface is looked up.
      let dx = x, dy = y / sb, dz = z / sc
      const dl = Math.hypot(dx, dy, dz)
      dx /= dl; dy /= dl; dz /= dl
      const s = surface(dx, dy, dz)
      const k = j * GW + i
      // The point pushed out (or in) along its direction by the relief.
      const lift = 1 + s.h * relief
      hit[k] = 1
      PX[k] = x * lift; PY[k] = y * lift; PZ[k] = z * lift
      QX[k] = x; QY[k] = y; QZ[k] = z
      ALB[k] = s.alb
      TINT[k] = s.tint ?? 0
    }
  }

  // 2. Light it: each point's normal from its neighbours (the height field's slopes), Lunar-Lambert.
  const base = look.colour.map(toLin)
  const cr = new Float32Array(GW * GH), cg = new Float32Array(GW * GH), cb = new Float32Array(GW * GH)
  const hazy = look.style === 'hazy'
  for (let j = 0; j < GH; j++) {
    for (let i = 0; i < GW; i++) {
      const k = j * GW + i
      if (!hit[k]) continue
      const kl = i > 0 && hit[k - 1] ? k - 1 : k, kr = i < GW - 1 && hit[k + 1] ? k + 1 : k
      const ku = j > 0 && hit[k - GW] ? k - GW : k, kd = j < GH - 1 && hit[k + GW] ? k + GW : k
      const [rx, ry, rz] = normalAt(PX, PY, PZ, k, kl, kr, ku, kd)
      const [bx, by, bz] = normalAt(QX, QY, QZ, k, kl, kr, ku, kd)
      // The relief fades out towards the limb: seen edge-on its slopes tipped normals away from the
      // viewer and drew a dark crescent along the SUNLIT edge.
      const keep = smoothstep(0.02, 0.35, bz)
      let nx = bx + (rx - bx) * keep, ny = by + (ry - by) * keep, nz = bz + (rz - bz) * keep
      const nl = Math.hypot(nx, ny, nz) || 1
      nx /= nl; ny /= nl; nz /= nl
      // Night falls on the body's own curve, softly; the relief only tips the light inside the day side.
      const day = smoothstep(-0.08, 0.14, bx * lx + by * ly + bz * lz)
      const mu0 = nx * lx + ny * ly + nz * lz
      const mu = Math.max(0.05, nz)
      let light: number
      if (hazy) {
        // A thick atmosphere scatters light round the terminator: a soft wrap, no hard edge.
        light = Math.pow(Math.max(0, (mu0 + 0.3) / 1.3), 1.3)
      } else {
        const m0 = Math.max(0, mu0)
        light = (1 - LS_SHARE) * m0 + LS_SHARE * (2 * m0) / (m0 + mu)
      }
      const shade = AMBIENT + 1.05 * light * (hazy ? 1 : day)
      const a = ALB[k], t = TINT[k]
      // Cracks lean a little blue-grey (fresh ice exposed in them); never brighter than the ice round them.
      const tint = [1 - 0.08 * t, 1 - 0.03 * t, 1 + 0.04 * t]
      cr[k] = base[0] * a * tint[0] * shade
      cg[k] = base[1] * a * tint[1] * shade
      cb[k] = base[2] * a * tint[2] * shade
    }
  }

  // 3. Resample: the body's outline (its lumps included) fills the body box exactly.
  let x0 = GW, x1 = 0, y0 = GH, y1 = 0
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) if (hit[j * GW + i]) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j }
  x1 += 1; y1 += 1
  const img = new Uint8ClampedArray(out.w * out.h * 4)
  const offX = (out.w - bodyW) / 2, offY = (out.h - bodyH) / 2
  const fx = (x1 - x0) / bodyW, fy = (y1 - y0) / bodyH // working px per output px (~2)
  const TAPS = 3
  for (let j = 0; j < out.h; j++) {
    for (let i = 0; i < out.w; i++) {
      const bi = i + 0.5 - offX, bj = j + 0.5 - offY
      let r = 0, g = 0, b = 0, cover = 0
      if (bi > -1 && bi < bodyW + 1 && bj > -1 && bj < bodyH + 1) {
        for (let v = 0; v < TAPS; v++) {
          for (let u = 0; u < TAPS; u++) {
            const wx = Math.floor(x0 + (bi - 0.5 + (u + 0.5) / TAPS) * fx)
            const wy = Math.floor(y0 + (bj - 0.5 + (v + 0.5) / TAPS) * fy)
            if (wx < 0 || wy < 0 || wx >= GW || wy >= GH) continue
            const k = wy * GW + wx
            if (!hit[k]) continue
            r += cr[k]; g += cg[k]; b += cb[k]; cover++
          }
        }
      }
      let alpha = cover / (TAPS * TAPS)
      let R = cover ? r / cover : 0, G = cover ? g / cover : 0, B = cover ? b / cover : 0
      if (hazy) {
        // The haze: a soft limb and a glow just past it, brighter on the lit side.
        const cx = (i + 0.5 - out.w / 2) / (bodyW / 2), cy = (j + 0.5 - out.h / 2) / (bodyH / 2)
        const rr = Math.hypot(cx, cy)
        // Facing the sun = the edge whose outward direction points towards it (upper left).
        const lit = 0.3 + 0.7 * smoothstep(-0.5, 0.8, rr > 1e-6 ? (cx * lx + cy * ly) / (rr * Math.hypot(lx, ly)) : 0)
        const soft = smoothstep(1.0, 0.94, rr) // the disc's own edge fades over its last few percent
        alpha *= 0.55 + 0.45 * soft
        const glowA = rr > 0.9 ? Math.exp(-Math.max(0, rr - 0.97) / 0.045) * 0.75 * lit * smoothstep(0.9, 0.99, rr) : 0
        const haze = base.map((c) => Math.min(1, c * 0.85 + 0.12))
        // Glow under the disc's edge (premultiplied "over").
        const A = alpha + glowA * (1 - alpha)
        if (A > 0) {
          R = (R * alpha + haze[0] * lit * glowA * (1 - alpha)) / A
          G = (G * alpha + haze[1] * lit * glowA * (1 - alpha)) / A
          B = (B * alpha + haze[2] * lit * glowA * (1 - alpha)) / A
        }
        alpha = A
      }
      const o = (j * out.w + i) * 4
      img[o] = Math.round(toSrgb(R) * 255)
      img[o + 1] = Math.round(toSrgb(G) * 255)
      img[o + 2] = Math.round(toSrgb(B) * 255)
      img[o + 3] = Math.round(Math.min(1, alpha) * 255)
    }
  }
  return img
}
