// generic-ring.png: a plausible, faint ring system for any planet (Jupiter, Uranus, Neptune...)
// without sourcing a picture. Made, not downloaded - by `npm run fetch-textures`.
//
// Laid out like Saturn's own ring strip, so it goes through the same drawing: a picture WIDE
// and short, running from the ring's INNER edge (left) to its OUTER edge (right); only how far
// along it is matters. Every pixel column is one distance from the planet.
//
// Always the same picture (a fixed seed), so a video made today looks the same next month.
// No packages: the PNG is written by hand with node's own zlib.
import { deflateSync } from 'node:zlib'

export const GENERIC_RING = { file: 'generic-ring.png', width: 1024, height: 64, seed: 20260929 }

/** mulberry32: a small seeded random number source. */
function random(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

/**
 * How solid the ring is at each point across it (0 = see-through .. 1 = solid), and its
 * colour. Faint on purpose: these are for planets whose real rings are thin and dark.
 *  - about a dozen soft bands of different widths and strengths, plus fine ringlets;
 *  - TWO clear gaps (one wide, like Saturn's Cassini division, one narrow);
 *  - the inner and outer edges fade out rather than stopping dead;
 *  - colour a dusty grey-brown that drifts a little warmer and cooler across the bands.
 */
export function ringProfile() {
  const { width, seed } = GENERIC_RING
  const rand = random(seed)
  const bands = Array.from({ length: 12 }, () => ({ at: 0.04 + rand() * 0.92, wide: 0.02 + rand() * 0.1, strength: 0.25 + rand() * 0.75 }))
  const ringlets = Array.from({ length: 5 }, () => ({ often: 40 + rand() * 120, phase: rand() * Math.PI * 2, strength: 0.05 + rand() * 0.08 }))
  const gaps = [{ at: 0.44, wide: 0.045 }, { at: 0.79, wide: 0.018 }]
  const alpha = new Float64Array(width)
  const tint = new Float64Array(width)
  for (let i = 0; i < width; i++) {
    const u = (i + 0.5) / width
    let a = 0.18
    for (const b of bands) a += b.strength * Math.exp(-(((u - b.at) / b.wide) ** 2))
    for (const r of ringlets) a += r.strength * Math.sin(u * r.often + r.phase)
    for (const g of gaps) a *= smooth(g.wide * 0.35, g.wide * 0.5, Math.abs(u - g.at))
    a *= smooth(0, 0.06, u) * smooth(1, 0.9, u)
    alpha[i] = Math.max(0, a)
    tint[i] = Math.sin(u * 9.3 + 1.1) * 0.6 + Math.sin(u * 23.7) * 0.4
  }
  // Scaled so the most solid band is 0.35 - at 0.7 they read as bright as Saturn's, and the
  // real rings of Jupiter, Uranus and Neptune are faint and dark.
  const top = Math.max(...alpha)
  for (let i = 0; i < width; i++) alpha[i] = (alpha[i] / top) * 0.35
  return { alpha, tint, gaps }
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
function crc32(buf) {
  let c = 0xffffffff
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length)
  out.writeUInt32BE(data.length, 0)
  out.write(type, 4, 'ascii')
  data.copy(out, 8)
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length)
  return out
}

/** The PNG file itself: RGBA, 8 bits a channel. */
export function makeGenericRing() {
  const { width, height } = GENERIC_RING
  const { alpha, tint } = ringProfile()
  const row = Buffer.alloc(1 + width * 4) // filter byte 0, then the pixels
  for (let i = 0; i < width; i++) {
    const t = tint[i]
    row[1 + i * 4] = Math.round(150 + 12 * t)
    row[2 + i * 4] = Math.round(138 + 7 * t)
    row[3 + i * 4] = Math.round(124 - 5 * t)
    row[4 + i * 4] = Math.round(alpha[i] * 255)
  }
  const raw = Buffer.concat(Array.from({ length: height }, () => row))
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header.set([8, 6, 0, 0, 0], 8) // 8-bit, RGBA, deflate, no filter, not interlaced
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}
