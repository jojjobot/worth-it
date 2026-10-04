// npm run verify:punch - the Style setting (2026-10-04): Punch is the default (an older saved
// scene with no style gets it), Natural is every number neutral whatever the sliders say, the
// sliders are held to their ranges, and the colour pushes find the right planets. What it LOOKS
// like: node scripts/render-zoom-test.mjs --planets (and --natural to compare).
import { DEFAULT_PUNCH, PUNCH_LIMITS, punchOf, tintFor } from '../src/lib/punch.ts'

let failed = 0
const check = (what, ok, got) => {
  if (ok) console.log('  ok   ' + what)
  else { failed++; console.log('  FAIL ' + what + (got === undefined ? '' : '\n       got: ' + JSON.stringify(got))) }
}

const old = punchOf(undefined, undefined)
check('no style saved (an older scene): Punch, at the defaults', old.on && old.saturation === DEFAULT_PUNCH.saturation && old.contrast === DEFAULT_PUNCH.contrast
  && old.rim === DEFAULT_PUNCH.rim / 100 && old.glow === DEFAULT_PUNCH.glow / 100, old)
check('the defaults: saturation 1.4 as asked', DEFAULT_PUNCH.saturation === 1.4)
const nat = punchOf('natural', { saturation: 2, contrast: 1.6, rim: 100, glow: 100 })
check('Natural: every number neutral, whatever the sliders say', !nat.on && nat.saturation === 1 && nat.contrast === 1 && nat.rim === 0 && nat.glow === 0, nat)
const wild = punchOf('punch', { saturation: 9, contrast: 0, rim: -5, glow: 400 })
check('the sliders are held to their ranges', wild.saturation === PUNCH_LIMITS.saturation[1] && wild.contrast === PUNCH_LIMITS.contrast[0] && wild.rim === 0 && wild.glow === 1, wild)
check('a slider missing from an older save takes its default', punchOf('punch', { rim: 20 }).saturation === DEFAULT_PUNCH.saturation)
check('Mars redder, Uranus and Neptune bluer - by texture file, either naming', tintFor('/api/textures/file/mars.jpg', true)[1] < 1 && tintFor('/x/2k_neptune.jpg', true)[0] < 1 && tintFor('/x/uranus.jpg', true)[0] < 1)
check('every other planet untouched, and nothing at all in Natural', tintFor('/x/jupiter.jpg', true).every((v) => v === 1) && tintFor('/x/mars.jpg', false).every((v) => v === 1))
check('a tint only ever takes colour away (never above 1)', ['mars', 'uranus', 'neptune'].every((n) => tintFor(`/x/${n}.jpg`, true).every((v) => v <= 1 && v > 0.5)))

console.log(failed ? `\n${failed} check(s) FAILED` : '\nAll punch checks passed.')
process.exit(failed ? 1 : 0)
