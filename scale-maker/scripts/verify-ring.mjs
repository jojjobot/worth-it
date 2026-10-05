// npm run verify:ring - ring systems (2026-10-05). The paste reads `ring` with its hole, colour,
// body:, tilt:, faint and busy, refuses what does not fit and says what it guessed; the ring's
// WIDTH is its outer diameter at every tilt, with or without a body (the scale must stay exact);
// the band pattern has its gaps, the faint ones are wispier, busy ones busier, no two alike.
// What the shader DRAWS is checked by rendering (node scripts/render-ring-test.mjs), not here.
import { parseThings, is3D } from '../src/lib/parse.ts'
import { DEFAULT_TOUR, placeRow, aloneScale } from '../src/lib/layout.ts'
import { BODY_FILL, ringBox, ringLook, ringProfile, RING_TILT } from '../src/lib/ring.ts'

let failed = 0
const check = (what, ok, got) => {
  if (ok) console.log('  ok   ' + what)
  else { failed++; console.log('  FAIL ' + what + (got === undefined ? '' : '\n       got: ' + JSON.stringify(got))) }
}
const near = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b))

// 1. The brief's list, with the body's size and the faint / busy words.
const brief = [
  "Saturn's main rings | 270000 km | ring | 0.43 | #d9c08a | body:saturn.jpg 116460 km",
  "Saturn's E ring | 960000 km | ring | 0.38 | #c9d6e0 | faint",
  "Saturn's Phoebe ring | 25000000 km | ring | 0.62 | #6b6b78 | faint",
  "J1407b's rings | 120000000 km | ring | 0.25 | #b0845a | busy",
].join('\n')
let r = parseThings(brief)
const by = Object.fromEntries(r.things.map((t) => [t.name, t]))
check('the brief: all four read, no problems', r.things.length === 4 && r.problems.length === 0, r.problems)
check('the brief: no notes (Saturn is only 0.3% wider than its 116,100 km hole - under the 2% that gets a note)', r.notes.length === 0, r.notes)
r = parseThings('A | 100 | ring | 0.4 | body:x.jpg 60\nB | 5')
check('a body well over the hole: a note, drawn at its true size anyway', r.problems.length === 0 && r.notes.some((n) => /wider than the hole/.test(n.message)), r.notes)
const main = by["Saturn's main rings"]
check('main rings: shape ring, hole 0.43, colour, body saturn.jpg at 116,460 km', main.shape === 'ring' && main.ringSystem.hole === 0.43 && main.colour === '#d9c08a'
  && main.ringSystem.body.file === 'saturn.jpg' && main.ringSystem.body.metres === 116460000, main)
check('the size is the outer diameter, in metres', main.metres === 270000000 && by["J1407b's rings"].metres === 120000000000)
check('faint / busy read, and only where written', by["Saturn's E ring"].ringSystem.faint && by["Saturn's Phoebe ring"].ringSystem.faint && !main.ringSystem.faint
  && by["J1407b's rings"].ringSystem.busy && !by["J1407b's rings"].ringSystem.faint && !main.ringSystem.busy)
check('no tilt written = default (null in the paste)', main.ringSystem.tilt === null)
check('a ring is drawn by the 3D layer', is3D(main))

// 2. Other ways of writing it.
r = parseThings("A, 100, ring, 0.4, red, body:x.jpg 20, tilt:40, busy\nB, 5, circle")
check('comma form: hole, colour, body + size, tilt, busy', r.problems.length === 0 && r.things[1].ringSystem.hole === 0.4 && r.things[1].colour === '#ff0000'
  && r.things[1].ringSystem.body.metres === 20 && r.things[1].ringSystem.tilt === 40 && r.things[1].ringSystem.busy, r)
r = parseThings('A | 100 | ring | 0,43 | tilt: 30° | faint\nB | 5')
check('pipe form: a decimal comma, 30°', r.problems.length === 0 && r.things[1].ringSystem.hole === 0.43 && r.things[1].ringSystem.tilt === 30, r.problems)
r = parseThings('A | 100 | ring | 43%\nB | 5')
check('43% = 0.43', r.problems.length === 0 && r.things[1].ringSystem.hole === 0.43, r.problems)
r = parseThings('Thing, A, 0.5\nB, 5')
check('"Thing, A, 0.5" is still a name and a size, not a hole', r.problems.length === 0 && r.things.some((t) => t.name === 'Thing, A' && t.metres === 0.5), r)
r = parseThings('Planet | 100 | sphere3d | rings:generic-ring.png\nB | 5')
check('rings: on a planet is untouched', r.problems.length === 0 && r.things[1].rings && r.things[1].ringSystem === null, r.problems)

// 3. Refused, each with a sentence.
const refused = (paste, what, pattern) => {
  const p = parseThings(paste + '\nOther | 5').problems
  check(`refused: ${what}`, p.length === 1 && p[0].line === 1 && pattern.test(p[0].message), p)
}
refused('A | 100 | ring', 'a ring with no hole', /needs the size of its hole/)
refused('A | 100 | ring | 1.2', 'a hole of 1.2', /will not work/)
refused('A | 100 | ring | 0.01', 'a hole of 0.01', /will not work/)
refused('A | 100 | ring | 0.4 | tilt:90', 'tilt 90', /5 \(nearly edge-on\) to 80/)
refused('A | 100 | ring | 0.4 | tilt:2', 'tilt 2', /5 \(nearly edge-on\) to 80/)
refused('A | 100 | circle | 0.4', 'a bare number on a circle', /only goes with ring/)
refused('A | 100 | circle | faint', 'faint on a circle', /faint only goes with ring/)
refused('A | 100 | sphere3d | body:x.jpg', 'body: on a planet', /body: only goes with ring/)
refused('A | 100 | ring | 0.4 | saturn.jpg', 'a bare texture on a ring', /body:saturn.jpg/)
refused('A | 100 | ring | 0.4 | body:x.jpg 200', 'a body as big as the ring', /fit inside the hole/)
refused('A | 100 | ring | 0.4 | body:x.jpg 20 parsecs', 'a body size in a unit nobody knows', /body's size/)
refused('A | 100 | ring | 0.4 | body:x.jpg | body:y.jpg', 'two bodies', /body: twice/)

// 4. A body with no size: fills BODY_FILL of the hole, and the list SAYS so.
r = parseThings('A | 100 | ring | 0.4 | body:saturn.jpg\nB | 5')
check('no body size: a note saying it fills 90% and is not its true size', r.problems.length === 0 && r.notes.some((n) => n.line === 1 && /fills 90% of the hole - which is NOT its true size/.test(n.message)), r.notes)
let row = placeRow(r.things, {}, {}, {})
const fill = row.items.find((p) => p.thing.name === 'A')
check('...and is drawn at 90% of the hole', near(fill.draw.body.metres, BODY_FILL * 0.4 * 100), fill.draw.body)

// 5. THE SCALE: the width is the outer diameter at every tilt, with or without a body, and the
//    tilt / body never move anything else in the row. Only the height follows the tilt.
for (const tilt of [5, 10, 25, 40, 60, 80]) {
  for (const body of ['', ' | body:saturn.jpg 116460 km', ' | body:saturn.jpg']) {
    const p = parseThings(`Main | 270000 km | ring | 0.43 | tilt:${tilt}${body}\nMoon | 3474 km | circle\nJupiter | 139820 km | circle`)
    const it = placeRow(p.things, {}, {}, {}).items.find((x) => x.thing.name === 'Main')
    const want = 270000000 * Math.sin((tilt * Math.PI) / 180)
    const bodyH = body.includes('116460') ? 116460000 : body ? BODY_FILL * 0.43 * 270000000 : 0
    check(`tilt ${tilt}°${body ? (body.includes('km') ? ' + body' : ' + body, no size') : ''}: width = 270,000 km exactly, height = the tilted ring (or the body if taller), no padding`,
      it.w === 270000000 && near(it.h, Math.max(want, bodyH)) && it.pad === 0, { w: it.w, h: it.h, pad: it.pad })
  }
}
{
  // The neighbours sit exactly where they would beside a plain circle of the same size: same width, same gap.
  const asRing = placeRow(parseThings('Moon | 3474 km | circle\nMain | 270000 km | ring | 0.43 | tilt:60 | body:saturn.jpg 116460 km\nJ | 400000 km | circle').things, {}, {}, {})
  const asDisc = placeRow(parseThings('Moon | 3474 km | circle\nMain | 270000 km | circle\nJ | 400000 km | circle').things, {}, {}, {})
  check('a ring takes exactly the room a circle of the same number does sideways (row widths and every x equal)',
    asRing.width === asDisc.width && asRing.items.every((p, i) => p.x === asDisc.items[i].x && p.w === asDisc.items[i].w), [asRing.items.map((p) => p.x), asDisc.items.map((p) => p.x)])
  const ringIt = asRing.items[1]
  const discIt = asDisc.items[1]
  check('arriving on it, it fills the same width as the circle would (framed by its width)',
    near(aloneScale(ringIt, DEFAULT_TOUR) * ringIt.w, aloneScale(discIt, DEFAULT_TOUR) * discIt.w) || aloneScale(ringIt, DEFAULT_TOUR) >= aloneScale(discIt, DEFAULT_TOUR))
}
check('ringBox: width never depends on the tilt', [5, 25, 80].every((t) => ringBox({ hole: 0.5, tilt: t, body: null, faint: false, busy: false }, 1234).w === 1234))
check(`no tilt given = ${RING_TILT.default}°`, near(ringBox({ hole: 0.5, tilt: null, body: null, faint: false, busy: false }, 1).h, Math.sin((25 * Math.PI) / 180)))

// 6. The band pattern.
const lookOf = (name, faint = false, busy = false) => ringLook({ hole: 0.4, tilt: null, body: null, faint, busy }, name, null)
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length
const at = (prof, x) => prof.alpha[Math.min(prof.alpha.length - 1, Math.floor(x * prof.alpha.length))]
const brightP = ringProfile(lookOf("Saturn's main rings"))
const faintP = ringProfile(lookOf("Saturn's E ring", true))
const busyP = ringProfile(lookOf("J1407b's rings", false, true))
for (const [name, p] of [['main', brightP], ['faint', faintP], ['busy', busyP]]) {
  check(`${name}: one or two gaps`, p.gaps.length >= 1 && p.gaps.length <= 2, p.gaps)
  // A gap is clear: its middle under a fifth of the solidity just outside it.
  const clear = p.gaps.every(([c, h]) => at(p, c) < 0.2 * Math.max(at(p, c - 2.2 * h), at(p, c + 2.2 * h), 0.05))
  check(`${name}: every gap is clearly darker than either side of it`, clear, p.gaps.map(([c, h]) => [at(p, c), at(p, c - 2.2 * h), at(p, c + 2.2 * h)]))
  check(`${name}: soft at both edges (no hard step)`, p.alpha[0] < 0.1 && p.alpha[p.alpha.length - 1] < 0.1, [p.alpha[0], p.alpha[p.alpha.length - 1]])
  const n = p.alpha.length
  const inner = mean(Array.from(p.alpha.slice(Math.floor(n * 0.05), Math.floor(n * 0.35))))
  const outer = mean(Array.from(p.alpha.slice(Math.floor(n * 0.65), Math.floor(n * 0.95))))
  check(`${name}: more see-through towards the outer edge`, outer < inner, { inner, outer })
}
const meanA = (p) => mean(Array.from(p.alpha))
check('faint is wispier: under half as solid as the bright main rings', meanA(faintP) < 0.5 * meanA(brightP), { faint: meanA(faintP), bright: meanA(brightP) })
check('busy has far more bands than an ordinary ring', busyP.bands >= 22 && brightP.bands <= 6, { busy: busyP.bands, main: brightP.bands })
// Busier = more ups and downs across the strip.
const swings = (p) => { let s = 0; for (let i = 1; i < p.alpha.length - 1; i++) if ((p.alpha[i] - p.alpha[i - 1]) * (p.alpha[i + 1] - p.alpha[i]) < 0) s++; return s }
check('busy swings up and down far more often', swings(busyP) > 2 * swings(brightP), { busy: swings(busyP), main: swings(brightP) })
const again = ringProfile(lookOf("Saturn's main rings"))
check('the same name gives the same rings every time', again.alpha.every((v, i) => v === brightP.alpha[i]))
const others = ['A ring', 'B ring', 'C ring', 'Uranus rings', 'Neptune rings'].map((nm) => ringProfile(lookOf(nm)))
const differ = (a, b) => mean(Array.from(a.alpha).map((v, i) => Math.abs(v - b.alpha[i])))
check('no two names give the same rings', others.every((a, i) => others.every((b, j) => i === j || differ(a, b) > 0.05)))

console.log(failed ? `\n${failed} check(s) FAILED` : '\nAll ring checks passed.')
process.exit(failed ? 1 : 0)
