/**
 * The SFX bus, synthesised (step 2a, 2026-11-26). Reads a plan made by src/lib/sfx.ts and writes ONE
 * 48 kHz stereo 16-bit WAV: impacts + whoosh + drone, already mixed, nothing downloaded or bundled - sine
 * oscillators with pitch envelopes, seeded noise through moving filters. The same plan = the same file
 * (cached by its hash in data/sfx), so the page's preview and the export play identical bytes.
 */
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const SFX_DIR = path.join(ROOT, 'data', 'sfx')
const RATE = 48000
/** Bump when the sound changes, so old cached files are not reused. */
const SFX_VERSION = 1

/** Mirrors SFX in src/lib/sfx.ts (the server never imports TS). */
const IMPACT = { high: 1500, low: 55, shortest: 0.09, longest: 1.7, sub: 0.35 }
const DRONE = { high: 98, octaves: 1, fade: 1.5 }
/** The music dip under each impact - mirrors SFX.duck in src/lib/sfx.ts (duckAt, the preview's version). */
const DUCK = { db: -3.5, attack: 0.01, hold: 0.2, release: 0.15 }
/** Each layer's design level (peak-ish, linear) before the bus level. */
const GAIN = { impact: 0.35, whoosh: 0.5, drone: 0.16 }

/** A tiny seeded noise source (xorshift), so a plan always gives the same file. */
function noise(seed) {
  let x = seed >>> 0 || 1
  return () => {
    x ^= x << 13; x >>>= 0
    x ^= x >>> 17
    x ^= x << 5; x >>>= 0
    return (x / 4294967296) * 2 - 1
  }
}

/** One impact into L/R at sample `start`. u = 0 smallest (short high tick) .. 1 biggest (long low boom). */
function impact(L, R, start, u, rnd) {
  const dur = IMPACT.shortest + (IMPACT.longest - IMPACT.shortest) * Math.pow(u, 1.3)
  const n = Math.min(L.length - start, Math.round(dur * RATE))
  const f0 = IMPACT.high * Math.pow(IMPACT.low / IMPACT.high, u)
  const bend = 0.03 + 0.22 * u // the pitch falls from 1.8x to f0 over this long
  const bodyDecay = dur * 0.35
  const clickDecay = 0.006 + 0.09 * u
  // The thump: noise through a one-pole lowpass whose corner falls from bright (small) to dull (big).
  const corner = 9000 * Math.pow(250 / 9000, u)
  const a = 1 - Math.exp((-2 * Math.PI * corner) / RATE)
  const sub = u > IMPACT.sub ? (u - IMPACT.sub) / (1 - IMPACT.sub) : 0
  let ph = 0, ph2 = 0, phs = 0, lp = 0
  for (let i = 0; i < n; i++) {
    const t = i / RATE
    const f = f0 * (1 + 0.8 * Math.exp(-t / bend))
    ph += (2 * Math.PI * f) / RATE
    ph2 += (4 * Math.PI * f) / RATE
    const attack = Math.min(1, t / 0.002)
    const tail = Math.min(1, (n - i) / (0.02 * RATE)) // never cut off with a click
    const body = (Math.sin(ph) + 0.3 * Math.sin(ph2)) * Math.exp(-t / bodyDecay)
    lp += a * (rnd() - lp)
    const click = lp * (2.5 - 1.5 * u) * Math.exp(-t / clickDecay)
    // The sub drop: 55 -> 32 Hz over the impact, only on the big ones.
    const fs = 55 - 23 * Math.min(1, t / dur)
    phs += (2 * Math.PI * fs) / RATE
    const low = sub * 0.9 * Math.sin(phs) * Math.exp(-t / (dur * 0.5))
    const v = GAIN.impact * attack * tail * (body * (0.55 + 0.25 * u) + click + low)
    L[start + i] += v
    R[start + i] += v
  }
}

/** The whoosh: noise through a band-pass that opens and brightens with the camera's speed, panned with it. */
function whoosh(L, R, plan, rnd) {
  const per = RATE / plan.fps
  let low1 = 0, low2 = 0
  let gain = 0, pan = 0
  for (let i = 0; i < L.length; i++) {
    const f = Math.min(plan.speed.length - 1, Math.floor(i / per))
    const g = f + 1 < plan.speed.length ? (i - f * per) / per : 0
    const sp = plan.speed[f] * (1 - g) + (plan.speed[f + 1] ?? 0) * g
    const pn = plan.pan[f] * (1 - g) + (plan.pan[f + 1] ?? 0) * g
    // Smooth the frame-steps (~8 ms) so the filter never zips.
    gain += (Math.pow(sp, 0.8) - gain) * 0.004
    pan += (pn * 0.75 - pan) * 0.002
    if (gain < 1e-4 && sp === 0) { low1 = low2 = 0; continue }
    // Band = difference of two lowpasses; both corners rise with speed (a rushing, rising air sound).
    const hiC = 600 + 4200 * gain, loC = 180 + 900 * gain
    const a1 = 1 - Math.exp((-2 * Math.PI * hiC) / RATE)
    const a2 = 1 - Math.exp((-2 * Math.PI * loC) / RATE)
    const x = rnd()
    low1 += a1 * (x - low1)
    low2 += a2 * (x - low2)
    const v = (low1 - low2) * 2.2 * gain * GAIN.whoosh
    // Equal-power pan.
    const ang = ((pan + 1) / 2) * (Math.PI / 2)
    L[i] += v * Math.cos(ang)
    R[i] += v * Math.sin(ang)
  }
}

/** The drone: a few soft harmonics, two voices a little apart, its pitch falling an octave as the size grows. */
function drone(L, R, plan) {
  const per = RATE / plan.fps
  const fade = DRONE.fade * RATE
  let p1 = 0, p2 = 0, size = plan.size[0] ?? 0
  const harm = [1, 0.5, 0.33, 0.2, 0.12]
  for (let i = 0; i < L.length; i++) {
    const f = Math.min(plan.size.length - 1, Math.floor(i / per))
    size += ((plan.size[f] ?? 0) - size) * 0.0005
    const hz = DRONE.high * Math.pow(2, -DRONE.octaves * size)
    p1 += (2 * Math.PI * hz) / RATE
    p2 += (2 * Math.PI * hz * 1.004) / RATE
    let v = 0
    for (let h = 0; h < harm.length; h++) v += harm[h] * (Math.sin((h + 1) * p1) + Math.sin((h + 1) * p2 + h))
    const env = Math.min(1, i / fade, (L.length - i) / fade)
    const w = v * 0.25 * env * GAIN.drone * (1 + 0.15 * Math.sin((2 * Math.PI * i) / RATE / 7))
    L[i] += w
    R[i] += w * 0.97
  }
}

/** Synthesises the plan into data/sfx/<hash>.wav (cached) and returns that file's path. */
export function sfxFile(plan) {
  const key = createHash('sha1').update(JSON.stringify({ v: SFX_VERSION, IMPACT, DRONE, GAIN, plan })).digest('hex')
  const file = path.join(SFX_DIR, `${key}.wav`)
  if (existsSync(file)) return file
  mkdirSync(SFX_DIR, { recursive: true })
  const n = Math.max(1, Math.round(plan.seconds * RATE))
  const L = new Float32Array(n)
  const R = new Float32Array(n)
  const rnd = noise(0x5eed)
  if (plan.layers.drone) drone(L, R, plan)
  if (plan.layers.whoosh) whoosh(L, R, plan, rnd)
  if (plan.layers.impacts) for (const { at, u } of plan.impacts) if (at >= 0 && at < plan.seconds) impact(L, R, Math.round(at * RATE), u, rnd)
  const bus = Math.pow(10, (plan.level ?? 0) / 20)
  // 16-bit PCM, soft-clipped so a stack of hits never cracks.
  const data = Buffer.alloc(n * 4)
  for (let i = 0; i < n; i++) {
    data.writeInt16LE(Math.round(Math.tanh(L[i] * bus) * 32767), i * 4)
    data.writeInt16LE(Math.round(Math.tanh(R[i] * bus) * 32767), i * 4 + 2)
  }
  const head = Buffer.alloc(44)
  head.write('RIFF', 0); head.writeUInt32LE(36 + data.length, 4); head.write('WAVE', 8)
  head.write('fmt ', 12); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(2, 22)
  head.writeUInt32LE(RATE, 24); head.writeUInt32LE(RATE * 4, 28); head.writeUInt16LE(4, 32); head.writeUInt16LE(16, 34)
  head.write('data', 36); head.writeUInt32LE(data.length, 40)
  writeFileSync(file, Buffer.concat([head, data]))
  return file
}

/** A plan arriving over HTTP: checked before any of it is trusted. */
export function validPlan(p) {
  const nums = (a, max) => Array.isArray(a) && a.length <= max && a.every((x) => typeof x === 'number' && Number.isFinite(x))
  return !!p && typeof p === 'object' &&
    Number.isFinite(p.seconds) && p.seconds > 0 && p.seconds <= 200 && p.fps === 30 &&
    !!p.layers && ['impacts', 'whoosh', 'drone', 'duck'].every((k) => typeof p.layers[k] === 'boolean') &&
    Number.isFinite(p.level) &&
    Array.isArray(p.impacts) && p.impacts.length <= 60 && p.impacts.every((i) => i && Number.isFinite(i.at) && Number.isFinite(i.u)) &&
    nums(p.speed, 6000) && nums(p.pan, 6000) && nums(p.size, 6000)
}

/**
 * The music's dip as an ffmpeg `volume` expression in t (used with eval=frame after asetnsamples, so it is
 * worked out every 5 ms). Built here from the plan's numbers only - never from text the page sent.
 */
export function duckExpression(plan) {
  if (!plan.layers.duck || !plan.layers.impacts || !plan.impacts.length) return null
  const d = DUCK
  const one = (a) => {
    const s = Number(a).toFixed(4)
    return `if(lt(t,${s}-${d.attack}),0,if(lt(t,${s}),1+(t-${s})/${d.attack},if(lte(t,${s}+${d.hold}),1,max(0,1-(t-${s}-${d.hold})/${d.release}))))`
  }
  const deepest = plan.impacts.map((i) => one(i.at)).reduce((a, b) => `max(${a},${b})`)
  return `pow(10,${d.db}*(${deepest})/20)`
}
