// Stage 2: every cut (cuts.txt), the frame at each one (cut-frames/), and how still the picture is.
import { mkdirSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { mustRun } from '../tools.mjs'
import { colourFilter } from './metadata.mjs'
import { tinyFrames, coarsen, diff, blendError } from '../frames.mjs'
import { mean, median, t2 } from '../stats.mjs'

// ffmpeg's scene score is 0 (same picture) to 1 (nothing in common). A cut is a
// SPIKE: one frame scoring far above the frames around it. A plain bar alone
// either misses cuts between similar shots or counts fast camera moves, so a
// frame counts when it is the local peak AND either clears the hard bar, or
// clears the soft bar while standing well above EVERY other frame near it.
// Compared with the strongest neighbour, not the average: low-frame-rate footage
// stretched to 30 fps changes picture only every few frames, and against the
// average each of those regular steps looked like a small cut.
export const CUT = {
  hard: 0.3, // over this, always a cut (ffmpeg's usual advice is 0.3-0.4)
  soft: 0.1, // under this, never a cut
  standOut: 2.5, // between the bars: must be this many times the strongest other frame nearby
  around: 12, // frames each side that make up the neighbourhood
  peak: 2, // must be the highest score within this many frames each side
  minFrames: 4, // two cuts closer than this are one transition (a flash, a whip): keep the stronger
}
// A DISSOLVE has no spike for the scene score to find, so it is found another
// way: halfway through one, the picture IS a 50/50 blend of the shot before and
// the shot after. Camera moves, zooms and fast action are not (measured: real
// dissolves 0.11-0.24, a shadow sweeping a desert 0.33, a long zoom never under 0.4).
export const DISSOLVE = {
  spans: [0.25, 0.5, 1], // seconds each side of the middle frame that are tried
  blend: 0.28, // blend error / distance to the nearer end must be under this
  change: 10, // the two ends must differ by at least this (0-255) - a real change of picture
  balance: 0.3, // and the middle must be at least this share of the way from EACH end
  dark: 22, // an end darker than this (0-255) makes it a fade to/from black
}
// When BOTH shots move during the dissolve, the test above fails at full detail.
// On 4x4-averaged frames it passes - but so does a shadow sweeping a desert (0.19).
// So these are only listed as POSSIBLE, never counted (measured: 0.24-0.25 on two
// dissolves between moving handheld shots that the strict test missed).
const POSSIBLE = { block: 4, blend: 0.26 }
// A FLASH (lightning, a white strobe) spikes the scene score like a cut, but the
// shapes in the picture survive it; a cut replaces them. Measured on 2x2-averaged
// tiny frames: 9 real cuts kept 0.24 or less of their shape correlation, 4 lightning
// flashes 0.39-0.79 with a brightness change of 1.7x or more. Only one flash video
// was measured, so a flash is LISTED (with its time) rather than silently dropped.
export const FLASH = { likeness: 0.35, brighter: 1.6 }

function likeness(a, b) {
  let ma = 0, mb = 0
  for (let i = 0; i < a.length; i++) { ma += a[i]; mb += b[i] }
  ma /= a.length
  mb /= b.length
  let s = 0, x = 0, y = 0
  for (let i = 0; i < a.length; i++) {
    const p = a[i] - ma, q = b[i] - mb
    s += p * q; x += p * p; y += q * q
  }
  return { r: s / Math.sqrt(x * y + 1e-9), ratio: Math.max(ma, mb) / Math.max(1, Math.min(ma, mb)) }
}
const STILL = 0.004 // average score under this = the picture is barely moving
const SCAN_WIDTH = 360 // scores are taken on a small copy; it is faster and less noisy

/** Reads ffmpeg's metadata=print and blackdetect lines out of its log. */
function parseLog(log) {
  const frames = []
  const black = []
  let current = null
  for (const line of log.split(/\r?\n/)) {
    let m = line.match(/frame:\s*(\d+)\s+pts:\s*\S+\s+pts_time:\s*([-\d.e]+)/)
    if (m) {
      current = { n: Number(m[1]), t: Number(m[2]), score: 0 }
      frames.push(current)
      continue
    }
    m = line.match(/lavfi\.scene_score=([\d.e-]+)/)
    if (m && current) current.score = Number(m[1])
    m = line.match(/black_start:\s*([\d.]+)\s+black_end:\s*([\d.]+)/)
    if (m) black.push({ start: Number(m[1]), end: Number(m[2]) })
  }
  return { frames, black }
}

/** Picks the cuts out of the per-frame scores. Exported so it can be tuned against a test. */
export function findCuts(frames, rules = CUT) {
  const s = frames.map((f) => f.score)
  const picked = []
  for (let i = 1; i < s.length; i++) {
    if (s[i] < rules.soft) continue
    let isPeak = true
    for (let j = Math.max(1, i - rules.peak); j <= Math.min(s.length - 1, i + rules.peak); j++) {
      if (j !== i && (s[j] > s[i] || (s[j] === s[i] && j < i))) isPeak = false
    }
    if (!isPeak) continue
    const near = []
    for (let j = i - rules.around; j <= i + rules.around; j++) {
      if (j > 0 && j < s.length && Math.abs(j - i) > 1) near.push(s[j])
    }
    const base = near.length ? Math.max(...near) : 0
    const ratio = s[i] / Math.max(base, 0.002)
    if (s[i] >= rules.hard || ratio >= rules.standOut) {
      picked.push({ n: frames[i].n, t: frames[i].t, score: s[i], standsOut: ratio })
    }
  }
  // Merge transitions: strongest first, then drop anything within minFrames of a kept one.
  const kept = []
  for (const c of [...picked].sort((a, b) => b.score - a.score)) {
    if (kept.every((k) => Math.abs(k.n - c.n) >= rules.minFrames)) kept.push(c)
  }
  return kept.sort((a, b) => a.t - b.t)
}

function brightness(f) {
  let s = 0
  for (let i = 0; i < f.length; i++) s += f[i]
  return s / f.length
}

/** Dissolves and fades: [{ n, from, to, kind }] in frame numbers. Exported for testing. */
export function findDissolves(tiny, fps, hardCuts, rules = DISSOLVE) {
  const fr = tiny.frames
  const best = new Map() // frame -> lowest blend ratio seen at it
  for (const span of rules.spans) {
    const K = Math.max(2, Math.round(fps * span))
    for (let i = K; i + K < fr.length; i++) {
      const A = fr[i - K], M = fr[i], B = fr[i + K]
      const ab = diff(A, B)
      if (ab < rules.change) continue
      const am = diff(A, M), mb = diff(M, B)
      if (Math.min(am, mb) < rules.balance * ab) continue
      const r = blendError(A, M, B) / Math.max(1, Math.min(am, mb))
      if (r < rules.blend && r < (best.get(i)?.r ?? Infinity)) best.set(i, { r, K })
    }
  }
  // Runs of neighbouring frames are one transition; its middle is the best-scoring frame.
  const hits = [...best.keys()].sort((a, b) => a - b)
  const events = []
  for (const n of hits) {
    const last = events.at(-1)
    if (last && n - last.to <= Math.round(fps * 0.25)) {
      last.to = n
      if (best.get(n).r < best.get(last.n).r) last.n = n
    } else events.push({ n, from: n, to: n })
  }
  // Widen each run by the window that found it, then merge runs whose windows
  // overlap: a long dissolve can score well at its two ends and less in the middle.
  const merged = []
  for (const e of events) {
    const K = best.get(e.n).K
    const w = { ...e, from: Math.max(0, e.from - K), to: Math.min(fr.length - 1, e.to + K) }
    const last = merged.at(-1)
    if (last && w.from <= last.to) {
      last.to = Math.max(last.to, w.to)
      if (best.get(w.n).r < best.get(last.n).r) last.n = w.n
    } else merged.push(w)
  }
  return merged
    .filter((e) => hardCuts.every((c) => c.n < e.from - 2 || c.n > e.to + 2))
    .map((e) => {
      const before = brightness(fr[e.from])
      const after = brightness(fr[e.to])
      const kind = after < rules.dark && before > after * 2 ? 'fade out' : before < rules.dark && after > before * 2 ? 'fade in' : 'dissolve'
      return { n: e.n, from: e.from, to: e.to, kind, blend: best.get(e.n).r }
    })
}

/** Lengths of the pieces between cuts, including start->first cut and last cut->end. */
export function shotsBetween(cuts, duration) {
  const edges = [0, ...cuts.map((c) => c.t), duration]
  const shots = []
  for (let i = 0; i < edges.length - 1; i++) shots.push({ start: edges[i], end: edges[i + 1], length: edges[i + 1] - edges[i] })
  return shots.filter((s) => s.length > 0)
}

/** Longest run of time where the picture barely changes (a held still, a slow pan over a photo). */
function stillest(frames, fps) {
  const win = Math.max(1, Math.round(fps / 2)) // judged half a second at a time
  let best = null
  let runStart = null
  for (let i = 0; i + win <= frames.length; i += win) {
    const avg = mean(frames.slice(i, i + win).map((f) => f.score))
    const t0 = frames[i].t
    const t1 = frames[Math.min(frames.length - 1, i + win)].t
    if (avg < STILL) {
      if (runStart == null) runStart = t0
      if (!best || t1 - runStart > best.length) best = { start: runStart, end: t1, length: t1 - runStart }
    } else runStart = null
  }
  return best
}

export async function cutsStage({ tools, input, out, analysis }) {
  const meta = analysis.stages.metadataStage?.meta
  if (!meta) throw new Error('Needs stage 1 (metadata) first.')
  const duration = meta.duration

  const graph =
    `[0:v:0]split=2[a][b];` +
    // The two measurements run in SEPARATE branches: chained together, blackdetect
    // changes what select measures (learned the hard way in ranking-maker).
    `[a]scale=${SCAN_WIDTH}:-2,select='gte(scene\\,0)',metadata=print[s];` +
    `[b]blackdetect=d=0.08:pix_th=0.08[k]`
  const r = await mustRun(
    tools.ffmpeg,
    ['-hide_banner', '-nostats', '-v', 'info', '-i', input, '-filter_complex', graph, '-map', '[s]', '-f', 'null', '-', '-map', '[k]', '-f', 'null', '-'],
    'Finding the cuts',
  )
  const { frames, black } = parseLog(r.stderr)
  if (frames.length < 2) throw new Error('Could not read the frames to look for cuts.')

  const fps = meta.video.fps || 30
  const timeOf = (n) => frames[n]?.t ?? n / fps
  const tiny = await tinyFrames(tools, input, meta)
  const shapes = coarsen(tiny, 2)
  const flashes = []
  const hard = findCuts(frames)
    .map((c) => ({ ...c, kind: 'cut' }))
    .filter((c) => {
      const a = shapes.frames[c.n - 1], b = shapes.frames[c.n]
      if (!a || !b) return true
      const k = likeness(a, b)
      if (k.r >= FLASH.likeness && k.ratio >= FLASH.brighter) {
        flashes.push({ t: c.t, likeness: k.r, brighter: k.ratio })
        return false
      }
      return true
    })
  const soft = findDissolves(tiny, fps, hard).map((d) => ({
    n: d.n, t: timeOf(d.n), kind: d.kind, score: 1 - d.blend, from: timeOf(d.from), to: timeOf(d.to),
  }))
  const confirmed = soft.map((s) => ({ n: s.n }))
  const possible = findDissolves(coarsen(tiny, POSSIBLE.block), fps, [...hard, ...confirmed], { ...DISSOLVE, blend: POSSIBLE.blend }).map((d) => ({
    t: timeOf(d.n), from: timeOf(d.from), to: timeOf(d.to), kind: d.kind,
  }))
  // Every change of shot, whichever kind. "Longest stretch with no cut" counts them all.
  const cuts = [...hard, ...soft].sort((a, b) => a.t - b.t)
  const shots = shotsBetween(cuts, duration)
  const lengths = shots.map((s) => s.length)
  const gaps = cuts.slice(1).map((c, i) => c.t - cuts[i].t)
  const longest = shots.reduce((a, b) => (b.length > a.length ? b : a), shots[0])
  const still = stillest(frames, fps)

  // The frame at each cut, full size, named by its time.
  const dir = path.join(out, 'cut-frames')
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir)
  if (cuts.length) {
    const pick = cuts.map((c) => `eq(n\\,${c.n})`).join('+')
    await mustRun(
      tools.ffmpeg,
      ['-v', 'error', '-i', input, '-map', '0:v:0', '-vf', `select='${pick}',${colourFilter(meta.video.colour)}`, '-fps_mode', 'passthrough', path.join(dir, 'tmp-%04d.png')],
      'Saving the frames at the cuts',
    )
    const made = readdirSync(dir).filter((f) => f.startsWith('tmp-')).sort()
    made.forEach((f, i) => {
      const c = cuts[i]
      if (!c) return rmSync(path.join(dir, f))
      c.file = `cut-${String(i + 1).padStart(3, '0')}_${t2(c.t)}s${c.kind === 'cut' ? '' : '_' + c.kind.replace(' ', '-')}.png`
      renameSync(path.join(dir, f), path.join(dir, c.file))
    })
  }

  const stat = (xs) => ({ mean: mean(xs), median: median(xs), min: xs.length ? Math.min(...xs) : null, max: xs.length ? Math.max(...xs) : null })
  const result = {
    cuts: cuts.map((c) => ({ t: c.t, frame: c.n, kind: c.kind, score: c.score, file: c.file, ...(c.from != null ? { from: c.from, to: c.to } : {}) })),
    possibleDissolves: possible,
    flashes,
    hardCuts: hard.length,
    dissolves: soft.length,
    shots,
    gapStats: stat(gaps),
    shotStats: stat(lengths),
    longestNoCut: longest,
    stillest: still,
    blackStretches: black,
    cutsPerSecond: cuts.length / duration,
    firstCut: cuts[0]?.t ?? null,
    // Motion every 0.5 s (average scene score), for the report and the contact sheet.
    motion: halfSecondMotion(frames, duration),
  }

  const L = []
  L.push(`CUTS in ${meta.file}  (${t2(duration)} s)`)
  L.push(`Found with ffmpeg scene detection: a frame counts as a cut when it is a spike that clears`)
  L.push(`${CUT.hard}, or clears ${CUT.soft} while scoring ${CUT.standOut}x anything near it. Flashes and whips`)
  L.push(`closer than ${CUT.minFrames} frames count once. DISSOLVES and FADES have no spike, so they are found`)
  L.push(`separately (the middle frame is a 50/50 blend of the shots either side) and listed at their middle.`)
  L.push(`Every kind counts as a cut in the gaps and statistics below.`)
  L.push('')
  L.push(' #   time (s)   kind       gap since previous cut (s)   frame file')
  cuts.forEach((c, i) => {
    const gap = i === 0 ? `${t2(c.t)} (from the start)` : t2(c.t - cuts[i - 1].t)
    const kind = c.kind + (c.from != null ? ` ${t2(c.from)}-${t2(c.to)}` : '')
    L.push(`${String(i + 1).padStart(3)}   ${t2(c.t).padStart(7)}   ${c.kind.padEnd(9)}  ${gap.padEnd(28)} ${c.file || ''}`)
    if (c.from != null) L.push(`                 (blend runs roughly ${t2(c.from)} -> ${t2(c.to)})`)
  })
  if (!cuts.length) L.push('  (no cuts - this video is one continuous shot)')
  if (flashes.length) {
    L.push('')
    L.push('FLASHES - NOT counted as cuts. The picture jumps in brightness but keeps its shapes (lightning,')
    L.push('a white strobe). Check them on the contact sheet if the video really does cut there:')
    for (const f of flashes) L.push(`        ${t2(f.t).padStart(7)}   (${f.brighter.toFixed(1)}x brightness change, shapes ${(f.likeness * 100).toFixed(0)}% alike)`)
  }
  if (possible.length) {
    L.push('')
    L.push('POSSIBLE dissolves - NOT counted below. They pass a looser test that also fires on a shadow or')
    L.push('light sweeping across one shot; look at these times on the contact sheet to tell:')
    for (const p of possible) L.push(`        ${t2(p.t).padStart(7)}   (${t2(p.from)} -> ${t2(p.to)})`)
  }
  L.push(`      end ${t2(duration).padStart(7)}   ${t2(duration - (cuts.at(-1)?.t ?? 0))} (last cut to the end)`)
  L.push('')
  L.push('SUMMARY')
  L.push(`Total cuts:                ${cuts.length}  (${hard.length} hard cuts, ${soft.length} dissolves/fades; ${cuts.length + 1} shots, one every ${t2(duration / (cuts.length + 1))} s)`)
  L.push(`First cut at:              ${cuts.length ? t2(cuts[0].t) + ' s' : 'never'}`)
  if (gaps.length) {
    L.push(`Gap between cuts - mean:   ${t2(result.gapStats.mean)} s`)
    L.push(`                 - median: ${t2(result.gapStats.median)} s`)
    L.push(`                 - short:  ${t2(result.gapStats.min)} s`)
    L.push(`                 - long:   ${t2(result.gapStats.max)} s`)
  } else L.push('Gap between cuts:          needs two cuts or more')
  L.push(`Shot length (start and end counted too) - mean ${t2(result.shotStats.mean)} s, median ${t2(result.shotStats.median)} s`)
  L.push('')
  L.push(`LONGEST STRETCH WITH NO CUT:  ${t2(longest.length)} s   (${t2(longest.start)} -> ${t2(longest.end)})`)
  L.push('')
  L.push(
    still && still.length >= 0.5
      ? `Longest stretch where the picture barely moves: ${t2(still.length)} s (${t2(still.start)} -> ${t2(still.end)})`
      : 'The picture never holds still for half a second or more.',
  )
  if (black.length) L.push(`Black frames: ${black.map((b) => `${t2(b.start)}-${t2(b.end)}`).join(', ')}`)
  writeFileSync(path.join(out, 'cuts.txt'), L.join('\n') + '\n')

  return {
    ...result,
    summary: [
      `${cuts.length} cuts (${hard.length} hard, ${soft.length} dissolve/fade), first at ${cuts.length ? t2(cuts[0].t) + ' s' : '-'}, median gap ${gaps.length ? t2(result.gapStats.median) + ' s' : '-'}`,
      `Longest stretch with no cut: ${t2(longest.length)} s (${t2(longest.start)} -> ${t2(longest.end)})`,
    ],
  }
}

function halfSecondMotion(frames, duration) {
  const out = []
  for (let t = 0; t < duration; t += 0.5) {
    const xs = frames.filter((f) => f.t >= t && f.t < t + 0.5).map((f) => f.score)
    out.push({ t, motion: xs.length ? mean(xs) : 0 })
  }
  return out
}
