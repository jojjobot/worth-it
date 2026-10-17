// npm run verify:stars - a star wears the Sun's texture recoloured by its temperature: the
// Sun looks exactly like its texture, cooler is redder, hotter is bluer and smoother, no two
// stars show the same face, and the glow and starspots follow the temperature.
import {
  glowAt, glowReach, haloShape, hasSpots, kelvinToHex, limb, rampColour, rampPlace, RAMP_MID, SPOTS, starBackground,
  starColour, starHex, starLook, starVariety, SURFACE, SURFACE_FILES,
} from '../src/lib/stars.ts'
import { parseThings } from '../src/lib/parse.ts'
import { placeRow, starsWithoutSurface } from '../src/lib/layout.ts'

let failed = 0
const check = (what, ok, got) => {
  if (ok) console.log('  ok   ' + what)
  else { failed++; console.log('  FAIL ' + what + (got === undefined ? '' : '\n       got: ' + JSON.stringify(got))) }
}
const to255 = (rgb) => rgb.map((c) => Math.round(c * 255))
const same = (a, b, tol = 1) => a.every((c, i) => Math.abs(c - b[i]) <= tol)

console.log('\nThe Sun looks like its own texture')
const sun = starLook(5778)
// Measured off sun.jpg on 2026-09-29: its darkest 2%, middle and brightest 2%.
check('dark end = the texture\'s darkest colour (196,51,4)', same(to255(sun.dark), [196, 51, 4]), to255(sun.dark))
check('middle = the texture\'s middle colour (253,131,20)', same(to255(sun.mid), [253, 131, 20]), to255(sun.mid))
check('light end = the texture\'s brightest colour (254,245,202)', same(to255(sun.light), [254, 245, 202]), to255(sun.light))
check('the texture\'s middle brightness lands on the middle colour', Math.abs(rampPlace(SURFACE.mid, 1) - RAMP_MID) < 1e-9)
check('and its darkest / brightest on the two ends', rampPlace(SURFACE.lo, 1) === 0 && rampPlace(SURFACE.hi, 1) === 1)
check('the ramp is continuous through its middle', same(to255(rampColour(sun, RAMP_MID - 1e-9)), to255(rampColour(sun, RAMP_MID + 1e-9))))

console.log('\nColour from temperature')
// How much green and blue there is next to the red: crimson -> orange -> white -> blue rises
// all the way. (Plain "red minus blue" is no measure: deep crimson is also DARKER.)
const coolness = (k) => { const [r, g, b] = starColour(k); return (g + b) / r }
const temps = [2600, 3200, 3600, 4300, 5000, 5778, 7500, 9940, 12100, 25000]
const cools = temps.map(coolness)
check('cooler is always redder, hotter always bluer', cools.every((v, i) => i === 0 || v > cools[i - 1]), cools.map((v) => v.toFixed(2)))
check('a 3200K supergiant and a 4600K giant are clearly different colours', !same(to255(starColour(3200)), to255(starColour(4586)), 40), [starHex(3200), starHex(4586)])
check('a hot star is blue-white', (() => { const [r, g, b] = to255(starColour(12100)); return b >= 250 && r < b })(), starHex(12100))
check('a red supergiant is deep red', (() => { const [r, g, b] = to255(starColour(3300)); return r > 180 && g < 60 && b < 30 })(), starHex(3300))
check('any temperature works, between the rows as well', starHex(3917) !== starHex(4000) && /^#[0-9a-f]{6}$/.test(starHex(3917)))
check('hot stars are smoother (less of the texture\'s contrast) than cool ones', starLook(12100).contrast < starLook(5778).contrast && starLook(5778).contrast <= starLook(3300).contrast)
check('the true (physical) colour is still worked out, for reference', kelvinToHex(6500).startsWith('#ff'))

console.log('\nNo two stars alike')
const faces = [1.1, 22.7, 35.2, 48.9, 63.3, 71.0, 88.4].map(starVariety)
check('each star is turned to its own longitude', new Set(faces.map((f) => f.offset.toFixed(3))).size === faces.length)
check('flipped both ways across the set', faces.some((f) => f.flipU) && faces.some((f) => !f.flipU) && faces.some((f) => f.flipV) && faces.some((f) => !f.flipV))
check('each turns visibly, 10-16 s a turn', faces.every((f) => f.turnSeconds >= 10 && f.turnSeconds <= 16))
check('the same star gets the same face every render', JSON.stringify(starVariety(22.7)) === JSON.stringify(faces[1]))

console.log('\nLimb darkening')
check('full light in the middle of the disc', limb(1) === 1)
check('40% of the light at the very edge (the Sun\'s own coefficient)', Math.abs(limb(0) - 0.4) < 1e-9)
const bg = starBackground(5778)
check('the flat stand-in starts at the star\'s own colour', bg.startsWith(`radial-gradient(circle, ${starHex(5778)} 0.00%`), bg.slice(0, 60))

console.log('\nGlow')
const cool = haloShape(3000, 430), hot = haloShape(25000, 430)
check('the halo reaches 50% of the radius on a 3000K star', Math.abs(cool.width - 0.5) < 1e-9, cool)
check('and 30% on a 25000K star', Math.abs(hot.width - 0.3) < 1e-9, hot)
check('softer on the cool star, sharper on the hot one', cool.sharp < hot.sharp, [cool.sharp, hot.sharp])
const mids = [3000, 3600, 5778, 9940, 12100, 25000].map((k) => haloShape(k, 430).width)
check('the halo tightens steadily as the star gets hotter', mids.every((w, i) => i === 0 || w < mids[i - 1]), mids)
check('the glow at the edge is dimmer than the disc\'s own edge (no bright ring)', glowAt(0, cool) < 0.66, glowAt(0, cool))
check('and falls off all the way out', [0, 0.02, 0.05, 0.1, 0.2, 0.4].every((x, i, a) => i === 0 || glowAt(x, cool) < glowAt(a[i - 1], cool)))
check('it is almost nothing at its reach', glowAt(glowReach(cool), cool) < 0.001 && glowAt(glowReach(hot), hot) < 0.001)
const giant = haloShape(12100, 34000) // Rigel just off screen, next to the Sun
check('a giant\'s glow is capped on screen (it washed the whole frame)', giant.width * 34000 <= 240 + 1e-6 && giant.corona * 34000 <= 24 + 1e-6, giant)

console.log('\nStarspots')
check('off unless ticked, even on a cool star', !hasSpots(3500, false))
check('ticked: a red supergiant gets them', hasSpots(3600, true))
check('ticked: the Sun does not', !hasSpots(5778, true))
check('ticked: a hot blue star does not', !hasSpots(12100, true))
check('20-30% darker, as asked', SPOTS.darker >= 0.2 && SPOTS.darker <= 0.3)

console.log('\nIn the layout')
const withSun = { 'sun.jpg': { url: '/t/sun.jpg', average: null } }
const row = placeRow(parseThings('Sun | 1391400 km | star3d | 5778K\nBetelgeuse | 1063030000 km | star3d | 3500K').things, {}, {}, withSun)
check('a star3d is drawn as a star with its temperature', row.items.every((p) => p.draw.kind === 'star') && row.items[1].draw.kelvin === 3500, row.items.map((p) => p.draw))
check('wearing sun.jpg', row.items.every((p) => p.draw.surface === '/t/sun.jpg'))
const bare = placeRow(parseThings('Sun | 1391400 km | star3d\nRigel | 109781000 km | star3d | 12100K').things, {}, {}, {})
check('without sun.jpg: plain discs, and the list is told', bare.items.every((p) => p.draw.surface === null) && starsWithoutSurface(bare.items.map((p) => p.thing), {}).length === 2)
check('the set\'s own name for it is found too', SURFACE_FILES.includes('2k_sun.jpg'))
check('it is as wide as its size, with no ring room', row.items.every((p) => p.w === p.thing.metres && p.h === p.thing.metres && p.pad === 0))

console.log(failed ? `\n${failed} star check(s) FAILED.` : '\nAll star checks passed.')
process.exitCode = failed ? 1 : 0
