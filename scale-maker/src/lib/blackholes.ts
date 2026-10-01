/**
 * Black holes (`Name | size | blackhole`). The size typed in is the EVENT HORIZON's diameter
 * (Sagittarius A*: 23.6 million km) and stays what the label says. What is drawn is what a
 * black hole looks like: light bent round it (src/video/blackHoleShader.ts traces every pixel),
 * so its black SHADOW is 2.6x the horizon across, with a glowing accretion disc round it whose
 * far side is lifted over the top and under the bottom by the bending.
 *
 * Variety: a list of five black holes must not be five copies. Each one gets a look from
 * `holeLook` - the k-th black hole in the list takes the k-th palette (so no two in a row
 * share colours), and its tilt, roll, disc size, brightness, spin direction and jets come
 * from its name. A colour on the line tints its disc instead of the palette.
 *
 * Plain TS, no imports from the page, so node runs it (verify:holes).
 */

/** The shadow's radius in horizon radii: 3 x sqrt(3) / 2 - the photon sphere seen from far away. */
export const SHADOW = 2.598

/** Disc radii are in horizon radii. The inner edge is the last stable orbit, 3. */
export const DISC_INNER = 3

export type HoleLook = {
  /** The disc's colours, inner (hottest) to outer, as [r, g, b] 0-1 in sRGB. */
  inner: [number, number, number]
  mid: [number, number, number]
  outer: [number, number, number]
  /** How far round from face-on the disc is seen, degrees (90 = edge-on). */
  tilt: number
  /** The whole picture turned in the frame, degrees. */
  roll: number
  /** The disc's outer edge, horizon radii. */
  disc: number
  /** How lopsided the brightness is (the side coming towards you is brighter): 0-1. */
  doppler: number
  /** Overall brightness of the disc. */
  bright: number
  /** +1 or -1: which way the disc turns. */
  spin: number
  /** 0 = no jets, up to 1 = bright jets out of the poles. */
  jets: number
  /** For the disc's swirl pattern, so no two have the same streaks. */
  seed: number
}

type Palette = { name: string; inner: string; mid: string; outer: string; jets: number }

/**
 * Five looks people know: the gold of Interstellar's Gargantua, the ember orange of the Event
 * Horizon Telescope pictures, a white-blue quasar, a violet and a rose. Taken in this order
 * down the list, so neighbours always differ.
 */
export const PALETTES: Palette[] = [
  { name: 'gold', inner: '#fff6dc', mid: '#ffb54a', outer: '#9c3b0a', jets: 0 },
  { name: 'ember', inner: '#ffd98a', mid: '#ff6418', outer: '#5c1004', jets: 0.6 },
  { name: 'quasar', inner: '#ffffff', mid: '#a7d4ff', outer: '#2a4cb4', jets: 1 },
  { name: 'violet', inner: '#fff0ff', mid: '#d08cff', outer: '#45168c', jets: 0 },
  { name: 'rose', inner: '#fffaf0', mid: '#ff8ea0', outer: '#7c1c58', jets: 0.5 },
]

export const hexRgb = (hex: string): [number, number, number] | null => {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return null
  const h = m[1].length === 3 ? m[1].split('').map((c) => c + c).join('') : m[1]
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number]
}

/** Brightness 0-1 of an sRGB colour (Rec. 709 weights). */
export const lumaOf = (c: [number, number, number]) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]

/** A tint too dark to glow (the #1a1a1a a black hole "should" be) is not used. */
export const TOO_DARK = 0.2

/** A steady 0-1 number from a name and a slot, so a look is the same in every frame and render. */
function rand(name: string, slot: number): number {
  let h = 2166136261 ^ slot
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619)
  h = Math.imul(h ^ (h >>> 15), 2246822507)
  h = Math.imul(h ^ (h >>> 13), 3266489909)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

const mix = (a: [number, number, number], b: [number, number, number], t: number) =>
  a.map((v, i) => v + (b[i] - v) * t) as [number, number, number]

/** Tilt (degrees from face-on) and disc size (horizon radii) taken in turn down the list. */
const TILTS = [84, 70, 88, 76, 64]
const DISCS = [12, 9, 14, 8, 11]

/** The look of the k-th black hole in the list (k from 0), called `name`, maybe tinted. */
export function holeLook(k: number, name: string, colour: string | null): HoleLook {
  const p = PALETTES[k % PALETTES.length]
  const tint = colour ? hexRgb(colour) : null
  const own = tint && lumaOf(tint) >= TOO_DARK ? tint : null
  const r = (slot: number) => rand(name, slot)
  return {
    inner: own ? mix(own, [1, 1, 1], 0.75) : hexRgb(p.inner)!,
    mid: own ?? hexRgb(p.mid)!,
    outer: own ? mix(own, [0, 0, 0], 0.65) : hexRgb(p.outer)!,
    // Spread by place in the list too, so neighbours differ in shape as well as colour:
    // nearly edge-on (the bending shows best) down to a more open, oval disc.
    tilt: TILTS[k % TILTS.length] + (r(1) - 0.5) * 4,
    roll: (r(2) - 0.5) * 30,
    disc: DISCS[k % DISCS.length] + (r(3) - 0.5) * 1.5,
    doppler: 0.45 + 0.5 * r(4),
    bright: 0.85 + 0.4 * r(5),
    spin: r(6) < 0.5 ? -1 : 1,
    jets: p.jets * (0.7 + 0.3 * r(7)),
    seed: Math.floor(r(8) * 1000),
  }
}

/**
 * How much room it takes, in multiples of the HORIZON diameter (the typed size): the shadow
 * is `SHADOW` across; up and down, the disc's far side bent over the top and under the
 * bottom reaches TALL x the shadow; sideways, the disc reaches its own edge.
 */
export const TALL = 1.75
export function holeBox(metres: number, look: HoleLook): { w: number; h: number; pad: number } {
  const w = metres * SHADOW
  const discHalf = (metres / 2) * look.disc
  return { w, h: w * TALL, pad: Math.max(0, discHalf - w / 2) }
}
