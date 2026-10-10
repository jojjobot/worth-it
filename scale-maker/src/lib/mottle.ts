/**
 * The surface of a plain `circle`, laid over its shading with soft-light so it does not read flat
 * beside the textured planets and the micro shapes.
 *
 * 2026-10-10 (the user: "everything looks the exact same just with different colours"): one fBm
 * marble on every circle became SIX surfaces - marble, banded, cratered, swirl, cells, spotted -
 * taken IN TURN down the row (`surfaceOf`), so two neighbours never share one, like the black
 * holes' palettes. Every surface is worked out on the SPHERE (each pixel of the disc -> a point on
 * the front of a ball, tipped by the name), so features crowd towards the edge and it reads as a
 * ball, not a picture stuck on a disc. Brightness only: the colour typed is the colour shown.
 *
 * One small seeded field per object, made once - a bitmap, so it costs the same at 800 px as at
 * 800,000 px. Pure, so node can check it (`npm run verify:mottle`); ScaleScene paints it to a canvas.
 */

export const SURFACES = ['marble', 'banded', 'cratered', 'swirl', 'cells', 'spotted'] as const
export type Surface = (typeof SURFACES)[number]

export const MOTTLE = {
  /** Pixels a side of the field; it is stretched over the whole disc. */
  size: 384,
  /** Octaves of value noise, each twice as fine and `keep` as strong. */
  octaves: 6,
  /** Each finer octave keeps this share of the one before: 0.5 read as fog, finer grain needs more. */
  keep: 0.62,
  /** How strongly each surface is laid over the shading (soft-light opacity), 0-1. */
  strength: { marble: 0.45, banded: 0.75, cratered: 0.7, swirl: 0.55, cells: 0.6, spotted: 0.6 } as Record<Surface, number>,
}

/** The k-th plain circle in the row wears the k-th surface, so neighbours always differ. */
export function surfaceOf(k: number): Surface {
  return SURFACES[((k % SURFACES.length) + SURFACES.length) % SURFACES.length]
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

function random(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** A lattice value 0-1 at integer (x, y, z) for this seed. */
function lattice(x: number, y: number, z: number, seed: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1440662683) ^ Math.imul(seed, 2246822519)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295
}

const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const smoothstep = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

function noise3(x: number, y: number, z: number, seed: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z)
  const u = fade(x - xi), v = fade(y - yi), w = fade(z - zi)
  const c = (dx: number, dy: number, dz: number) => lattice(xi + dx, yi + dy, zi + dz, seed)
  return lerp(
    lerp(lerp(c(0, 0, 0), c(1, 0, 0), u), lerp(c(0, 1, 0), c(1, 1, 0), u), v),
    lerp(lerp(c(0, 0, 1), c(1, 0, 1), u), lerp(c(0, 1, 1), c(1, 1, 1), u), v),
    w,
  )
}

/** 0-1, mean ~0.5. Each octave its own seed and offset, or the lattice corners would line up. */
function fbm(x: number, y: number, z: number, seed: number, octaves = MOTTLE.octaves): number {
  let sum = 0, norm = 0, amp = 1, f = 1
  for (let o = 0; o < octaves; o++) {
    const n = noise3(x * f + o * 17.31, y * f + o * 9.77, z * f + o * 5.13, (seed + o * 1013904223) | 0)
    sum += amp * n
    norm += amp
    amp *= MOTTLE.keep
    f *= 2
  }
  return sum / norm
}

/**
 * Greys round middle grey (128 = no change under soft-light), stretched by the field's OWN spread
 * over the disc: raw noise's 5-95% range differs per seed and per surface, so without this some
 * circles would come out strongly patterned and others nearly plain. Outside the disc = 128.
 */
export function mottleGreys(field: Float32Array, inside?: Uint8Array, reach = 90, tail = 0.05): Uint8ClampedArray {
  const vals = inside ? field.filter((_, i) => inside[i]) : Float32Array.from(field)
  const sorted = vals.sort()
  const at = (p: number) => sorted[Math.floor((sorted.length - 1) * p)]
  // A lit height field is mostly flat with sharp walls: levelled at 5-95% its walls clip into flat
  // blotches, so those surfaces are levelled on 1-99% (`TAILS`).
  const lo = at(tail), mid = at(0.5), hi = at(1 - tail)
  const out = new Uint8ClampedArray(field.length)
  for (let i = 0; i < field.length; i++) out[i] = inside && !inside[i] ? 128 : 128 + ((field[i] - mid) / Math.max(hi - lo, 1e-6)) * 2 * reach
  return out
}

/** Scales an array to unit spread (5-95%) round its median, over the disc. */
function unit(a: Float32Array, inside: Uint8Array, tail = 0.01): Float32Array {
  const vals = a.filter((_, i) => inside[i]).sort()
  const at = (p: number) => vals[Math.floor((vals.length - 1) * p)]
  const lo = at(tail), mid = at(0.5), hi = at(1 - tail), span = Math.max(hi - lo, 1e-9)
  return Float32Array.from(a, (v) => (v - mid) / span)
}

/**
 * Light from the upper left, as everywhere in the app: a slope rising towards the lower right faces
 * it. Worked out from the height field's neighbours `step` px apart, so craters read as bowls
 * (lit far wall, shadowed near wall) and ridges stand up.
 */
function emboss(h: Float32Array, size: number, step = 2): Float32Array {
  const out = new Float32Array(h.length)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const x0 = Math.max(0, x - step), y0 = Math.max(0, y - step), x1 = Math.min(size - 1, x + step), y1 = Math.min(size - 1, y + step)
    out[y * size + x] = h[y1 * size + x1] - h[y0 * size + x0]
  }
  return out
}

export type SurfaceField = { field: Float32Array; inside: Uint8Array }

/** size x size values for this surface and seed (any scale; `mottleGreys` levels it). */
export function surfaceField(kind: Surface, seed: number, size = MOTTLE.size): SurfaceField {
  const rnd = random(seed)
  // The ball is tipped and turned by the name, so bands slant and no two show the same face.
  const tip = 0.15 + 0.35 * rnd(), turn = (rnd() - 0.5) * 0.7, spin = rnd() * 6.283
  const ct = Math.cos(tip), st = Math.sin(tip), cz = Math.cos(turn), sz = Math.sin(turn), cs = Math.cos(spin), ss = Math.sin(spin)

  const n = size * size
  const px = new Float32Array(n), py = new Float32Array(n), pz = new Float32Array(n)
  const inside = new Uint8Array(n)
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const x = ((i + 0.5) / size) * 2 - 1, y = ((j + 0.5) / size) * 2 - 1
    const r2 = x * x + y * y
    const k = j * size + i
    // Just past the edge too, so the emboss has neighbours at the rim; the disc's own mask clips it.
    const z = Math.sqrt(Math.max(0, 1 - Math.min(r2, 1)))
    if (r2 <= 1) inside[k] = 1
    // Screen turn, then tip towards the viewer, then spin about the ball's own axis.
    const x1 = cz * x - sz * y, y1 = sz * x + cz * y
    const y2 = ct * y1 - st * z, z2 = st * y1 + ct * z
    px[k] = cs * x1 + ss * z2
    py[k] = y2
    pz[k] = -ss * x1 + cs * z2
  }

  const field = new Float32Array(n)
  const each = (fn: (x: number, y: number, z: number, k: number) => number) => { for (let k = 0; k < n; k++) field[k] = fn(px[k], py[k], pz[k], k) }

  switch (kind) {
    case 'marble':
      each((x, y, z) => fbm(x * 2.2, y * 2.2, z * 2.2, seed))
      break
    case 'banded': {
      // A gas giant's belts: a few sines of latitude, warped a little, plus streaks drawn out along them.
      const waves = Array.from({ length: 4 }, (_, i) => ({ f: 5 + rnd() * 14, p: rnd() * 6.283, a: 1 / (1 + i * 0.6) }))
      each((x, y, z) => {
        const lat = Math.asin(Math.max(-1, Math.min(1, y))) + 0.09 * (fbm(x * 3, y * 3, z * 3, seed + 7, 4) - 0.5) * 2
        let band = 0
        for (const w of waves) band += w.a * Math.sin(lat * w.f + w.p)
        const streak = fbm(x * 1.5, y * 14, z * 1.5, seed + 3, 5)
        return band * 0.42 + (streak - 0.5) * 1.4
      })
      break
    }
    case 'swirl':
      // Domain-warped noise: long marbled streaks curling round each other.
      each((x, y, z) => {
        const a = fbm(x * 1.6, y * 1.6, z * 1.6, seed + 11, 4), b = fbm(x * 1.6 + 5.2, y * 1.6 + 1.3, z * 1.6 + 2.8, seed + 13, 4), c = fbm(x * 1.6 + 1.7, y * 1.6 + 9.2, z * 1.6 + 4.4, seed + 17, 4)
        return fbm(x * 2.4 + 4 * (a - 0.5), y * 2.4 + 4 * (b - 0.5), z * 2.4 + 4 * (c - 0.5), seed)
      })
      break
    case 'cells': {
      // Plates: a Voronoi on the sphere, each plate its own shade, dark seams between.
      const pts = Array.from({ length: 70 }, () => {
        const u = rnd() * 2 - 1, t = rnd() * 6.283, s = Math.sqrt(1 - u * u)
        return { x: s * Math.cos(t), y: u, z: s * Math.sin(t), v: rnd() }
      })
      each((x, y, z) => {
        let d1 = 9, d2 = 9, v = 0
        for (const p of pts) {
          const d = (x - p.x) ** 2 + (y - p.y) ** 2 + (z - p.z) ** 2
          if (d < d1) { d2 = d1; d1 = d; v = p.v } else if (d < d2) d2 = d
        }
        const seam = smoothstep(0.004, 0.03, Math.sqrt(d2) - Math.sqrt(d1))
        return (0.55 + 0.45 * v + 0.25 * (fbm(x * 6, y * 6, z * 6, seed + 5, 3) - 0.5)) * (0.25 + 0.75 * seam)
      })
      break
    }
    case 'cratered': {
      // Rock: craters on a power law (few big, many small) as a HEIGHT, lit by `emboss`.
      const craters = Array.from({ length: 140 }, () => {
        const u = rnd() * 2 - 1, t = rnd() * 6.283, s = Math.sqrt(1 - u * u)
        return { x: s * Math.cos(t), y: u, z: s * Math.sin(t), r: Math.min(0.42, 0.035 / Math.sqrt(Math.max(rnd(), 0.007))) }
      })
      const h = new Float32Array(n)
      for (let k = 0; k < n; k++) {
        const x = px[k], y = py[k], z = pz[k]
        let sum = 0.25 * fbm(x * 3, y * 3, z * 3, seed + 3, 5)
        for (const c of craters) {
          const d2 = (x - c.x) ** 2 + (y - c.y) ** 2 + (z - c.z) ** 2
          if (d2 > c.r * c.r * 2.6) continue
          const d = Math.sqrt(d2) / c.r
          sum += c.r * (d < 1 ? -(1 - d * d) * 0.9 : 0) + c.r * 0.38 * Math.exp(-(((d - 1) / 0.16) ** 2))
        }
        h[k] = sum
      }
      const lit = unit(emboss(h, size), inside), base = unit(h, inside)
      const albedo = unit(Float32Array.from(px, (_, k) => fbm(px[k] * 2, py[k] * 2, pz[k] * 2, seed + 9, 4)), inside)
      for (let k = 0; k < n; k++) field[k] = lit[k] + 0.25 * base[k] + 0.35 * albedo[k]
      break
    }
    case 'spotted': {
      // Big soft patches, dark and pale, on a faint marble - like lakes or storms. (A ridged
      // mountain surface was tried here first: value noise lit from the side showed its grid.)
      const spots = Array.from({ length: 34 }, () => {
        const u = rnd() * 2 - 1, t = rnd() * 6.283, s = Math.sqrt(1 - u * u)
        return { x: s * Math.cos(t), y: u, z: s * Math.sin(t), r: 0.08 + 0.3 * rnd() ** 2, v: rnd() < 0.7 ? -1 : 0.7 }
      })
      each((x, y, z) => {
        // The edge wobbles, so a spot is a blot, not a coin.
        const wob = 1 + 0.35 * (fbm(x * 5, y * 5, z * 5, seed + 21, 3) - 0.5) * 2
        let sum = 0.6 * (fbm(x * 2, y * 2, z * 2, seed, 5) - 0.5)
        for (const p of spots) {
          const d = Math.sqrt((x - p.x) ** 2 + (y - p.y) ** 2 + (z - p.z) ** 2) / (p.r * wob)
          if (d < 1.3) sum += p.v * (1 - smoothstep(0.7, 1.15, d))
        }
        return sum
      })
      break
    }
  }
  return { field, inside }
}

/** The finished greys for one circle: what ScaleScene paints. */
export function surfaceGreys(kind: Surface, seed: number, size = MOTTLE.size): Uint8ClampedArray {
  const { field, inside } = surfaceField(kind, seed, size)
  return mottleGreys(field, inside, 90, TAILS[kind])
}

/** Where each surface is levelled (see mottleGreys): lit height fields keep their sharp walls. */
const TAILS: Record<Surface, number> = { marble: 0.05, banded: 0.05, cratered: 0.01, swirl: 0.05, cells: 0.05, spotted: 0.05 }
