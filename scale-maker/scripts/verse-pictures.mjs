// Painted pictures for the "verses" video's second part (2026-10-25), copied from An-Ki's "How Big is the Outerverse"
// Short - zoomed in on their frames, their levels after the Multiverse are FLAT illustrated discs with a thick glowing
// rim, not turning planets. Drawn with the `image` shape (assets/objects/<slug>.png, drawn in its own colours):
//   megaverse.png  - dark disc of green filaments, glowing yellow star clusters, purple patches, a bright yellow core; green rim
//   gigaverse.png  - soft mottled light-grey disc scattered with small dark hexagons, each in a pale halo; white rim
//   hyperverse.png - wobbly purple blob: rings of egg-shaped cells, a golden thread, white crystal orbs, a glowing triangle-eye
//   omniverse.png  - pink-white disc: a rosette of overlapping translucent bubbles, sparkles, a warm gold edge; pink rim
//   the-box.png    - a white wireframe cube with a blue cosmic web of glowing particles inside
//   outerverse.png - a disc packed with glossy bubbles (magenta, purple, cyan, white) with highlights; lavender rim
// 1024x1024 RGBA, transparent outside. Plain JS on raw pixels; ffmpeg writes the PNG. Fixed seeds: the same files
// every time, no credit needed. node scripts/verse-pictures.mjs [--into <dir>] [--force] [--only megaverse]
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const N = 1024, C = N / 2
const R = 392 // the picture inside the rim
const RIM = 428 // the rim's middle

// ---------- noise ----------
function hash3(x, y, z, seed) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1440662683) ^ Math.imul(seed, 2246822519)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295
}
const smooth = (t) => t * t * (3 - 2 * t)
function noise2(x, y, seed) {
  const xi = Math.floor(x), yi = Math.floor(y), u = smooth(x - xi), v = smooth(y - yi)
  const a = hash3(xi, yi, 0, seed), b = hash3(xi + 1, yi, 0, seed), c = hash3(xi, yi + 1, 0, seed), d = hash3(xi + 1, yi + 1, 0, seed)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}
function fbm(x, y, f, octaves, seed, gain = 0.5) {
  let s = 0, a = 1, n = 0
  for (let o = 0; o < octaves; o++) { s += a * (noise2(x * f, y * f, seed + o * 97) - 0.5); n += a; a *= gain; f *= 2 }
  return s / n
}
function ridged(x, y, f, octaves, seed) {
  let s = 0, a = 1, n = 0
  for (let o = 0; o < octaves; o++) { s += a * (1 - Math.abs(2 * noise2(x * f, y * f, seed + o * 131) - 1)) ** 4; n += a; a *= 0.55; f *= 2.05 }
  return s / n
}
function random(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), a | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const clamp01 = (t) => Math.min(1, Math.max(0, t))
const hex = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255]
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

// ---------- the picture: straight colour + alpha, composited "over" ----------
class Pic {
  constructor() { this.c = new Float32Array(N * N * 3); this.a = new Float32Array(N * N) }
  over(i, col, a) {
    if (a <= 0) return
    a = Math.min(1, a)
    const A = this.a[i], out = a + A * (1 - a)
    for (let k = 0; k < 3; k++) this.c[i * 3 + k] = (col[k] * a + this.c[i * 3 + k] * A * (1 - a)) / out
    this.a[i] = out
  }
  /** Adds light (screen-like) where something is already drawn, or as glow on its own. */
  add(i, col, a) {
    if (a <= 0) return
    a = Math.min(1, a)
    const A = this.a[i]
    if (A <= 0.001) { for (let k = 0; k < 3; k++) this.c[i * 3 + k] = col[k]; this.a[i] = a; return }
    for (let k = 0; k < 3; k++) this.c[i * 3 + k] = 1 - (1 - this.c[i * 3 + k]) * (1 - col[k] * a) // screen
    this.a[i] = A + a * (1 - A)
  }
  /** Calls f(x, y, i) for every pixel within the box. */
  each(x0, y0, x1, y1, f) {
    for (let y = Math.max(0, Math.floor(y0)); y < Math.min(N, Math.ceil(y1)); y++)
      for (let x = Math.max(0, Math.floor(x0)); x < Math.min(N, Math.ceil(x1)); x++) f(x + 0.5, y + 0.5, y * N + x)
  }
  disc(cx, cy, r, colOf, soft = 1.2) {
    this.each(cx - r - 2, cy - r - 2, cx + r + 2, cy + r + 2, (x, y, i) => {
      const d = Math.hypot(x - cx, y - cy)
      const a = clamp01((r - d) / soft + 0.5)
      if (a > 0) { const [col, al] = colOf(d / r, x - cx, y - cy); this.over(i, col, al * a) }
    })
  }
  glowDot(cx, cy, r, col, strength) {
    this.each(cx - r * 3, cy - r * 3, cx + r * 3, cy + r * 3, (x, y, i) => {
      const d = Math.hypot(x - cx, y - cy) / r
      this.add(i, col, strength * (Math.exp(-d * d * 2.2) + 0.25 * Math.exp(-d * d * 0.3)))
    })
  }
  line(x0, y0, x1, y1, w, col, a) {
    const len = Math.hypot(x1 - x0, y1 - y0)
    if (len < 1e-6) return
    this.each(Math.min(x0, x1) - w * 3, Math.min(y0, y1) - w * 3, Math.max(x0, x1) + w * 3, Math.max(y0, y1) + w * 3, (x, y, i) => {
      const t = clamp01(((x - x0) * (x1 - x0) + (y - y0) * (y1 - y0)) / (len * len))
      const d = Math.hypot(x - (x0 + (x1 - x0) * t), y - (y0 + (y1 - y0) * t))
      this.over(i, col, a * clamp01(w / 2 - d + 0.5))
      this.add(i, col, a * 0.18 * Math.exp(-((d / (w * 2.5)) ** 2)))
    })
  }
  rgba() {
    const out = new Uint8Array(N * N * 4)
    for (let i = 0; i < N * N; i++) {
      for (let k = 0; k < 3; k++) out[i * 4 + k] = Math.round(clamp01(this.c[i * 3 + k]) * 255)
      out[i * 4 + 3] = Math.round(clamp01(this.a[i]) * 255)
    }
    return out
  }
}

/** The thick glowing rim every disc has, a thin dark gap inside it, and the soft light outside it. */
function rim(p, col, { width = 20, glow = 0.55, gap = true } = {}) {
  const c = hex(col)
  // An-Ki's rims sit right on the picture's edge; only the Megaverse has a slim dark gap inside its rim.
  const at = gap ? R + 10 + width / 2 : R + width * 0.3
  p.each(0, 0, N, N, (x, y, i) => {
    const d = Math.hypot(x - C, y - C)
    if (gap && d > R && d < at - width / 2) p.over(i, [0.01, 0.02, 0.01], 0.8)
    const ring = Math.exp(-(((d - at) / (width * 0.5)) ** 2))
    if (d > at) p.over(i, c, Math.exp(-(((d - at) / 44) ** 2)) * glow)
    p.over(i, mix(c, [1, 1, 1], 0.3 * ring), clamp01(ring * 1.1))
    if (d < R && d > R - 40) p.add(i, c, 0.35 * glow * Math.exp(-(((R - d) / 18) ** 2)))
  })
}
/** Fills the inside of the disc with f(x, y, r 0-1) -> [colour, alpha]. */
function fillDisc(p, f, radius = R) {
  p.each(C - radius - 2, C - radius - 2, C + radius + 2, C + radius + 2, (x, y, i) => {
    const d = Math.hypot(x - C, y - C)
    const edge = clamp01(radius - d + 0.5)
    if (edge > 0) { const [col, a] = f(x - C, y - C, d / radius); p.over(i, col, a * edge) }
  })
}

// ---------- the six ----------
function megaverse() {
  const p = new Pic(), rnd = random(901)
  fillDisc(p, (x, y, r) => {
    const th = Math.atan2(y, x) + 1.1 * (1 - r) + 0.6 * fbm(x / R, y / R, 2, 2, 915) // a loose spiral round the core
    const sx = Math.cos(th) * r, sy = Math.sin(th) * r
    const fil = ridged(sx + 3, sy + 3, 3.2, 5, 911)
    const fine = ridged(sx + 9, sy + 1, 9, 3, 912)
    const purple = clamp01((fbm(sx, sy, 1.6, 3, 913) + 0.04) * 5)
    let col = hex('#030803')
    col = mix(col, hex('#7a1f8c'), purple * 0.75)
    col = mix(col, hex('#2fd23a'), clamp01(fil * 1.9) * (0.65 + 0.35 * (1 - r)))
    col = mix(col, hex('#b8ff8a'), clamp01((fine - 0.35) * 2.2) * 0.6)
    const core = Math.exp(-((r / 0.13) ** 2)), halo = Math.exp(-((r / 0.42) ** 2))
    col = mix(col, hex('#d6f25a'), halo * 0.35)
    col = mix(col, hex('#fff8b0'), core)
    col = col.map((v) => v * (0.75 + 0.25 * clamp01((1 - r) * 6)))
    return [col, 1]
  })
  for (let k = 0; k < 230; k++) { // star clusters, crowding towards the core
    const r = R * Math.pow(rnd(), 0.75) * 0.96, t = rnd() * 2 * Math.PI
    p.glowDot(C + Math.cos(t) * r, C + Math.sin(t) * r, 2 + rnd() * 5, rnd() < 0.8 ? hex('#ffe46a') : hex('#ffffff'), 0.55 + rnd() * 0.45)
  }
  for (let k = 0; k < 900; k++) { const r = R * Math.sqrt(rnd()) * 0.98, t = rnd() * 2 * Math.PI; p.glowDot(C + Math.cos(t) * r, C + Math.sin(t) * r, 0.8 + rnd(), hex('#f6ffd8'), 0.5) }
  rim(p, '#9ef07c', { width: 26, glow: 0.6 })
  return p
}

function gigaverse() {
  const p = new Pic(), rnd = random(902)
  fillDisc(p, (x, y, r) => {
    const v = 0.58 + 0.16 * fbm(x / R, y / R, 2.2, 4, 921) + 0.05 * fbm(x / R, y / R, 9, 2, 922) - 0.08 * Math.max(0, r - 0.82) / 0.18
    return [[v, v, v * 1.01], 1]
  })
  for (let k = 0; k < 95; k++) { // dark hexagons, each in a pale halo, gathering lower down
    let r = R * 0.9 * Math.sqrt(rnd()), t = rnd() * 2 * Math.PI
    let x = C + Math.cos(t) * r, y = C + Math.sin(t) * r
    if (k < 35) { x = C + (rnd() - 0.5) * R * 0.7; y = C + R * (0.15 + rnd() * 0.5) }
    const s = 5 + rnd() * 9, rot = rnd() * Math.PI
    p.disc(x, y, s * 2.6, (d) => [[0.82, 0.82, 0.82], 0.35 * (1 - d * d) + 0.12], 4)
    p.each(x - s - 2, y - s - 2, x + s + 2, y + s + 2, (px, py, i) => { // a hexagon: max over three axes
      const dx = px - x, dy = py - y
      let m = 0
      for (let j = 0; j < 3; j++) { const a = rot + (j * Math.PI) / 3; m = Math.max(m, Math.abs(dx * Math.cos(a) + dy * Math.sin(a))) }
      const a = clamp01(s * 0.87 - m + 0.6)
      if (a > 0) p.over(i, [0.16, 0.16, 0.17].map((v) => v + 0.08 * clamp01((dx + dy) / s + 0.5)), a * 0.92)
    })
  }
  rim(p, '#f6f6f6', { width: 22, glow: 0.7, gap: false })
  return p
}

function hyperverse() {
  const p = new Pic(), rnd = random(903)
  const edgeAt = (th) => R * (0.9 + 0.09 * fbm(Math.cos(th) * 2, Math.sin(th) * 2, 1.5, 3, 931))
  p.each(0, 0, N, N, (x, y, i) => { // the fuzzy purple blob with its own soft glow
    const dx = x - C, dy = y - C, d = Math.hypot(dx, dy), th = Math.atan2(dy, dx)
    const e = edgeAt(th), r = d / e
    if (r < 1.25) {
      const inside = clamp01((1.0 - r) / 0.06)
      const fuzz = 0.5 + fbm(dx / 60, dy / 60, 1, 3, 932)
      let col = mix(hex('#2a0f45'), hex('#8a46cc'), smooth(clamp01(r / 0.85)))
      col = mix(col, hex('#d2a6ff'), clamp01((r - 0.82) / 0.2) * 0.8)
      p.over(i, col, inside)
      if (r > 0.92) p.add(i, hex('#b77cff'), Math.exp(-(((r - 1) / 0.09) ** 2)) * (0.55 + 0.35 * fuzz))
    }
  })
  // rings of egg-shaped cells, lying along their ring
  for (const [ring, count, rx, ry] of [[0.42, 10, 30, 17], [0.6, 15, 34, 19], [0.78, 20, 32, 18]]) {
    for (let k = 0; k < count; k++) {
      const t = (k / count) * 2 * Math.PI + ring * 3, cx = C + Math.cos(t) * R * ring, cy = C + Math.sin(t) * R * ring
      p.each(cx - rx - 3, cy - rx - 3, cx + rx + 3, cy + rx + 3, (x, y, i) => {
        const u = (x - cx) * Math.cos(t + Math.PI / 2) + (y - cy) * Math.sin(t + Math.PI / 2)
        const v = -(x - cx) * Math.sin(t + Math.PI / 2) + (y - cy) * Math.cos(t + Math.PI / 2)
        const e = Math.hypot(u / rx, v / ry)
        if (e < 1.05) {
          p.over(i, mix(hex('#5a2690'), hex('#e3c2ff'), clamp01((e - 0.55) / 0.45)), 0.55 * clamp01((1.05 - e) / 0.08))
          p.add(i, hex('#f4dcff'), 0.5 * Math.exp(-(((e - 0.9) / 0.08) ** 2)))
        }
      })
    }
  }
  // the dark swirl at the middle
  p.disc(C, C, R * 0.2, (d, dx, dy) => [mix(hex('#1a0830'), hex('#6a3aa0'), 0.5 + 0.5 * Math.sin(Math.atan2(dy, dx) * 3 + d * 14)), 0.75 * (1 - d)], 6)
  // the golden thread
  let px = C - R * 0.45, py = C - R * 0.8
  for (let k = 0; k < 120; k++) {
    const t = k / 119, x = C - R * 0.45 + R * 0.75 * t + 40 * Math.sin(t * 7), y = C - R * 0.8 + R * 1.55 * t
    p.line(px, py, x, y, 7 + 3 * Math.sin(t * 13), hex('#f2c25a'), 0.95)
    if (rnd() < 0.5) p.glowDot(x + (rnd() - 0.5) * 14, y + (rnd() - 0.5) * 14, 1.5, hex('#ffe9a0'), 0.8)
    px = x; py = y
  }
  // white crystal orbs
  for (const [ox, oy, orr] of [[-0.6, 0.45, 46], [-0.2, 0.1, 15], [-0.35, -0.05, 11], [0.15, 0.35, 13], [0.45, 0.42, 16], [0.3, 0.12, 9], [-0.55, -0.25, 10]]) {
    const cx = C + ox * R, cy = C + oy * R
    p.disc(cx, cy, orr, (d, dx, dy) => {
      const facet = 0.5 + 0.5 * Math.sin(Math.atan2(dy, dx) * 8) * Math.sin(d * 9)
      return [mix(hex('#c9d6ff'), hex('#ffffff'), 0.4 + 0.6 * facet * (1 - d * 0.5)), 0.95]
    })
    p.glowDot(cx, cy, orr * 0.9, hex('#ffffff'), 0.25)
  }
  // the bright triangle-eye, top right
  const tx = C + R * 0.58, ty = C - R * 0.58
  p.glowDot(tx - 20, ty + 25, 90, hex('#fff2c8'), 0.75)
  const tri = [[tx - 55, ty - 50], [tx + 70, ty - 70], [tx + 20, ty + 80]]
  for (let k = 0; k < 3; k++) p.line(...tri[k], ...tri[(k + 1) % 3], 7, hex('#2a1230'), 0.95)
  p.disc(tx + 10, ty - 10, 26, (d) => [hex('#ffffff'), 1 - d * 0.3])
  p.disc(tx + 12, ty - 8, 8, () => [hex('#3a2050'), 0.9])
  return p
}

function omniverse() {
  const p = new Pic(), rnd = random(904)
  fillDisc(p, (x, y, r) => {
    let col = mix(hex('#f6eaf6'), hex('#dcbde8'), smooth(r))
    col = mix(col, hex('#c98a5a'), clamp01((r - 0.9) / 0.05) * 0.85 * clamp01((1 - r) / 0.02 + 0.3))
    return [col, 1]
  })
  const bubble = (cx, cy, br, tint, a) => p.disc(cx, cy, br, (d) => {
    const edge = Math.exp(-(((d - 0.9) / 0.1) ** 2))
    return [mix(hex(tint), hex('#ffffff'), 0.3 + 0.35 * edge), a * (0.55 + 0.7 * d * d) + 0.22 * edge]
  }, 1.5)
  for (let k = 0; k < 16; k++) { const t = (k / 16) * 2 * Math.PI; bubble(C + Math.cos(t) * R * 0.7, C + Math.sin(t) * R * 0.7, R * 0.235, k % 2 ? '#d7b4f2' : '#f2b6dc', 0.42) }
  for (let k = 0; k < 10; k++) { const t = (k / 10) * 2 * Math.PI + 0.3; bubble(C + Math.cos(t) * R * 0.42, C + Math.sin(t) * R * 0.42, R * 0.16, k % 2 ? '#e8d2ff' : '#f6c8ea', 0.38) }
  for (let k = 0; k < 7; k++) { const t = (k / 7) * 2 * Math.PI; bubble(C + Math.cos(t) * R * 0.15, C + Math.sin(t) * R * 0.15, R * 0.08, '#f6e2c8', 0.4) }
  p.glowDot(C, C, 14, hex('#fff6ee'), 0.45)
  for (let k = 0; k < 420; k++) { const r = R * Math.sqrt(rnd()) * 0.97, t = rnd() * 2 * Math.PI; p.glowDot(C + Math.cos(t) * r, C + Math.sin(t) * r, 0.7 + rnd() * 1.3, hex('#ffffff'), 0.7) }
  rim(p, '#f4a6d4', { width: 18, glow: 0.65, gap: false })
  return p
}

function theBox() {
  const p = new Pic(), rnd = random(905)
  // A cube seen a little from the right and above: the back face up-left of the front face, slightly smaller.
  const front = { x0: 300, y0: 230, x1: 1000, y1: 930 }, back = { x0: 40, y0: 60, x1: 690, y1: 710 }
  const at = (u, v, w) => { // u, v across 0-1, w 0 (back) .. 1 (front)
    const f = (a, b) => a + (b - a) * w
    return [f(back.x0, front.x0) + u * (f(back.x1, front.x1) - f(back.x0, front.x0)), f(back.y0, front.y0) + v * (f(back.y1, front.y1) - f(back.y0, front.y0))]
  }
  // the cosmic web: particles where a 3D ridged noise is high, plus a sprinkling everywhere
  const web = (u, v, w) => {
    let s = 0, a = 1, n = 0, f = 2.2
    for (let o = 0; o < 3; o++) { s += a * (1 - Math.abs(2 * (0.5 * (noise2(u * f + w * 1.7, v * f, 951 + o) + noise2(v * f, w * f + u, 961 + o))) - 1)) ** 5; n += a; a *= 0.5; f *= 2 }
    return s / n
  }
  const tries = []
  for (let k = 0; k < 4000; k++) { const u = rnd(), v = rnd(), w = rnd(); tries.push(web(u, v, w)) }
  const sorted = [...tries].sort((a, b) => a - b), lo = sorted[Math.floor(sorted.length * 0.55)], hi = sorted[Math.floor(sorted.length * 0.97)]
  for (let k = 0; k < 60000; k++) {
    const u = rnd(), v = rnd(), w = rnd(), strength = clamp01((web(u, v, w) - lo) / (hi - lo))
    if (rnd() > strength * strength * 0.6 + 0.06) continue
    const [x, y] = at(u, v, w)
    const b = clamp01(strength * 0.9 + rnd() * 0.25)
    // crisp dots, like An-Ki's: a solid core and only a faint halo, deep blue, the brightest on the strands
    const col = mix(hex('#0b2fff'), hex('#4fa8ff'), b * b)
    p.disc(x, y, 1.1 + 1.6 * b * (0.6 + 0.4 * w), () => [col, 0.95], 0.9)
    if (b > 0.55) p.glowDot(x, y, 2.2, col, 0.25 * b)
  }
  const corners = (w) => [at(0, 0, w), at(1, 0, w), at(1, 1, w), at(0, 1, w)]
  const B = corners(0), F = corners(1)
  for (let k = 0; k < 4; k++) {
    p.line(...B[k], ...B[(k + 1) % 4], 2, hex('#e8eeff'), 0.75)
    p.line(...F[k], ...F[(k + 1) % 4], 2.6, hex('#ffffff'), 0.95)
    p.line(...B[k], ...F[k], 2.3, hex('#f2f5ff'), 0.85)
  }
  return p
}

function outerverse() {
  const p = new Pic(), rnd = random(906)
  fillDisc(p, (x, y, r) => [mix(hex('#3a2850'), hex('#5a4078'), 0.5 + fbm(x / R, y / R, 3, 3, 961)), 1])
  const palette = ['#ff52cf', '#b468ff', '#56d4ff', '#f6f2ff', '#ff86e2', '#7d86ff', '#ffffff'].map(hex)
  const placed = []
  for (let k = 0; k < 20000 && placed.length < 520; k++) {
    const r = R * 0.97 * Math.sqrt(rnd()), t = rnd() * 2 * Math.PI
    const x = C + Math.cos(t) * r, y = C + Math.sin(t) * r
    const big = 0.35 + 0.65 * clamp01((C - y) / R * 0.6 + r / R * 0.6) // bigger towards the top and the edge
    const br = 6 + rnd() * 50 * big
    if (Math.hypot(x - C, y - C) + br * 0.7 > R) continue
    if (placed.some((b) => Math.hypot(b.x - x, b.y - y) < (b.r + br) * 0.8)) continue
    placed.push({ x, y, r: br })
  }
  placed.sort((a, b) => a.r - b.r)
  for (const b of placed) {
    const base = palette[Math.floor(rnd() * palette.length)]
    const iri = rnd() < 0.5 ? hex('#7ff0ff') : hex('#ff8cf0')
    p.disc(b.x, b.y, b.r, (d, dx, dy) => {
      let col = mix(mix(base, [1, 1, 1], 0.45), base, smooth(d))
      col = mix(col, iri, Math.exp(-(((d - 0.86) / 0.07) ** 2)) * 0.7)
      col = mix(col, [0.12, 0.06, 0.18], clamp01((d - 0.95) / 0.05) * 0.8)
      const hl = Math.hypot(dx / b.r + 0.38, dy / b.r + 0.4)
      col = mix(col, [1, 1, 1], clamp01(1 - hl / 0.22) * 0.95)
      col = mix(col, [1, 1, 1], clamp01(1 - Math.hypot(dx / b.r - 0.42, dy / b.r - 0.45) / 0.1) * 0.6)
      return [col, 0.97]
    }, 1.4)
  }
  p.each(C - R, C - R, C + R, C + R, (x, y, i) => { if (Math.hypot(x - C, y - C) < R) p.add(i, [1, 1, 1], 0.28 * Math.exp(-((Math.hypot(x - C - R * 0.45, y - C + R * 0.5) / (R * 0.45)) ** 2))) })
  rim(p, '#c0a8ff', { width: 22, glow: 0.65, gap: false })
  return p
}

export const VERSE_PICTURES = [
  { name: 'megaverse', make: megaverse },
  { name: 'gigaverse', make: gigaverse },
  { name: 'hyperverse', make: hyperverse },
  { name: 'omniverse', make: omniverse },
  { name: 'the-box', make: theBox },
  { name: 'outerverse', make: outerverse },
]

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { findFfmpeg } = await import('../server/ffmpeg.js')
  const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
  const at = process.argv.indexOf('--into')
  const dir = at > 0 ? path.resolve(process.argv[at + 1]) : path.join(ROOT, 'assets', 'objects')
  mkdirSync(dir, { recursive: true })
  const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : null
  const ff = findFfmpeg()
  if (!ff.ffmpegPath) throw new Error('ffmpeg is needed to write the pictures')
  for (const pic of VERSE_PICTURES) {
    if (only && pic.name !== only) continue
    const out = path.join(dir, pic.name + '.png')
    if (existsSync(out) && !process.argv.includes('--force')) { console.log(`${pic.name}.png: already there`); continue }
    const started = Date.now()
    const r = spawnSync(ff.ffmpegPath, ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${N}x${N}`, '-i', '-', out], { input: pic.make().rgba() })
    if (r.status !== 0) throw new Error(`ffmpeg could not write ${out}: ${r.stderr}`)
    console.log(`${pic.name}.png: made in ${((Date.now() - started) / 1000).toFixed(1)} s`)
  }
}
