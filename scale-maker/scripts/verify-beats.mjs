// npm run verify:beats - the beat list edits: grid from a tempo, x2, /2, half-beat shift, nudge, tidy.
import { doubled, gridFrom, halved, nudged, shiftedHalf, tidy, typicalGap, withBeat, without } from '../src/lib/beats.ts'

let failed = 0
const check = (what, ok, got) => {
  if (ok) console.log('  ok   ' + what)
  else { failed++; console.log('  FAIL ' + what + '\n       got: ' + JSON.stringify(got)) }
}
const near = (a, b) => Math.abs(a - b) < 1e-3

const g = gridFrom(120, 1.25, 10)
check('120 BPM is a beat every 0.5 s', g.slice(1).every((t, i) => near(t - g[i], 0.5)), g)
check('the grid reaches back before the first beat found (1.25 -> 0.25)', near(g[0], 0.25), g.slice(0, 3))
check('and stops at the end of the track', g.at(-1) <= 10 && g.at(-1) > 9.5, g.at(-1))
check('no tempo, no beats', gridFrom(0, 0, 10).length === 0)

check('x2 puts a beat halfway between each pair', JSON.stringify(doubled([0, 1, 2])) === '[0,0.5,1,1.5,2]', doubled([0, 1, 2]))
check('/2 keeps every other beat', JSON.stringify(halved([0, 1, 2, 3, 4])) === '[0,2,4]', halved([0, 1, 2, 3, 4]))
check('half a beat later', JSON.stringify(shiftedHalf([0, 1, 2], 10)) === '[0.5,1.5,2.5]', shiftedHalf([0, 1, 2], 10))
check('the typical gap ignores one odd tap', near(typicalGap([0, 0.5, 1, 1.5, 3.5, 4]), 0.5), typicalGap([0, 0.5, 1, 1.5, 3.5, 4]))

check('tidy sorts and drops a double tap', JSON.stringify(tidy([2, 1, 1.02, 3])) === '[1,2,3]', tidy([2, 1, 1.02, 3]))
check('tidy drops anything past the end of the track', JSON.stringify(tidy([1, 5, 12], 10)) === '[1,5]')
check('nudge moves one beat', JSON.stringify(nudged([1, 2, 3], 1, 0.01)) === '[1,2.01,3]', nudged([1, 2, 3], 1, 0.01))
check('a nudge past a neighbour re-sorts', JSON.stringify(nudged([1, 2, 3], 0, 1.5)) === '[2,2.5,3]', nudged([1, 2, 3], 0, 1.5))
check('add and remove', JSON.stringify(without(withBeat([1, 3], 2), 0)) === '[2,3]')

console.log(failed ? `\n${failed} check(s) FAILED` : '\nAll beat checks passed.')
process.exit(failed ? 1 : 0)
