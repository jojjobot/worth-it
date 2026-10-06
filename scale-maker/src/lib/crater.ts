/**
 * Impact craters seen from directly above (`Name | size | crater | <colour> | <style>`, 2026-10-06).
 *
 * Every crater is a HEIGHT MAP lit by a sun, never shading painted on: the bowl is lower than the
 * ground, so with the light from the upper left its upper-left inner wall faces away and is dark,
 * its lower-right inner wall faces the light and is bright, and the upper-left rim casts a shadow
 * into the bowl. Painted shading is how a crater ends up reading as a dome; a height map cannot.
 *
 * The sun is the planets' own (Planets3D LIGHT.sun = (-1, 0.75, 0.55), three's y up): from the
 * upper left, 24 degrees above the ground. Everything comes from the name (the seed), the colour and
 * the style, so a crater is the same picture in the preview, the export and next month's video.
 *
 * Plain TS, no imports from the page, so node runs it (the engine makes the picture, scripts test it).
 */

export type CraterStyle = 'fresh' | 'eroded' | 'flooded' | 'multiring'
export const CRATER_STYLES: CraterStyle[] = ['fresh', 'eroded', 'flooded', 'multiring']

/**
 * How far the picture reaches past the rim, in rim radii (half the picture's side). Fresh rays run
 * out to about 2x the radius; the others only need a little ground round the rim. Like a star's glow,
 * this is NOT counted when spacing the row - the number is the rim's width.
 */
export const CRATER_REACH: Record<CraterStyle, number> = { fresh: 2.1, eroded: 1.3, flooded: 1.3, multiring: 1.12 }

/** The sun, as a direction TOWARDS it in picture coordinates (x right, y DOWN, z out of the ground). */
export const CRATER_SUN = (() => {
  const [x, y, z] = [-1, -0.75, 0.55] // the planets' sun with y flipped (the picture's y runs down)
  const l = Math.hypot(x, y, z)
  return [x / l, y / l, z / l] as const
})()

export type CraterLook = {
  style: CraterStyle
  /** sRGB 0-1. */
  colour: [number, number, number]
  /** The rim's real diameter in km: a central peak only above PEAK_KM. */
  km: number
  /** From the name: its own rim wobble, rays, secondaries and mottling. */
  seed: number
}

/** Fresh craters grow a central peak above this rim diameter (simple -> complex craters). */
export const PEAK_KM = 25

function hashOf(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

const hex = (c: string | null): [number, number, number] => {
  const m = c ? /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c) : null
  return m ? [parseInt(m[1], 16) / 255, parseInt(m[2], 16) / 255, parseInt(m[3], 16) / 255] : [0.62, 0.6, 0.57]
}

export function craterLook(style: CraterStyle, name: string, colour: string | null, km: number): CraterLook {
  return { style, colour: hex(colour), km, seed: hashOf('crater:' + name.trim().toLowerCase()) }
}

// ---------------------------------------------------------------------------------------------
// Seeded noise. A small PRNG for placing things, and 2D gradient noise for the terrain.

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

function makeNoise(seed: number) {
  const rnd = prng(seed)
  const perm = new Uint8Array(512)
  const p = Array.from({ length: 256 }, (_, i) => i)
  for (let i = 255; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [p[i], p[j]] = [p[j], p[i]] }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255]
  const gx = new Float32Array(256), gy = new Float32Array(256)
  for (let i = 0; i < 256; i++) { const a = rnd() * Math.PI * 2; gx[i] = Math.cos(a); gy[i] = Math.sin(a) }
  const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)
  /** About -1..1. */
  const noise = (x: number, y: number) => {
    const xi = Math.floor(x), yi = Math.floor(y)
    const xf = x - xi, yf = y - yi
    const X = xi & 255, Y = yi & 255
    const g = (ix: number, iy: number, dx: number, dy: number) => { const h = perm[ix + perm[iy]]; return gx[h] * dx + gy[h] * dy }
    const n00 = g(X, Y, xf, yf), n10 = g(X + 1, Y, xf - 1, yf), n01 = g(X, Y + 1, xf, yf - 1), n11 = g(X + 1, Y + 1, xf - 1, yf - 1)
    const u = fade(xf), v = fade(yf)
    return 1.414 * ((n00 + (n10 - n00) * u) + ((n01 + (n11 - n01) * u) - (n00 + (n10 - n00) * u)) * v)
  }
  /** Fractional Brownian motion, `oct` octaves, about -1..1 (normalised by the root of the summed squares). */
  const fbm = (x: number, y: number, oct: number) => {
    let s = 0, a = 1, f = 1, n = 0
    for (let i = 0; i < oct; i++) { s += a * noise(x * f + i * 17.3, y * f - i * 9.1); n += a * a; a *= 0.5; f *= 2.03 }
    return s / Math.sqrt(n)
  }
  return { noise, fbm }
}

const smoothstep = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
const toLin = (c: number) => Math.pow(c, 2.2)
const toSrgb = (c: number) => Math.pow(Math.min(1, Math.max(0, c)), 1 / 2.2)

// ---------------------------------------------------------------------------------------------
// The picture.

/** Shading numbers, all in rim radii (heights too). */
const FRESH = {
  depth: 0.24,      // bowl floor below the ground (exaggerated a little: a true 1:5 bowl reads flat from above)
  rim: 0.07,        // rim crest above the ground
  floor: 0.12,      // simple crater: the flat floor's radius; complex ones get a wider one
  floorBig: 0.42,
  peak: 0.17,       // central peak height (complex only)
  peakR: 0.13,
  rimWobble: 0.035, // how far the rim strays from a circle
  secondaries: 46,
  rays: 16,
}
const AMBIENT = 0.16
/** The ground round a fresh crater, as a share of its colour: darker, so the rays show against it. */
const GROUND = 0.36
const SUN_POWER = 1.05

/**
 * The crater as an RGBA picture `size` px square (premultiplied: no; plain alpha), the rim's
 * diameter being size / CRATER_REACH[style] px. Same look -> the same bytes, every time.
 */
export function drawCrater(look: CraterLook, size: number): Uint8ClampedArray {
  const reach = CRATER_REACH[look.style]
  const n = makeNoise(look.seed)
  const rnd = prng(look.seed ^ 0x9e3779b9)
  const H = new Float32Array(size * size) // height, rim radii
  const A = new Float32Array(size * size) // albedo multiplier on the base colour (1 = base)
  const W = new Float32Array(size * size) // how white (rays, fresh ejecta), 0-1
  const alpha = new Float32Array(size * size)
  const px = (2 * reach) / size // rim radii per pixel

  const complex = look.km > PEAK_KM
  const floorR = complex ? FRESH.floorBig : FRESH.floor
  // Secondary craters out on the ejecta blanket: [x, y, radius] in rim radii.
  const secs: [number, number, number][] = []
  for (let i = 0; i < FRESH.secondaries; i++) {
    const a = rnd() * Math.PI * 2
    const d = 1.25 + Math.pow(rnd(), 0.8) * 0.75
    secs.push([Math.cos(a) * d, Math.sin(a) * d, 0.012 + Math.pow(rnd(), 2.5) * 0.05])
  }
  // Rays: each an angle, a width and its own length.
  const rays = Array.from({ length: FRESH.rays }, () => ({ a: rnd() * Math.PI * 2, w: 0.012 + rnd() * 0.03, len: 1.45 + rnd() * 0.6, k: 0.55 + rnd() * 0.45 }))

  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const x = (i + 0.5) * px - reach
      const y = (j + 0.5) * px - reach
      const r0 = Math.hypot(x, y)
      const ang = Math.atan2(y, x)
      // The rim is not a perfect circle.
      const wob = 1 + FRESH.rimWobble * n.fbm(Math.cos(ang) * 1.6 + 3.1, Math.sin(ang) * 1.6 - 7.4, 3)
      const r = r0 / wob
      let h: number
      if (r < 1) {
        // The bowl: a flat floor, then a wall that steepens up to the crest.
        const t = smoothstep(floorR, 1, r)
        h = -FRESH.depth + (FRESH.depth + FRESH.rim) * Math.pow(t, 1.35)
        // Slumped, uneven walls; a rough floor.
        h += 0.022 * n.fbm(x * 6, y * 6, 4) * (0.4 + t)
        if (complex) h += FRESH.peak * Math.exp(-Math.pow(r / FRESH.peakR, 2)) * (0.75 + 0.5 * n.fbm(x * 9 + 40, y * 9, 3))
      } else {
        // The ejecta blanket: thickness falls off as the cube of the distance (crisp crest at r = 1).
        h = FRESH.rim * Math.pow(r, -3) + 0.004 * n.fbm(x * 5, y * 5, 4) * smoothstep(1, 1.5, r)
        // Hummocky near the rim.
        h += 0.012 * n.fbm(x * 11 - 20, y * 11, 3) * Math.exp(-(r - 1) * 5)
      }
      // Ground everywhere: fine relief so nothing is a flat fill.
      h += 0.0018 * n.fbm(x * 22 + 5, y * 22 - 5, 3)
      // Secondaries: little bowls with little rims.
      for (const [sx, sy, sr] of secs) {
        const d = Math.hypot(x - sx, y - sy) / sr
        if (d < 1.6) h += d < 1 ? -sr * 0.5 * (1 - d * d) : sr * 0.18 * (1 - smoothstep(1, 1.6, d))
      }

      // Brightness. Fresh ejecta is brighter than the ground, the rays brightest; the floor a touch darker.
      const mottle = 1 + 0.14 * n.fbm(x * 3 + 11, y * 3 + 2, 5)
      let alb = mottle
      let white = 0
      if (r > 0.97) {
        let ray = 0
        for (const R of rays) {
          let da = Math.abs(ang - R.a); if (da > Math.PI) da = Math.PI * 2 - da
          // Rays fan out (wider further out) and break up along their length.
          const w = R.w * (0.6 + 0.4 * r)
          const across = Math.exp(-Math.pow(da / w, 2))
          const along = (1 - smoothstep(R.len * 0.7, R.len, r)) * Math.max(0, 0.5 + 0.7 * n.fbm(r * 6 + R.a * 10, R.a * 3, 3))
          ray = Math.max(ray, across * along * R.k)
        }
        // The ground beyond is the base colour darkened; the blanket and the rays are the fresh,
        // bright material thrown out, so they lift it back to the base colour and a little past.
        const blanket = Math.exp(-(r - 1) * 7)
        const fresh = Math.min(1, 0.85 * blanket + 1.7 * ray)
        alb = mottle * (GROUND + (1.08 - GROUND) * fresh)
        white = 0.4 * Math.min(1, ray * 1.6)
      } else {
        alb = mottle * (0.92 + 0.1 * smoothstep(0.6, 1, r))
        white = 0.08 * smoothstep(0.75, 1, r)
      }
      const k = j * size + i
      H[k] = h
      A[k] = alb
      W[k] = white
      // The picture fades out into space: ground solid to 60% of the reach, then gone by its edge.
      alpha[k] = 1 - smoothstep(reach * 0.72, reach * 0.99, r0)
    }
  }

  // Light it: Lambert off the height map's own normal, and a shadow cast along the sun's direction.
  const [lx, ly, lz] = CRATER_SUN
  const horiz = Math.hypot(lx, ly)
  const rise = lz / horiz // height gained per unit moved towards the sun
  const stepX = lx / horiz, stepY = ly / horiz
  const out = new Uint8ClampedArray(size * size * 4)
  const base = look.colour.map(toLin)
  const hAt = (i: number, j: number) => H[Math.min(size - 1, Math.max(0, j)) * size + Math.min(size - 1, Math.max(0, i))]
  const maxSteps = Math.ceil(0.9 / px)
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const k = j * size + i
      if (alpha[k] <= 0) continue
      const hx = (hAt(i + 1, j) - hAt(i - 1, j)) / (2 * px)
      const hy = (hAt(i, j + 1) - hAt(i, j - 1)) / (2 * px)
      const nl = Math.hypot(hx, hy, 1)
      const diffuse = Math.max(0, (-hx * lx - hy * ly + lz) / nl)
      // March towards the sun; a soft edge where the ray only just clears the terrain.
      let light = 1
      const h0 = H[k]
      let d = 1
      for (let s = 0; s < maxSteps && light > 0; s++) {
        const si = Math.round(i + stepX * d), sj = Math.round(j + stepY * d)
        if (si < 0 || sj < 0 || si >= size || sj >= size) break
        const above = h0 + rise * d * px - H[sj * size + si]
        if (above < 0.004) light = Math.min(light, Math.max(0, above / 0.004))
        if (h0 + rise * d * px > 0.2) break // above anything there is
        d += s < 24 ? 1 : 2
      }
      const shade = AMBIENT + SUN_POWER * diffuse * light
      for (let c = 0; c < 3; c++) {
        const albedo = base[c] * A[k] * (1 - W[k]) + Math.min(1, base[c] * 1.9 + 0.25) * W[k]
        out[k * 4 + c] = Math.round(toSrgb(albedo * shade) * 255)
      }
      out[k * 4 + 3] = Math.round(alpha[k] * 255)
    }
  }
  return out
}
