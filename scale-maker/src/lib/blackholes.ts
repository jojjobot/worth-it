/**
 * Black holes (`Name | size | blackhole`). The size typed in is the EVENT HORIZON's diameter
 * (the Schwarzschild figure people find when they look one up) and since 2026-10-09 the BLACK
 * DISC on screen is exactly that size - the user's call: every other object is drawn at its
 * stated size, and someone measuring TON 618 against the Sun on screen must get the right ratio.
 * The picture is still traced as light bent round a hole (src/video/blackHoleShader.ts), whose
 * black shadow is really 2.6x the horizon - so the whole traced picture is SHRUNK by that
 * 2.6, the shadow landing on the typed size, the disc and the lensing in proportion round it.
 * (The shadow fact goes in the line's note, not the picture.)
 *
 * Each hole VISIBLY different (the user, 2026-10-09: "make every single black hole visibly
 * different so the video looks better" - earlier the same day they had asked for one look, so
 * size was the only difference). What differs is only what cannot read as SIZE: colour, tilt,
 * roll, which side is beamed brighter, jets. The black disc is still exactly the size on the
 * line and the glowing disc reaches the SAME distance round every one (`HOLE.disc`), so a
 * bigger-looking disc never suggests a bigger hole. The k-th hole in the list takes the k-th
 * look (descending, TON 618 first gets the quasar - which it is; M87*, third, the EHT orange
 * and a jet - which it has); the name only seeds the streaks and hot spots.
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

/**
 * The looks, taken in turn down the list so neighbours always differ in colour, tilt (degrees
 * from face-on: 86 nearly edge-on, 66 a wide open oval), roll, spin and jets.
 */
export const LOOKS = [
  { name: 'quasar', inner: '#ffffff', mid: '#9fd0ff', outer: '#2a4cb4', tilt: 80, roll: 0, spin: 1, jets: 1 },
  { name: 'gold', inner: '#fff6dc', mid: '#ffb54a', outer: '#9c3b0a', tilt: 66, roll: -12, spin: -1, jets: 0 },
  { name: 'ember', inner: '#ffd98a', mid: '#ff6418', outer: '#5c1004', tilt: 86, roll: 9, spin: 1, jets: 0.7 },
  { name: 'violet', inner: '#fff0ff', mid: '#d08cff', outer: '#45168c', tilt: 72, roll: -6, spin: -1, jets: 0 },
  { name: 'rose', inner: '#fffaf0', mid: '#ff8ea0', outer: '#7c1c58', tilt: 64, roll: 14, spin: 1, jets: 0.5 },
  { name: 'emerald', inner: '#f0fff0', mid: '#3dffa8', outer: '#04604e', tilt: 76, roll: 7, spin: -1, jets: 0 },
  { name: 'ice', inner: '#f2ffff', mid: '#35dcff', outer: '#06407c', tilt: 68, roll: -9, spin: 1, jets: 0 },
  { name: 'magenta', inner: '#fff4d0', mid: '#ff3fc0', outer: '#3c0a78', tilt: 83, roll: -4, spin: -1, jets: 0 },
]

/** What every hole shares: how far the disc reaches (horizon radii) - the same for all, so it never reads as size. */
export const HOLE = { disc: 12, doppler: 0.62, bright: 1 }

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

/** The look of the k-th black hole in the list (k from 0), called `name`, maybe tinted. */
export function holeLook(k: number, name: string, colour: string | null): HoleLook {
  const p = LOOKS[k % LOOKS.length]
  const tint = colour ? hexRgb(colour) : null
  const own = tint && lumaOf(tint) >= TOO_DARK ? tint : null
  return {
    inner: own ? mix(own, [1, 1, 1], 0.75) : hexRgb(p.inner)!,
    mid: own ?? hexRgb(p.mid)!,
    outer: own ? mix(own, [0, 0, 0], 0.65) : hexRgb(p.outer)!,
    tilt: p.tilt,
    roll: p.roll,
    disc: HOLE.disc,
    doppler: HOLE.doppler,
    bright: HOLE.bright,
    spin: p.spin,
    jets: p.jets,
    seed: Math.floor(rand(name, 8) * 1000),
  }
}

/**
 * How much room it takes. The BLACK DISC is the typed size across (`w`); the traced picture's
 * unit, one horizon radius, is then w / 2 / SHADOW. Up and down, the disc's far side bent over
 * the top and under the bottom reaches TALL x the black disc; sideways, the disc reaches its own
 * edge (`disc` units), kept clear of the neighbours as `pad`.
 */
export const TALL = 1.75
export function holeBox(metres: number, look: HoleLook): { w: number; h: number; pad: number } {
  const w = metres
  const discHalf = (metres / 2 / SHADOW) * look.disc
  return { w, h: w * TALL, pad: Math.max(0, discHalf - w / 2) }
}
