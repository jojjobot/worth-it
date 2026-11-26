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
const SFX_VERSION = 3

/** Mirrors SFX in src/lib/sfx.ts (the server never imports TS). */
const IMPACT = { high: 2000, low: 350, shortest: 0.09, longest: 1.7, sub: 0.35, attackMin: 0.0008, attackMax: 0.11, roomMin: 0.1, roomMax: 2.6 }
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

/**
 * One impact, landing ON the arrival `at` (a slow attack starts before it). u = 0 smallest .. 1 biggest.
 * Retuned 2026-11-26 for PHONE SPEAKERS (down ~6 dB by 500-700 Hz, gone under 200): everything that says
 * "how big" sits above 300 Hz and is carried four ways at once, so size still reads with the lows cut -
 *   pitch    2,000 Hz -> 350 Hz on the log of the size,
 *   length   0.09 s -> 1.7 s,
 *   attack   an instant click -> a 0.11 s swell (a slow attack reads as mass),
 *   room     dry -> a long, roomy reverb tail (a big object sounds like it is in a big space).
 * The sub-bass drop is a BONUS layer on its own switch: headphones only, it carries nothing the rest does not.
 */
function impact(L, R, at, u, rnd, withSub) {
  const dur = IMPACT.shortest + (IMPACT.longest - IMPACT.shortest) * Math.pow(u, 1.3)
  const atk = IMPACT.attackMin + (IMPACT.attackMax - IMPACT.attackMin) * Math.pow(u, 1.5)
  const f0 = IMPACT.high * Math.pow(IMPACT.low / IMPACT.high, u)
  const bend = 0.02 + 0.12 * u // the pitch falls from 1.5x to f0 over this long
  const bodyDecay = dur * 0.35
  // The noise layer is a BAND that never sinks under ~400 Hz: bright crack (small) -> dull thud (big).
  const hiC = 9000 * Math.pow(2600 / 9000, u), loC = 1500 * Math.pow(420 / 1500, u)
  const aHi = 1 - Math.exp((-2 * Math.PI * hiC) / RATE), aLo = 1 - Math.exp((-2 * Math.PI * loC) / RATE)
  const noiseDecay = 0.008 + 0.16 * u
  const room = IMPACT.roomMin + (IMPACT.roomMax - IMPACT.roomMin) * Math.pow(u, 1.2)
  const wet = 0.1 + 0.5 * u
  const nA = Math.round(atk * RATE)
  const nDry = nA + Math.round(dur * RATE)
  const n = nDry + Math.round(room * 1.1 * RATE)
  const dry = new Float32Array(n)
  const sub = new Float32Array(withSub && u > IMPACT.sub ? nDry : 0)
  let ph = 0, ph2 = 0, phs = 0, l1 = 0, l2 = 0
  for (let i = 0; i < nDry; i++) {
    const t = (i - nA) / RATE // 0 = the arrival
    // Attack: a raised-sine swell into the hit (an instant step for the smallest).
    const rise = t >= 0 ? 1 : Math.pow(Math.sin(((i / Math.max(1, nA)) * Math.PI) / 2), 2)
    const tt = Math.max(0, t)
    const tail = Math.min(1, (nDry - i) / (0.02 * RATE)) // never cut off with a click
    const f = f0 * (1 + 0.5 * Math.exp(-tt / bend))
    ph += (2 * Math.PI * f) / RATE
    ph2 += (2 * Math.PI * f * 2.01) / RATE
    const body = (Math.sin(ph) + 0.35 * Math.sin(ph2)) * Math.exp(-tt / bodyDecay)
    const x = rnd()
    l1 += aHi * (x - l1)
    l2 += aLo * (x - l2)
    const band = (l1 - l2) * 2.2 * Math.exp(-tt / noiseDecay)
    dry[i] = rise * tail * (body * 0.8 + band * (1.1 - 0.4 * u))
    if (sub.length) {
      // The sub drop (55 -> 32 Hz): felt on headphones, silent on a phone - and it says nothing new.
      const fs = 55 - 23 * Math.min(1, tt / dur)
      phs += (2 * Math.PI * fs) / RATE
      sub[i] = rise * tail * ((u - IMPACT.sub) / (1 - IMPACT.sub)) * 0.9 * Math.sin(phs) * Math.exp(-tt / (dur * 0.5))
    }
  }
  const [wl, wr] = reverb(dry, room, 0.6 + 0.8 * u)
  // Louder with size, so the biggest is the HARDEST hit on a phone too. Measured through the 300 Hz filter
  // without it the Sun came out 2.7 dB softer than Earth; this lift (dB = 9u^2 - 4.5u) makes the loudness rise.
  const lift = Math.pow(10, (9 * u * u - 4.5 * u) / 20)
  const start = Math.round(at * RATE) - nA
  for (let i = 0; i < n; i++) {
    const k = start + i
    if (k < 0 || k >= L.length) continue
    const d = dry[i] * (1 - 0.35 * u) + (i < sub.length ? sub[i] : 0)
    L[k] += GAIN.impact * lift * (d + wet * wl[i])
    R[k] += GAIN.impact * lift * (d + wet * wr[i])
  }
}

/**
 * A small Schroeder reverb (4 feedback combs + 2 all-passes per side, the two sides a little apart for width).
 * `rt` = seconds for the tail to fall 60 dB; `size` stretches the delays - a bigger room.
 */
function reverb(x, rt, size) {
  const side = (combs) => {
    const out = new Float32Array(x.length)
    for (const ms of combs) {
      const d = Math.max(1, Math.round((ms * size * RATE) / 1000))
      const g = Math.pow(10, (-3 * d) / (RATE * Math.max(0.02, rt)))
      const buf = new Float32Array(d)
      let p = 0, damp = 0
      for (let i = 0; i < x.length; i++) {
        const y = buf[p]
        damp = y * 0.7 + damp * 0.3 // a little high-cut in the loop: the tail darkens as it dies, like a real room
        buf[p] = x[i] + damp * g
        p = (p + 1) % d
        out[i] += y * 0.25
      }
    }
    for (const ms of [5.0, 1.7]) {
      const d = Math.round((ms * RATE) / 1000)
      const buf = new Float32Array(d)
      let p = 0
      for (let i = 0; i < out.length; i++) {
        const bb = buf[p]
        const v = out[i] + bb * 0.5
        buf[p] = v
        out[i] = bb - v * 0.5
        p = (p + 1) % d
      }
    }
    return out
  }
  return [side([29.7, 37.1, 41.1, 43.7]), side([30.9, 35.9, 40.3, 45.1])]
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
    const hiC = 900 + 4200 * gain, loC = 380 + 900 * gain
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
  if (plan.layers.impacts) for (const { at, u } of plan.impacts) if (at >= 0 && at < plan.seconds) impact(L, R, at, u, rnd, plan.layers.sub !== false)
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
    !!p.layers && ['impacts', 'whoosh', 'drone', 'duck'].every((k) => typeof p.layers[k] === 'boolean') && (p.layers.sub === undefined || typeof p.layers.sub === 'boolean') &&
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
