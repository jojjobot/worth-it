// npm run verify:micro - the microscopic shapes (2026-10-02): the paste reads micro with its kind
// and colour; a kind alone means micro, a kind on another shape is refused, no kind is guessed
// from the name (and said); each kind stands in the right box; every mineral is a closed chunk
// that fills its box the same; the scale bar always says a round number; the microscope grid
// fades with the micro objects. What the shaders DRAW is checked by rendering
// (node scripts/render-micro-test.mjs), not here.
import { parseThings, formatMetres, is3D } from '../src/lib/parse.ts'
import { DEFAULT_TOUR, FPS, microShare, placeRow, planTour } from '../src/lib/layout.ts'
import { MICRO_ASPECT, MICRO_KINDS, MINERAL_REACH, microLook, mineralPlanes, mineralReach, scaleBar } from '../src/lib/micro.ts'

let failed = 0
const check = (what, ok, got) => {
  if (ok) console.log('  ok   ' + what)
  else { failed++; console.log('  FAIL ' + what + (got === undefined ? '' : '\n       got: ' + JSON.stringify(got))) }
}

// 1. The brief's six lines.
const brief = [
  'Red blood cell | 7 µm | micro | cell | #c0392b',
  'Bacterium | 2 µm | micro | bacterium | #7fb069',
  'Influenza virus | 100 nm | micro | virus | #9b59b6',
  'DNA strand | 2.5 nm | micro | helix | #3498db',
  'Hydrogen atom | 0.1 nm | micro | atom | #ecf0f1',
  'Grain of sand | 500 µm | micro | mineral | #d9c7a0',
].join('\n')
let r = parseThings(brief)
const by = Object.fromEntries(r.things.map((t) => [t.name, t]))
check('the brief: all six read, no problems, no notes', r.things.length === 6 && r.problems.length === 0 && r.notes.length === 0, { p: r.problems, n: r.notes })
check('each with its kind', by['Red blood cell'].micro === 'cell' && by.Bacterium.micro === 'bacterium' && by['Influenza virus'].micro === 'virus'
  && by['DNA strand'].micro === 'helix' && by['Hydrogen atom'].micro === 'atom' && by['Grain of sand'].micro === 'mineral', r.things.map((t) => t.micro))
check('each with its colour', by['DNA strand'].colour === '#3498db' && by['Grain of sand'].colour === '#d9c7a0')
check('micro is drawn by the 3D layer (the export asks for WebGL)', r.things.every(is3D))
check('the kind and colour may come in either order', parseThings('A | 1 µm | micro | #ff0000 | virus\nB | 2 µm').things.find((t) => t.name === 'A')?.micro === 'virus')

// 2. The other ways of writing it.
r = parseThings('Phage | 50 nm | virus\nE coli, 2 um, micro, bacterium\nB | 2 µm')
check('a kind on its own means micro', r.things.find((t) => t.name === 'Phage')?.shape === 'micro', r.things[0])
check('the comma form reads micro and its kind', r.things.find((t) => t.name === 'E coli')?.micro === 'bacterium', r)
r = parseThings('Pollen | 30 µm | micro\nInfluenza | 100 nm | micro\nSalt crystal | 300 µm | micro\nB | 2 µm')
check('no kind: guessed from the name, and said (a cell unless the name says more)', r.things.find((t) => t.name === 'Pollen')?.micro === 'cell'
  && r.things.find((t) => t.name === 'Influenza')?.micro === 'virus' && r.things.find((t) => t.name === 'Salt crystal')?.micro === 'mineral' && r.notes.length === 3, r.notes)
r = parseThings('X | 1 µm | circle | virus\nY | 1 µm | micro | virus | atom\nZ | 1 µm | micro | 3500K\nW | 1 µm | micro | rings:generic-ring.png')
check('a kind on another shape, two kinds, a temperature or rings: all refused, each saying why', r.problems.length === 4
  && r.problems[0].message.includes('goes with micro') && r.problems[1].message.includes('two kinds') && r.problems[2].message.includes('temperature')
  && r.problems[3].message.includes('Rings'), r.problems.map((p) => p.message))

// 3. Boxes: the size typed is the bigger side.
const row = placeRow(parseThings(brief).things, {}, {}, {})
const box = Object.fromEntries(row.items.map((p) => [p.thing.micro, p]))
const halley = parseThings('Halley | 9.86 km | comet | #c0ae92\nB | 2 km').things.find((t) => t.name === 'Halley')
check('"comet" alone means a comet, keeping its colour and size', halley?.shape === 'micro' && halley.micro === 'comet' && halley.colour === '#c0ae92')
const comets = ['Hartley 2', '67P', 'Tempel', 'Halley', 'Swift', 'Hale', 'UN271', 'Chiron'].map((n, k) => microLook('comet', n, null, k).comet)
check('eight comets glow in eight colours', new Set(comets.map((c) => c.gas.join())).size === 8)
check('each nucleus fills the width of its box, whatever its shape (so the size on screen is the size typed)', comets.every((c) => {
  const lo = Math.min(c.a[0] - c.a[3], c.b[0] - c.b[3]), hi = Math.max(c.a[0] + c.a[3], c.b[0] + c.b[3])
  return Math.abs(lo + 0.92) < 1e-9 && Math.abs(hi - 0.92) < 1e-9
}))
check('a bacterium lies along the row, DNA stands up, the rest are round', MICRO_KINDS.filter((k) => k !== 'comet').every((k) => Math.abs(box[k].w / box[k].h - MICRO_ASPECT[k]) < 1e-9)
  && box.bacterium.w > box.bacterium.h && box.helix.h > box.helix.w, MICRO_KINDS.filter((k) => k !== 'comet').map((k) => (box[k].w / box[k].h).toFixed(2)))
check('the bigger side is the size typed', row.items.every((p) => Math.abs(Math.max(p.w, p.h) / p.thing.metres - 1) < 1e-9))
check('a red blood cell gets the dimple; another cell does not', microLook('cell', 'Red blood cell', null).dimple && !microLook('cell', 'Skin cell', null).dimple)
check('no colour: the kind\'s own', JSON.stringify(microLook('virus', 'V', null).colour) === JSON.stringify([0x9b / 255, 0x59 / 255, 0xb6 / 255]))
check('the same name gives the same look every time (seeded)', microLook('mineral', 'Sand', null).seed === microLook('mineral', 'Sand', null).seed
  && microLook('mineral', 'Sand', null).seed !== microLook('mineral', 'Salt', null).seed)

// 4. Minerals: closed (every direction is stopped by a plane), and all the same reach.
const names = Array.from({ length: 200 }, (_, i) => 'grain ' + i)
const reaches = names.map((n) => mineralReach(mineralPlanes(microLook('mineral', n, null).seed)))
check('200 random grains are all closed chunks', reaches.every(Number.isFinite), reaches.filter((x) => !Number.isFinite(x)).length)
check(`and every one reaches ${MINERAL_REACH} of its box - none trimmed, none tiny`, reaches.every((x) => Math.abs(x - MINERAL_REACH) < 1e-9), [Math.min(...reaches), Math.max(...reaches)])

// 5. The scale bar: a round length, 1, 2 or 5 x a power of ten, never longer than it should be.
let bad = []
for (let e = -14; e <= 10; e += 0.37) {
  const pxPerMetre = Math.pow(10, e)
  const b = scaleBar(pxPerMetre)
  const lead = Number(b.metres.toExponential().split('e')[0])
  if (![1, 2, 5].includes(lead) || b.px > 220 + 1e-6 || b.px < 220 / 2.5 - 1e-6) bad.push([e, b])
}
check('the scale bar is always a round number, 88-220 px long', bad.length === 0, bad.slice(0, 3))
check('and it says it in a unit that reads (50 pm, 1 nm, 200 µm)', formatMetres(scaleBar(220 / 5e-11).metres) === '50 pm' && formatMetres(scaleBar(220 / 1e-9).metres) === '1 nm' && formatMetres(scaleBar(220 / 2e-4).metres) === '200 µm',
  [formatMetres(scaleBar(220 / 5e-11).metres), formatMetres(scaleBar(220 / 1e-9).metres), formatMetres(scaleBar(220 / 2e-4).metres)])

// 6. The grid fades with the micro objects: full on a micro hold, none on anything else, smooth between.
{
  const things = parseThings('Ant | 5 mm | circle\nCell | 7 µm | micro | cell\nBus | 12').things
  const rw = placeRow(things, {}, {}, {})
  const tour = planTour(rw, { ...DEFAULT_TOUR, finalShot: false }, 46)
  const holds = tour.legs.filter((l) => l.kind === 'hold')
  const mid = (l) => (l.start + l.end) / 2
  const at = holds.map((l) => microShare(rw, tour, mid(l)))
  const micro = rw.items.map((p) => (p.draw.kind === 'micro' ? 1 : 0))
  check('the grid is full on the micro one, none on the others', at.every((v, i) => v === micro[i]), at)
  let jump = 0
  for (let f = 1; f < tour.total * FPS; f++) jump = Math.max(jump, Math.abs(microShare(rw, tour, f / FPS) - microShare(rw, tour, (f - 1) / FPS)))
  check('and never jumps (under 15% a frame)', jump < 0.15, jump)
}

console.log(failed ? `\n${failed} check(s) FAILED` : '\nAll micro checks passed.')
process.exit(failed ? 1 : 0)
