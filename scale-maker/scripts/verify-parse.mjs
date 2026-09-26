// npm run verify:parse - every way a line can be written, and every way it can go wrong.
// Node 22.6+ runs the .ts file directly (types are stripped), so this tests the real parser.
import { parseThings, readSize } from '../src/lib/parse.ts'

let failed = 0
const check = (what, ok, got) => {
  if (ok) console.log('  ok   ' + what)
  else { failed++; console.log('  FAIL ' + what + '\n       got: ' + JSON.stringify(got)) }
}

// --- sizes -----------------------------------------------------------------------------
const sizes = [
  ['30', 30], ['30m', 30], ['30 m', 30], ['30 metres', 30], ['30 meters', 30], ['30 Metres tall', 30],
  ['8,849', 8849], ['8,849 m', 8849], ['10 994', 10994], ['1.8', 1.8], ['1,8', 1.8], ['8.849,5', 8849.5],
  ['8,849.5', 8849.5], ['1.000.000', 1000000], ['~93', 93], ['about 330 m', 330], ['8.8 km', 8800],
  ['180 cm', 1.8], ['6 ft', 1.8288], ["6'", 1.8288], ['0.5 mm', 0.0005], ['30m.', 30],
]
for (const [text, want] of sizes) {
  const r = readSize(text)
  check(`size "${text}" -> ${want}`, r.ok && Math.abs(r.metres - want) < 1e-9, r)
}
for (const text of ['', 'thirty', '30 elephants', '0', '-5', '1,2,3', '1.2.3', 'm']) {
  const r = readSize(text)
  check(`size "${text}" is refused with a sentence`, !r.ok && r.message.length > 10, r)
}

// --- the example from the brief --------------------------------------------------------
const brief = `Human | 1.8
Bus | 12
Blue whale | 30
Statue of Liberty | 93
Eiffel Tower | 330
Burj Khalifa | 828`
let r = parseThings(brief)
check('brief: six objects, no problems', r.things.length === 6 && r.problems.length === 0, r)
check('brief: slug is blue-whale', r.things[2].slug === 'blue-whale', r.things[2])

// --- sorting, mixed separators, blank lines, spaces ------------------------------------
r = parseThings(`
   Burj Khalifa ,   828 m

Human|1.8
	- Blue whale	30 metres
Washington, D.C. Monument, 169
Mount Everest | 8,849
`)
check('mixed: five objects read', r.things.length === 5 && r.problems.length === 0, r)
check('mixed: sorted smallest first', r.things.map((t) => t.name).join(',') ===
  'Human,Blue whale,Washington, D.C. Monument,Burj Khalifa,Mount Everest', r.things.map((t) => t.name))
check('mixed: line numbers counted on the paste as written', r.things[0].line === 4 && r.things[3].line === 2, r.things)

// --- problems name the line and never skip quietly --------------------------------------
r = parseThings(`Human | 1.8
Bus 12
Blue whale | thirty
| 93
Eiffel Tower | 330 | 2
Burj Khalifa | 828 elephants
Everest`)
check('problems: one read, six refused', r.things.length === 1 && r.problems.length === 6, r)
check('problems: each carries its line', r.problems.map((p) => p.line).join(',') === '2,3,4,5,6,7', r.problems)
check('problems: no separator suggests the fix', r.problems[0].message.includes('Bus | 12'), r.problems[0])
check('problems: line with no size at all is reported, not dropped', !r.things.some((t) => t.name === 'Everest'), r)
// "Everest" alone: no separator AND no size - must be a problem too
check('problems: "Everest" alone is a problem', parseThings('A | 1\nB | 2\nEverest').problems.some((p) => p.line === 3), null)

// --- limits ------------------------------------------------------------------------------
check('one object is too few', parseThings('Human | 1.8').problems.some((p) => p.line === 0), null)
const thirteen = Array.from({ length: 13 }, (_, i) => `Thing ${i + 1} | ${i + 1}`).join('\n')
r = parseThings(thirteen)
check('thirteen objects is too many, and says by how many', r.problems.some((p) => p.line === 0 && p.message.includes('take 1 out')), r.problems)
check('twelve objects is fine', parseThings(thirteen.split('\n').slice(0, 12).join('\n')).problems.length === 0, null)
check('an empty box is not an error', parseThings('   \n\n').problems.length === 0, null)

// --- notes -------------------------------------------------------------------------------
r = parseThings('Human | 1,8\nMountain | 8.8 km\nHuman | 2')
check('notes: decimal comma and km conversion are said out loud', r.notes.length === 3, r.notes)

console.log(failed ? `\n${failed} check(s) FAILED` : '\nAll parse checks passed.')
process.exit(failed ? 1 : 0)
