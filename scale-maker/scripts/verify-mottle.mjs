// A plain circle's mottling: the same name always gives the same surface (preview == export),
// different names differ, and every name comes out about equally mottled.
import { MOTTLE, mottleField, mottleGreys, mottleSeed } from '../src/lib/mottle.ts'

let bad = 0
const check = (ok, what, extra = '') => { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}${extra ? '  ' + extra : ''}`); if (!ok) bad++ }
const names = ['Basketball', 'FAST telescope dish', 'Olympus Mons', 'Mercury', 'Venus', 'Earth']
const greys = names.map((n) => mottleGreys(mottleField(mottleSeed(n))))

check(mottleSeed('Basketball') === mottleSeed('  basketball ') && mottleSeed('Basketball') !== mottleSeed('Basketball 2'), 'the seed is the name (case and spaces aside)')
const again = mottleGreys(mottleField(mottleSeed('Basketball')))
check(again.every((v, i) => v === greys[0][i]), 'the same name gives the same surface, pixel for pixel')
const diff = (a, b) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length
const minDiff = Math.min(...names.flatMap((_, i) => names.slice(i + 1).map((__, j) => diff(greys[i], greys[i + 1 + j]))))
check(minDiff > 20, 'different names give different surfaces', `(closest pair differs by ${minDiff.toFixed(1)} grey levels a pixel)`)
const spread = greys.map((g) => { const s = [...g].sort((a, b) => a - b); return { mid: s[s.length >> 1], range: s[Math.floor(s.length * 0.95)] - s[Math.floor(s.length * 0.05)] } })
check(spread.every((s) => Math.abs(s.mid - 128) <= 1), 'centred on middle grey (soft-light leaves the shading where it was)', spread.map((s) => s.mid).join(' '))
check(spread.every((s) => Math.abs(s.range - 180) <= 3), 'every name about equally mottled (5-95% range ~180)', spread.map((s) => s.range).join(' '))
const t = performance.now()
for (let i = 0; i < 10; i++) mottleField(mottleSeed('timing ' + i))
const ms = (performance.now() - t) / 10
check(ms < 150, `cheap to make (${ms.toFixed(1)} ms a circle, ${MOTTLE.size} px a side, once per name)`)
console.log(bad ? `\n${bad} check(s) FAILED` : '\nAll mottle checks passed.')
process.exit(bad ? 1 : 0)
