/**
 * The sound-effects test (2026-11-26). `npm run sfx-test -- --slot tennis-ball` (or no --slot = the main window):
 * plans that window's video exactly as the page does, then writes into data/sfx-test/<slot>/ -
 *   1-music-only.wav       the window's music as the export mixes it, no effects
 *   2-music-and-sfx.wav    the same with the effects (what the export would play)
 *   3-sfx-only.wav         the effects alone
 *   4-phone-speaker.wav    2 through a 300 Hz high-pass at 36 dB/octave - roughly a phone speaker
 * and prints every impact measured THROUGH THE PHONE FILTER - the impacts alone, no sub-bass, so nothing else
 * holds the level up: pitch, peak, loudness (strongest 100 ms), attack, length within 30 dB of its peak.
 * The user's test: if the sizes do not grow clearly through the phone filter, the mix is not finished.
 * Writes no video and changes no settings. Needs ffmpeg; does NOT need the engine running.
 */
import { copyFileSync, mkdirSync, readFileSync, rmSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseThings } from '../src/lib/parse.ts'
import { placeRow, planTour, FPS, framesFor } from '../src/lib/layout.ts'
import { tourOf } from '../src/lib/scene.ts'
import { hookOf } from '../src/lib/hook.ts'
import { sfxPlan, sfxOf, SFX } from '../src/lib/sfx.ts'
import { sfxFile, duckExpression } from '../server/sfx.js'
import { mux } from '../server/render.js'
import { findFfmpeg } from '../server/ffmpeg.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const flag = (f) => (process.argv.includes(f) ? process.argv[process.argv.indexOf(f) + 1] : null)
const slot = flag('--slot')
const saved = JSON.parse(readFileSync(path.join(ROOT, 'data', slot ? `settings-${slot}.json` : 'settings.json'), 'utf8'))
const out = path.join(ROOT, 'data', 'sfx-test', slot ?? 'main')
mkdirSync(out, { recursive: true })
const ff = findFfmpeg()
if (!ff.ok) { console.log('ffmpeg not found'); process.exit(1) }
const PHONE = 'highpass=f=300:p=2,highpass=f=300:p=2,highpass=f=300:p=2'

// Planned as the page plans it. The effects are measured switched on, whatever the window says.
const { things } = parseThings(saved.paste)
const opts = tourOf(saved, hookOf(saved.hook))
const row = placeRow(things, {}, {}, {}, { opts, fontSize: saved.fontSize })
const tour = planTour(row, opts, saved.fontSize)
const seconds = framesFor(tour.total) / FPS
const plan = sfxPlan(row, tour, sfxOf({ ...saved.sfx, on: true }), seconds)
const sfx = { file: sfxFile(plan), duck: duckExpression(plan) }
const base = { voice: saved.voice ?? null, whoosh: null, music: saved.music }
console.log(`${slot ?? 'main window'}: ${things.length} objects, ${seconds.toFixed(2)} s, music: ${saved.music?.name ?? 'none'}`)

await mux({ silent: null, out: path.join(out, '1-music-only.wav'), seconds, musicDb: saved.musicDb, sound: { ...base, sfx: null } })
await mux({ silent: null, out: path.join(out, '2-music-and-sfx.wav'), seconds, musicDb: saved.musicDb, sound: { ...base, sfx } })
copyFileSync(sfx.file, path.join(out, '3-sfx-only.wav'))
await mux({ silent: null, out: path.join(out, '4-phone-speaker.wav'), seconds, musicDb: saved.musicDb, phone: true, sound: { ...base, sfx } })

// For measuring only: the impacts alone, through the same filter, and unfiltered.
const hits = sfxFile({ ...plan, layers: { ...plan.layers, whoosh: false, drone: false, sub: false } })
const tmpPhone = path.join(out, 'measure-phone.wav')
const tmpFull = path.join(out, 'measure-full.wav')
spawnSync(ff.ffmpegPath, ['-y', '-v', 'error', '-i', hits, '-af', PHONE, '-ac', '1', tmpPhone])
spawnSync(ff.ffmpegPath, ['-y', '-v', 'error', '-i', hits, '-ac', '1', tmpFull])
const read = (f) => {
  const b = readFileSync(f)
  const d = b.indexOf('data') + 8
  const x = new Float32Array((b.length - d) >> 1)
  for (let i = 0; i < x.length; i++) x[i] = b.readInt16LE(d + i * 2) / 32768
  return x
}
const phone = read(tmpPhone)
const full = read(tmpFull)
rmSync(tmpPhone)
rmSync(tmpFull)
const db = (v) => 20 * Math.log10(Math.max(1e-9, v))
const W = 240 // 5 ms
const env = (x, a, b) => { const e = []; for (let i = a; i + W <= b; i += W) { let s = 0; for (let k = i; k < i + W; k++) s += x[k] * x[k]; e.push(Math.sqrt(s / W)) } return e }
const energy = (x, a, b) => { let s = 0; for (let i = a; i < b; i++) s += x[i] * x[i]; return s }

console.log('\nEvery impact THROUGH THE PHONE FILTER (impacts alone, no sub-bass, 300 Hz high-pass at 36 dB/oct):')
console.log('  #  object                  u     pitch     peak  loudness   attack   length (-30 dB)   kept above 300 Hz')
plan.impacts.forEach((imp, i) => {
  const next = plan.impacts[i + 1]?.at ?? seconds
  const a = Math.max(0, Math.round((imp.at - 0.25) * 48000))
  const b = Math.min(phone.length, Math.round(Math.min(next - 0.25, imp.at + 4) * 48000))
  const e = env(phone, a, b)
  const top = Math.max(...e)
  const peakAt = e.indexOf(top)
  const start = e.findIndex((v) => v >= top * 0.1)
  let end = e.length - 1
  while (end > 0 && e[end] < top * Math.pow(10, -30 / 20)) end--
  let loud = 0
  for (let k = 0; k + 20 <= e.length; k++) { let s2 = 0; for (let j = k; j < k + 20; j++) s2 += e[j] * e[j]; loud = Math.max(loud, Math.sqrt(s2 / 20)) }
  const kept = 10 * Math.log10(energy(phone, a, b) / Math.max(1e-12, energy(full, a, b)))
  const hz = SFX.impact.high * Math.pow(SFX.impact.low / SFX.impact.high, imp.u)
  const name = (row.items[i]?.thing.name ?? '').slice(0, 22)
  console.log(`  ${i + 1}  ${name.padEnd(22)} ${imp.u.toFixed(2)}  ${String(Math.round(hz)).padStart(5)} Hz ${db(top).toFixed(1).padStart(6)} dB ${db(loud).toFixed(1).padStart(6)} dB ${String((peakAt - start) * 5).padStart(6)} ms ${((end - start) * 0.005).toFixed(2).padStart(10)} s ${kept.toFixed(1).padStart(14)} dB`)
})
console.log('\nLoudness of the four files:')
for (const f of ['1-music-only.wav', '2-music-and-sfx.wav', '3-sfx-only.wav', '4-phone-speaker.wav']) {
  const r = spawnSync(ff.ffmpegPath, ['-hide_banner', '-i', path.join(out, f), '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' })
  const sum = r.stderr.slice(r.stderr.lastIndexOf('Summary:'))
  const I = /I:\s+(-?[\d.]+) LUFS/.exec(sum)?.[1]
  const P = /Peak:\s+(-?[\d.]+) dBFS/.exec(sum)?.[1]
  console.log(`  ${f.padEnd(22)} ${I} LUFS, true peak ${P} dBFS`)
}
console.log(`\nFiles in ${out}`)
