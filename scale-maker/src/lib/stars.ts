/**
 * How a star looks, worked out from its surface temperature. Used by the 3D shader (as
 * uniforms), the flat stand-in (CSS) and the list's little icon - one set of sums, so the three
 * cannot disagree. Plain TS so node can run it for `npm run verify:stars`.
 *
 * THE LOOK (2026-09-29, the user's call): stars must look like the textured planets - "as if we
 * found actual textures" - not like a physics diagram. So every star wears the Sun's own
 * photographic texture (sun.jpg, Solar System Scope), RECOLOURED by temperature through a
 * three-colour ramp (dark / middle / light, `STAR_PALETTE`), in the colours people picture: deep
 * red-orange supergiants, the orange Sun, white-blue hot stars. A generated cell pattern and the
 * true (pale) blackbody colours were built first and rejected as unnatural and all alike.
 */

/** The Sun's surface temperature: what a star3d line with no temperature is drawn as. */
export const SUN_KELVIN = 5778
export const KELVIN_RANGE = { min: 1000, max: 50000 }
/** What a star3d line may SAY (2026-11-22: a neutron star at 600000K). Above KELVIN_RANGE.max it is drawn in the hottest colour. */
export const KELVIN_TYPED = { min: 1000, max: 1000000 }

/** The star surface picture, from assets/textures: fetch-textures' name, then the set's own. */
export const SURFACE_FILES = ['sun.jpg', '2k_sun.jpg']

/**
 * Limb darkening, I(mu) = 1 - u (1 - mu), mu = cos(angle between the surface and the line of
 * sight): 1 in the middle of the disc, 0 at the very edge. u = 0.6 is the Sun's own in visible
 * light - 40% of the light left at the edge. Done in linear light.
 */
export const LIMB_U = 0.6
export const limb = (mu: number) => 1 - LIMB_U * (1 - Math.min(1, Math.max(0, mu)))

// ---------------------------------------------------------------------------------------
// The colour ramp
// ---------------------------------------------------------------------------------------

export type Rgb = [number, number, number]

/**
 * How the texture's brightness is read: sun.jpg's own brightness (luma, 0-255) runs from about
 * `lo` (its darkest 2%) to `hi` (its brightest 2%), with the middle of it at `mid` - measured off
 * the file on 2026-09-29. A texel's place between lo and hi picks its colour on the ramp.
 */
export const SURFACE = { lo: 78, hi: 244, mid: 149 }
/** Where the ramp's middle colour sits, 0-1 between its dark and light ends. */
export const RAMP_MID = (SURFACE.mid - SURFACE.lo) / (SURFACE.hi - SURFACE.lo)

/**
 * The ramp at a handful of temperatures, as 0-255 screen colours: [dark, middle, light].
 * Between them it is blended on a log scale of the temperature, so any temperature works.
 * The 5778K row is the Sun texture's OWN darkest, middle and lightest colours (measured), so
 * the Sun comes out looking exactly like its texture. `contrast` squeezes the texture's range:
 * 1 = all of it (mottled), less = smoother - hot stars are smoother and brighter.
 */
export const STAR_PALETTE: { kelvin: number; dark: Rgb; mid: Rgb; light: Rgb; contrast: number }[] = [
  // Cool: deep crimson, heavily mottled. First tries at 3200K came out the same red-orange as a
  // 4600K giant - the cool end is pushed well towards crimson so the two read differently.
  { kelvin: 2400, dark: [50, 3, 3], mid: [165, 16, 12], light: [245, 95, 50], contrast: 1.2 },
  { kelvin: 3200, dark: [78, 6, 3], mid: [200, 30, 12], light: [255, 130, 60], contrast: 1.15 },
  { kelvin: 4000, dark: [140, 24, 4], mid: [240, 78, 16], light: [255, 190, 100], contrast: 1.05 },
  // Not yellower than the Sun (5778K) - a first try here was, so a 5000K star out-yellowed it.
  { kelvin: 4800, dark: [186, 46, 4], mid: [250, 114, 19], light: [255, 232, 180], contrast: 1 },
  { kelvin: 5778, dark: [196, 51, 4], mid: [253, 131, 20], light: [254, 245, 202], contrast: 1 },
  // Hot: bright and glowing with only faint texture. With the full texture and a grey-blue
  // dark end they read as icy moons, not stars.
  { kelvin: 7200, dark: [240, 200, 140], mid: [255, 238, 200], light: [255, 253, 245], contrast: 0.6 },
  { kelvin: 9500, dark: [184, 204, 255], mid: [232, 240, 255], light: [255, 255, 255], contrast: 0.45 },
  { kelvin: 14000, dark: [140, 172, 255], mid: [196, 216, 255], light: [248, 251, 255], contrast: 0.45 },
  { kelvin: 30000, dark: [104, 140, 255], mid: [160, 190, 255], light: [236, 243, 255], contrast: 0.45 },
]

export type StarLook = { dark: Rgb; mid: Rgb; light: Rgb; contrast: number }

/**
 * Each star in the row also wears a TINT, in turn (2026-10-26, the user: "give the textures more
 * variety, change some colours around" - three red supergiants read as one star three times).
 * The temperature still sets the colour family; the tint turns the hue a little (degrees - red
 * goes towards amber or rose, blue towards violet or teal), lifts the saturation (so near-white
 * hot stars turn cream or ice instead of all plain white) and mixes an ACCENT into the light end
 * (the brightest plasma). Five tints against six characters, so neighbours never share either and
 * the pairings change along the row. `k` is the same number as the character's (STAR_NO).
 */
export const STAR_TINTS: { hue: number; sat: number; accent: Rgb | null; accentMix: number }[] = [
  { hue: 0, sat: 1.1, accent: null, accentMix: 0 },
  { hue: 16, sat: 1.35, accent: [255, 236, 150], accentMix: 0.35 },   // amber / gold highlights
  { hue: -20, sat: 1.25, accent: [255, 190, 230], accentMix: 0.35 },  // rose / magenta, pink highlights
  { hue: 7, sat: 1.6, accent: [255, 255, 255], accentMix: 0.45 },     // deep and saturated, white-hot highlights
  { hue: -9, sat: 1.15, accent: [190, 225, 255], accentMix: 0.3 },    // cooler, icy highlights
]

const rgbToHsl = ([r, g, b]: Rgb): Rgb => {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [h / 6, s, l]
}
const hslToRgb = ([h, s, l]: Rgb): Rgb => {
  if (s === 0) return [l, l, l]
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q
  const f = (t: number) => {
    t = ((t % 1) + 1) % 1
    return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p
  }
  return [f(h + 1 / 3), f(h), f(h - 1 / 3)]
}

/** The k-th tint applied to a ramp. */
function tinted(look: StarLook, k: number): StarLook {
  const n = STAR_TINTS.length
  const tint = STAR_TINTS[((k % n) + n) % n]
  const shift = (c: Rgb): Rgb => {
    const [h, s, l] = rgbToHsl(c)
    return hslToRgb([h + tint.hue / 360, Math.min(1, s * tint.sat), l])
  }
  let light = shift(look.light)
  if (tint.accent) light = light.map((c, j) => c + (tint.accent![j] / 255 - c) * tint.accentMix) as Rgb
  return { dark: shift(look.dark), mid: shift(look.mid), light, contrast: look.contrast }
}

/** The ramp for this temperature (colours 0-1 on screen); with `k`, the k-th tint over it. */
export function starLook(kelvin: number, k?: number, colour?: string | null): StarLook {
  // A colour typed on the line (2026-11-06, the user: not so many blue ones in a row): the whole ramp comes from it. Illustrative.
  const own = colour && /^#[0-9a-f]{6}$/i.test(colour) ? ([1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16) / 255) as Rgb) : null
  if (own) {
    const [h, s, l] = rgbToHsl(own)
    return { dark: hslToRgb([h, s, l * 0.45]), mid: own, light: own.map((c) => c + (1 - c) * 0.7) as Rgb, contrast: 0.7 }
  }
  const p = STAR_PALETTE
  const kv = Math.min(p[p.length - 1].kelvin, Math.max(p[0].kelvin, kelvin))
  let i = 0
  while (i < p.length - 2 && kv > p[i + 1].kelvin) i++
  const a = p[i], b = p[i + 1]
  const t = Math.log(kv / a.kelvin) / Math.log(b.kelvin / a.kelvin)
  const mix = (x: Rgb, y: Rgb): Rgb => x.map((c, j) => (c + (y[j] - c) * t) / 255) as Rgb
  const look = { dark: mix(a.dark, b.dark), mid: mix(a.mid, b.mid), light: mix(a.light, b.light), contrast: a.contrast + (b.contrast - a.contrast) * t }
  return k === undefined ? look : tinted(look, k)
}

/** Where on the ramp (0-1) a texel of this brightness (0-255) lands, after the contrast squeeze. */
export function rampPlace(luma: number, contrast: number): number {
  const t = (luma - SURFACE.lo) / (SURFACE.hi - SURFACE.lo)
  return Math.min(1, Math.max(0, RAMP_MID + (t - RAMP_MID) * contrast))
}

/** The ramp's colour at `t` (0 dark .. RAMP_MID middle .. 1 light), 0-1 on screen. */
export function rampColour(look: StarLook, t: number): Rgb {
  const [from, to, u] = t < RAMP_MID ? [look.dark, look.mid, t / RAMP_MID] : [look.mid, look.light, (t - RAMP_MID) / (1 - RAMP_MID)]
  return from.map((c, j) => c + (to[j] - c) * u) as Rgb
}

/** The star's own colour on screen (the ramp's middle): for the glow, the list and the flat disc. */
export const starColour = (kelvin: number, k?: number, colour?: string | null): Rgb => starLook(kelvin, k, colour).mid

const hex2 = (c: number) => Math.round(Math.min(1, Math.max(0, c)) * 255).toString(16).padStart(2, '0')
export const rgbToHex = (rgb: Rgb) => '#' + rgb.map(hex2).join('')
export const starHex = (kelvin: number, k?: number, colour?: string | null) => rgbToHex(starColour(kelvin, k, colour))

/** Screen value (0-1) <-> linear light, for doing limb darkening in light rather than on screen. */
export const toSrgb = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055)
export const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4))
const darken = (rgb: Rgb, light: number): Rgb => rgb.map((c) => toSrgb(toLinear(c) * light)) as Rgb

/**
 * Each star gets its OWN part of the texture, so no two look alike: turned round to a different
 * longitude, flipped or not either way, and turning at its own slow speed. From its seed.
 */
export type StarVariety = { offset: number; flipU: boolean; flipV: boolean; turnSeconds: number }
export function starVariety(seed: number): StarVariety {
  const r = (n: number) => { const x = Math.sin(seed * 12.9898 + n * 78.233) * 43758.5453; return x - Math.floor(x) }
  return { offset: r(1), flipU: r(2) < 0.5, flipV: r(3) < 0.5, turnSeconds: 10 + 6 * r(4) }
}

/**
 * Every star also gets a CHARACTER worked out in the shader on top of the texture (2026-10-17, the
 * user: "make the textures vary a bit more and just more interesting" - recoloured, every star
 * showed the same bright patch). Taken IN TURN down the list (by its line, `k`), so two neighbours
 * never share one, each jittered from the seed:
 *  - cells:     a few HUGE convection cells, bright middles, dark lanes (what Betelgeuse looks like)
 *  - granules:  fine boiling granulation over the texture's active regions
 *  - filaments: bright twisting veins, like magnetic loops
 *  - swirl:     latitude bands sheared by the star turning faster at its equator
 *  - marble:    flowing plasma rivers - noise folded into itself, bright and dark ribbons
 *  - flares:    a darker surface broken by a few blazing hot plumes that flicker and drift
 * (marble + flares added 2026-10-26 with the tints, the user: "more variety".)
 * `scale` = how many features across (noise frequency on the unit sphere), `mix` = how much of the
 * character shows over the texture, `boil` = how fast it churns (radians a second - 1 = a cell
 * changes shape visibly within ~2 s), `contrast` multiplies the temperature's own contrast.
 */
export const STAR_CHARACTERS = ['cells', 'granules', 'filaments', 'swirl', 'marble', 'flares'] as const
export type StarCharacter = { style: number; scale: number; mix: number; boil: number; contrast: number }
const CHARACTER = {
  cells: { scale: [2.2, 3.2], mix: 0.7, boil: 1.1 },
  granules: { scale: [7, 10], mix: 0.45, boil: 1.8 },
  filaments: { scale: [1.8, 2.6], mix: 0.6, boil: 0.9 },
  swirl: { scale: [2.4, 3.4], mix: 0.65, boil: 0.7 },
  marble: { scale: [1.4, 2.0], mix: 0.7, boil: 0.6 },
  flares: { scale: [1.6, 2.4], mix: 0.65, boil: 1.0 },
}
export function starCharacter(k: number, seed: number): StarCharacter {
  const r = (n: number) => { const x = Math.sin(seed * 41.17 + n * 19.31) * 24634.6345; return x - Math.floor(x) }
  const style = ((k % STAR_CHARACTERS.length) + STAR_CHARACTERS.length) % STAR_CHARACTERS.length
  const c = CHARACTER[STAR_CHARACTERS[style]]
  return { style, scale: c.scale[0] + (c.scale[1] - c.scale[0]) * r(1), mix: c.mix, boil: c.boil * (0.8 + 0.4 * r(2)), contrast: 1.15 + 0.25 * r(3) }
}

/**
 * Starspots: a few big darker patches that drift slowly. Off unless the Look step's tick is on,
 * and even then only on stars cooler than `maxKelvin` - right on a red supergiant, wrong on a hot
 * blue star.
 *  - darker: how much darker the middle of a spot is, on screen (the brief: 20-30%).
 *  - size: noise frequency on the unit sphere - low, so the patches are large.
 *  - threshold / soft: the noise has to rise above `threshold` to make a spot, and it darkens
 *    fully `soft` above that - so only a few patches, with soft edges.
 *  - driftSeconds: how long a spot takes to drift about its own width.
 */
export const SPOTS = { maxKelvin: 4500, darker: 0.25, size: 0.9, threshold: 0.3, soft: 0.35, driftSeconds: 40 }
export const hasSpots = (kelvin: number, switchedOn: boolean) => switchedOn && kelvin < SPOTS.maxKelvin

// ---------------------------------------------------------------------------------------
// The glow
// ---------------------------------------------------------------------------------------

/**
 * The glow round a star: two layers, in units of the star's radius, measured out from its edge.
 *  - corona: tight, hugging the surface - `width` is where it has fallen to 1/e.
 *  - halo: wide and soft. How far it reaches (`width`, where it is down to 5%) and how it falls
 *    off (`sharp`: 1 = a gentle exponential, 2 = a quicker Gaussian) go from `cool` to `hot`
 *    with the temperature, on a log scale - bigger and softer on red supergiants, tighter and
 *    sharper on blue stars.
 *  - strength: opacity right at the edge, under the limb's own brightness so the glow continues
 *    the disc rather than drawing a bright ring round it.
 *  - maxPx: neither layer is ever wider than this ON SCREEN. A star seen at its usual size
 *    (~430 px radius) never reaches it; without it, a giant just off the edge of the frame -
 *    Rigel next to the Sun is 79 times bigger - washed its glow over the whole picture.
 */
export const GLOW = {
  corona: { width: 0.04, strength: 0.32, maxPx: 24 },
  halo: { strength: 0.26, maxPx: 240, cool: { kelvin: 3000, width: 0.5, sharp: 1 }, hot: { kelvin: 25000, width: 0.3, sharp: 2 } },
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
export function starGlowBackground(kelvin: number, radiusPx: number, k?: number, colour?: string | null): { background: string; reach: number } {
  const shape = haloShape(kelvin, radiusPx)
  const reach = glowReach(shape)
  const [r, g, b] = starColour(kelvin, k, colour).map((c) => Math.round(c * 255))
  const edge = 1 / (1 + reach) // where the disc's edge falls, as a share of the box's half-width
  const xs = [0, 0.01, 0.02, 0.04, 0.07, 0.1, 0.15, 0.2, 0.3, 0.4, 0.5, 0.65, 0.8, 1].map((f) => f * reach)
  // The glow starts a little INSIDE the disc: begun exactly at its edge, the disc's own
  // anti-aliased rim let a dark hairline show between the two.
  const inside = `rgba(${r},${g},${b},${glowAt(0, shape).toFixed(4)})`
  const stops = [`rgba(${r},${g},${b},0) 0%`, `rgba(${r},${g},${b},0) ${(edge * 97).toFixed(2)}%`, `${inside} ${(edge * 99).toFixed(2)}%`]
  for (const x of xs) stops.push(`rgba(${r},${g},${b},${glowAt(x, shape).toFixed(4)}) ${(((1 + x) / (1 + reach)) * 100).toFixed(2)}%`)
  return { background: `radial-gradient(circle closest-side, ${stops.join(', ')})`, reach }
}

/**
 * The flat stand-in (preview without 3D, and the list icon): the star's middle colour with the
 * limb darkening sampled from the same formula. No light direction: a star is its own light.
 */
export function starBackground(kelvin: number, k?: number, colour?: string | null): string {
  const mid = starColour(kelvin, k, colour)
  const stops = [0, 0.3, 0.5, 0.65, 0.75, 0.83, 0.89, 0.93, 0.96, 0.98, 0.995].map((r) => {
    const mu = Math.sqrt(1 - r * r)
    return `${rgbToHex(darken(mid, limb(mu)))} ${(r * 70.71).toFixed(2)}%`
  })
  // farthest-corner of a square is r * sqrt(2): so 70.71% of the gradient IS the disc's edge.
  return `radial-gradient(circle, ${stops.join(', ')})`
}

// ---------------------------------------------------------------------------------------
// The physical colour - kept for reference and its tests; not what is drawn any more.
// ---------------------------------------------------------------------------------------

/** CIE 1931 2-degree colour matching functions (Wyman, Sloan & Shirley 2013 fit). */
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

function planck(nm: number, k: number): number {
  const l = nm * 1e-9
  return 1 / (l ** 5 * (Math.exp(1.4387769e-2 / (l * k)) - 1))
}

/** A blackbody's true colour in LINEAR light, the brightest channel at 1 (D65 sRGB). */
export function kelvinToLinear(kelvin: number): Rgb {
  const k = Math.min(KELVIN_RANGE.max, Math.max(KELVIN_RANGE.min, kelvin))
  let X = 0, Y = 0, Z = 0
  for (let nm = 380; nm <= 780; nm += 5) {
    const p = planck(nm, k)
    const [x, y, z] = cie(nm)
    X += p * x; Y += p * y; Z += p * z
  }
  const rgb = [3.2406 * X - 1.5372 * Y - 0.4986 * Z, -0.9689 * X + 1.8758 * Y + 0.0415 * Z, 0.0557 * X - 0.204 * Y + 1.057 * Z].map((c) => Math.max(0, c)) as Rgb
  const top = Math.max(...rgb)
  return rgb.map((c) => c / top) as Rgb
}
export const kelvinToHex = (kelvin: number) => rgbToHex(kelvinToLinear(kelvin).map(toSrgb) as Rgb)
