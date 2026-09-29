// npm run verify:textures - a planet and a sky picture are found under EITHER name: the short
// one `npm run fetch-textures` saves ("venus.jpg") or the set's own ("2k_venus_atmosphere.jpg").
import { parseThings } from '../src/lib/parse.ts'
import { backdropIn, missingRings, placeRow, RING, ringOf, textureFor } from '../src/lib/layout.ts'
import { makeGenericRing, ringProfile } from './generic-ring.mjs'

let failed = 0
const check = (what, ok, got) => {
  if (ok) console.log('  ok   ' + what)
  else { failed++; console.log('  FAIL ' + what + (got === undefined ? '' : '\n       got: ' + JSON.stringify(got))) }
}

const folder = (...names) => Object.fromEntries(names.map((n) => [n.toLowerCase(), { url: '/t/' + n, average: null }]))
const thing = (line) => parseThings(line).things[0]
const found = (line, textures) => textureFor(thing(line), textures)?.url ?? null

const fetched = folder('mercury.jpg', 'venus.jpg', 'venus-surface.jpg', 'earth.jpg', 'saturn-ring.png', 'stars.jpg', 'milkyway.jpg')
const byHand = folder('2k_mercury.jpg', '2k_venus_atmosphere.jpg', '2k_venus_surface.jpg', '2k_earth_daymap.jpg', '2k_stars.jpg', '2k_stars_milky_way.jpg')

console.log('\nFetched names')
check('Mercury finds mercury.jpg', found('Mercury | 4879 km | sphere3d', fetched) === '/t/mercury.jpg')
check('Venus finds venus.jpg (the cloud tops)', found('Venus | 12104 km | sphere3d', fetched) === '/t/venus.jpg')
check('Earth finds earth.jpg', found('Earth | 12742 km | sphere3d', fetched) === '/t/earth.jpg')
check('a line naming the old file finds the new one', found('Earth | 12742 km | sphere3d | 2k_earth_daymap.jpg', fetched) === '/t/earth.jpg')
check('venus-surface.jpg can be named', found('Venus | 12104 km | sphere3d | venus-surface.jpg', fetched) === '/t/venus-surface.jpg')
check('Stars', backdropIn(fetched, 'stars')?.url === '/t/stars.jpg')
check('Milky Way', backdropIn(fetched, 'milkyway')?.url === '/t/milkyway.jpg')
check('Plain is no picture', backdropIn(fetched, 'plain') === null)

console.log('\nThe set\'s own names (downloaded by hand)')
check('Mercury finds 2k_mercury.jpg', found('Mercury | 4879 km | sphere3d', byHand) === '/t/2k_mercury.jpg')
check('Venus finds 2k_venus_atmosphere.jpg', found('Venus | 12104 km | sphere3d', byHand) === '/t/2k_venus_atmosphere.jpg')
check('Earth finds 2k_earth_daymap.jpg', found('Earth | 12742 km | sphere3d', byHand) === '/t/2k_earth_daymap.jpg')
check('a line naming the new file finds the old one', found('Venus | 12104 km | sphere3d | venus.jpg', byHand) === '/t/2k_venus_atmosphere.jpg')
check('Stars from 2k_stars.jpg', backdropIn(byHand, 'stars')?.url === '/t/2k_stars.jpg')
check('Milky Way from 2k_stars_milky_way.jpg', backdropIn(byHand, 'milkyway')?.url === '/t/2k_stars_milky_way.jpg')

console.log('\nNothing there')
check('a missing texture is null, not a guess', found('Pluto | 2377 km | sphere3d', fetched) === null)
check('a missing sky is null', backdropIn(folder(), 'milkyway') === null)

console.log('\nRings on any planet')
const withRings = folder('saturn.jpg', 'saturn-ring.png', 'uranus.jpg', 'generic-ring.png', 'neptune.jpg')
const ringed = (line, textures = withRings) => ringOf(thing(line), textures)
const auto = ringed('Saturn | 116460 km | sphere3d')
check('Saturn with no rings: field keeps its own measured rings', auto?.url === '/t/saturn-ring.png' && auto.inner === RING.inner && auto.outer === RING.outer && auto.tilt === RING.tiltDegrees, auto)
const named = ringed('Uranus | 50724 km | sphere3d | rings:generic-ring.png')
check('a rings: field with no sizes gets 1.2-2.3, tipped 27 degrees', named?.url === '/t/generic-ring.png' && named.inner === 1.2 && named.outer === 2.3 && named.tilt === 27, named)
const own = ringed('Uranus | 50724 km | sphere3d | rings:generic-ring.png 1.6-2 98deg')
check('its own sizes and tilt win', own?.inner === 1.6 && own.outer === 2 && own.tilt === 98, own)
check('a planet with no rings: field and no ring picture has none', ringed('Neptune | 49244 km | sphere3d') === null)
check('the old ring name is found under the new one', ringed('Saturn | 116460 km | sphere3d | rings:saturn-ring.png', folder('saturn.jpg', '2k_saturn_ring_alpha.png'))?.url === '/t/2k_saturn_ring_alpha.png')
const lost = parseThings('Uranus | 50724 km | sphere3d | rings:not-there.png\nNeptune | 49244 km | sphere3d').things
check('a named ring picture that is not there is reported, the planet drawn without', missingRings(lost, withRings).map((t) => t.name).join() === 'Uranus' && ringOf(lost.find((t) => t.name === 'Uranus'), withRings) === null)
const row = placeRow(parseThings('Uranus | 50724 km | sphere3d | rings:generic-ring.png 1.2-3\nNeptune | 49244 km | sphere3d').things, {}, {}, withRings)
const u = row.items.find((p) => p.thing.name === 'Uranus')
check('room is kept for each planet\'s own rings (3 radii = 1 diameter each side)', Math.abs(u.pad - u.w) < 1e-6, u.pad / u.w)

console.log('\nThe made ring picture')
const png = makeGenericRing()
check('it is a PNG', png.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])))
check('the same picture every time', makeGenericRing().equals(png))
const { alpha, gaps } = ringProfile()
const at = (x) => alpha[Math.floor(x * alpha.length)]
check('faint: the most solid band is 35% solid', Math.abs(Math.max(...alpha) - 0.35) < 1e-9)
check('two clear gaps', gaps.length === 2 && gaps.every((g) => at(g.at) < 0.005), gaps.map((g) => at(g.at)))
check('the edges fade out, not stop dead', at(0) < 0.01 && at(0.999) < 0.01)
check('and it is not empty: most of it is ring', alpha.filter((a) => a > 0.05).length > alpha.length * 0.6)

console.log(failed ? `\n${failed} texture check(s) FAILED.` : '\nAll texture checks passed.')
process.exitCode = failed ? 1 : 0
