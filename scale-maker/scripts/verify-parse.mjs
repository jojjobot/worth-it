// npm run verify:parse - every way a line can be written, and every way it can go wrong.
// Node 22.6+ runs the .ts file directly (types are stripped), so this tests the real parser.
import { formatLike, formatMetres, parseThings, readSize } from '../src/lib/parse.ts'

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
check('notes: the decimal comma is said out loud; km is not (the label says 8.8 km itself)', r.notes.length === 2 && r.things.find((t) => t.name === 'Mountain').unit === 'km', r.notes)

// --- shape and colour ------------------------------------------------------------------
r = parseThings(`Jupiter | 139,820 km | circle | #d8a47f
Earth | 12742 km | circle | #4a90d9
Burj Khalifa | 828 | rect | #8899aa
Blue whale | 30 | image
Human | 1.8
Mars | 6779 km | red
Moon, 3,474 km, sphere, Light Blue
Washington, D.C. Monument, 169, box
Tower, 123456
Venus	12104 km	circle	#e8c77a`)
check('extras: all ten read', r.things.length === 10 && r.problems.length === 0, r.problems)
const by = Object.fromEntries(r.things.map((t) => [t.name, t]))
check('extras: circle + hex', by.Jupiter.shape === 'circle' && by.Jupiter.colour === '#d8a47f' && by.Jupiter.metres === 139820000, by.Jupiter)
check('extras: shape only', by['Blue whale'].shape === 'image' && by['Blue whale'].colour === null, by['Blue whale'])
check('extras: nothing given = rect, no colour', by.Human.shape === 'rect' && by.Human.colour === null, by.Human)
check('extras: colour without a shape', by.Mars.shape === 'rect' && by.Mars.colour === '#ff0000', by.Mars)
check('extras: commas, "sphere", "Light Blue"', by.Moon?.shape === 'circle' && by.Moon?.colour === '#add8e6' && by.Moon?.metres === 3474000, by.Moon)
check('extras: comma in the name still works', by['Washington, D.C. Monument']?.metres === 169, r.things.map((t) => t.name))
check('extras: 123456 is a size, not a colour', by.Tower?.metres === 123456 && by.Tower?.colour === null, by.Tower)
check('extras: tabs', by.Venus?.shape === 'circle' && by.Venus?.colour === '#e8c77a', by.Venus)

r = parseThings(`A | 1 | sphre
B | 2 | #zzzzzz
C | 3 | circle | rect
D | 4 | red | blue
E | 5 | circle | red | big
F, 6, sphre
G | 7 | circle
H | 8 |`)
check('extras: six bad lines, two good', r.things.length === 2 && r.problems.length === 6, r)
check('extras: problems on lines 1-6', r.problems.map((p) => p.line).join(',') === '1,2,3,4,5,6', r.problems)
check('extras: unknown word names the choices', r.problems[0].message.includes('rect, circle, image, sphere3d, star3d, blackhole, micro, storm, ring, crater, icy, cosmic, galaxy or structure'), r.problems[0])
check('extras: bad hex says how to write one', r.problems[1].message.includes('#4a90d9'), r.problems[1])
check('extras: the comma form points at the word too', r.problems[5].message.includes('sphre'), r.problems[5])
r = parseThings(`Jupiter | 139820 km | sphere3d | 2k_jupiter.jpg
Earth, 12,742 km, sphere3d, 2k_earth_daymap.jpg
Mars | 6779 km | globe
Moon | 3474 km | circle | moon.jpg
Pluto | 2377 km | sphere3d | a.jpg | b.jpg`)
check('sphere3d: three read, two refused', r.things.length === 3 && r.problems.length === 2, r)
const b3 = Object.fromEntries(r.things.map((t) => [t.name, t]))
check('sphere3d: texture from the pipe form', b3.Jupiter.shape === 'sphere3d' && b3.Jupiter.texture === '2k_jupiter.jpg', b3.Jupiter)
check('sphere3d: texture from the comma form', b3.Earth?.texture === '2k_earth_daymap.jpg' && b3.Earth?.metres === 12742000, b3.Earth)
check('sphere3d: no texture given = guess later', b3.Mars.shape === 'sphere3d' && b3.Mars.texture === null, b3.Mars)
check('sphere3d: a texture on a circle is refused and says why', r.problems[0].message.includes('only goes with sphere3d'), r.problems[0])
r = parseThings(`Sun | 1391400 km | star3d | 5778K
Betelgeuse | 1063030000 km | star3d | 3500 K
Rigel, 109,781,000 km, star3d, 12,100K
Nameless | 1000 km | star
Warm | 10 km | circle | 3500K
Painted | 10 km | star3d | red
Hot | 10 km | star3d | 90000K`)
const st = Object.fromEntries(r.things.map((t) => [t.name, t]))
check('star3d: four read, three refused', r.things.length === 4 && r.problems.length === 3, r)
check('star3d: temperature from the pipe form', st.Sun.shape === 'star3d' && st.Sun.kelvin === 5778, st.Sun)
check('star3d: "3500 K" with a space', st.Betelgeuse.kelvin === 3500, st.Betelgeuse)
check('star3d: "12,100K" in the comma form keeps its thousands', st.Rigel?.kelvin === 12100 && st.Rigel?.metres === 109781000000, st.Rigel)
check('star3d: none given = the Sun, with a note on that line', st.Nameless.kelvin === 5778 && r.notes.some((n) => n.line === 4 && n.message.includes('5778K')), r.notes)
check('star3d: a temperature on a circle is refused', r.problems[0].line === 5 && r.problems[0].message.includes('only goes with star3d'), r.problems[0])
check('star3d: a colour on a star is refused and says why', r.problems[1].line === 6 && r.problems[1].message.includes('comes from its temperature'), r.problems[1])
check('star3d: out of range is refused', r.problems[2].line === 7 && r.problems[2].message.includes('1,000K to 50,000K'), r.problems[2])
check('star3d: other shapes carry no temperature', parseThings('A | 1 | circle' + String.fromCharCode(10) + 'B | 2').things.every((t) => t.kelvin === null))
r = parseThings([
  'Saturn | 116460 km | sphere3d | saturn.jpg | rings:saturn-ring.png',
  'Uranus | 50724 km | sphere3d | uranus.jpg | rings:generic-ring.png 1.6-2 98deg',
  'Neptune, 49244 km, sphere3d, rings:generic-ring.png 1.2-2.3 27°',
  'Sun | 1391400 km | star3d | 5778K | rings:generic-ring.png',
  'Ball | 10 km | circle | rings:generic-ring.png',
  'Jpeg | 10 km | sphere3d | rings:ring.jpg',
  'Backwards | 10 km | sphere3d | rings:a.png 2-1',
].join(String.fromCharCode(10)))
const rg = Object.fromEntries(r.things.map((t) => [t.name, t]))
check('rings: three read, four refused', r.things.length === 3 && r.problems.length === 4, r)
check('rings: just a picture leaves the sizes to the defaults', rg.Saturn.rings?.file === 'saturn-ring.png' && rg.Saturn.rings.inner === null && rg.Saturn.rings.tilt === null, rg.Saturn.rings)
check('rings: sizes and a tilt in "deg"', rg.Uranus.rings?.inner === 1.6 && rg.Uranus.rings.outer === 2 && rg.Uranus.rings.tilt === 98, rg.Uranus.rings)
check('rings: the comma form, with a degree sign', rg.Neptune?.rings?.inner === 1.2 && rg.Neptune.rings.tilt === 27, rg.Neptune)
check('rings: not on a star', r.problems[0].line === 4 && r.problems[0].message.includes('Stars do not get rings'), r.problems[0])
check('rings: not on a flat circle, and it says why', r.problems[1].line === 5 && r.problems[1].message.includes('BEHIND'), r.problems[1])
check('rings: a JPEG has no see-through gaps', r.problems[2].line === 6 && r.problems[2].message.includes('PNG'), r.problems[2])
check('rings: inside bigger than outside is refused', r.problems[3].line === 7 && r.problems[3].message.includes('bigger than the inside'), r.problems[3])
check('rings: other lines carry none', parseThings('A | 1 | circle').things[0].rings === null)
check('km: labels switch to km from 10 km', formatMetres(12742000) === '12,742 km' && formatMetres(8800) === '8,800 m', [formatMetres(12742000), formatMetres(8800)])
check('km: no unit-conversion notes at all - every label says the unit typed', parseThings('A | 12742 km\nB | 5 km').notes.length === 0, parseThings('A | 12742 km\nB | 5 km').notes)

// --- small units (2026-10-02) ----------------------------------------------------------------
r = parseThings('Grain of sand | 500 µm\nRed blood cell | 7 μm\nInfluenza virus | 100 nm\nDNA strand | 2.5 nm\nHydrogen atom | 0.1 nm\nBacterium | 2 um\nPollen | 30 microns\nHelium atom | 62 pm')
const near = (a, b) => Math.abs(a / b - 1) < 1e-9
const sm = Object.fromEntries(r.things.map((t) => [t.name, t]))
check('small units: all eight read', r.things.length === 8 && r.problems.length === 0, r.problems)
check('small units: normalised to metres', near(sm['Grain of sand'].metres, 5e-4) && near(sm['Influenza virus'].metres, 1e-7) && near(sm['Hydrogen atom'].metres, 1e-10) && near(sm['Helium atom'].metres, 6.2e-11) && near(sm.Pollen.metres, 3e-5), r.things.map((t) => t.metres))
const lab = (t) => formatMetres(t.metres, t.unit)
check('small units: labels say the unit typed', lab(sm['Grain of sand']) === '500 µm' && lab(sm['Red blood cell']) === '7 µm' && lab(sm['Influenza virus']) === '100 nm' && lab(sm['DNA strand']) === '2.5 nm' && lab(sm['Hydrogen atom']) === '0.1 nm' && lab(sm.Bacterium) === '2 µm' && lab(sm['Helium atom']) === '62 pm', r.things.map(lab))
check('small units: smallest first', r.things[0].name === 'Helium atom' && r.things[7].name === 'Grain of sand', r.things.map((t) => t.name))
check('auto format: never "0.0000001 m"', formatMetres(1e-7) === '100 nm' && formatMetres(0.004) === '4 mm' && formatMetres(0.05) === '5 cm' && formatMetres(0.25) === '0.25 m' && formatMetres(7e-6) === '7 µm' && formatMetres(5e-11) === '50 pm', [formatMetres(1e-7), formatMetres(0.004), formatMetres(0.05), formatMetres(0.25), formatMetres(7e-6), formatMetres(5e-11)])
check('typed km under 10 km stays km', formatMetres(8800, 'km') === '8.8 km', formatMetres(8800, 'km'))
check('the count-up stays in the typed unit', formatLike(5e-8, 1e-7, 'nm') === '50 nm' && formatLike(2.5e-4, 5e-4, 'µm') === '250 µm', [formatLike(5e-8, 1e-7, 'nm'), formatLike(2.5e-4, 5e-4, 'µm')])
check('an unknown unit still says which ones work', parseThings('A | 3 furlongs\nB | 2').problems[0]?.message.includes('nm'), parseThings('A | 3 furlongs\nB | 2').problems)

// --- note: (small print under the size) -------------------------------------------------
r = parseThings('Prometheus | 85.6 km | circle | #cdd8e2 | note:Mean — long axis is 137 km\nSaturn | 116464 km | sphere3d | saturn.jpg | note:Mean — equatorial is 120,536 km\nPan, 27.4 km, circle, note:Mean — 34.6 × 28.2 × 21 km\nBus | 12')
const nt = Object.fromEntries(r.things.map((t) => [t.name, t]))
check('note: read off the end, as typed (not uppercased)', r.problems.length === 0 && nt.Prometheus.caption === 'Mean — long axis is 137 km' && nt.Prometheus.colour === '#cdd8e2', r)
check('note: a comma inside it is not a field break', nt.Saturn.caption === 'Mean — equatorial is 120,536 km' && nt.Saturn.texture === 'saturn.jpg', nt.Saturn)
check('note: works on a comma line too', nt.Pan?.caption === 'Mean — 34.6 × 28.2 × 21 km' && nt.Pan.shape === 'circle' && near(nt.Pan.metres, 27400), nt.Pan)
check('no note: = null', nt.Bus.caption === null, nt.Bus)
check('an empty note: is a problem', parseThings('A | 3 | note:\nB | 2').problems.length === 1, parseThings('A | 3 | note:\nB | 2'))
check('a note over 120 characters is a problem', parseThings(`A | 3 | note:${'x'.repeat(121)}\nB | 2`).problems.length === 1, null)

// --- icy ------------------------------------------------------------------------------------
r = parseThings('Daphnis | 7.8 km | icy | #c9d6e0 | rubble | axes:9.8x8.4x5.6 | note:Mean — 9.8 × 8.4 × 5.6 km\nPrometheus | 85.6 km | icy | #cdd8e2 | rubble | axes:137x81x56.2\nEnceladus | 504 km | icy | #eef4f8 | cracked\nRhea | 1528 km | icy\nTitan, 5149 km, icy, hazy\nPan | 27.4 km | rubble')
const ic = Object.fromEntries(r.things.map((t) => [t.name, t]))
check('icy: all six read', r.problems.length === 0 && r.things.length === 6, r.problems)
check('icy: variants (cratered by default, a variant alone means icy)', ic.Enceladus.icy === 'cracked' && ic.Rhea.icy === 'cratered' && ic.Titan.icy === 'hazy' && ic.Pan.shape === 'icy' && ic.Pan.icy === 'rubble', r.things.map((t) => t.icy))
check('icy: axes in the size unit, longest first', near(ic.Prometheus.axes[0], 137000) && near(ic.Prometheus.axes[2], 56200) && near(ic.Daphnis.axes[1], 8400), ic.Prometheus.axes)
check('icy: axes and a note on one line', ic.Daphnis.caption === 'Mean — 9.8 × 8.4 × 5.6 km' && ic.Daphnis.axes !== null, ic.Daphnis)
check('icy: axes whose mean matches the size give no note', !r.notes.some((n) => n.text.startsWith('Prometheus') || n.text.startsWith('Daphnis')), r.notes)
check('icy: rubble without axes says it is a made-up shape', r.notes.some((n) => n.text.startsWith('Pan') && n.message.includes('axes')), r.notes)
check('icy: axes far from the size are pointed out', parseThings('A | 85.6 km | icy | rubble | axes:200x81x56\nB | 2').notes.some((n) => n.message.includes('mean')), null)
check('icy: axes on a round look is a problem', parseThings('A | 500 km | icy | cracked | axes:5x4x3\nB | 2').problems.length === 1, null)
check('icy: a texture is refused (sphere3d is for maps)', parseThings('A | 500 km | icy | rhea.jpg\nB | 2').problems[0]?.message.includes('sphere3d'), parseThings('A | 500 km | icy | rhea.jpg\nB | 2').problems)
check('icy: an unknown variant names the four', parseThings('A | 500 km | icy | snowy\nB | 2').problems[0]?.message.includes('cratered, cracked, rubble, hazy'), parseThings('A | 500 km | icy | snowy\nB | 2').problems)

// structure (2026-10-26): the four kinds, "sphere" is NOT a circle on a structure line, the size is the width.
r = parseThings(`Local Group | 16700000 ly | structure | cluster
Laniakea | 500000000 ly | structure | supercluster
Sloan Great Wall | 1370000000 ly | structure | wall
Observable universe | 93000000000 ly | structure | sphere
Ball | 1 m | sphere
Bad | 1 ly | structure
Worse | 1 ly | structure | blob`)
const byName = (n) => r.things.find((t) => t.name === n)
check('structure: four kinds read', r.things.length === 5 && ['Local Group', 'Laniakea', 'Sloan Great Wall', 'Observable universe'].map((n) => byName(n)?.shape === 'structure' && byName(n).structure).join() === 'cluster,supercluster,wall,sphere', r.things.map((t) => [t.name, t.shape, t.structure]))
check('structure: sphere alone is still a circle', byName('Ball')?.shape === 'circle' && !byName('Ball').structure, byName('Ball'))
check('structure: no kind names the four', r.problems.some((p) => p.line === 6 && p.message.includes('cluster, supercluster, wall, sphere')), r.problems)
check('structure: unknown kind is a problem', r.problems.some((p) => p.line === 7), r.problems)
console.log(failed ?`\n${failed} check(s) FAILED` : '\nAll parse checks passed.')
process.exit(failed ? 1 : 0)
