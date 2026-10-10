// A plain circle's surface: six kinds taken in turn down the row, the same name always gives the
// same surface (preview == export), different names and kinds differ, and every one comes out
// about equally strong.
import { MOTTLE, SURFACES, mottleSeed, surfaceGreys, surfaceOf, surfaceField } from '../src/lib/mottle.ts'

let bad = 0
const check = (ok, what, extra = '') => { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}${extra ? '  ' + extra : ''}`); if (!ok) bad++ }
const diff = (a, b) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length

check(mottleSeed('Basketball') === mottleSeed('  basketball ') && mottleSeed('Basketball') !== mottleSeed('Basketball 2'), 'the seed is the name (case and spaces aside)')
check(SURFACES.every((s, k) => surfaceOf(k) === s && surfaceOf(k + SURFACES.length) === s) && new Set(SURFACES).size === 6, 'six surfaces, taken in turn down the row')
check(Array.from({ length: 12 }, (_, k) => surfaceOf(k) !== surfaceOf(k + 1)).every(Boolean), 'two neighbours never wear the same surface')

const seed = mottleSeed('Basketball')
const greys = SURFACES.map((k) => surfaceGreys(k, seed))
check(SURFACES.every((k, i) => surfaceGreys(k, seed).every((v, j) => v === greys[i][j])), 'the same name and surface give the same picture, pixel for pixel')
const minKind = Math.min(...SURFACES.flatMap((_, i) => SURFACES.slice(i + 1).map((__, j) => diff(greys[i], greys[i + 1 + j]))))
check(minKind > 15, 'the six surfaces differ from each other', `(closest pair ${minKind.toFixed(1)} grey levels a pixel)`)
const minName = Math.min(...SURFACES.map((k) => diff(surfaceGreys(k, mottleSeed('Mercury')), surfaceGreys(k, mottleSeed('Venus')))))
check(minName > 10, 'different names give different surfaces of the same kind', `(closest ${minName.toFixed(1)})`)

const { inside } = surfaceField('marble', seed)
const stats = greys.map((g) => { const s = g.filter((_, i) => inside[i]).sort(); return { mid: s[s.length >> 1], range: s[Math.floor(s.length * 0.95)] - s[Math.floor(s.length * 0.05)] } })
check(stats.every((s) => Math.abs(s.mid - 128) <= 2), 'centred on middle grey (soft-light leaves the shading where it was)', stats.map((s) => s.mid).join(' '))
check(stats.every((s) => s.range >= 60), 'every surface clearly patterned (5-95% range at least 60 grey levels)', SURFACES.map((k, i) => `${k} ${stats[i].range}`).join(', '))
check(greys.every((g) => g.every((v, i) => inside[i] || v === 128)), 'outside the disc stays middle grey')

const times = SURFACES.map((k) => { const t = performance.now(); surfaceGreys(k, mottleSeed('timing ' + k)); return performance.now() - t })
check(Math.max(...times) < 600, `cheap to make, once per circle (${MOTTLE.size} px a side)`, SURFACES.map((k, i) => `${k} ${times[i].toFixed(0)} ms`).join(', '))
console.log(bad ? `\n${bad} check(s) FAILED` : '\nAll mottle checks passed.')
process.exit(bad ? 1 : 0)
