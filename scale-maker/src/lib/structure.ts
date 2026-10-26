// Large-scale structures (2026-10-26, the universe-zoom brief): `Name | 500000000 ly | structure | supercluster`.
// These are NOT bodies with a surface - they are distributions of galaxies, so each is painted as light on
// transparent from POINTS (galaxies) and faint gas, never shaded like a ball:
//  - cluster:      a loose swarm, dense in the middle (Plummer profile), a few big bright members
//  - supercluster: clusters joined by filaments of galaxies - a piece of the cosmic web
//  - wall:         a thin sheet of web seen at a steep angle, WIDE and thin (box WALL_ASPECT x as wide as tall),
//                  near edge brighter than the far one so the plane reads at a glance
//  - sphere:       a horizon - a soft-edged ball of cosmic web, brighter towards the rim (longer path through
//                  the volume) with a glowing shell, and NO light direction, so it never reads as a planet
// The size is always the WIDTH. Seeded by the NAME, so the page and the export paint the same picture.
// Plain TS with no enums, so node runs it directly.
import { hashOf, noise, prng, smooth } from './galaxy.ts'

export const STRUCTURE_KINDS = ['cluster', 'supercluster', 'wall', 'sphere'] as const
export type StructureKind = (typeof STRUCTURE_KINDS)[number]

/** A wall's box: this many times as wide as it is tall. */
export const WALL_ASPECT = 2.6
export const structureAspect = (kind: StructureKind) => (kind === 'wall' ? WALL_ASPECT : 1)

/**
 * The k-th structure in the row wears the k-th palette (like the galaxies), so two spheres side by side
 * (observable universe, the universe) never match. node = galaxies and cluster cores, web = filaments,
 * gas = the faint glow between them.
 */
export const STRUCTURE_PALETTES: { node: string; web: string; gas: string }[] = [
  { node: '#fff1ff', web: '#c27bff', gas: '#5b2dff' }, // violet
  { node: '#fff6da', web: '#ffb03a', gas: '#ff4a1c' }, // gold / fire
  { node: '#eaffff', web: '#3fe6ff', gas: '#1f6dff' }, // teal / blue
  { node: '#fff0f7', web: '#ff5fb8', gas: '#6a3dff' }, // magenta
  { node: '#f4ffe8', web: '#5cff9a', gas: '#00a6ff' }, // emerald
]
const rgbOf = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number]

/** Seconds per turn in its own plane (a wall never turns - turned, it would no longer fit its wide box). */
export function structureTurn(kind: StructureKind, name: string): number {
  if (kind === 'wall') return 0
  const r = prng(hashOf('turn:' + name))
  return (45 + r() * 25) * (r() < 0.5 ? 1 : -1)
}

/** Picture size in px: `size` wide, as tall as the kind's box. */
export const structurePx = (kind: StructureKind, size: number) => ({ w: size, h: Math.round(size / structureAspect(kind)) })

type V2 = [number, number]

/** Points of a web: `n` nodes in the unit disc (radius `reach`), each joined to its two nearest. */
function web(rnd: () => number, n: number, reach: number, square = false): { nodes: V2[]; links: [number, number][] } {
  const nodes: V2[] = []
  for (let tries = 0; nodes.length < n && tries < 4000; tries++) {
    const r = reach * Math.sqrt(rnd()), a = rnd() * Math.PI * 2
    const p: V2 = square ? [reach * (rnd() * 2 - 1), reach * (rnd() * 2 - 1)] : [r * Math.cos(a), r * Math.sin(a)]
    if (nodes.every((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) > (0.75 * reach) / Math.sqrt(n))) nodes.push(p)
  }
  // Centred, so the web fills its box evenly instead of leaning to one side.
  const mx = nodes.reduce((t, p) => t + p[0], 0) / nodes.length, my = nodes.reduce((t, p) => t + p[1], 0) / nodes.length
  for (const p of nodes) { p[0] -= mx * 0.9; p[1] -= my * 0.9 }
  const links: [number, number][] = []
  nodes.forEach((p, i) => {
    const near = nodes.map((q, j) => [j, Math.hypot(p[0] - q[0], p[1] - q[1])] as const).filter(([j]) => j !== i).sort((a, b) => a[1] - b[1]).slice(0, 3)
    for (const [j] of near) if (!links.some(([a, b]) => (a === i && b === j) || (a === j && b === i))) links.push([i, j])
  })
  return { nodes, links }
}

/** A point along a gently bent filament from a to b (t 0-1), bent by `bend` sideways. */
function along(a: V2, b: V2, bend: number, t: number): V2 {
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2
  const dx = b[0] - a[0], dy = b[1] - a[1]
  const cx = mx - dy * bend, cy = my + dx * bend
  const u = 1 - t
  return [u * u * a[0] + 2 * u * t * cx + t * t * b[0], u * u * a[1] + 2 * u * t * cy + t * t * b[1]]
}

/** A gaussian normal number. */
const gauss = (rnd: () => number) => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(2 * Math.PI * rnd())

/**
 * The picture, RGBA (not premultiplied), w x h px from structurePx. `colour` (0-1 sRGB) replaces the
 * filament colour; `palette` = the k-th structure's palette. ~0.2-0.5 s at 768 px.
 */
export function drawStructure(kind: StructureKind, name: string, size: number, colour: [number, number, number] | null = null, palette = 0): Uint8ClampedArray {
  const { w, h } = structurePx(kind, size)
  const seed = hashOf('structure:' + name)
  const rnd = prng(seed ^ 0x2f6b1d)
  const fbm = noise(seed)
  const pal = STRUCTURE_PALETTES[((palette % STRUCTURE_PALETTES.length) + STRUCTURE_PALETTES.length) % STRUCTURE_PALETTES.length]
  const node = rgbOf(pal.node), webC = colour ?? rgbOf(pal.web), gas = rgbOf(pal.gas)
  const L = new Float32Array(w * h * 3)
  const scale = size / 768 // point sizes were tuned at 768 px

  /** A soft dot at pixel (px, py). */
  const splat = (px: number, py: number, rad: number, c: [number, number, number], b: number, stretch = 1, angle = 0) => {
    const R = Math.ceil(rad * 3 * Math.max(1, stretch))
    const ca = Math.cos(angle), sa = Math.sin(angle)
    for (let dy = -R; dy <= R; dy++) {
      const y = Math.round(py) + dy
      if (y < 0 || y >= h) continue
      for (let dx = -R; dx <= R; dx++) {
        const x = Math.round(px) + dx
        if (x < 0 || x >= w) continue
        const ex = x - px, ey = y - py
        const u = (ex * ca + ey * sa) / stretch, v = -ex * sa + ey * ca
        const g = b * Math.exp(-(u * u + v * v) / (rad * rad))
        if (g < 0.002) continue
        const k = (y * w + x) * 3
        L[k] += g * c[0]; L[k + 1] += g * c[1]; L[k + 2] += g * c[2]
      }
    }
  }
  /** A galaxy: a point, sometimes a small bright smudge. (ux, uy) in the unit disc, mapped onto the square picture. */
  const galaxy = (ux: number, uy: number, fade: number, big = false) => {
    const px = ((ux + 1) / 2) * w, py = ((uy + 1) / 2) * h
    const rad = (big ? 3.4 + rnd() * 2.6 : 0.9 + rnd() * rnd() * 2.0) * scale
    const b = (big ? 2.2 : 0.6 + rnd() * 1.2) * fade
    const c: [number, number, number] = rnd() < 0.6 ? node : webC
    splat(px, py, rad, c, b, big ? 1.6 + rnd() : 1 + rnd() * 0.6, rnd() * Math.PI)
  }
  const edgeFade = (r: number) => 1 - smooth(0.78, 0.98, r)

  if (kind === 'cluster') {
    // Intracluster glow first, then the members on a Plummer profile (dense middle), a few big bright ones.
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const x = ((i + 0.5) / w) * 2 - 1, y = ((j + 0.5) / h) * 2 - 1
      const r = Math.hypot(x, y)
      const g = 0.55 * Math.exp(-((r / 0.5) ** 2)) * (0.7 + 0.6 * fbm(x * 3 + 5, y * 3 - 2, 4)) * edgeFade(r)
      const k = (j * w + i) * 3
      L[k] += g * gas[0]; L[k + 1] += g * gas[1]; L[k + 2] += g * gas[2]
    }
    const squash = 0.8 + rnd() * 0.25, turn = rnd() * Math.PI
    let placed = 0
    for (let tries = 0; placed < 650 && tries < 3000; tries++) {
      const r = 0.3 / Math.sqrt(Math.pow(rnd() + 1e-6, -2 / 3) - 1)
      if (r > 0.92) continue
      const a = rnd() * Math.PI * 2
      const lx = r * Math.cos(a), ly = r * Math.sin(a) * squash
      galaxy(lx * Math.cos(turn) - ly * Math.sin(turn), lx * Math.sin(turn) + ly * Math.cos(turn), edgeFade(r))
      placed++
    }
    for (let n = 0; n < 7; n++) { const r = 0.05 + rnd() * 0.45, a = rnd() * Math.PI * 2; galaxy(r * Math.cos(a), r * Math.sin(a), 1, true) }
  } else if (kind === 'supercluster' || kind === 'wall') {
    // The cosmic web: clusters joined by filaments. For a wall it is laid in a plane and seen steeply.
    const isWall = kind === 'wall'
    const { nodes, links } = web(rnd, isWall ? 20 : 16, isWall ? 0.88 : 0.8, isWall)
    const cosT = 0.34 // a wall's plane: how much of its depth is left on screen (about 70 degrees from face-on)
    const shear = 0.18 // and leaning, so its near and far edges show
    /** Unit-plane point -> pixel, and how far in front it is (0 far .. 1 near). */
    const put = (u: number, v: number, z = 0): [number, number, number] => {
      if (!isWall) return [((u + 1) / 2) * w, ((v + 1) / 2) * h, 1]
      const sx = (u * 0.9 + v * shear) / (1 + shear) // stays inside the box
      const sy = v * cosT * WALL_ASPECT * 0.88 + z
      return [((sx + 1) / 2) * w, ((sy + 1) / 2) * h, (v + 1) / 2]
    }
    const fadeAt = (u: number, v: number) => (isWall ? 1 - smooth(0.8, 1.0, Math.abs(u) + 0.15 * fbm(u * 4, v * 4, 3)) : edgeFade(Math.hypot(u, v)))
    // A wall's sheet of faint gas, so the plane itself shows, brighter on the near side.
    if (isWall) {
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const sx = ((i + 0.5) / w) * 2 - 1, sy = ((j + 0.5) / h) * 2 - 1
        const v = sy / (cosT * WALL_ASPECT * 0.88)
        if (Math.abs(v) > 1.08) continue
        const u = (sx * (1 + shear) - v * shear) / 0.9
        const inside = (1 - smooth(0.92, 1.08, Math.abs(v))) * (1 - smooth(0.85, 1.05, Math.abs(u)))
        const g = inside * (0.1 + 0.16 * (v + 1) / 2) * (0.6 + 0.8 * fbm(u * 5 + 1, v * 5 - 4, 4))
        const k = (j * w + i) * 3
        L[k] += g * gas[0]; L[k + 1] += g * gas[1]; L[k + 2] += g * gas[2]
      }
    }
    const dot = (u: number, v: number, z: number, bright: number, big = false) => {
      const [px, py, near] = put(u, v, z)
      const depth = isWall ? 0.55 + 0.45 * near : 1
      const rad = (big ? 2.4 + rnd() * 1.8 : 0.7 + rnd() * rnd() * 1.4) * scale * (isWall ? 0.75 + 0.35 * near : 1)
      splat(px, py, rad, rnd() < 0.55 ? node : webC, bright * depth * fadeAt(u, v), big ? 1.5 : 1 + rnd() * 0.5, rnd() * Math.PI)
    }
    // Filaments: galaxies along a bent line, plus a soft glow of gas along it.
    for (const [a, b] of links) {
      const A = nodes[a], B = nodes[b]
      const len = Math.hypot(B[0] - A[0], B[1] - A[1])
      const bend = (rnd() - 0.5) * 0.5
      const count = Math.round(len * (isWall ? 420 : 520))
      for (let n = 0; n < count; n++) {
        const t = rnd()
        const [u, v] = along(A, B, bend, t)
        const s = 0.018 + 0.012 * rnd()
        dot(u + gauss(rnd) * s, v + gauss(rnd) * s, isWall ? gauss(rnd) * 0.006 : 0, 0.45 + rnd() * 0.8)
      }
      for (let n = 0; n <= 40; n++) {
        const [u, v] = along(A, B, bend, n / 40)
        const [px, py, near] = put(u, v)
        splat(px, py, (isWall ? 7 : 11) * scale, webC, 0.12 * (isWall ? 0.6 + 0.4 * near : 1) * fadeAt(u, v), isWall ? 1.8 : 1, 0)
      }
    }
    // Clusters at the nodes: a knot of galaxies, the first one the biggest (the supercluster's heart).
    nodes.forEach(([nu, nv], i) => {
      const many = i === 0 ? 120 : 30 + Math.floor(rnd() * 40)
      const spread = i === 0 ? 0.075 : 0.035 + rnd() * 0.02
      for (let n = 0; n < many; n++) dot(nu + gauss(rnd) * spread, nv + gauss(rnd) * spread * (isWall ? 0.8 : 1), isWall ? gauss(rnd) * 0.005 : 0, 0.4 + rnd() * 0.7)
      dot(nu, nv, 0, 1.4, true)
      const [px, py] = put(nu, nv)
      splat(px, py, (i === 0 ? 28 : 15) * scale, gas, 0.28 * fadeAt(nu, nv), 1, 0)
    })
    // A thin sprinkle of field galaxies.
    for (let n = 0; n < (isWall ? 260 : 180); n++) {
      const u = rnd() * 2 - 1, v = rnd() * 2 - 1
      if (!isWall && Math.hypot(u, v) > 0.95) continue
      dot(u, v, isWall ? gauss(rnd) * 0.01 : 0, 0.2 + rnd() * 0.25)
    }
  } else {
    // sphere - a horizon. Web of ridged noise through the whole ball, brighter towards the rim (a longer path
    // through the volume), a glowing shell at the edge, soft outside it. No terminator, no lamp.
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const x = ((i + 0.5) / w) * 2 - 1, y = ((j + 0.5) / h) * 2 - 1
      const r = Math.hypot(x, y)
      if (r > 1) continue
      const wx = x + 0.35 * (fbm(x * 2.2 + 3, y * 2.2, 4) - 0.5), wy = y + 0.35 * (fbm(x * 2.2 - 6, y * 2.2 + 1, 4) - 0.5)
      const ridge = (n: number) => Math.pow(1 - Math.abs(2 * n - 1), 5)
      const fil = 0.65 * ridge(fbm(wx * 4.5 + 11, wy * 4.5 - 7, 5)) + 0.35 * ridge(fbm(wx * 10 - 3, wy * 10 + 9, 4))
      const knots = Math.pow(smooth(0.62, 0.85, fbm(wx * 6 + 21, wy * 6 + 4, 4)), 2)
      const path = r < 0.995 ? 1 / Math.sqrt(1 - r * r * 0.97) : 5 // through the volume: longer near the rim
      const vol = Math.min(2.4, 0.5 * path)
      const shell = Math.exp(-(((r - 0.93) / 0.07) ** 2))
      const soft = 1 - smooth(0.9, 1, r)
      const k = (j * w + i) * 3
      for (let ch = 0; ch < 3; ch++) {
        L[k + ch] = (vol * (0.03 * gas[ch] + 0.9 * fil * fil * webC[ch] + 1.2 * knots * fil * node[ch]) + 0.55 * shell * webC[ch] + 0.15 * shell * node[ch]) * soft
      }
    }
    // Pin-points of galaxies all through it.
    for (let n = 0; n < 500; n++) {
      const r = 0.96 * Math.sqrt(rnd()), a = rnd() * Math.PI * 2
      galaxy(r * Math.cos(a), r * Math.sin(a), 0.6)
    }
  }

  // Light -> colour + alpha, as galaxy.ts: alpha follows brightness, so it glows on any sky.
  const out = new Uint8ClampedArray(w * h * 4)
  for (let p = 0; p < w * h; p++) {
    const r = 1 - Math.exp(-L[p * 3] * 1.2), g = 1 - Math.exp(-L[p * 3 + 1] * 1.2), b = 1 - Math.exp(-L[p * 3 + 2] * 1.2)
    const a = Math.max(r, g, b)
    if (a <= 0.002) continue
    out[p * 4] = Math.round((r / a) * 255)
    out[p * 4 + 1] = Math.round((g / a) * 255)
    out[p * 4 + 2] = Math.round((b / a) * 255)
    out[p * 4 + 3] = Math.round(Math.min(1, a * 1.15) * 255)
  }
  return out
}
