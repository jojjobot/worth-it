// The sound, decoded once and measured: level, sound hits (onsets), tempo, start and end.
// Plain JavaScript on samples ffmpeg hands over - no Python needed for any of it.
import { runBytes, run } from './tools.mjs'
import { dB, median, mean } from './stats.mjs'

export const RATE = 22050
export const HOP = 256 // ~11.6 ms between analysis frames
const WIN = 1024

export const ONSET = {
  // librosa's defaults, which are well tested on music: a hit is the highest point
  // within 30 ms and stands `delta` above the average of the 100 ms around it.
  preMax: 0.03,
  postMax: 0.03,
  avg: 0.1,
  delta: 0.07,
  wait: 0.05, // two hits closer than this are one
  strongDb: 8, // a "strong" hit: the sound gets this much louder within ~50 ms
}
export const SILENCE_DB = -50 // RMS under this is silence
export const ALIGN_MS = 50 // a cut this close to a hit counts as landing on it
// Under a voice there are ~6 hits a second, so a cut lands within 50 ms of SOME
// hit half the time by luck (measured: 54% on a narrated Short). Alignment is
// therefore judged against STRONG hits only, and always against chance.
export const BEAT_STRENGTH = 5 // tempo is only reported when its repeat stands this far above the rest (measured: beat 6.4-8.4, none 1.4-3.4)

function fft(re, im) {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) {
      ;[re[i], re[j]] = [re[j], re[i]]
      ;[im[i], im[j]] = [im[j], im[i]]
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len
    const wr = Math.cos(ang), wi = Math.sin(ang)
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2
        const xr = re[b] * cr - im[b] * ci
        const xi = re[b] * ci + im[b] * cr
        re[b] = re[a] - xr; im[b] = im[a] - xi
        re[a] += xr; im[a] += xi
        const nr = cr * wr - ci * wi
        ci = cr * wi + ci * wr
        cr = nr
      }
    }
  }
}

/** Mono samples at RATE, plus where they start on the video's clock. */
async function decode(tools, input, meta) {
  const bytes = await runBytes(
    tools.ffmpeg,
    ['-v', 'error', '-i', input, '-map', '0:a:0', '-ac', '1', '-ar', String(RATE), '-f', 'f32le', '-'],
    'Reading the sound',
  )
  const samples = new Float32Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.length / 4))
  return { samples: Float32Array.from(samples), start: meta.audio?.startTime || 0 }
}

const MELS = 64

/** Triangular filters spaced on the mel scale - equal weight per band of HEARING, not per bin. */
function melBank(bins) {
  const mel = (f) => 2595 * Math.log10(1 + f / 700)
  const hz = (m) => 700 * (10 ** (m / 2595) - 1)
  const top = mel(RATE / 2)
  const edges = Array.from({ length: MELS + 2 }, (_, i) => (hz((top * i) / (MELS + 1)) * WIN) / RATE)
  return Array.from({ length: MELS }, (_, b) => {
    const [lo, mid, hi] = [edges[b], edges[b + 1], edges[b + 2]]
    const w = []
    for (let k = Math.floor(lo); k <= Math.ceil(hi) && k < bins; k++) {
      const v = k < mid ? (k - lo) / (mid - lo || 1) : (hi - k) / (hi - mid || 1)
      if (v > 0) w.push([k, v])
    }
    return w
  })
}

/**
 * Onset strength the way librosa works it out: mel-band power in dB (floored 80 dB
 * under the loudest), and for each frame the average RISE over all bands. A plain
 * flux over FFT bins let high-frequency hiss (most of the bins) drown out the drums.
 */
function onsetEnvelope(x) {
  const frames = Math.max(0, Math.floor((x.length - WIN) / HOP) + 1)
  const hann = new Float64Array(WIN).map((_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / WIN))
  const bins = WIN / 2 + 1
  const bank = melBank(bins)
  const S = new Float32Array(frames * MELS)
  const re = new Float64Array(WIN), im = new Float64Array(WIN)
  const power = new Float64Array(bins)
  let loudest = -Infinity
  for (let f = 0; f < frames; f++) {
    const o = f * HOP
    for (let i = 0; i < WIN; i++) { re[i] = x[o + i] * hann[i]; im[i] = 0 }
    fft(re, im)
    for (let k = 0; k < bins; k++) power[k] = re[k] * re[k] + im[k] * im[k]
    for (let b = 0; b < MELS; b++) {
      let p = 0
      for (const [k, w] of bank[b]) p += power[k] * w
      const v = 10 * Math.log10(Math.max(1e-10, p))
      S[f * MELS + b] = v
      if (v > loudest) loudest = v
    }
  }
  // Loudness jumps: dB over a 23 ms window centred where the mel frame is, against
  // the quietest of the 4 frames (~46 ms) before. The band measure above dilutes a
  // low thump in a hissy track; a jump in plain loudness does not.
  const level = new Float32Array(frames)
  for (let f = 0; f < frames; f++) {
    let s = 0
    const o = f * HOP + WIN / 4
    for (let i = 0; i < WIN / 2; i++) s += x[o + i] * x[o + i]
    level[f] = Math.max(-70, 10 * Math.log10(s / (WIN / 2) + 1e-12))
  }
  const jump = new Float32Array(frames)
  for (let f = 1; f < frames; f++) {
    let low = Infinity
    for (let j = Math.max(0, f - 4); j < f; j++) low = Math.min(low, level[j])
    jump[f] = Math.max(0, level[f] - low)
  }
  const floor = loudest - 80
  const env = new Float32Array(frames)
  for (let f = 1; f < frames; f++) {
    let rise = 0
    for (let b = 0; b < MELS; b++) {
      const d = Math.max(floor, S[f * MELS + b]) - Math.max(floor, S[(f - 1) * MELS + b])
      if (d > 0) rise += d
    }
    env[f] = rise / MELS
  }
  // Both measures on one 0-1-ish scale, added: a hit is whatever either one sees.
  const p99 = (a) => [...a].sort((p, q) => p - q)[Math.floor(a.length * 0.99)] || 1
  const fe = p99(env), fj = p99(jump)
  const bands = env.map((v) => v / fe) // librosa's measure alone: the tempo is read from this
  for (let f = 0; f < frames; f++) env[f] = env[f] / fe + jump[f] / fj
  return { env, jump, bands, level }
}

function pickOnsets(env, jump, level) {
  const fr = RATE / HOP
  const top = [...env].sort((a, b) => a - b)[Math.floor(env.length * 0.99)] || 1
  const e = env.map((v) => v / top)
  const pre = Math.round(ONSET.preMax * fr), post = Math.round(ONSET.postMax * fr)
  const avg = Math.round(ONSET.avg * fr), wait = Math.round(ONSET.wait * fr)
  const out = []
  let last = -Infinity
  for (let i = 0; i < e.length; i++) {
    let isMax = true
    for (let j = Math.max(0, i - pre); j <= Math.min(e.length - 1, i + post); j++) if (e[j] > e[i]) { isMax = false; break }
    if (!isMax) continue
    let s = 0, n = 0
    for (let j = Math.max(0, i - avg); j <= Math.min(e.length - 1, i + avg); j++) { s += e[j]; n++ }
    if (e[i] < s / n + ONSET.delta) continue
    if (i - last < wait) continue
    // A flicker in the hiss before anything plays is not a hit.
    let loud = -Infinity
    for (let j = i; j <= Math.min(level.length - 1, i + 3); j++) loud = Math.max(loud, level[j])
    if (loud < SILENCE_DB) continue
    out.push({ frame: i, strength: e[i] })
    last = i
  }
  // Strong = the sound gets STRONG_DB louder within ~50 ms. Measured in dB, so a quiet
  // intro and a loud chorus are judged alike (judged against the loudest hit in the
  // whole video, a soft opening had none at all).
  return {
    onsets: out.map((o) => {
      let rise = 0
      for (let j = Math.max(0, o.frame - 2); j <= Math.min(jump.length - 1, o.frame + 2); j++) rise = Math.max(rise, jump[j])
      return { ...o, rise, strong: rise >= ONSET.strongDb }
    }),
    norm: e,
  }
}

/** Tempo from how the onset envelope repeats, weighted towards ~120 BPM like librosa. */
function tempoOf(norm) {
  const fr = RATE / HOP
  const m = mean(norm) || 0
  const e = norm.map((v) => v - m)
  const lag = (bpm) => (60 * fr) / bpm
  let best = null
  const scores = []
  for (let L = Math.floor(lag(200)); L <= Math.ceil(lag(55)); L++) {
    let s = 0
    for (let i = L; i < e.length; i++) s += e[i] * e[i - L]
    s /= e.length - L
    const bpm = (60 * fr) / L
    const prior = Math.exp(-0.5 * Math.log2(bpm / 120) ** 2)
    scores.push(s)
    if (!best || s * prior > best.w) best = { w: s * prior, raw: s, L, bpm }
  }
  if (!best || best.raw <= 0) return null
  // Confidence: how far the winning lag stands above the typical lag.
  const typical = median(scores.map(Math.abs)) || 1e-9
  const strength = best.raw / typical
  // Phase: the offset whose grid collects the most onset energy.
  let phase = 0, bestSum = -Infinity
  for (let p = 0; p < best.L; p++) {
    let s = 0
    for (let i = p; i < norm.length; i += best.L) s += norm[Math.round(i)] || 0
    if (s > bestSum) { bestSum = s; phase = p }
  }
  return { bpm: best.bpm, strength, period: best.L / fr, firstBeat: phase / fr }
}

/** RMS level in dBFS per window of `sec` seconds. */
function levels(x, sec) {
  const n = Math.max(1, Math.round(sec * RATE))
  const out = []
  for (let o = 0; o < x.length; o += n) {
    let s = 0
    const end = Math.min(x.length, o + n)
    for (let i = o; i < end; i++) s += x[i] * x[i]
    out.push(dB(Math.sqrt(s / Math.max(1, end - o))))
  }
  return out
}

function startOf(lv10, start) {
  const first = lv10.findIndex((v) => v > SILENCE_DB)
  if (first < 0) return null
  const t = start + first * 0.01
  // "Full level" = the median of the first 3 s that are not silent, less 6 dB.
  const early = lv10.slice(first, first + 300).filter((v) => v > SILENCE_DB)
  const target = (median(early) ?? 0) - 6
  const reach = lv10.findIndex((v, i) => i >= first && v >= target)
  const rise = reach < 0 ? 0 : (reach - first) * 0.01
  return { t, rise, fadeIn: rise >= 0.3 }
}

function endOf(lv10, start) {
  const n = lv10.length
  const end = start + n * 0.01
  const lastLoud = lv10.findLastIndex((v) => v > SILENCE_DB)
  if (lastLoud < 0) return null
  const tail = lv10.slice(Math.max(0, n - 5)) // the last 50 ms
  const tailLevel = Math.max(...tail)
  const before = median(lv10.slice(Math.max(0, lastLoud - 300), Math.max(1, lastLoud - 150))) ?? tailLevel
  // A fade: a steady slide down over more than 0.4 s into quiet.
  let fade = null
  if (tailLevel < before - 12) {
    let i = lastLoud
    while (i > 0 && lv10[i - 1] <= lv10[i] + 3 && lv10[i - 1] < before - 3) i--
    const length = (lastLoud - i) * 0.01
    if (length >= 0.4) fade = { from: start + i * 0.01, length }
  }
  return {
    end,
    lastSound: start + lastLoud * 0.01,
    silentTail: end - (start + (lastLoud + 1) * 0.01),
    tailLevel,
    kind: fade ? 'fade' : tailLevel > -30 ? 'hard cut' : tailLevel > SILENCE_DB ? 'quick drop' : 'silence',
    fade,
  }
}

/** Integrated loudness, range, true peak, and momentary loudness every 0.1 s (ffmpeg's ebur128). */
async function loudness(tools, input) {
  const r = await run(tools.ffmpeg, ['-hide_banner', '-nostats', '-v', 'info', '-i', input, '-map', '0:a:0', '-af', 'ebur128=peak=true', '-f', 'null', '-'])
  const curve = []
  for (const m of r.stderr.matchAll(/t:\s*([\d.]+)\s+TARGET:[^M]*M:\s*([-\d.]+)/g)) curve.push({ t: Number(m[1]), M: Number(m[2]) })
  const summary = r.stderr.slice(r.stderr.lastIndexOf('Summary:'))
  const num = (re) => Number(summary.match(re)?.[1] ?? NaN)
  return {
    integrated: num(/I:\s*([-\d.]+) LUFS/),
    range: num(/LRA:\s*([-\d.]+) LU/),
    truePeak: num(/Peak:\s*([-\d.]+) dBFS/),
    curve,
  }
}

/** Stretches of half a second or more under SILENCE_DB. */
function silences(lv10, start) {
  const out = []
  let from = null
  for (let i = 0; i <= lv10.length; i++) {
    const quiet = i < lv10.length && lv10[i] <= SILENCE_DB
    if (quiet && from == null) from = i
    if (!quiet && from != null) {
      if (i - from >= 50) out.push({ from: start + from * 0.01, to: start + i * 0.01 })
      from = null
    }
  }
  return out
}

const cache = new WeakMap()

/** Everything measured about the sound, worked out once per run. Null for a silent video. */
export async function audioOf({ tools, input, analysis }) {
  if (cache.has(analysis)) return cache.get(analysis)
  const meta = analysis.stages.metadataStage.meta
  if (!meta.audio) {
    cache.set(analysis, null)
    return null
  }
  const { samples, start } = await decode(tools, input, meta)
  const { env, jump, bands, level } = onsetEnvelope(samples)
  const { onsets, norm } = pickOnsets(env, jump, level)
  const fr = RATE / HOP
  const lv10 = levels(samples, 0.01)
  const timeOfFrame = (f) => start + (f * HOP + WIN / 2) / RATE
  const a = {
    duration: samples.length / RATE,
    start,
    peaks: samples, // for the waveform picture
    envelope: norm,
    envelopeTime: (i) => timeOfFrame(i),
    onsets: onsets.map((o) => ({ t: timeOfFrame(o.frame), strength: o.strength, rise: o.rise, strong: o.strong })),
    tempo: tempoOf(bands),
    level250: levels(samples, 0.25),
    first: startOf(lv10, start),
    last: endOf(lv10, start),
    loud: await loudness(tools, input),
    silences: silences(lv10, start),
    framesPerSecond: fr,
  }
  if (a.tempo) a.tempo.firstBeat += start + WIN / 2 / RATE
  cache.set(analysis, a)
  return a
}

/** How many cuts land on a sound hit, against how many would by pure chance. */
export function cutAlignment(cuts, onsets, duration) {
  const tol = ALIGN_MS / 1000
  const hits = onsets.map((o) => o.t)
  const near = (t) => hits.some((h) => Math.abs(h - t) <= tol)
  const nearest = (t) => hits.reduce((b, h) => (Math.abs(h - t) < Math.abs(b) ? h - t : b), Infinity)
  const landed = cuts.filter((c) => near(c.t))
  // Chance: the share of ALL moments in the video that sit within tol of a hit.
  let covered = 0
  const steps = Math.max(1, Math.round(duration * 1000))
  for (let i = 0; i < steps; i++) if (near((i / steps) * duration)) covered++
  const chance = covered / steps
  // Probability of landing at least this many by chance (binomial tail).
  const n = cuts.length, k = landed.length
  let p = 0
  const logC = (a, b) => { let s = 0; for (let i = 1; i <= b; i++) s += Math.log((a - b + i) / i); return s }
  for (let j = k; j <= n; j++) p += Math.exp(logC(n, j) + j * Math.log(chance || 1e-12) + (n - j) * Math.log(1 - chance || 1e-12))
  return {
    cuts: n,
    landed: k,
    chance,
    pByChance: n ? Math.min(1, p) : null,
    offsets: cuts.map((c) => ({ t: c.t, nearestHit: Number.isFinite(nearest(c.t)) ? nearest(c.t) : null })),
  }
}
