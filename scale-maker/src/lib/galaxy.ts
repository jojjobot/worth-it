// Galaxies drawn by the app (2026-10-19, the user's call over real photos): face-on pictures made
// from noise, seeded by the NAME so the page and the export draw the same one. The scene tips and
// turns them with CSS (tiltOf). RGBA, light on transparent: a warm core, blue-white arms, pink
// star-forming knots, dark dust lanes, a sprinkle of bright stars.
// Plain TS with no enums, so node runs it directly.
import type { GalaxyKind } from './distance.ts'

function hashOf(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}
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
/** 2D value noise with a seeded lattice, and its fbm. */
function noise(seed: number) {
  const P = new Float32Array(256 * 256)
  const r = prng(seed)
  for (let i = 0; i < P.length; i++) P[i] = r()
  const at = (x: number, y: number) => P[(((y & 255) << 8) | (x & 255))]
  const n = (x: number, y: number) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy)
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1)
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
  }
  return (x: number, y: number, oct = 4) => {
    let s = 0, w = 0.5, f = 1
    for (let o = 0; o < oct; o++) { s += w * n(x * f + o * 17.3, y * f - o * 9.1); w *= 0.5; f *= 2 }
    return s / (1 - 0.5 ** oct) // 0-1
  }
}

/**
 * The distance videos' sky haze (theirs has faint blue-violet dust over the stars): `w` x `h` px RGBA,
 * meant to be stretched over the frame and blurred. Brightest towards the bottom, where their sky is bluest.
 */
export function drawNebula(w: number, h: number, seed = 7): Uint8ClampedArray {
  const fbm = noise(seed)
  const out = new Uint8ClampedArray(w * h * 4)
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const x = i / w, y = j / h
      const n = fbm(x * 3.2 + 1.7, y * 5.6 - 2.3, 5)
      const m = fbm(x * 6.1 - 4.2, y * 9.3 + 0.7, 4)
      const dust = smooth(0.45, 0.85, n) * (0.35 + 0.65 * y)
      const violet = smooth(0.55, 0.9, m) * 0.5
      const k = (j * w + i) * 4
      out[k] = Math.round(70 + 90 * violet)
      out[k + 1] = Math.round(110 + 40 * (1 - violet))
      out[k + 2] = 255
      out[k + 3] = Math.round(Math.min(1, dust * 0.42 + violet * dust * 0.3) * 255)
    }
  }
  return out
}

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

/** How it is shown: inclination (0 = face-on) and position angle in degrees, and seconds per turn - from the name.
 * 28-42 s a turn (2026-10-23, the user: "make every galaxy slowly spin" - at 90-150 s it did not show). */
export function tiltOf(kind: GalaxyKind, name: string) {
  const r = prng(hashOf('tilt:' + name))
  const incl = kind === 'elliptical' ? 30 + r() * 20 : kind === 'irregular' ? 20 + r() * 30 : 45 + r() * 25
  return { incl, pa: -40 + r() * 80, turn: (28 + r() * 14) * (r() < 0.5 ? 1 : -1) }
}

/**
 * The picture, `size` px square, RGBA (not premultiplied). `colour` (0-1 sRGB) tints the arms.
 * ~0.1 s for 512 px.
 */
export function drawGalaxy(kind: GalaxyKind, name: string, size: number, colour: [number, number, number] | null = null): Uint8ClampedArray {
  const seed = hashOf('galaxy:' + name)
  const fbm = noise(seed)
  const rnd = prng(seed ^ 0x51ed27)
  const arm = colour ?? [0.62, 0.76, 1.0]
  const core = [1.0, 0.86, 0.62]
  const pink = [1.0, 0.42, 0.68]
  const L = new Float32Array(size * size * 3)
  const twist = 2.6 + rnd() * 1.4 // how tightly the arms wind
  const arms = kind === 'barred' ? 2 : rnd() < 0.7 ? 2 : 3
  const spin = rnd() * Math.PI * 2
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const x = ((i + 0.5) / size) * 2 - 1, y = ((j + 0.5) / size) * 2 - 1
      const r = Math.hypot(x, y)
      if (r > 1) continue
      const th = Math.atan2(y, x) + spin
      const edge = 1 - smooth(0.62, 1, r)
      const grain = fbm(x * 6 + 3, y * 6 - 2, 5)
      let warm = 0, blue = 0, red = 0
      if (kind === 'elliptical') {
        warm = 1.6 * Math.exp(-((r / 0.16) ** 0.75)) + 0.15 * Math.exp(-r / 0.35)
        warm *= 0.9 + 0.2 * grain
      } else if (kind === 'irregular') {
        // Lumpy clouds and an off-centre bar, like the Magellanic Clouds.
        const blob = smooth(0.42, 0.78, fbm(x * 2.2 + 1.3, y * 2.2 + 4.1, 5)) * Math.exp(-r / 0.42)
        const bx = x * Math.cos(0.5) + y * Math.sin(0.5) + 0.12, by = -x * Math.sin(0.5) + y * Math.cos(0.5)
        const bar = Math.exp(-((bx / 0.32) ** 2 + (by / 0.08) ** 2))
        blue = 1.5 * blob * (0.6 + 0.8 * grain) + 0.25 * Math.exp(-r / 0.3)
        warm = 0.9 * bar
        red = blob * smooth(0.72, 0.9, fbm(x * 9 - 5, y * 9 + 2, 3)) * 2.2
      } else {
        // Spiral (and barred): a disc, arms on a log spiral, a bulge, dust between the arms.
        const rr = kind === 'barred' ? Math.max(r, 0.3) : r
        const phase = arms * (th - twist * Math.log(rr + 0.05)) + (grain - 0.5) * 2.2
        const a = (0.5 + 0.5 * Math.cos(phase)) ** 2
        const disc = Math.exp(-r / 0.32)
        blue = (0.35 * disc + 1.9 * a * Math.exp(-r / 0.42) * smooth(0.06, 0.2, r)) * (0.45 + 1.1 * grain)
        const dust = (0.5 + 0.5 * Math.cos(phase + 1.3)) ** 6 * smooth(0.08, 0.25, r) * (1 - smooth(0.5, 0.8, r))
        blue *= 1 - 0.55 * dust
        warm = 2.2 * Math.exp(-((r / 0.12) ** 1.1)) + 0.3 * Math.exp(-r / 0.25)
        if (kind === 'barred') {
          const c = Math.cos(spin), s = Math.sin(spin)
          const bx = x * c + y * s, by = -x * s + y * c
          warm += 1.1 * Math.exp(-((bx / 0.32) ** 2 + (by / 0.06) ** 2))
        }
        red = a * smooth(0.7, 0.88, fbm(x * 11 + 7, y * 11 - 3, 3)) * smooth(0.15, 0.3, r) * 2.4
      }
      const k = (j * size + i) * 3
      for (let ch = 0; ch < 3; ch++) L[k + ch] = (warm * core[ch] + blue * arm[ch] + red * pink[ch]) * edge
    }
  }
  // Stars: a sprinkle of sharp points over the disc, more near the middle.
  const stars = kind === 'elliptical' ? 30 : 110
  for (let n = 0; n < stars; n++) {
    const rr = Math.sqrt(rnd()) * 0.85, a = rnd() * Math.PI * 2
    const cx = ((Math.cos(a) * rr + 1) / 2) * size, cy = ((Math.sin(a) * rr + 1) / 2) * size
    const b = 0.25 + rnd() * rnd() * 1.4, rad = 0.5 + rnd() * 0.9
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const px = Math.round(cx + dx), py = Math.round(cy + dy)
      if (px < 0 || py < 0 || px >= size || py >= size) continue
      const g = b * Math.exp(-(dx * dx + dy * dy) / (rad * rad))
      const k = (py * size + px) * 3
      L[k] += g; L[k + 1] += g; L[k + 2] += g * 1.05
    }
  }
  // Light -> colour + alpha: alpha follows brightness, so it glows on any sky.
  const out = new Uint8ClampedArray(size * size * 4)
  for (let p = 0; p < size * size; p++) {
    const r = 1 - Math.exp(-L[p * 3] * 1.1), g = 1 - Math.exp(-L[p * 3 + 1] * 1.1), b = 1 - Math.exp(-L[p * 3 + 2] * 1.1)
    const a = Math.max(r, g, b)
    if (a <= 0.002) continue
    out[p * 4] = Math.round((r / a) * 255)
    out[p * 4 + 1] = Math.round((g / a) * 255)
    out[p * 4 + 2] = Math.round((b / a) * 255)
    out[p * 4 + 3] = Math.round(Math.min(1, a * 1.15) * 255)
  }
  return out
}
