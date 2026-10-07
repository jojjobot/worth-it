/**
 * The surface of a plain `circle`: fBm mottling, so it does not read flat beside the textured
 * planets and the micro shapes. One small seeded field per object NAME, made once - a bitmap,
 * so it costs the same at 800 px as at 800,000 px (an SVG noise filter is worked out at the
 * drawn size, and a circle passing the camera can be a million px wide). Pure, so node can
 * check it (`npm run verify:mottle`); ScaleScene paints it to a canvas.
 */

export const MOTTLE = {
  /** Pixels a side of the field; it is stretched over the whole disc. */
  size: 384,
  /** Octaves of value noise, each twice as fine and `keep` as strong. */
  octaves: 7,
  /** Cells across the disc for the coarsest octave: a few big patches, then finer grain. */
  cells: 3,
  /** How strongly it is laid over the shading (soft-light), 0-1. */
  strength: 0.45,
  /** Each finer octave keeps this share of the one before: 0.5 read as fog, finer grain needs more. */
  keep: 0.68,
}

/** The same 32-bit seed for the same name, in the page and in the export. */
export function mottleSeed(name: string): number {
  let h = 2166136261
  for (const ch of 'circle:' + name.trim().toLowerCase()) {
    h ^= ch.codePointAt(0)!
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** A lattice value 0-1 at integer (x, y) for this seed and octave. */
function lattice(x: number, y: number, seed: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 2246822519)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295
}

const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)

function valueNoise(x: number, y: number, seed: number): number {
  const xi = Math.floor(x), yi = Math.floor(y)
  const u = fade(x - xi), v = fade(y - yi)
  const a = lattice(xi, yi, seed), b = lattice(xi + 1, yi, seed)
  const c = lattice(xi, yi + 1, seed), d = lattice(xi + 1, yi + 1, seed)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}

/**
 * The field as greys round middle grey (128 = no change under soft-light), stretched by its OWN
 * spread: raw fBm's 5-95% range differs per seed (0.30-0.65 for one name, 0.41-0.77 for another),
 * so without this some circles would come out mottled and others nearly plain.
 */
export function mottleGreys(field: Float32Array, reach = 90): Uint8ClampedArray {
  const sorted = Float32Array.from(field).sort()
  const at = (p: number) => sorted[Math.floor((sorted.length - 1) * p)]
  const lo = at(0.05), mid = at(0.5), hi = at(0.95)
  const out = new Uint8ClampedArray(field.length)
  for (let i = 0; i < field.length; i++) out[i] = 128 + ((field[i] - mid) / Math.max(hi - lo, 1e-6)) * 2 * reach
  return out
}

/** size x size values, 0-1, mean ~0.5: the fBm field for this seed. */
export function mottleField(seed: number, size = MOTTLE.size): Float32Array {
  const out = new Float32Array(size * size)
  let norm = 0
  for (let o = 0; o < MOTTLE.octaves; o++) norm += MOTTLE.keep ** o
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let sum = 0
    for (let o = 0; o < MOTTLE.octaves; o++) {
      const f = MOTTLE.cells * 2 ** o / size
      // Each octave its own seed and offset, or the lattice corners would line up across octaves.
      sum += MOTTLE.keep ** o * valueNoise(x * f + o * 17.31, y * f + o * 9.77, (seed + o * 1013904223) | 0)
    }
    out[y * size + x] = sum / norm
  }
  return out
}
