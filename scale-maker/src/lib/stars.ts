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

/** Linear rgb times `bright` -> "#rrggbb". */
export function linearToHex(rgb: Rgb, bright = 1): string {
  return '#' + rgb.map((c) => hex2(toSrgb(c * bright))).join('')
}

/** "#rrggbb" of the middle of the disc - the star's own colour. */
export const kelvinToHex = (kelvin: number) => linearToHex(kelvinToLinear(kelvin))

/**
 * The flat stand-in (preview without 3D, and the list icon): a radial gradient with limb
 * darkening sampled from the same formula, each stop converted to sRGB - a CSS gradient blends
 * in sRGB, so the stops are placed close enough that the blend between them does not matter.
 * No light direction: a star is its own light.
 */
export function starBackground(kelvin: number): string {
  const rgb = kelvinToLinear(kelvin)
  const stops = [0, 0.3, 0.5, 0.65, 0.75, 0.83, 0.89, 0.93, 0.96, 0.98, 0.995].map((r) => {
    const mu = Math.sqrt(1 - r * r)
    return `${linearToHex(rgb, limb(mu))} ${(r * 70.71).toFixed(2)}%`
  })
  // `circle closest-side` would be tidier, but farthest-corner of a square is r * sqrt(2):
  // so 70.71% of the gradient IS the edge of the disc.
  return `radial-gradient(circle, ${stops.join(', ')})`
}
