// Stage 4: the sound as a picture, with every cut drawn across it (waveform.png).
// Drawn pixel by pixel here; ffmpeg only adds the writing and saves the PNG.
import { existsSync } from 'node:fs'
import path from 'node:path'
import { runBytes } from '../tools.mjs'
import { audioOf, BEAT_STRENGTH, RATE } from '../audio.mjs'

const W = 1800
const H = 720
const L = 70 // room for the panel names
const R = 24
const WAVE = { top: 56, height: 380 }
const HITS = { top: 470, height: 130 }
const AXIS = 612

const C = {
  ground: [13, 13, 20],
  panel: [22, 22, 34],
  grid: [42, 42, 60],
  wave: [56, 200, 255],
  waveCore: [170, 235, 255],
  hit: [190, 120, 255],
  strongHit: [255, 230, 80],
  beat: [110, 110, 140],
  cut: [255, 45, 85],
  dissolve: [255, 176, 0],
  text: [230, 230, 240],
}
const FONT = 'C:/Windows/Fonts/arialbd.ttf'

function canvas() {
  const px = Buffer.alloc(W * H * 3)
  const set = (x, y, c, a = 1) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return
    const i = (y * W + x) * 3
    px[i] = px[i] * (1 - a) + c[0] * a
    px[i + 1] = px[i + 1] * (1 - a) + c[1] * a
    px[i + 2] = px[i + 2] * (1 - a) + c[2] * a
  }
  const rect = (x0, y0, w, h, c, a = 1) => {
    for (let y = Math.max(0, Math.round(y0)); y < Math.min(H, Math.round(y0 + h)); y++)
      for (let x = Math.max(0, Math.round(x0)); x < Math.min(W, Math.round(x0 + w)); x++) set(x, y, c, a)
  }
  return { px, set, rect }
}

/** Seconds between labelled ticks, so there are roughly 10-20 labels. */
function tickStep(duration) {
  return [0.5, 1, 2, 5, 10, 15, 30, 60].find((s) => duration / s <= 20) || 120
}

function esc(text) {
  return String(text).replace(/\\/g, '\\\\').replace(/:/g, '\\:').replace(/'/g, "\u2019").replace(/%/g, '\\%')
}

export const HOOK_SECONDS = 5 // the opening gets a picture of its own, zoomed in

export async function waveformStage({ tools, input, out, analysis }) {
  const meta = analysis.stages.metadataStage.meta
  const a = await audioOf({ tools, input, analysis })
  if (!a) return { made: false, summary: ['No sound in this video - no waveform to draw.'] }
  const total = Math.max(meta.duration, a.start + a.duration)
  await drawWave({ tools, out, meta, a, analysis, from: 0, to: total, file: 'waveform.png', title: `SOUND  ${meta.file}` })
  const hook = total > HOOK_SECONDS * 1.5
  if (hook) {
    await drawWave({ tools, out, meta, a, analysis, from: 0, to: HOOK_SECONDS, file: `waveform-first-${HOOK_SECONDS}s.png`, title: `SOUND - the first ${HOOK_SECONDS} seconds, zoomed in` })
  }
  const cuts = analysis.stages.cutsStage?.cuts || []
  return {
    made: true,
    hookFile: hook ? `waveform-first-${HOOK_SECONDS}s.png` : null,
    summary: [
      `waveform.png - ${cuts.length} cut line${cuts.length === 1 ? '' : 's'}, ${a.onsets.filter((o) => o.strong).length} strong sound hits marked` +
        (hook ? `; waveform-first-${HOOK_SECONDS}s.png zooms in on the opening` : ''),
    ],
  }
}

async function drawWave({ tools, out, meta, a, analysis, from, to, file, title }) {
  const duration = to - from
  const x = (t) => L + ((t - from) / duration) * (W - L - R)
  const { px, set, rect } = canvas()
  rect(0, 0, W, H, C.ground)
  rect(L, WAVE.top, W - L - R, WAVE.height, C.panel)
  rect(L, HITS.top, W - L - R, HITS.height, C.panel)

  const step = tickStep(duration)
  const minor = step / (step >= 5 ? 5 : 2)
  for (let t = Math.ceil(from / minor) * minor; t <= to + 1e-6; t += minor) {
    const major = Math.abs(t / step - Math.round(t / step)) < 1e-6
    rect(x(t), WAVE.top, 1, AXIS - WAVE.top + (major ? 10 : 5), C.grid, major ? 1 : 0.6)
  }
  // Level lines on the waveform: -6 dB and -20 dB (half and a tenth of full scale).
  const mid = WAVE.top + WAVE.height / 2
  for (const g of [0.5, 0.1]) for (const s of [-1, 1]) rect(L, mid + s * g * (WAVE.height / 2), W - L - R, 1, C.grid, 0.8)

  // Waveform: the min..max of the samples under each column, with RMS brighter inside.
  const cols = W - L - R
  for (let cx = 0; cx < cols; cx++) {
    const t0 = from + (cx / cols) * duration - a.start
    const t1 = from + ((cx + 1) / cols) * duration - a.start
    const i0 = Math.max(0, Math.floor(t0 * RATE)), i1 = Math.min(a.peaks.length, Math.ceil(t1 * RATE))
    if (i1 <= i0) continue
    let lo = 0, hi = 0, sq = 0
    for (let i = i0; i < i1; i++) {
      const v = a.peaks[i]
      if (v < lo) lo = v
      if (v > hi) hi = v
      sq += v * v
    }
    const rms = Math.sqrt(sq / (i1 - i0))
    const half = WAVE.height / 2 - 2
    rect(L + cx, mid - Math.min(1, hi) * half, 1, Math.max(1, (Math.min(1, hi) - Math.max(-1, lo)) * half), C.wave)
    rect(L + cx, mid - Math.min(1, rms) * half, 1, Math.max(1, 2 * Math.min(1, rms) * half), C.waveCore)
  }

  // Hits panel: the onset strength as a filled curve, each hit as a tick, strong ones yellow.
  const base = HITS.top + HITS.height - 4
  for (let cx = 0; cx < cols; cx++) {
    const t = from + (cx / cols) * duration
    const f = Math.round(((t - a.start) * RATE - 512) / 256)
    const v = Math.max(0, Math.min(1, a.envelope[f] || 0))
    rect(L + cx, base - v * (HITS.height - 30), 1, v * (HITS.height - 30), C.hit, 0.45)
  }
  const inside = (t) => t >= from - 1e-6 && t <= to + 1e-6
  for (const o of a.onsets.filter((o) => inside(o.t))) rect(x(o.t), o.strong ? HITS.top + 2 : base - 30, o.strong ? 2 : 1, o.strong ? HITS.height - 6 : 30, o.strong ? C.strongHit : C.hit)
  const beat = a.tempo && a.tempo.strength >= BEAT_STRENGTH ? a.tempo : null
  if (beat) for (let t = beat.firstBeat; t < to; t += beat.period) if (t >= from) rect(x(t), HITS.top + 2, 1, 10, C.beat)

  // Cuts last, on top of everything: a solid line through both panels.
  const all = analysis.stages.cutsStage?.cuts || []
  const number = new Map(all.map((c, i) => [c, i + 1]))
  const cuts = all.filter((c) => inside(c.t) || (c.from != null && c.from < to && c.to > from))
  for (const c of cuts) {
    if (c.kind === 'cut') rect(x(c.t) - 1, WAVE.top - 18, 3, AXIS - WAVE.top + 18, C.cut)
    else {
      const x0 = Math.max(L, x(c.from)), x1 = Math.min(W - R, x(c.to))
      rect(x0, WAVE.top, Math.max(2, x1 - x0), AXIS - WAVE.top, C.dissolve, 0.18)
      if (inside(c.t)) for (let y = WAVE.top - 18; y < AXIS; y += 8) rect(x(c.t) - 1, y, 3, 5, C.dissolve)
    }
  }

  // Writing: panel names, time labels, cut numbers, a key.
  const font = existsSync(FONT) ? `fontfile='${FONT.replace(':', '\\:')}':` : ''
  const text = (s, tx, ty, size, colour = 'white') => `drawtext=${font}text='${esc(s)}':x=${Math.round(tx)}:y=${Math.round(ty)}:fontsize=${size}:fontcolor=${colour}`
  const draw = [
    text(title, L, 14, 22),
    text('wave', 12, WAVE.top + 6, 18, '0x9ad8ff'),
    text('hits', 12, HITS.top + 6, 18, '0xc89bff'),
  ]
  for (let t = Math.ceil(from / step) * step; t <= to + 1e-6; t += step) {
    const s = (step < 1 ? t.toFixed(1) : String(Math.round(t))) + 's'
    draw.push(text(s, Math.max(4, x(t) - s.length * 5), AXIS + 16, 20))
  }
  const crowded = cuts.length > (W - L - R) / 22
  cuts.forEach((c, i) => {
    if ((crowded && i % 2) || !inside(c.t)) return
    draw.push(text(String(number.get(c)), x(c.t) + 4, WAVE.top - 20, 15, c.kind === 'cut' ? '0xff2d55' : '0xffb000'))
  })
  const key = [
    ['| hard cut', '0xff2d55'],
    ['| dissolve / fade', '0xffb000'],
    ['| strong sound hit', '0xffe650'],
    ['| sound hit', '0xbe78ff'],
  ]
  if (beat) key.push([`' beat grid ${beat.bpm.toFixed(0)} BPM (estimated)`, '0x8c8cb4'])
  let kx = L
  for (const [k, col] of key) {
    draw.push(text(k, kx, H - 40, 19, col))
    kx += k.length * 10.5 + 28
  }
  draw.push(text(`Cut numbers match cuts.txt. Grid lines on the wave: half and a tenth of full volume.`, L, H - 72, 16, '0x9090a0'))

  await runBytes(
    tools.ffmpeg,
    ['-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${W}x${H}`, '-i', '-', '-vf', draw.join(','), '-frames:v', '1', '-y', path.join(out, file)],
    'Drawing the waveform',
    { stdin: px },
  )
}
