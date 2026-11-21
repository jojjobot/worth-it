/**
 * Ring systems (`ring`): a band with a hole in the middle - Saturn's main rings, its E and Phoebe
 * rings, J1407b's - so a video comparing them is not a row of discs that look like planets.
 *
 *   Saturn's main rings | 270000 km | ring | 0.43 | #d9c08a | body:saturn.jpg 116460 km
 *
 * THE SIZE IS THE OUTER DIAMETER, and it is the ring's WIDTH on screen: the tilt turns the ring
 * about its left-right axis, so its two ends never move and only its HEIGHT shrinks (to
 * sin(tilt) of the width - 42% at 25 degrees). Nothing here - tilt, edge glow, the body in the
 * middle - ever feeds back into the width, the spacing or the label. `ringBox` is the one place
 * that says how much room a ring takes, and `npm run verify:ring` holds it to that.
 *
 * Every band, gap and ringlet comes from a PROFILE made here from the ring's name: one strip of
 * brightness and solidity from the inner edge to the outer edge, like the Saturn ring picture.
 * The shader wraps it round; the planet in the middle reads the same strip for the rings' shadow.
 * Plain TS with no enums, so node runs it (scripts/verify-ring.mjs).
 */

/** Tilt towards the viewer, degrees: 0 would be edge-on, 90 face-on (a flat target). */
export const RING_TILT = { default: 25, min: 5, max: 80 }
/** The hole, as a share of the outer diameter. */
export const RING_HOLE = { min: 0.05, max: 0.95 }
/** No size given for the body in the middle: it fills this much of the hole (and the list says so). */
export const BODY_FILL = 0.9
/**
 * `body:neptune.jpg small` (2026-10-12, the user's call for orbit rings): a planet in the middle drawn
 * SMALL, deliberately not to scale - at true size inside an orbit it is far under a pixel. It is this
 * share of the OUTER width, and the caption says "<planet> not to scale" under the note.
 */
export const BODY_SMALL = 0.1
/** `body:<file> big` (2026-11-21, the user: "make the planets inside rings bigger so more of the screen is filled"): drawn at this share of the ring's width, NOT to scale (the caption says so). */
export const BODY_BIG = 0.3
/**
 * `orbiter:jupiter.jpg` (2026-11-20, the user: "put the planet into the orbit"): a planet riding ON the ring,
 * at the middle of the band, going round it. Drawn at `share` of the outer width - deliberately NOT to scale
 * (at true size it is far under a pixel); the caption says so. One lap per `lapSeconds`, starting `start`
 * degrees round (front, lower right) and moving along the near side first.
 */
export const ORBITER = { share: 0.06, lapSeconds: 26, start: -40 }
/**
 * Where the orbiter is at `seconds`, in units of the ring's OUTER radius from its centre: x right,
 * y DOWN the screen, and whether it is on the near half (in front of the body). The ring is the same
 * tilted plane as the 3D mesh (rotated -90 + tilt degrees about x), so 3D and flat agree.
 */
export function orbiterAt(seconds: number, look: Pick<RingLook, 'hole' | 'tilt'>): { x: number; y: number; z: number; front: boolean } {
  const rho = (1 + look.hole) / 2
  const a = ((ORBITER.start - (360 * seconds) / ORBITER.lapSeconds) * Math.PI) / 180
  const tilt = (look.tilt * Math.PI) / 180
  const y = rho * Math.sin(a)
  return { x: rho * Math.cos(a), y: -y * Math.sin(tilt), z: -y * Math.cos(tilt), front: y < 0 }
}

/** One turn in the ring plane every this many seconds. 150 s was barely perceptible; since 2026-10-17 it must be obvious. */
export const RING_TURN_SECONDS = 30
/** Samples in the profile, inner edge to outer edge. */
export const PROFILE_SIZE = 1024

export type RingBody = {
  /** The texture named on the line ("saturn.jpg"). */
  file: string
  /** Its true diameter in metres, or null = none given: it then fills BODY_FILL of the hole. */
  metres: number | null
  /** `small`: drawn at BODY_SMALL of the width, not to scale (the caption says so). */
  small?: boolean
  /** With `small`: the share of the width it is drawn at instead of BODY_SMALL (`big` = BODY_BIG). Still not to scale. */
  share?: number
}

/** What the paste gave for a `ring` line. */
export type RingSpec = {
  /** The hole as a share of the outer diameter (0.43). */
  hole: number
  /** Degrees towards the viewer; null = RING_TILT.default. */
  tilt: number | null
  body: RingBody | null
  /** Wispy: a thin haze, soft bands (Saturn's E ring, the Phoebe ring). */
  faint: boolean
  /** Dozens of thin, uneven ringlets instead of a few wide bands (J1407b's). */
  busy: boolean
  /** A planet riding on the ring (ORBITER), not to scale. */
  orbiter?: { file: string } | null
}

export type RingLook = {
  hole: number
  tilt: number
  /** [r, g, b] 0-1 sRGB: every shade of the bands is drawn from it. */
  colour: [number, number, number]
  faint: boolean
  busy: boolean
  /** 0-1, from the name: its own bands, gaps and clumps, the same in every render. */
  seed: number
}

export const RING_COLOUR = '#cdb48a'

function hashOf(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return (h >>> 0) / 4294967296
}

const hex = (c: string): [number, number, number] => {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c)
  return m ? [parseInt(m[1], 16) / 255, parseInt(m[2], 16) / 255, parseInt(m[3], 16) / 255] : hex(RING_COLOUR)
}

export function ringLook(spec: RingSpec, name: string, colour: string | null): RingLook {
  return {
    hole: spec.hole,
    tilt: spec.tilt ?? RING_TILT.default,
    colour: hex(colour ?? RING_COLOUR),
    faint: spec.faint,
    busy: spec.busy,
    seed: hashOf('ring:' + name),
  }
}

/** The body's true diameter: the one given, or BODY_FILL of the hole. */
export const bodyMetres = (spec: RingSpec, outer: number): number =>
  spec.body?.small ? (spec.body.share ?? BODY_SMALL) * outer : spec.body?.metres ?? BODY_FILL * spec.hole * outer
/** "neptune.jpg" / "2k_neptune.jpg" -> "Neptune": how the caption names a small body. */
export const bodyName = (file: string): string => {
  const base = file.replace(/\.[a-z]+$/i, '').replace(/^2k_/i, '').split(/[-_]/)[0]
  return base.charAt(0).toUpperCase() + base.slice(1)
}

/**
 * The room a ring takes, in metres. w IS the outer diameter - the tilt never touches it. h is how
 * tall it looks tilted, or the body if that stands taller. (A tilted ring is an ellipse sin(tilt)
 * of its width tall; the body is a ball, as tall as it is wide.)
 */
export function ringBox(spec: RingSpec, outer: number): { w: number; h: number } {
  const tilt = ((spec.tilt ?? RING_TILT.default) * Math.PI) / 180
  const h = Math.max(outer * Math.sin(tilt), spec.body ? bodyMetres(spec, outer) : 0)
  return { w: outer, h }
}

/** A steady sequence of numbers 0-1 from a seed (mulberry32). */
function randomFrom(seed: number): () => number {
  let a = Math.floor(seed * 4294967296) >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)))
  return t * t * (3 - 2 * t)
}

/** Where the profile's clear gaps are, as [centre, half-width] shares of the span - for checking. */
export type Profile = { bright: Float32Array; alpha: Float32Array; gaps: [number, number][]; bands: number }

/**
 * The strip across the ring, inner edge (0) to outer edge (1): how bright and how solid each
 * part is. Made from the seed alone, so the preview, the export and the planet's shadow agree.
 *  - ordinary: 3-6 wide bands, each its own solidity and shade, with fine ringlet ripple on top;
 *  - busy: 22-40 thin ringlets with dark lanes between, uneven in width and solidity;
 *  - both: one or two clear dark gaps, obvious on purpose (that is what reads as "ring");
 *  - more see-through towards the outer edge; soft (never a hard step) at both edges;
 *  - faint: the whole thing a third as solid, and the bands smeared soft.
 */
export function ringProfile(look: Pick<RingLook, 'seed' | 'faint' | 'busy'>): Profile {
  const rnd = randomFrom(look.seed)
  const n = PROFILE_SIZE
  const solid = new Float32Array(n)
  const shade = new Float32Array(n)

  // Bands: cut the span at random points, each piece its own solidity and shade.
  const count = look.busy ? 22 + Math.floor(rnd() * 19) : 3 + Math.floor(rnd() * 4)
  const cuts = Array.from({ length: count - 1 }, () => rnd()).sort((a, b) => a - b)
  const edges = [0, ...cuts, 1]
  const bands = edges.slice(1).map((end, i) => ({
    start: edges[i], end,
    solid: look.busy ? 0.25 + 0.75 * rnd() : 0.55 + 0.45 * rnd(),
    shade: 0.72 + 0.5 * rnd(),
  }))
  // Fine ripple: a few sines of their own frequencies, so no two rings ripple alike.
  const ripples = Array.from({ length: 3 }, () => ({ f: (look.busy ? 60 : 25) + rnd() * (look.busy ? 120 : 60), p: rnd() * 6.283, a: 0.05 + rnd() * 0.07 }))
  // Busy: a dark lane at every cut - that is what makes dozens of ringlets read as dozens.
  const lane = look.busy ? 0.0035 : 0
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) / n
    const b = bands.find((p) => x < p.end) ?? bands[bands.length - 1]
    let s = b.solid
    let c = b.shade
    // A soft step between bands, not a cliff.
    for (const cut of cuts) {
      const d = Math.abs(x - cut)
      if (lane) s *= 1 - 0.8 * (1 - smooth(0, lane * 1.6, d))
    }
    for (const r of ripples) {
      const w = Math.sin(x * r.f + r.p)
      s *= 1 + r.a * w
      c *= 1 + 0.6 * r.a * w
    }
    solid[i] = s
    shade[i] = c
  }

  // The gaps: one or two, clear, away from the very edges, never touching each other.
  const gaps: [number, number][] = []
  const gapCount = 1 + (rnd() < 0.6 ? 1 : 0)
  for (let k = 0; k < gapCount; k++) {
    for (let tries = 0; tries < 20; tries++) {
      const centre = 0.22 + rnd() * 0.58
      const half = (look.busy ? 0.012 : 0.026) + rnd() * (look.busy ? 0.014 : 0.018)
      if (gaps.every(([c, h]) => Math.abs(c - centre) > h + half + 0.08)) {
        gaps.push([centre, half])
        break
      }
    }
  }
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) / n
    for (const [c, h] of gaps) {
      const d = Math.abs(x - c)
      solid[i] *= 0.03 + 0.97 * smooth(h * 0.7, h * 1.15, d)
    }
  }

  // Faint: smeared soft (a wide moving average) and a third as solid.
  if (look.faint) {
    const r = 18
    const copy = Float32Array.from(solid)
    for (let i = 0; i < n; i++) {
      let sum = 0
      let m = 0
      for (let j = Math.max(0, i - r); j <= Math.min(n - 1, i + r); j++) { sum += copy[j]; m++ }
      solid[i] = sum / m
    }
  }

  const alpha = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) / n
    // More see-through outwards; soft at both edges.
    const outward = 1 - (look.faint ? 0.6 : 0.45) * Math.pow(x, 1.4)
    const edges = smooth(0, 0.015, x) * smooth(1, 0.975, x)
    alpha[i] = Math.min(1, Math.max(0, solid[i] * outward * edges * (look.faint ? 0.24 : 0.92)))
  }
  return { bright: shade, alpha, gaps, bands: count }
}

/** The profile as an RGBA strip (brightness in RGB / 1.6, solidity in A), for a 1-pixel-tall texture. */
export function profilePixels(p: Profile): Uint8Array {
  const out = new Uint8Array(p.alpha.length * 4)
  for (let i = 0; i < p.alpha.length; i++) {
    const b = Math.round(Math.min(1, p.bright[i] / 1.6) * 255)
    out[i * 4] = b
    out[i * 4 + 1] = b
    out[i * 4 + 2] = b
    out[i * 4 + 3] = Math.round(p.alpha[i] * 255)
  }
  return out
}
