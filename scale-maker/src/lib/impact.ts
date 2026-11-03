/**
 * IMPACT videos (2026-11-03, the user: "lower the amount of eruptions but make them visible - show the planets from
 * a bunch of sides, let the rock rain down and boom", on the song of Space Journey's "What If 2 White Dwarfs
 * Collided?" Short). NOT a size row: one Earth, seen from several camera angles cut like that Short, rocks raining in
 * with fiery trails, a handful of clear impacts and one giant one that melts the planet.
 *
 * Everything here is PURE numbers worked out from the time - which shot, where the camera is, where every rock is,
 * how old every impact is - so preview and export are identical and it runs under plain node. ImpactScene.tsx only
 * draws it. Times are seconds into the video; the song's measured hits (video-analyser, 2026-11-03) are the ones
 * named in IMPACT_SONG.
 *
 * Units: Earth's radius = 1, Earth at the origin. World axes: x right, y up, z towards the first camera.
 */

export type Vec = [number, number, number]

export const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const mul = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k, a[2] * k]
export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const len = (a: Vec) => Math.hypot(a[0], a[1], a[2])
export const norm = (a: Vec): Vec => mul(a, 1 / (len(a) || 1))
export const lerp = (a: Vec, b: Vec, u: number): Vec => add(a, mul(sub(b, a), u))
const clamp01 = (u: number) => Math.min(1, Math.max(0, u))
export const smooth = (u: number) => { const x = clamp01(u); return x * x * (3 - 2 * x) }
const easeOut = (u: number) => 1 - Math.pow(1 - clamp01(u), 3)

/** Seeded random 0-1 (mulberry32), so every rock is the same in preview and export. */
export function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Earth turns slowly - enough to read as a planet, not enough to move an impact out of its shot. */
export const SPIN_SECONDS = 90
/** Earth's turn (radians about +y) at time t. The start angle puts Africa and Europe towards the first camera. */
export const spinAt = (t: number) => START_SPIN + (2 * Math.PI * t) / SPIN_SECONDS
const START_SPIN = (-110 * Math.PI) / 180

/**
 * A point on Earth's surface in EARTH'S OWN frame (before its turn), matching three.js's SphereGeometry UVs on an
 * equirectangular map: longitude 0 at +x, 90 E at -z.
 */
export function latLon(lat: number, lon: number): Vec {
  const la = (lat * Math.PI) / 180, lo = (lon * Math.PI) / 180
  return [Math.cos(la) * Math.cos(lo), Math.sin(la), -Math.cos(la) * Math.sin(lo)]
}
/** Earth-frame point -> world at time t (Earth turned about +y). */
export function toWorld(p: Vec, t: number): Vec {
  const a = spinAt(t), c = Math.cos(a), s = Math.sin(a)
  return [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c]
}

/** The song: Space Journey's white-dwarf Short audio (19.67 s), its strong hits as measured. */
export const IMPACT_SONG = {
  file: 'space-journey-white-dwarfs [Tb_3ggZ-w3o].mp3',
  seconds: 19.67,
  strongHits: [2.80, 5.87, 6.25, 6.56, 6.94, 7.26, 7.95, 8.36, 8.81, 9.53, 9.72, 10.45, 11.10],
}

export type Impact = {
  /** When the rock lands. */
  t: number
  /** Where, in Earth's own frame (unit vector). */
  at: Vec
  /** Scar size as an ANGLE on the globe (radians). The giant one melts everything instead. */
  size: number
  giant?: boolean
  /** Rock radius (Earth radii) and how long it is seen flying in. */
  rock: number
  flight: number
  /** Direction it comes FROM, in world space (unit), seen from that side. */
  from: Vec
}

/**
 * The impacts, on the song's strong hits. A medium one on the first hit, a run of small ones on the dense hits
 * (5.87 - 10.45 s), the giant one on the last strong hit (11.10 s) - where the Short swaps its top bar to "Pov".
 */
export const IMPACTS: Impact[] = (() => {
  const out: Impact[] = []
  const fromUpRight = norm([0.8, 0.55, 0.35])
  out.push({ t: 2.8, at: latLon(38, -2), size: 0.2, rock: 0.045, flight: 2.3, from: fromUpRight })
  // The rain: small hits spread over the side the night camera sees (Asia / Indian Ocean side at those times).
  const small: [number, number, number][] = [
    [5.87, 30, 75], [6.25, 12, 100], [6.56, 45, 115], [6.94, -8, 82], [7.26, 25, 135], [7.95, 52, 90], [8.36, -20, 110],
    [8.81, 5, 30], [9.53, 35, 20], [9.72, -15, 45], [10.45, 20, 60],
  ]
  const r = rng(7)
  for (const [t, lat, lon] of small) {
    out.push({ t, at: latLon(lat, lon), size: 0.07 + 0.05 * r(), rock: 0.018 + 0.012 * r(), flight: 1.1 + 0.6 * r(), from: norm([0.4 + r(), 0.9, 0.3 + 0.6 * r()]) })
  }
  out.push({ t: 11.1, at: latLon(12, 18), size: 0, giant: true, rock: 0.32, flight: 4.2, from: norm([0.9, 0.25, 0.55]) })
  return out
})()

export const GIANT = IMPACTS.find((i) => i.giant)!

/**
 * WHAT hits Earth on the last strong hit (2026-11-03, the user: "make it like what if *famous star or meteor* hit
 * earth"). The size is its TRUE diameter over Earth's 12,742 km (figures from memory, unverified - say so); a round
 * body is drawn as a textured sphere, a lumpy one as a rock wearing its map. Stars are left out on purpose: a star
 * swallows Earth long before anything that reads as an impact.
 */
export type Impactor = { key: string; name: string; texture: string; radius: number; round: boolean; line: string; km: number }
const EARTH_KM = 12742
const body = (key: string, name: string, km: number, texture: string, round: boolean, line: string): Impactor =>
  ({ key, name, km, texture, radius: km / EARTH_KM, round, line })
export const IMPACTORS: Record<string, Impactor> = {
  rock: { key: 'rock', name: 'a giant rock', km: 0, texture: 'bennu.jpg', radius: 0.32, round: false, line: 'Giant Rocks Rained On Earth ☄️' },
  moon: body('moon', 'the Moon', 3474.8, 'moon.jpg', true, 'The Moon Crashed Into Earth 🌕'),
  mars: body('mars', 'Mars', 6779, 'mars.jpg', true, 'Mars Crashed Into Earth 🔴'),
  ceres: body('ceres', 'Ceres', 939.4, 'ceres.jpg', true, 'Ceres Crashed Into Earth ☄️'),
  vesta: body('vesta', 'Vesta', 525.4, 'vesta.jpg', false, 'Vesta Crashed Into Earth ☄️'),
}
let current: Impactor = IMPACTORS.rock
/** Picks the impactor for this render (ImpactScene calls it first thing). The timeline reads it from here on. */
export function setImpactor(key: string | undefined) {
  current = IMPACTORS[key ?? 'rock'] ?? IMPACTORS.rock
  GIANT.rock = current.radius
}
export const impactor = () => current

/** A rock in flight: where it is, its velocity direction, and how much of it shows (fades in far away). */
export type RockAt = { key: number; pos: Vec; dir: Vec; r: number; speed: number; alpha: number; burning: number; giant?: boolean }

/** Where impact i's rock is at time t (null = not flying). It flies a straight line, speeding up a little. */
function rockOf(i: number, im: Impact, t: number): RockAt | null {
  const a = im.t - im.flight
  if (t < a || t >= im.t) return null
  const u = (t - a) / im.flight
  const hit = toWorld(im.at, im.t)
  // Starts far out along `from`, a little sideways, so the trail reads as a curve-free streak.
  const dist = im.giant ? 7 : 4.5
  const start = add(hit, mul(im.from, dist))
  const k = Math.pow(u, 1.35) // speeds up as it falls
  const surface = add(hit, mul(norm(hit), im.rock * 0.6)) // stops as its front touches the ground
  const pos = lerp(start, surface, k)
  const dir = norm(sub(surface, start))
  const speed = (dist * 1.35 * Math.pow(Math.max(u, 0.02), 0.35)) / im.flight
  return { key: i, pos, dir, r: im.rock, speed, alpha: smooth(u * 5), burning: smooth((u - 0.35) * 2.5), giant: !!im.giant }
}

/** Decorative rocks that streak in and BURN UP in the air (the "rain"): no impact, a flare where they die. */
export type Burn = { t0: number; t1: number; start: Vec; end: Vec; r: number }
export const BURNS: Burn[] = (() => {
  const out: Burn[] = []
  const r = rng(42)
  for (let n = 0; n < 46; n++) {
    const t1 = 0.6 + r() * 10.2
    const t0 = t1 - (0.7 + r() * 0.6)
    // Ends just above the atmosphere somewhere on the sunlit/camera half at that moment.
    const lat = (r() * 2 - 1) * 60, lon = r() * 360
    const surf = toWorld(latLon(lat, lon), t1)
    const end = mul(surf, 1.04)
    const from = norm([0.5 + r() * 0.6, 0.6 + r() * 0.5, 0.2 + r() * 0.6])
    out.push({ t0, t1, start: add(end, mul(from, 2.2 + r() * 1.5)), end, r: 0.006 + r() * 0.01 })
  }
  return out
})()

export function rocksAt(t: number): RockAt[] {
  const out: RockAt[] = []
  IMPACTS.forEach((im, i) => { const r = rockOf(i, im, t); if (r) out.push(r) })
  BURNS.forEach((b, i) => {
    if (t < b.t0 || t >= b.t1) return
    const u = (t - b.t0) / (b.t1 - b.t0)
    out.push({ key: 1000 + i, pos: lerp(b.start, b.end, u), dir: norm(sub(b.end, b.start)), r: b.r, speed: len(sub(b.end, b.start)) / (b.t1 - b.t0), alpha: smooth(u * 4) * (1 - smooth((u - 0.85) * 6.6)), burning: 1 })
  })
  return out
}

/** Each impact's age at time t (negative = not yet), its world position at landing, and its size. */
export type ImpactAt = { i: number; age: number; world: Vec; local: Vec; size: number; giant: boolean }
export function impactsAt(t: number): ImpactAt[] {
  return IMPACTS.map((im, i) => ({ i, age: t - im.t, world: toWorld(im.at, im.t), local: im.at, size: im.size, giant: !!im.giant }))
}

/** The giant impact's spreading melt and shock, as angles (radians) from the impact point on the globe. */
export function giantAt(t: number) {
  const a = t - GIANT.t
  return {
    age: a,
    shock: a < 0 ? 0 : Math.PI * easeOut(a / 2.2),
    melt: a < 0 ? 0 : Math.PI * 1.05 * smooth(a / 4.6),
    /** The white flash over the whole picture: up at once, gone by 0.8 s. */
    flash: a < 0 ? 0 : Math.exp(-a * 4.2) * (a < 0.05 ? a / 0.05 : 1),
  }
}

// ---------------------------------------------------------------- the camera

export type Cam = { pos: Vec; target: Vec; fov: number }
type Shot = { from: number; to: number; at: (u: number, t: number) => Cam }

/** A camera `dist` away from a point on the globe, swung `side` radians round it and `up` above it. */
function nearPoint(p: Vec, dist: number, side: number, up: number, look = 1.0): Cam {
  const n = norm(p)
  const east = norm(cross([0, 1, 0], n))
  const north = cross(n, east)
  const dirOut = norm(add(add(mul(n, Math.cos(side) * Math.cos(up)), mul(east, Math.sin(side) * Math.cos(up))), mul(north, Math.sin(up))))
  return { pos: add(mul(n, look), mul(dirOut, dist)), target: mul(n, look), fov: 42 }
}
const mix = (a: Cam, b: Cam, u: number): Cam => ({ pos: lerp(a.pos, b.pos, u), target: lerp(a.target, b.target, u), fov: a.fov + (b.fov - a.fov) * u })

const A = IMPACTS[0]
const gHit = () => toWorld(GIANT.at, GIANT.t)

/** The shots, cut like the Short (5.77, 8.50, 11.67, 12.10, 12.80, 13.47, 14.17, 16.23, 18.97 s). */
export const SHOTS: Shot[] = [
  // 1. The hook: Earth three-quarter, a slow push in; meteors streak past, the first rock comes in from upper right.
  { from: 0, to: 2.8, at: (u) => mix({ pos: [0.9, 0.55, 3.9], target: [0.05, 0.05, 0], fov: 40 }, { pos: [0.75, 0.45, 3.2], target: [0.05, 0.08, 0], fov: 40 }, smooth(u)) },
  // 2. Low over the first impact's side: the fireball rises over the curve of the planet.
  { from: 2.8, to: 5.77, at: (u) => { const p = toWorld(A.at, A.t); return mix(nearPoint(p, 1.25, 1.25, 0.18, 1.0), nearPoint(p, 1.05, 1.05, 0.22, 1.0), smooth(u)) } },
  // 3. The NIGHT side (city lights), the rain landing on every beat.
  { from: 5.77, to: 8.5, at: (u, t) => {
    const c = toWorld(latLon(25, 95), t)
    return mix({ pos: mul(norm(add(c, [0, 0.15, 0])), 3.0), target: [0, 0, 0], fov: 42 }, { pos: mul(norm(add(c, [0.1, 0.25, 0])), 2.6), target: [0, 0, 0], fov: 42 }, smooth(u))
  } },
  // 4a. Behind the giant rock (pulled well back and to the side, so Earth shows beside it, getting bigger).
  { from: 8.5, to: 9.95, at: (_u, t) => {
    const g = rockOf(IMPACTS.indexOf(GIANT), GIANT, t)
    if (!g) return { pos: [3, 1, 3], target: [0, 0, 0], fov: 46 }
    const side = norm(cross(g.dir, [0, 1, 0]))
    const k = Math.max(0.45, g.r / 0.32)
    return { pos: add(add(add(g.pos, mul(g.dir, -2.6 * k)), [0, 0.55 * k, 0]), mul(side, 0.7 * k)), target: lerp(g.pos, [0, 0, 0], 0.72), fov: 46 }
  } },
  // 4b. Wide from the side: the gap between Earth and the giant rock closing; small hits still landing.
  { from: 9.95, to: 11.1, at: (u) => {
    const h = gHit(), f = GIANT.from, side = norm(cross(f, [0, 1, 0]))
    const look = (k: number): Cam => ({ pos: add(add(add(mul(h, 0.5), mul(f, 1.6)), mul(side, 6.4)), [0, 0.9, 0]), target: add(mul(h, 0.45), mul(f, k)), fov: 44 })
    return mix(look(1.15), look(0.75), smooth(u))
  } },
  // 5. The giant impact, fast cuts round it.
  { from: 11.1, to: 11.67, at: (u) => { const h = gHit(); return mix({ pos: add(mul(norm(h), 3.4), [0.8, 0.5, 0]), target: [0, 0, 0], fov: 46 }, { pos: add(mul(norm(h), 3.7), [0.85, 0.55, 0]), target: [0, 0, 0], fov: 46 }, u) } },
  { from: 11.67, to: 12.1, at: (u) => mix(nearPoint(gHit(), 1.7, 1.2, 0.25, 1.0), nearPoint(gHit(), 1.9, 1.15, 0.27, 1.0), u) },
  { from: 12.1, to: 12.8, at: (u) => mix(nearPoint(gHit(), 2.6, -1.0, 0.35, 0.4), nearPoint(gHit(), 2.9, -0.95, 0.38, 0.4), u) },
  { from: 12.8, to: 13.47, at: (u) => ({ pos: lerp([0.3, 3.9, 0.9], [0.35, 4.1, 1.0], u), target: [0, 0, 0], fov: 44 }) },
  { from: 13.47, to: 14.17, at: (u) => mix(nearPoint(gHit(), 2.2, 2.3, 0.15, 0.2), nearPoint(gHit(), 2.4, 2.25, 0.17, 0.2), u) },
  // 6. Aftermath: the molten planet turning in its own debris, two slow angles, then a last pull-back.
  { from: 14.17, to: 16.23, at: (u, t) => { const a = 0.9 + 0.25 * u; return { pos: [4.2 * Math.sin(a), 0.9, 4.2 * Math.cos(a)], target: [0, 0, 0], fov: 42 } } },
  { from: 16.23, to: 18.97, at: (u) => { const a = -0.6 - 0.25 * u; return { pos: [3.6 * Math.sin(a), -0.6, 3.6 * Math.cos(a)], target: [0, 0.05, 0], fov: 44 } } },
  { from: 18.97, to: 99, at: (u) => mix({ pos: [0.9, 0.7, 4.4], target: [0, 0, 0], fov: 42 }, { pos: [1.3, 1.0, 6.5], target: [0, 0, 0], fov: 42 }, smooth(u * 1.4)) },
]

/** The camera at time t, with a short shake after every impact (bigger for bigger ones). */
export function cameraAt(t: number): Cam & { shot: number } {
  const k = Math.max(0, SHOTS.findIndex((s) => t >= s.from && t < s.to))
  const s = SHOTS[k]
  const c = s.at(Math.min(1, (t - s.from) / Math.max(0.001, Math.min(s.to, IMPACT_SONG.seconds) - s.from)), t)
  let shake = 0
  for (const im of IMPACTS) {
    const a = t - im.t
    if (a >= 0 && a < 1.2) shake += (im.giant ? 0.09 : im === A ? 0.035 : 0.012) * Math.exp(-a * 5)
  }
  const w = (f: number, p: number) => Math.sin(t * f + p) * shake
  return { ...c, pos: add(c.pos, [w(53, 0), w(47, 1.7), w(59, 3.1)]), shot: k }
}

/** The top bar: "WHAT IF:" then, from the giant impact, "Pov:" - like the Short (our own words). */
export function barAt(t: number) {
  return t < GIANT.t + 0.15
    ? { top: 'WHAT IF:', line: current.line }
    : { top: 'Pov:', line: 'Earth Just Went BOOM... 💀' }
}
