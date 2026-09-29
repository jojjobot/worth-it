// npm run verify:stars - a star's colour comes from its temperature, computed (not looked up),
// and its edge is darker than its middle by the amount the brief asks for.
import { glowAt, glowReach, GRANULES, haloShape, hasSpots, SPOTS, kelvinToHex, kelvinToLinear, limb, linearToHex, starBackground, toSrgb } from '../src/lib/stars.ts'
import { parseThings } from '../src/lib/parse.ts'
import { placeRow } from '../src/lib/layout.ts'

let failed = 0
const check = (what, ok, got) => {
  if (ok) console.log('  ok   ' + what)
  else { failed++; console.log('  FAIL ' + what + (got === undefined ? '' : '\n       got: ' + JSON.stringify(got))) }
}
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
const near = (hex, want, tol) => rgb(hex).every((c, i) => Math.abs(c - rgb(want)[i]) <= tol)

console.log('\nColour from temperature (against Mitchell Charity\'s blackbody table, CIE 1931 2-degree, sRGB)')
// Values copied from vendian.org/mncharity/dir3/blackbody/UnstableURLs/bbr_color.html (the "2deg" rows), fetched 2026-09-29.
for (const [k, want] of [[3000, '#ffb969'], [4000, '#ffd5a1'], [5000, '#ffe7cc'], [6500, '#fff9fb'], [10000, '#cfdaff'], [20000, '#adc1ff']]) {
  check(`${k}K is ${want} give or take 8`, near(kelvinToHex(k), want, 8), kelvinToHex(k))
}
check('6500K (the screen\'s own white) is white', rgb(kelvinToHex(6500)).every((c) => c >= 248), kelvinToHex(6500))
check('the brightest channel is always full', [1500, 3500, 5778, 12100, 45000].every((k) => Math.max(...kelvinToLinear(k)) === 1))

const temps = [2500, 3000, 3500, 4000, 5000, 5778, 7000, 9000, 12000, 20000, 30000]
const blueOverRed = temps.map((k) => { const [r, , b] = kelvinToLinear(k); return b / r })
check('hotter is always bluer (blue/red rises with every step)', blueOverRed.every((v, i) => i === 0 || v > blueOverRed[i - 1]), blueOverRed)
check('any temperature works, not only listed ones', /^#[0-9a-f]{6}$/.test(kelvinToHex(3917)) && kelvinToHex(3917) !== kelvinToHex(4000))

console.log('\nLimb darkening')
check('full light in the middle of the disc', limb(1) === 1)
check('40% of the light at the very edge (the Sun\'s own coefficient)', Math.abs(limb(0) - 0.4) < 1e-9)
const edgeOnScreen = toSrgb(0.4) / toSrgb(1)
check('which on screen is 30-40% darker, as asked', edgeOnScreen >= 0.6 && edgeOnScreen <= 0.7, edgeOnScreen)
check('it falls off steadily, never brightens outward', [1, 0.9, 0.7, 0.5, 0.3, 0.1, 0].every((mu, i, a) => i === 0 || limb(mu) < limb(a[i - 1])))
const bg = starBackground(5778)
check('the flat stand-in starts at the star\'s colour, at the boiling surface\'s average', bg.includes(linearToHex(kelvinToLinear(5778), 1, GRANULES.headroom) + ' 0.00%'), bg)
check('and ends darker, at the edge of the disc', bg.includes(linearToHex(kelvinToLinear(5778), limb(Math.sqrt(1 - 0.995 ** 2)), GRANULES.headroom)), bg)

console.log('\nGranulation')
check('the brightest cell is exactly full, never clipped', Math.abs(GRANULES.headroom * (1 + GRANULES.contrast) - 1) < 1e-9)
check('+-15% on screen, as asked', GRANULES.contrast === 0.15)
check('a big cell lives 6-10 s', GRANULES.lifeSeconds >= 6 && GRANULES.lifeSeconds <= 10)

console.log('\nGlow')
const cool = haloShape(3000, 430), hot = haloShape(25000, 430)
check('the halo reaches 50% of the radius on a 3000K star', Math.abs(cool.width - 0.5) < 1e-9, cool)
check('and 30% on a 25000K star', Math.abs(hot.width - 0.3) < 1e-9, hot)
check('softer on the cool star, sharper on the hot one', cool.sharp < hot.sharp, [cool.sharp, hot.sharp])
const mids = [3000, 3600, 5778, 9940, 12100, 25000].map((k) => haloShape(k, 430).width)
check('the halo tightens steadily as the star gets hotter', mids.every((w, i) => i === 0 || w < mids[i - 1]), mids)
check('the corona hugs the surface: 4% of the radius', Math.abs(cool.corona - 0.04) < 1e-9)
check('the glow at the edge is dimmer than the limb (no bright ring)', glowAt(0, cool) < toSrgb(limb(0)) * GRANULES.headroom, [glowAt(0, cool), toSrgb(limb(0)) * GRANULES.headroom])
check('and falls off all the way out', [0, 0.02, 0.05, 0.1, 0.2, 0.4].every((x, i, a) => i === 0 || glowAt(x, cool) < glowAt(a[i - 1], cool)))
check('it is almost nothing at its reach', glowAt(glowReach(cool), cool) < 0.001 && glowAt(glowReach(hot), hot) < 0.001)
const giant = haloShape(12100, 34000) // Rigel just off screen, next to the Sun
check('a giant\'s glow is capped on screen (it washed the whole frame)', giant.width * 34000 <= 240 + 1e-6 && giant.corona * 34000 <= 24 + 1e-6, giant)

console.log('\nStarspots')
check('off unless ticked, even on a cool star', !hasSpots(3500, false))
check('ticked: a red supergiant gets them', hasSpots(3600, true))
check('ticked: an orange giant (Arcturus, 4286K) gets them', hasSpots(4286, true))
check('ticked: the Sun does not', !hasSpots(5778, true))
check('ticked: a hot blue star does not', !hasSpots(12100, true))
check('20-30% darker, as asked', SPOTS.darker >= 0.2 && SPOTS.darker <= 0.3)

console.log('\nIn the layout')
const row = placeRow(parseThings('Sun | 1391400 km | star3d | 5778K\nBetelgeuse | 1063030000 km | star3d | 3500K').things, {})
check('a star3d is drawn as a star with its temperature', row.items.every((p) => p.draw.kind === 'star') && row.items[1].draw.kelvin === 3500, row.items.map((p) => p.draw))
check('it is as wide as its size, with no ring room', row.items.every((p) => p.w === p.thing.metres && p.h === p.thing.metres && p.pad === 0))

console.log(failed ? `\n${failed} star check(s) FAILED.` : '\nAll star checks passed.')
process.exitCode = failed ? 1 : 0
