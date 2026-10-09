// npm run verify:holes - black holes (`Name | size | blackhole`): read from the paste, given
// looks that differ down the list, sized by their shadow while the label keeps the horizon,
// and a colour that cannot glow left off with a note.
import { parseThings, is3D } from '../src/lib/parse.ts'
import { placeRow } from '../src/lib/layout.ts'
import { HOLE, holeLook, LOOKS, SHADOW, TALL } from '../src/lib/blackholes.ts'

let failed = 0
const check = (what, ok, got) => {
  if (ok) console.log('  ok   ' + what)
  else { failed++; console.log('  FAIL ' + what + (got === undefined ? '' : '\n       got: ' + JSON.stringify(got))) }
}

const LIST = `Sagittarius A* | 23600000 km | blackhole
Messier 87* | 38000000000 km | blackhole
Phoenix A | 118000000000 km | black hole
TON 618 | 390000000000 km | blackhole
Phoenix A Cluster | 590000000000 km | blackhole`

console.log('reading')
const { things, problems, notes } = parseThings(LIST)
check('five black holes read, no problems', things.length === 5 && problems.length === 0 && things.every((t) => t.shape === 'blackhole'), problems)
check('they count as 3D (the export draws them on the GPU)', things.every(is3D))
const dark = parseThings('Sgr A* | 23600000 km | blackhole | #1a1a1a\nM87* | 38000000000 km | blackhole')
check('a colour too dark to glow is left off, with a note', dark.problems.length === 0 && dark.things[0].colour === null && dark.notes.length === 1, dark.notes)
const tinted = parseThings('Sgr A* | 23600000 km | blackhole | #33aaff')
check('a bright colour is kept (it tints the disc)', tinted.things[0].colour !== null && holeLook(0, 'x', tinted.things[0].colour).mid[2] > 0.9)
check('rings on a black hole are refused', parseThings('X | 5 km | blackhole | rings:generic-ring.png\nY | 9 km | blackhole').problems.some((p) => p.message.includes('leave the rings')))
check('the old "circle" lines still read as before', parseThings('Sagittarius A* | 23600000 km | circle | #1a1a1a').things[0].shape === 'circle')

console.log('\nvariety')
const row = placeRow(things, {}, {}, {})
const looks = row.items.map((p) => p.draw.look)
check('every one is drawn as a black hole', row.items.every((p) => p.draw.kind === 'hole'))
const same = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 1e-9)
check('no two in a row share colours', looks.every((l, i) => i === 0 || !same(l.mid, looks[i - 1].mid)))
check(`all ${Math.min(5, LOOKS.length)} colours used in a list of five`, new Set(looks.map((l) => l.mid.join())).size === 5)
check('no two in a row share a tilt (within 5 degrees)', looks.every((l, i) => i === 0 || Math.abs(l.tilt - looks[i - 1].tilt) >= 5), looks.map((l) => Math.round(l.tilt)))
check('tilts spread over at least 15 degrees', Math.max(...looks.map((l) => l.tilt)) - Math.min(...looks.map((l) => l.tilt)) >= 15)
check('some have jets and some do not', looks.some((l) => l.jets > 0) && looks.some((l) => l.jets === 0))
check('the same list gives the same looks every time', JSON.stringify(placeRow(things, {}, {}, {}).items.map((p) => p.draw.look)) === JSON.stringify(looks))

console.log('\nsize')
const sgr = row.items[0]
check('the black disc is exactly the size typed in (2026-10-09: not the 2.6x shadow)', row.items.every((p) => Math.abs(p.w - p.thing.metres) < p.thing.metres * 1e-12))
check(`room up and down for the bent light (${TALL}x the shadow)`, Math.abs(sgr.h / sgr.w - TALL) < 1e-9)
check('room sideways for the disc', row.items.every((p) => Math.abs(p.w / 2 + p.pad - (p.thing.metres / 2 / SHADOW) * p.draw.look.disc) < p.thing.metres * 1e-9))
check('every disc reaches the same share of its black disc (so no look reads as bigger)', row.items.every((p) => p.draw.look.disc === HOLE.disc))
check('the label still says the horizon size typed in', sgr.thing.metres === 23600000 * 1000)

console.log(failed ? `\n${failed} check(s) FAILED` : '\nAll black hole checks passed.')
process.exit(failed ? 1 : 0)
