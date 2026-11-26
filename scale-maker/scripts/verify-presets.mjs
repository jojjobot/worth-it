// Proves the presets: rankly-default reads into exactly the settings it names, a bad preset sets
// NOTHING, a saved preset reads back to the same settings, and the first/last hold lengths
// really reach the tour (and a narration's stretch still lands on every hold).
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { buildSync } from 'esbuild'
import { presetOf, readPreset } from '../src/lib/presets.ts'
import { parseThings } from '../src/lib/parse.ts'
import { DEFAULT_TOUR, placeRow, planTour } from '../src/lib/layout.ts'

// api.ts imports without file endings (Vite's way), which node cannot follow - so it is bundled first.
const out = path.join(mkdtempSync(path.join(tmpdir(), 'presets-')), 'api.mjs')
buildSync({ entryPoints: [fileURLToPath(new URL('../src/lib/api.ts', import.meta.url))], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
const { DEFAULT_SETTINGS } = await import(pathToFileURL(out).href)

let failed = 0
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failed++ }
const near = (a, b) => Math.abs(a - b) < 1e-9

// 1. rankly-default, as on disk.
const file = JSON.parse(readFileSync(new URL('../presets/rankly-default.json', import.meta.url), 'utf8'))
const before = { ...DEFAULT_SETTINGS, direction: 'ascending', hook: { ...DEFAULT_SETTINGS.hook, titleText: 'OLD VIDEO', question: 'OLD HOOK', opening: 'flyin' } }
const { loaded, problems } = readPreset(file, before)
check(loaded && problems.length === 0, 'rankly-default reads with no problems')
const after = { ...before, ...loaded.patch }
const want = {
  direction: 'descending', holdSeconds: 2, slideHold: 2, firstHoldExtra: 1, lastHold: 5.5,
  backdrop: 'plain', background: '#000000', style: 'punch',
}
for (const [k, v] of Object.entries(want)) check(after[k] === v, `${k} = ${JSON.stringify(v)} (got ${JSON.stringify(after[k])})`)
check(after.hook.opening === 'static', 'opening = static')
check(after.hook.titleText === '' && after.hook.question === '', 'the old video\'s banner and hook line are cleared, to be typed again')
check(after.hook.titleBox && after.hook.hookText, 'banner and hook line switched on')
check(loaded.summary.filter((l) => l.fill).length === 2, 'summary flags both per-video fields to fill in')
check(['Light', 'Size', 'Frames a second'].every((l) => loaded.summary.some((s) => s.label === l && s.note)), 'fixed light / size / fps shown as matching')
check(after.travelSpeed === before.travelSpeed && after.effects === before.effects, 'settings it does not name are left alone')
console.log('\n  summary:'); for (const l of loaded.summary) console.log(`    ${l.label.padEnd(22)} ${l.value}${l.note ? ` - ${l.note}` : ''}`)
console.log(`    left as they were: ${loaded.untouched.join(', ')}\n`)

// 2. A bad preset: nothing is set, and every problem is named.
const bad = readPreset({ ...file, hold: 'two', fps: 60, lightDirection: 'lower-right', hlod: 3 }, before)
check(bad.loaded === null, 'a preset with a bad value sets nothing')
check(bad.problems.length === 4, `four problems named (${bad.problems.map((p) => p.key).join(', ')})`)
check(readPreset({ hold: '2,5 s' }, before).loaded?.patch.holdSeconds === 2.5, '"2,5 s" reads as 2.5 seconds')
check(readPreset({ lastObjectHold: 'same' }, before).loaded?.patch.lastHold === null, '"same" = no separate last hold')

// 3. Save then load: the same settings come back (bar the per-video words).
const mine = { ...after, travelSpeed: 1.5, drift: 30, centreLine: 0.47, hook: { ...after.hook, titleText: 'THIS VIDEO', question: 'THIS HOOK', tease: true } }
const saved = JSON.parse(JSON.stringify(presetOf(mine)))
check(!('paste' in saved.more) && !('music' in saved.more) && !('cameraLooks' in saved.more), 'a saved preset holds no list, sounds or camera styles')
const back = readPreset(saved, DEFAULT_SETTINGS)
const round = { ...DEFAULT_SETTINGS, ...back.loaded.patch }
const same = ['direction', 'holdSeconds', 'firstHoldExtra', 'lastHold', 'backdrop', 'background', 'style', 'travelSpeed', 'drift', 'centreLine'].every((k) => round[k] === mine[k])
check(same && round.hook.tease === true && round.hook.titleText === '', 'saved preset loads back to the same settings, per-video words empty')

// 4. The holds reach the tour.
const { things } = parseThings('A | 100 km | circle\nB | 30 km | circle\nC | 10 km | circle\nD | 3 km | circle')
for (const style of ['travel', 'slide']) {
  const base = { ...DEFAULT_TOUR, style, direction: 'descending', opening: 'static', hold: 2, slideHold: 2, finalShot: false }
  const opts = { ...base, firstExtra: 1, lastHold: 5.5 }
  const row = placeRow(things, {}, {}, {}, { opts, fontSize: 46 })
  const holds = (t) => t.legs.filter((l) => l.kind === 'hold').map((l) => +(l.end - l.start).toFixed(6))
  const plain = planTour(row, base, 46)
  const tour = planTour(row, opts, 46)
  check(JSON.stringify(holds(tour)) === '[3,2,2,5.5]', `${style}: holds 3, 2, 2, 5.5 (got ${holds(tour)})`)
  check(near(tour.total - plain.total, 1 + 3.5), `${style}: the video is 4.5 s longer than with equal holds`)
  const stretched = planTour(row, opts, 46, tour.total + 4)
  check(JSON.stringify(holds(stretched)) === '[4,3,3,6.5]' && near(stretched.total, tour.total + 4), `${style}: a narration 4 s longer adds 1 s to every hold (got ${holds(stretched)})`)
}

// 5. EVERY preset on disk reads with no problems - a broken one is found here, not on the day it is used.
const dir = new URL('../presets/', import.meta.url)
for (const f of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
  let raw = null
  try { raw = JSON.parse(readFileSync(new URL(f, dir), 'utf8')) } catch (e) { check(false, `${f}: not valid JSON (${e.message})`); continue }
  const r = readPreset(raw, DEFAULT_SETTINGS)
  check(r.loaded && r.problems.length === 0, `${f} reads with no problems${r.problems.length ? ` - ${r.problems.map((p) => p.message).join(' / ')}` : ''}`)
}

// 6. The presets POSTED VIDEOS depend on must never change (2026-11-26, the user: a wrong preset went out on a week of
// videos). Their content is pinned here; an edit fails this check. Line endings do not count. Make a NEW preset instead.
const PINNED = {
  'anki-rings-copy.json': '57d28bbe3806334de7e4bcb3db15142818afdaa5602b048bf343a28a2d509f53',
  'anki-rings-copy-card.json': 'c5b7b50e5e68851a0050639312848e65fc1747a763caa609203ef7b695d18d5c',
  'anki-rings-copy-stars.json': 'ea50d868b8a2b1954ff8b36300c9dfe44823f70fb89569d8656573f18958d3fd',
  'anki-rings-copy-short.json': '9ef3e2b94b976be722f5a3417fd762c2732678fb99786852ef6b634c3a12fe52',
}
for (const [f, want] of Object.entries(PINNED)) {
  const got = createHash('sha256').update(readFileSync(new URL(f, dir), 'utf8').replace(/\r\n/g, '\n')).digest('hex')
  check(got === want, `${f} is unchanged (posted videos depend on it)`)
}

console.log(failed ? `\n${failed} FAILED` : '\nall presets checks passed')
process.exit(failed ? 1 : 0)
