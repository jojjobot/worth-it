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
 * The ENGINE makes each picture once (server/craters.js) and keeps it under a name made from its
 * recipe; the preview and the export both show that one file.
 *
 * Plain TS, no imports from the page, so node runs it (the engine makes the picture, scripts test it).
 */

export type CraterStyle = 'fresh' | 'eroded' | 'flooded' | 'multiring'
export const CRATER_STYLES: CraterStyle[] = ['fresh', 'eroded', 'flooded', 'multiring']

/** Bump when the drawing changes: every crater picture made before is then made again. */
export const CRATER_VERSION = 4

/** The words a line may use for each style. */
const STYLE_WORDS: Record<string, CraterStyle> = {
  fresh: 'fresh', young: 'fresh', rayed: 'fresh',
  eroded: 'eroded', old: 'eroded', worn: 'eroded', buried: 'eroded',
  flooded: 'flooded', mare: 'flooded', lava: 'flooded', basin: 'flooded',
  multiring: 'multiring', 'multi-ring': 'multiring', 'multi ring': 'multiring', rings: 'multiring', ringed: 'multiring',
}
export function readCraterStyle(raw: string): CraterStyle | null {
  return STYLE_WORDS[raw.trim().toLowerCase().replace(/\s+/g, ' ')] ?? null
}

/**
 * Each crater sits on a BALL (a small planet) this many rim radii across its radius: the size typed
 * is the rim's width, the ball is room round it (counted when spacing the row, like a planet's rings).
 */
export const CRATER_BALL = 1.5
/** How far the picture reaches past the rim, in rim radii: the ball. */
export const CRATER_REACH: Record<CraterStyle, number> = { fresh: CRATER_BALL, eroded: CRATER_BALL, flooded: CRATER_BALL, multiring: CRATER_BALL }
/** The picture's side in px: the rim about 1,000 px across, sharp at any arrival size. */
export const CRATER_PX: Record<CraterStyle, number> = { fresh: 1536, eroded: 1536, flooded: 1536, multiring: 1536 }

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
  /** The planet map its ground is made from (assets/textures): the style's own, or its world's (CRATER_WORLDS). */
  ground: string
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

/**
 * A crater line with NO colour wears a WORLD - a real map for its ground and that world's colour -
 * the k-th crater by size the k-th world (2026-10-19, the user: "get some variety into the textures
 * so that we don't have the same thing every time" - eight grey Moon balls in a row). Warm and cool
 * take turns so neighbours never match. A colour typed on the line still wins, on its style's map.
 */
export const CRATER_WORLDS: { map: string; colour: string }[] = [
  { map: 'moon.jpg', colour: '#a29e96' }, // grey
  { map: 'mars.jpg', colour: '#c8643a' }, // rust
  { map: 'callisto.jpg', colour: '#8fb4d6' }, // icy blue
  { map: 'ganymede.jpg', colour: '#d9c35a' }, // sulphur yellow (io.jpg has a seam that showed as a line)
  { map: 'triton.jpg', colour: '#d79aa2' }, // pink
  { map: 'mercury.jpg', colour: '#b8a07e' }, // tan
  { map: 'europa.jpg', colour: '#c9dbe6' }, // pale ice
  { map: 'pluto.jpg', colour: '#e0a878' }, // peach
]

export function craterLook(style: CraterStyle, name: string, colour: string | null, km: number, k = 0): CraterLook {
  const world = colour ? null : CRATER_WORLDS[k % CRATER_WORLDS.length]
  return { style, colour: hex(world ? world.colour : colour), km, seed: hashOf('crater:' + name.trim().toLowerCase()), ground: world ? world.map : GROUND_MAP[style] }
}

type CraterLine = { shape: string; name: string; metres: number; colour: string | null; crater?: CraterStyle | null }
/** A crater's look in its list: k = its place among the list's craters by SIZE, so the page, the runner and the row agree whatever the direction. */
export function craterLookIn(thing: CraterLine, all: CraterLine[]): CraterLook {
  const craters = all.filter((t) => t.shape === 'crater').sort((a, b) => a.metres - b.metres || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
  return craterLook(thing.crater ?? 'fresh', thing.name, thing.colour, thing.metres / 1000, Math.max(0, craters.indexOf(thing)))
}

/** The recipe as a query string: everything the picture depends on, and nothing else. */
export function craterQuery(look: CraterLook): string {
  const c = look.colour.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')
  // Only whether it is over PEAK_KM changes the picture, so the km is not in the recipe.
  return `style=${look.style}&colour=${c}&seed=${look.seed}&peak=${look.km > PEAK_KM ? 1 : 0}&ground=${encodeURIComponent(look.ground)}&v=${CRATER_VERSION}`
}

/** The look back from that query (the engine's side); null when anything is off. */
export function lookFromQuery(q: Record<string, unknown>): CraterLook | null {
  const style = readCraterStyle(String(q.style ?? ''))
  const c = /^[0-9a-f]{6}$/i.exec(String(q.colour ?? ''))
  const seed = Number(q.seed)
  if (!style || !c || !Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) return null
  // Only a map some style or world names: the query never picks an arbitrary file.
  const ground = q.ground === undefined ? GROUND_MAP[style] : String(q.ground)
  if (!Object.values(GROUND_MAP).includes(ground) && !CRATER_WORLDS.some((w) => w.map === ground)) return null
  return { style, colour: hex('#' + c[0]), seed, km: q.peak === '1' ? PEAK_KM + 1 : PEAK_KM, ground }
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
type Noise = ReturnType<typeof makeNoise>

const smoothstep = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
const toLin = (c: number) => Math.pow(c, 2.2)
const toSrgb = (c: number) => Math.pow(Math.min(1, Math.max(0, c)), 1 / 2.2)

// ---------------------------------------------------------------------------------------------
// The picture.

/** Fresh: shading numbers, all in rim radii (heights too). */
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
/** The ball's night side: as dark as the planets' (Planets3D ambient 0.1, a little under). */
const BALL_AMBIENT = 0.05
/** On the ball the relief tips the light less: at full strength the bowls looked carved out of clay. */
const BALL_RELIEF = 0.7
/** The relief's light against the smooth ball's (1 + this x the difference): about what it was baked together. */
const RELIEF_GAIN = 1.6
/** The surface is stored this much brighter; the fixed day/night layer takes it back (it can only darken). */
const SHADE_GAIN = 1.15
/** One turn of a crater's ball, seconds (the surface turns, its sun stays upper left). */
export const CRATER_TURN = 16

/**
 * The ball's day and night at (nx, ny) (-1..1 across the picture), as how much BLACK to lay over the
 * turning surface (0-1): the planets' sun, upper left. Drawn fixed by the scene over the crater picture.
 */
export function craterShadeAt(nx: number, ny: number): number {
  const rr = Math.hypot(nx, ny)
  if (rr >= 1) return 0
  const nz = Math.sqrt(1 - rr * rr)
  const [lx, ly, lz] = CRATER_SUN
  const ball = nx * lx + ny * ly + nz * lz
  const shade = BALL_AMBIENT + SUN_POWER * 1.25 * Math.max(0, ball) * smoothstep(-0.12, 0.08, ball)
  return 1 - Math.min(1, shade / SHADE_GAIN) ** (1 / 2.2)
}

/** How strongly each style's relief shows (1 = all of it): old and ringed surfaces are low-contrast. */
const CONTRAST: Record<CraterStyle, number> = { fresh: 1, eroded: 0.8, flooded: 0.9, multiring: 0.5 }

/** `smooth` = how much of the ground map shows here (0-1), when the style says (smooth lava shows little). */
type Terrain = (x: number, y: number, r0: number, ang: number) => { h: number; alb: number; white: number; smooth?: number }

/** Little bowls with little rims, [x, y, radius] in rim radii; the height they add at (x, y). */
function bowls(list: [number, number, number][], x: number, y: number, depth = 0.5): number {
  let h = 0
  for (const [sx, sy, sr] of list) {
    const d = Math.hypot(x - sx, y - sy) / sr
    if (d < 1.6) h += d < 1 ? -sr * depth * (1 - d * d) : sr * depth * 0.36 * (1 - smoothstep(1, 1.6, d))
  }
  return h
}
/** `count` little craters between `from` and `to` rim radii out, mostly small. */
function scatter(rnd: () => number, count: number, from: number, to: number, small: number, big: number): [number, number, number][] {
  return Array.from({ length: count }, () => {
    const a = rnd() * Math.PI * 2
    const d = from + Math.sqrt(rnd()) * (to - from)
    return [Math.cos(a) * d, Math.sin(a) * d, small + Math.pow(rnd(), 2.5) * (big - small)] as [number, number, number]
  })
}

const TERRAIN: Record<CraterStyle, (look: CraterLook, n: Noise, rnd: () => number) => Terrain> = {
  /** Young and sharp: a deep bowl, a crisp rim, bright rays to ~2x the radius, a central peak above PEAK_KM, secondaries. */
  fresh(look, n, rnd) {
    const complex = look.km > PEAK_KM
    const floorR = complex ? FRESH.floorBig : FRESH.floor
    const secs = scatter(rnd, FRESH.secondaries, 1.25, 2.0, 0.012, 0.06)
    // Rays: each an angle, a width and its own length.
    const rays = Array.from({ length: FRESH.rays }, () => ({ a: rnd() * Math.PI * 2, w: 0.012 + rnd() * 0.03, len: 1.45 + rnd() * 0.6, k: 0.55 + rnd() * 0.45 }))
    return (x, y, r0, ang) => {
      // The rim is not a perfect circle.
      const r = r0 / (1 + FRESH.rimWobble * n.fbm(Math.cos(ang) * 1.6 + 3.1, Math.sin(ang) * 1.6 - 7.4, 3))
      let h: number
      if (r < 1) {
        // The bowl: a flat floor, then a wall that steepens up to the crest.
        const t = smoothstep(floorR, 1, r)
        h = -FRESH.depth + (FRESH.depth + FRESH.rim) * Math.pow(t, 1.35)
        // Slumped, uneven walls; a rough floor.
        h += 0.014 * n.fbm(x * 6, y * 6, 4) * (0.4 + t)
        if (complex) h += FRESH.peak * Math.exp(-Math.pow(r / FRESH.peakR, 2)) * (0.75 + 0.5 * n.fbm(x * 9 + 40, y * 9, 3))
      } else {
        // The ejecta blanket: thickness falls off as the cube of the distance (crisp crest at r = 1).
        h = FRESH.rim * Math.pow(r, -3) + 0.004 * n.fbm(x * 5, y * 5, 4) * smoothstep(1, 1.5, r)
        // Hummocky near the rim.
        h += 0.012 * n.fbm(x * 11 - 20, y * 11, 3) * Math.exp(-(r - 1) * 5)
      }
      h += bowls(secs, x, y)

      // Brightness. Fresh ejecta is brighter than the ground, the rays brightest; the floor a touch darker.
      const mottle = 1 + 0.14 * n.fbm(x * 3 + 11, y * 3 + 2, 5)
      if (r <= 0.97) return { h, alb: mottle * (0.92 + 0.1 * smoothstep(0.6, 1, r)), white: 0.08 * smoothstep(0.75, 1, r) }
      let ray = 0
      for (const R of rays) {
        let da = Math.abs(ang - R.a)
        if (da > Math.PI) da = Math.PI * 2 - da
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
      return { h, alb: mottle * (GROUND + (1.08 - GROUND) * fresh), white: 0.4 * Math.min(1, ray * 1.6) }
    }
  },

  /** Old, softened or buried: a shallow bowl, a soft rim with gaps, a mottled floor, no rays, close to its surroundings. */
  eroded(_look, n, rnd) {
    const later = scatter(rnd, 14, 0, 1.25, 0.015, 0.07) // younger little craters on top of it
    return (x, y, r0, ang) => {
      const r = r0 / (1 + 0.06 * n.fbm(Math.cos(ang) * 2 + 3.1, Math.sin(ang) * 2 - 7.4, 3))
      // The rim comes and goes round the circle.
      const rim = 0.045 * smoothstep(-0.35, 0.35, n.fbm(Math.cos(ang) * 2.4 + 11, Math.sin(ang) * 2.4 + 4, 3))
      let h: number
      if (r < 1) {
        // The bowl, and the rim only near the edge (spread over the whole floor it drew radial streaks).
        const t = smoothstep(0.25, 1, r)
        h = -0.1 + 0.1 * Math.pow(t, 1.15) + rim * Math.pow(smoothstep(0.7, 1, r), 2) + 0.016 * n.fbm(x * 4 + 9, y * 4, 4)
      } else {
        h = rim * Math.exp(-(r - 1) * 6) + 0.008 * n.fbm(x * 4 - 3, y * 4 + 6, 4)
      }
      h += bowls(later, x, y, 0.4)
      const mottle = 1 + 0.2 * n.fbm(x * 2.2 + 5, y * 2.2 - 1, 5)
      return { h, alb: mottle * (r < 1 ? 0.95 + 0.1 * n.fbm(x * 5 + 2, y * 5 - 9, 3) : 0.86), white: 0 }
    }
  },

  /** A basin filled with smooth lava: flat and DARK inside, two or three low ring ridges, a few small craters on the plain. */
  flooded(_look, n, rnd) {
    const ridges = [0.74, 1.0, ...(rnd() < 0.5 ? [1.17] : [])].map((at) => ({ at, h: 0.014 + rnd() * 0.016, w: 0.035 + rnd() * 0.02, s: rnd() * 50 }))
    const stamped = scatter(rnd, 9, 0, 0.82, 0.012, 0.045)
    return (x, y, r0, ang) => {
      const r = r0 / (1 + 0.035 * n.fbm(Math.cos(ang) * 1.8 + 1.7, Math.sin(ang) * 1.8 + 9, 3))
      // The lava's shoreline: a ragged edge just inside the rim mountains.
      const shore = 0.93 + 0.05 * n.fbm(Math.cos(ang) * 4 + 6, Math.sin(ang) * 4 - 2, 3)
      const lava = 1 - smoothstep(shore - 0.04, shore + 0.02, r)
      let h = (1 - lava) * 0.006 * n.fbm(x * 5, y * 5, 4) - lava * 0.012 + lava * 0.0015 * n.fbm(x * 3 + 4, y * 3, 3)
      for (const R of ridges) {
        // Mountain chains, broken up along the ring.
        const chain = Math.max(0, 0.35 + 0.9 * n.fbm(Math.cos(ang) * 5 + R.s, Math.sin(ang) * 5 - R.s, 3))
        h += R.h * chain * Math.exp(-Math.pow((r - R.at) / R.w, 2)) * (1 + 0.5 * n.fbm(x * 14 + R.s, y * 14, 3))
      }
      h += bowls(stamped, x, y, 0.55)
      const mottle = 1 + 0.12 * n.fbm(x * 2.5 - 7, y * 2.5 + 3, 5)
      const plain = 0.55 + 0.05 * n.fbm(x * 1.5 + 20, y * 1.5, 3)
      return { h, alb: mottle * (lava * plain + (1 - lava)), white: 0, smooth: 0.95 - 0.75 * lava }
    }
  },

  /** Concentric troughs (Valhalla): no bowl, no raised rim - a bright smooth middle, then 8-15 thin rings, wider apart outwards. */
  multiring(_look, n, rnd) {
    const count = 8 + Math.floor(rnd() * 8)
    const rings = Array.from({ length: count }, (_, k) => ({ at: 0.13 + 0.87 * Math.pow((k + 1) / count, 1.35), s: rnd() * 40, w: 0.008 + rnd() * 0.008 }))
    return (x, y, r0, ang) => {
      let h = 0.003 * n.fbm(x * 6, y * 6, 4)
      let alb = 1 + 0.09 * n.fbm(x * 2.5 + 3, y * 2.5 - 8, 5)
      rings.forEach((R, k) => {
        const r = r0 * (1 + 0.012 * n.fbm(Math.cos(ang) * 3 + R.s, Math.sin(ang) * 3 - R.s, 2))
        const g = Math.exp(-Math.pow((r - R.at) / R.w, 2)) * Math.max(0, 0.5 + 0.8 * n.fbm(Math.cos(ang) * 6 + R.s, Math.sin(ang) * 6, 2))
        const sign = k % 2 === 0 ? -1 : 1 // troughs and ridges by turns
        h += sign * 0.005 * g
        alb += sign * 0.07 * g
      })
      // The bright, smooth middle.
      const patch = 1 - smoothstep(0.08, 0.13, r0)
      return { h: h * (1 - patch), alb: alb + 0.22 * patch, white: 0.1 * patch }
    }
  },
}

/**
 * The ground: a real planet map (assets/textures) as brightness only, its mean scaled to 1 -
 * the crater's own colour does the colouring, the map gives it real-looking ground. Decoded by
 * the engine (ffmpeg) and handed in; without one the ground is noise only.
 */
export type Ground = { w: number; h: number; lum: Float32Array }
/** Which map each style stands on: fresh and flooded on the Moon, eroded on Mercury, multiring on Callisto (Valhalla's own). */
export const GROUND_MAP: Record<CraterStyle, string> = { fresh: 'moon.jpg', eroded: 'mercury.jpg', flooded: 'moon.jpg', multiring: 'callisto.jpg' }
/** How much of the map's width the whole ball's surface spans: a small patch, so its own craters read as small. */
const MAP_SPAN = 0.22

/** The map's brightness at flat (x, y) rim radii, seeded to its own patch, ~1 on average. */
function groundAt(g: Ground, look: CraterLook, extent: number) {
  const u0 = ((look.seed & 0xffff) / 0x10000) * g.w
  const v0 = (0.3 + (((look.seed >>> 16) & 0xff) / 255) * 0.4) * g.h // middle latitudes: the poles are stretched
  const k = (MAP_SPAN * g.w) / (2 * extent) // map px per rim radius
  return (x: number, y: number) => {
    let u = u0 + x * k
    const v = Math.min(g.h - 2, Math.max(0, v0 + y * k))
    u = ((u % g.w) + g.w) % g.w
    const i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j
    const i1 = (i + 1) % g.w
    const a = g.lum[j * g.w + i], b = g.lum[j * g.w + i1], c = g.lum[(j + 1) * g.w + i], d = g.lum[(j + 1) * g.w + i1]
    return a + (b - a) * fu + (c - a) * fv + (a - b - c + d) * fu * fv
  }
}

/** How strongly the map shows through: fully on the plains, less in the fresh bowl, hardly on smooth lava. */
const MAP_SHOWS = { ground: 0.95, bowl: 0.6 }

/**
 * The crater on a BALL - a small planet - as an RGBA picture `size` px square: the ball's radius is
 * CRATER_BALL rim radii, so the rim is exactly size / CRATER_BALL px across and the size typed is
 * still the rim's width. The crater faces the camera; its blanket and rays wrap round the curve,
 * foreshortened towards the edge, and the ball is lit by the planets' sun, so its lower right falls
 * into night like theirs. Same look and ground -> the same bytes, every time.
 */
export function drawCrater(look: CraterLook, size: number, ground: Ground | null = null): Uint8ClampedArray {
  const n = makeNoise(look.seed)
  const rnd = prng(look.seed ^ 0x9e3779b9)
  const terrain = TERRAIN[look.style](look, n, rnd)

  // 1. The surface laid out FLAT, out to a quarter of the way round the ball (arc length, rim radii).
  const extent = CRATER_BALL * Math.PI / 2
  const F = Math.round(size * 1.3)
  const px = (2 * extent) / F
  const H = new Float32Array(F * F)
  const A = new Float32Array(F * F)
  const W = new Float32Array(F * F)
  const map = ground ? groundAt(ground, look, extent) : null
  for (let j = 0; j < F; j++) {
    for (let i = 0; i < F; i++) {
      const x = (i + 0.5) * px - extent
      const y = (j + 0.5) * px - extent
      const r0 = Math.hypot(x, y)
      if (r0 > extent * 1.02) continue
      const t = terrain(x, y, r0, Math.atan2(y, x))
      const k = j * F + i
      H[k] = t.h + 0.0018 * n.fbm(x * 22 + 5, y * 22 - 5, 3)
      // The real map's light and dark, strongest on the open ground, weaker in a fresh bowl, faint on lava.
      let a = t.alb
      if (map) {
        const shows = t.smooth ?? (r0 < 0.95 && look.style === 'fresh' ? MAP_SHOWS.bowl : MAP_SHOWS.ground)
        const m = Math.min(1.8, Math.max(0.35, map(x, y)))
        a *= 1 + (m - 1) * shows
      }
      A[k] = a
      W[k] = t.white
    }
  }

  // 2. Shadows, cast along the sun's direction across the flat surface.
  const [lx, ly, lz] = CRATER_SUN
  const horiz = Math.hypot(lx, ly)
  const rise = lz / horiz
  const stepX = lx / horiz, stepY = ly / horiz
  const S = new Float32Array(F * F).fill(1)
  const maxSteps = Math.ceil(0.9 / px)
  for (let j = 0; j < F; j++) {
    for (let i = 0; i < F; i++) {
      const k = j * F + i
      const h0 = H[k]
      let sun = 1
      let d = 1
      for (let s = 0; s < maxSteps && sun > 0; s++) {
        const si = Math.round(i + stepX * d), sj = Math.round(j + stepY * d)
        if (si < 0 || sj < 0 || si >= F || sj >= F) break
        const above = h0 + rise * d * px - H[sj * F + si]
        if (above < 0.004) sun = Math.min(sun, Math.max(0, above / 0.004))
        if (h0 + rise * d * px > 0.2) break // above anything there is
        d += s < 24 ? 1 : 2
      }
      S[k] = sun
    }
  }
  const at = (arr: Float32Array, fx: number, fy: number) => {
    const u = Math.min(F - 1.001, Math.max(0, (fx + extent) / px - 0.5))
    const v = Math.min(F - 1.001, Math.max(0, (fy + extent) / px - 0.5))
    const i = Math.floor(u), j = Math.floor(v), du = u - i, dv = v - j
    const k = j * F + i
    return arr[k] + (arr[k + 1] - arr[k]) * du + (arr[k + F] - arr[k]) * dv + (arr[k] - arr[k + 1] - arr[k + F] + arr[k + F + 1]) * du * dv
  }

  // 3. Wrap it round the ball and light it: the ball's own normal, tipped by the relief.
  const out = new Uint8ClampedArray(size * size * 4)
  const base = look.colour.map(toLin)
  const contrast = CONTRAST[look.style]
  const tilt = contrast * BALL_RELIEF
  const half = size / 2
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const nx = (i + 0.5 - half) / half
      const ny = (j + 0.5 - half) / half
      const rr = Math.hypot(nx, ny)
      const edge = Math.min(1, Math.max(0, (1 - rr) * half)) // antialiased rim of the ball
      if (edge <= 0) continue
      const r = Math.min(rr, 0.999999)
      const nz = Math.sqrt(1 - r * r)
      // Where this point is on the flat surface: straight out from the middle, by arc length.
      const c = Math.asin(r)
      const dx = rr > 1e-9 ? nx / rr : 1, dy = rr > 1e-9 ? ny / rr : 0
      const fx = dx * c * CRATER_BALL, fy = dy * c * CRATER_BALL
      // The relief's slope (rim radius per rim radius), out of the flat height map.
      const e = px
      const hx = (at(H, fx + e, fy) - at(H, fx - e, fy)) / (2 * e)
      const hy = (at(H, fx, fy + e) - at(H, fx, fy - e)) / (2 * e)
      // Its two directions on the ball here: outwards along the surface, and round it.
      const gr = hx * dx + hy * dy, gt = -hx * dy + hy * dx
      const Tr = [dx * nz, dy * nz, -r], Tt = [-dy, dx, 0]
      let qx = nx - tilt * (gr * Tr[0] + gt * Tt[0])
      let qy = ny - tilt * (gr * Tr[1] + gt * Tt[1])
      let qz = nz - tilt * (gr * Tr[2] + gt * Tt[2])
      const ql = Math.hypot(qx, qy, qz)
      qx /= ql; qy /= ql; qz /= ql
      // Only the RELIEF's light here (what the bumps add or take away, and their cast shadows): the
      // picture TURNS, so the ball's own day and night are drawn over it, fixed (`craterShadeAt`).
      const ball = nx * lx + ny * ly + nz * lz
      const sun = 1 - (1 - at(S, fx, fy)) * contrast
      const relief = Math.min(1.8, Math.max(0.25, (1 + RELIEF_GAIN * (qx * lx + qy * ly + qz * lz - ball)) * sun))
      const a = at(A, fx, fy), w = at(W, fx, fy)
      const k = (j * size + i) * 4
      for (let ch = 0; ch < 3; ch++) {
        const albedo = base[ch] * a * (1 - w) + Math.min(1, base[ch] * 1.9 + 0.25) * w
        out[k + ch] = Math.round(toSrgb(Math.min(1, albedo * relief * SHADE_GAIN)) * 255)
      }
      out[k + 3] = Math.round(edge * 255)
    }
  }
  return out
}
