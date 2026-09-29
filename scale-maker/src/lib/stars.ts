/**
 * How a star looks, worked out from its surface temperature and nothing else. Used by the flat
 * stand-in (CSS), the 3D shader (as uniforms) and the list's little icon - one set of sums, so
 * the three cannot disagree. Plain TS so node can run it for `npm run verify:stars`.
 */

/** The Sun's surface temperature: what a star3d line with no temperature is drawn as. */
export const SUN_KELVIN = 5778
export const KELVIN_RANGE = { min: 1000, max: 50000 }

/**
 * Limb darkening, I(mu) = 1 - u (1 - mu), mu = cos(angle between the surface and the line of
 * sight): 1 in the middle of the disc, 0 at the very edge. u = 0.6 is the Sun's own in visible
 * light. That is 40% of the light left at the edge, which on screen (sRGB) reads as about 35%
 * darker - the figure in the brief.
 */
export const LIMB_U = 0.6
export const limb = (mu: number) => 1 - LIMB_U * (1 - Math.min(1, Math.max(0, mu)))

/**
 * Granulation - the boiling cells on the surface (step 2). Read by the shader in
 * src/video/starShader.ts; `headroom` is read by the flat stand-in too, so both have the same
 * average brightness.
 *  - count: cells over the whole sphere. 320 makes one ~10% of the disc across (the brief: 8-12%).
 *  - jitter: how far each centre is pushed off an even spread, as a share of the spacing -
 *    so the cells come in different sizes.
 *  - wobble: how far a centre drifts back and forth over its life, same units.
 *  - lane: how wide the dark lanes are, as a share of the spacing.
 *  - dome: how much darker a cell's edge is than its middle.
 *  - warp: how far a slow large noise bends the cell edges, as a share of the spacing.
 *  - cellSwing: how much each cell brightens and fades over its life (0 = not at all).
 *  - middle: the average of a cell's brightness, so the pattern swings around 0.
 *  - fine: how strong the finer mottling inside the cells is.
 *  - fadePx: a layer fades out as its cells shrink from fadePx[1] to fadePx[0] pixels across -
 *    below that it could only shimmer.
 *  - lifeSeconds: how long one cell takes to rise and fade (the brief: 6-10 s).
 *  - spread: scales the sum so its usual range fills -1..+1.
 *  - contrast: +-15% brightness on screen - more reads as lava, not plasma.
 *  - headroom: the average sits this far under full, so the brightest cell is exactly full.
 */
export const GRANULES = {
  count: 320,
  jitter: 0.35,
  wobble: 0.08,
  lane: 0.12,
  dome: 0.45,
  warp: 0.25,
  cellSwing: 0.35,
  middle: 0.6,
  fine: 0.25,
  fadePx: [2, 6] as [number, number],
  lifeSeconds: 8,
  spread: 1,
  contrast: 0.15,
  headroom: 1 / 1.15,
}

/**
 * Starspots (step 4): a few big darker patches that drift slowly. Off unless the Look step's
 * tick is on, and even then only on stars cooler than `maxKelvin` - right on a red supergiant,
 * wrong on a hot blue star.
 *  - darker: how much darker the middle of a spot is, on screen (the brief: 20-30%).
 *  - size: noise frequency on the unit sphere - low, so the patches are large.
 *  - threshold / soft: the noise has to rise above `threshold` to make a spot, and it darkens
 *    fully `soft` above that - so only a few patches, with soft edges.
 *  - driftSeconds: how long a spot takes to drift about its own width.
 */
export const SPOTS = { maxKelvin: 4500, darker: 0.25, size: 0.9, threshold: 0.3, soft: 0.35, driftSeconds: 40 }
export const hasSpots = (kelvin: number, switchedOn: boolean) => switchedOn && kelvin < SPOTS.maxKelvin

/**
 * The glow round a star (step 3): two layers, in units of the star's radius, measured out
 * from its edge.
 *  - corona: tight, hugging the surface - `width` is where it has fallen to 1/e.
 *  - halo: wide and soft. How far it reaches (`width`, where it is down to 5%) and how it falls
 *    off (`sharp`: 1 = a gentle exponential, 2 = a quicker Gaussian) go from `cool` to `hot`
 *    with the temperature, on a log scale - bigger and softer on red supergiants, tighter and
 *    sharper on blue stars.
 *  - strength: opacity right at the edge. Kept under the limb's own brightness (~0.57 on
 *    screen), so the glow continues the disc rather than drawing a bright ring round it.
 *  - maxPx: neither layer is ever wider than this ON SCREEN. A star seen at its usual size
 *    (~430 px radius) never reaches it; without it, a giant just off the edge of the frame -
 *    Rigel next to the Sun is 79 times bigger - washed its glow over the whole picture.
 */
export const GLOW = {
  corona: { width: 0.04, strength: 0.28, maxPx: 24 },
  halo: { strength: 0.22, maxPx: 240, cool: { kelvin: 3000, width: 0.5, sharp: 1 }, hot: { kelvin: 25000, width: 0.3, sharp: 2 } },
}

/** Both layers' widths in the star's own radii, for a star `radiusPx` big on screen. */
export type HaloShape = { width: number; sharp: number; corona: number }

export function haloShape(kelvin: number, radiusPx: number): HaloShape {
  const { cool, hot } = GLOW.halo
  const t = Math.min(1, Math.max(0, Math.log(kelvin / cool.kelvin) / Math.log(hot.kelvin / cool.kelvin)))
  const r = Math.max(radiusPx, 1e-6)
  return {
    width: Math.min(cool.width + (hot.width - cool.width) * t, GLOW.halo.maxPx / r),
    sharp: cool.sharp + (hot.sharp - cool.sharp) * t,
    corona: Math.min(GLOW.corona.width, GLOW.corona.maxPx / r),
  }
}

/** How far out anything of the glow is left to draw (radii past the edge): past this it is under 0.1%. */
export const glowReach = (shape: HaloShape) => Math.max(shape.width * Math.pow(7 / 3, 1 / shape.sharp), 7 * shape.corona)

/** The glow's opacity `x` radii out from the star's edge (0 = at the edge). */
export function glowAt(x: number, shape: HaloShape): number {
  if (x < 0) return 0
  const corona = GLOW.corona.strength * Math.exp(-x / shape.corona)
  // exp(-3) = 5%: the halo is down to 5% at `width`.
  const halo = GLOW.halo.strength * Math.exp(-3 * Math.pow(x / shape.width, shape.sharp))
  return Math.min(1, corona + halo)
}

/**
 * The flat stand-in's glow: a radial gradient for a box `1 + reach` radii across each way, with
 * the star's disc in its middle. Sampled from glowAt(), so it is the same shape as the 3D one.
 */
export function starGlowBackground(kelvin: number, radiusPx: number): { background: string; reach: number } {
  const shape = haloShape(kelvin, radiusPx)
  const reach = glowReach(shape)
  const [r, g, b] = rgbOnScreen(kelvin)
  const edge = 1 / (1 + reach) // where the disc's edge falls, as a share of the box's half-width
  const xs = [0, 0.01, 0.02, 0.04, 0.07, 0.1, 0.15, 0.2, 0.3, 0.4, 0.5, 0.65, 0.8, 1].map((f) => f * reach)
  // The glow starts a little INSIDE the disc: begun exactly at its edge, the disc's own
  // anti-aliased rim let a dark hairline show between the two.
  const inside = `rgba(${r},${g},${b},${glowAt(0, shape).toFixed(4)})`
  const stops = [`rgba(${r},${g},${b},0) 0%`, `rgba(${r},${g},${b},0) ${(edge * 97).toFixed(2)}%`, `${inside} ${(edge * 99).toFixed(2)}%`]
  for (const x of xs) stops.push(`rgba(${r},${g},${b},${glowAt(x, shape).toFixed(4)}) ${(((1 + x) / (1 + reach)) * 100).toFixed(2)}%`)
  return { background: `radial-gradient(circle closest-side, ${stops.join(', ')})`, reach }
}

/** The star's colour as 0-255 screen values, at the boiling surface's average brightness. */
function rgbOnScreen(kelvin: number): [number, number, number] {
  return kelvinToLinear(kelvin).map((c) => Math.round(toSrgb(c) * GRANULES.headroom * 255)) as [number, number, number]
}

/** A small seeded random number source (mulberry32), so a star's cells are the same every render. */
function random(seed: number) {
  let a = Math.floor(seed * 1000) >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * The cell centres on the unit sphere at `seconds`, 4 numbers each: x, y, z and the cell's own
 * clock (0-1). An even spread (the Fibonacci sphere) pushed off it by `jitter`, then wobbled
 * by `wobble` along the surface on each cell's own clock. Worked out from the time alone, so
 * any frame can be drawn on its own - which is what lets the preview and the export agree.
 */
export function granuleCentres(seed: number, seconds: number): Float32Array {
  const n = GRANULES.count
  const out = new Float32Array(n * 4)
  const rand = random(seed + 1)
  const spacing = Math.sqrt((4 * Math.PI) / n)
  const golden = Math.PI * (3 - Math.sqrt(5))
  const turn = (seconds / GRANULES.lifeSeconds) * 2 * Math.PI
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n
    const r = Math.sqrt(1 - y * y)
    const phi = i * golden + seed
    const b = [r * Math.cos(phi), y, r * Math.sin(phi)]
    // Two directions along the surface at that point.
    const up = Math.abs(b[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]
    const t1 = normalise(cross(up, b))
    const t2 = cross(b, t1)
    const [ja, jb, pa, pb, clock] = [rand() * 2 - 1, rand() * 2 - 1, rand(), rand(), rand()]
    const a = spacing * (GRANULES.jitter * ja + GRANULES.wobble * Math.sin(turn + pa * 2 * Math.PI))
    const c = spacing * (GRANULES.jitter * jb + GRANULES.wobble * Math.sin(turn + pb * 2 * Math.PI))
    const p = normalise([b[0] + a * t1[0] + c * t2[0], b[1] + a * t1[1] + c * t2[1], b[2] + a * t1[2] + c * t2[2]])
    out.set([p[0], p[1], p[2], clock], i * 4)
  }
  return out
}

function cross(a: number[], b: number[]): number[] {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}
function normalise(v: number[]): number[] {
  const l = Math.hypot(v[0], v[1], v[2]) || 1
  return [v[0] / l, v[1] / l, v[2] / l]
}

// ---------------------------------------------------------------------------------------
// Temperature -> colour: the blackbody spectrum, seen through the eye's colour matching
// functions, turned into screen RGB. Computed, not looked up, so any temperature works.
// ---------------------------------------------------------------------------------------

/**
 * The CIE 1931 2-degree colour matching functions, as the multi-lobe Gaussian fit of Wyman,
 * Sloan & Shirley (2013) - within a percent or two of the tabulated curves.
 */
function cie(nm: number): [number, number, number] {
  const g = (x: number, mu: number, s1: number, s2: number) => {
    const t = (x - mu) / (x < mu ? s1 : s2)
    return Math.exp(-0.5 * t * t)
  }
  const x = 1.056 * g(nm, 599.8, 37.9, 31.0) + 0.362 * g(nm, 442.0, 16.0, 26.7) - 0.065 * g(nm, 501.1, 20.4, 26.2)
  const y = 0.821 * g(nm, 568.8, 46.9, 40.5) + 0.286 * g(nm, 530.9, 16.3, 31.1)
  const z = 1.217 * g(nm, 437.0, 11.8, 36.0) + 0.681 * g(nm, 459.0, 26.0, 13.8)
  return [x, y, z]
}

/** Planck's law: spectral radiance at wavelength `nm` for temperature `k` (the scale does not matter). */
function planck(nm: number, k: number): number {
  const l = nm * 1e-9
  const c2 = 1.4387769e-2 // hc / k_B, in metre-kelvin
  return 1 / (l ** 5 * (Math.exp(c2 / (l * k)) - 1))
}

export type Rgb = [number, number, number]

/**
 * A star's colour in LINEAR light, the brightest channel at 1. XYZ -> linear sRGB with the
 * standard D65 matrix, so 6500 K comes out white; a channel below 0 (a colour outside what a
 * screen can show) is clipped to 0.
 */
export function kelvinToLinear(kelvin: number): Rgb {
  const k = Math.min(KELVIN_RANGE.max, Math.max(KELVIN_RANGE.min, kelvin))
  let X = 0, Y = 0, Z = 0
  for (let nm = 380; nm <= 780; nm += 5) {
    const p = planck(nm, k)
    const [x, y, z] = cie(nm)
    X += p * x; Y += p * y; Z += p * z
  }
  const rgb: Rgb = [
    3.2406 * X - 1.5372 * Y - 0.4986 * Z,
    -0.9689 * X + 1.8758 * Y + 0.0415 * Z,
    0.0557 * X - 0.204 * Y + 1.057 * Z,
  ].map((c) => Math.max(0, c)) as Rgb
  const top = Math.max(...rgb)
  return rgb.map((c) => c / top) as Rgb
}

/** Linear light (0-1) -> the sRGB value a screen is sent (0-1). */
export const toSrgb = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055)

const hex2 = (c: number) => Math.round(Math.min(1, Math.max(0, c)) * 255).toString(16).padStart(2, '0')

/** Linear rgb times `bright` -> "#rrggbb", then times `screen` on the screen (sRGB) value. */
export function linearToHex(rgb: Rgb, bright = 1, screen = 1): string {
  return '#' + rgb.map((c) => hex2(toSrgb(c * bright) * screen)).join('')
}

/** "#rrggbb" of the middle of the disc - the star's own colour. */
export const kelvinToHex = (kelvin: number) => linearToHex(kelvinToLinear(kelvin))

/**
 * The flat stand-in (preview without 3D, and the list icon): a radial gradient with limb
 * darkening sampled from the same formula, at the same average brightness as the boiling
 * surface (GRANULES.headroom), each stop converted to sRGB - a CSS gradient blends
 * in sRGB, so the stops are placed close enough that the blend between them does not matter.
 * No light direction: a star is its own light.
 */
export function starBackground(kelvin: number): string {
  const rgb = kelvinToLinear(kelvin)
  const stops = [0, 0.3, 0.5, 0.65, 0.75, 0.83, 0.89, 0.93, 0.96, 0.98, 0.995].map((r) => {
    const mu = Math.sqrt(1 - r * r)
    return `${linearToHex(rgb, limb(mu), GRANULES.headroom)} ${(r * 70.71).toFixed(2)}%`
  })
  // `circle closest-side` would be tidier, but farthest-corner of a square is r * sqrt(2):
  // so 70.71% of the gradient IS the edge of the disc.
  return `radial-gradient(circle, ${stops.join(', ')})`
}
