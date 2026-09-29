// npm run verify:textures - a planet and a sky picture are found under EITHER name: the short
// one `npm run fetch-textures` saves ("venus.jpg") or the set's own ("2k_venus_atmosphere.jpg").
import { parseThings } from '../src/lib/parse.ts'
import { backdropIn, textureFor } from '../src/lib/layout.ts'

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

console.log(failed ? `\n${failed} texture check(s) FAILED.` : '\nAll texture checks passed.')
process.exitCode = failed ? 1 : 0
