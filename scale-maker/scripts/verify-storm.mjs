// npm run verify:storm - the storm shapes (2026-10-04): the paste reads storm with its kind, colour
// and the oval's bands flag; a kind alone means storm, a kind on another shape is refused, no kind
// is guessed from the name (and said); each kind stands in the right box with the size as its
// WIDTH (a tornado stands taller than the number). What the shader DRAWS is checked by rendering
// (node scripts/render-storm-test.mjs), not here.
import { parseThings, is3D } from '../src/lib/parse.ts'
import { placeRow } from '../src/lib/layout.ts'
import { FUNNEL_TALL, STORM_ASPECT, STORM_KINDS, stormLook } from '../src/lib/storm.ts'

let failed = 0
const check = (what, ok, got) => {
  if (ok) console.log('  ok   ' + what)
  else { failed++; console.log('  FAIL ' + what + (got === undefined ? '' : '\n       got: ' + JSON.stringify(got))) }
}

// 1. The brief's four lines.
const brief = [
  'Hurricane Katrina | 640 km | storm | hurricane | #7d8fa3',
  "Jupiter's Great Red Spot | 16350 km | storm | oval | #c1502e",
  "Saturn's hexagon | 32000 km | storm | hexagon | #d9c08a",
  'Tornado | 4.2 km | storm | funnel | #6b7a8c',
].join('\n')
let r = parseThings(brief)
const by = Object.fromEntries(r.things.map((t) => [t.name, t]))
check('the brief: all four read, no problems, no notes', r.things.length === 4 && r.problems.length === 0 && r.notes.length === 0, { p: r.problems, n: r.notes })
check('each with its kind', by['Hurricane Katrina'].storm === 'hurricane' && by["Jupiter's Great Red Spot"].storm === 'oval'
  && by["Saturn's hexagon"].storm === 'hexagon' && by.Tornado.storm === 'funnel', r.things.map((t) => t.storm))
check('each with its colour', by['Hurricane Katrina'].colour === '#7d8fa3' && by.Tornado.colour === '#6b7a8c')
check('storms are drawn by the 3D layer (the export asks for WebGL)', r.things.every(is3D))
check('no bands unless asked', r.things.every((t) => t.bands === false))

// 2. The bands flag.
r = parseThings("Great Red Spot | 16350 km | storm | oval | #c1502e | bands\nB | 2 km")
check('| bands on an oval: read, six fields allowed', r.problems.length === 0 && r.things.find((t) => t.name === 'Great Red Spot')?.bands === true, r.problems)
r = parseThings('Great Red Spot, 16350 km, storm, oval, #c1502e, bands\nB | 2 km')
check('the comma form reads it too', r.problems.length === 0 && r.things.find((t) => t.name === 'Great Red Spot')?.bands === true, r)
r = parseThings('Katrina | 640 km | storm | hurricane | bands\nEarth | 12742 km | circle | bands\nB | 2 km')
check('bands on anything but an oval storm: refused, saying why', r.problems.length === 2 && r.problems.every((p) => p.message.includes('only goes with an oval')), r.problems.map((p) => p.message))
check('bands in the look only for an oval', stormLook('oval', 'X', null, true).bands && !stormLook('hurricane', 'X', null, true).bands)

// 3. The other ways of writing it.
r = parseThings('Tornado | 4.2 km | tornado\nKatrina, 640 km, storm, cyclone\nB | 2 km')
check('a kind on its own means storm (tornado = funnel)', r.things.find((t) => t.name === 'Tornado')?.shape === 'storm' && r.things.find((t) => t.name === 'Tornado')?.storm === 'funnel', r.things[0])
check('the comma form reads storm and its kind (cyclone = hurricane)', r.things.find((t) => t.name === 'Katrina')?.storm === 'hurricane', r)
check('kind and colour in either order', parseThings('A | 1 km | storm | #ff0000 | funnel\nB | 2 km').things.find((t) => t.name === 'A')?.storm === 'funnel')
r = parseThings("Great Dark Spot | 13000 km | storm\nEl Reno tornado | 4.2 km | storm\nSaturn's hexagon | 32000 km | storm\nKatrina | 640 km | storm\nB | 2 km")
const guessed = Object.fromEntries(r.things.map((t) => [t.name, t.storm]))
check('no kind: guessed from the name, and said (a hurricane unless the name says more)', guessed['Great Dark Spot'] === 'oval' && guessed['El Reno tornado'] === 'funnel'
  && guessed["Saturn's hexagon"] === 'hexagon' && guessed.Katrina === 'hurricane' && r.notes.length === 4, { guessed, notes: r.notes })
r = parseThings('X | 1 km | circle | hurricane\nY | 1 km | storm | oval | funnel\nZ | 1 km | storm | 3500K\nW | 1 km | storm | rings:generic-ring.png\nV | 1 km | storm | virus\nU | 1 km | storm | earth.jpg')
check('a kind on another shape, two kinds, a temperature, rings, a micro kind or a texture: all refused', r.problems.length === 6
  && r.problems[0].message.includes('goes with storm') && r.problems[1].message.includes('two kinds of storm') && r.problems[2].message.includes('temperature')
  && r.problems[3].message.includes('rings') && r.problems[4].message.includes('micro kind') && r.problems[5].message.includes('texture'), r.problems.map((p) => p.message))

// 4. Boxes: the size typed is the WIDTH.
const row = placeRow(parseThings(brief).things, {}, {}, {})
const box = Object.fromEntries(row.items.map((p) => [p.thing.storm, p]))
check('every storm is as wide as the number', row.items.every((p) => Math.abs(p.w / p.thing.metres - 1) < 1e-9), row.items.map((p) => p.w))
check('each kind\'s box has its own shape', STORM_KINDS.every((k) => Math.abs(box[k].w / box[k].h - STORM_ASPECT[k]) < 1e-9), STORM_KINDS.map((k) => (box[k].w / box[k].h).toFixed(3)))
check(`a tornado 4.2 km wide stands ${FUNNEL_TALL}x that`, Math.abs(box.funnel.h - 4200 * FUNNEL_TALL) < 1e-6, box.funnel.h)
check('an oval lies flat (wider than tall)', box.oval.w > box.oval.h)
check('the same name gives the same look every time (seeded)', stormLook('hurricane', 'Katrina', null, false).seed === stormLook('hurricane', 'Katrina', null, false).seed
  && stormLook('hurricane', 'Katrina', null, false).seed !== stormLook('hurricane', 'Ida', null, false).seed)
check('no colour: the kind\'s own', JSON.stringify(stormLook('oval', 'S', null, false).colour) === JSON.stringify([0xc1 / 255, 0x50 / 255, 0x2e / 255]))

// 5. A tornado on the @zoomfrom body's surface is seen FROM ABOVE: round, still as wide as the number.
{
  const z = parseThings('@zoomfrom Earth | 12742 km | sphere3d\nTornado | 4.2 km | storm | funnel\nHexagon | 32000 km | storm | hexagon\nBig twister | 20000 km | storm | funnel')
  const zr = placeRow(z.things, {}, {}, {}, undefined, z.zoomFrom)
  const tw = zr.items.find((p) => p.thing.name === 'Tornado')
  const big = zr.items.find((p) => p.thing.name === 'Big twister')
  check('on Earth: the tornado is seen from above - round, as wide as the number', tw.draw.look.topDown && Math.abs(tw.w - 4200) < 1e-6 && Math.abs(tw.h - 4200) < 1e-6, [tw.w, tw.h])
  check('bigger than Earth (not on it): side on, as before', !big.draw.look.topDown && Math.abs(big.h / big.w - FUNNEL_TALL) < 1e-9)
  const plain = placeRow(parseThings('Tornado | 4.2 km | storm | funnel\nB | 2 km').things, {}, {}, {})
  check('no @zoomfrom: side on, as before', !plain.items.find((p) => p.thing.name === 'Tornado').draw.look.topDown)
}

console.log(failed ? `\n${failed} check(s) FAILED` : '\nAll storm checks passed.')
process.exit(failed ? 1 : 0)
