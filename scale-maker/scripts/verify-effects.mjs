// npm run verify:effects - the movement effects, checked frame by frame against the camera
// path they are worked out from: each is there while the camera moves, gone while it holds,
// and never jumps. Pure numbers - what the scene draws comes from these.
import { parseThings } from '../src/lib/parse.ts'
import { DEFAULT_TOUR, FPS, framesFor, onScreen, placeRow, planTour, tourCamera } from '../src/lib/layout.ts'
import { blurAt, DEFAULT_FX, fxOf, motionAt, streakAt, strength } from '../src/lib/effects.ts'

let failed = 0
const check = (what, ok, got) => {
  if (ok) console.log('  ok   ' + what)
  else { failed++; console.log('  FAIL ' + what + (got === undefined ? '' : '\n       got: ' + JSON.stringify(got))) }
}

const PLANETS = 'Mercury | 4,879 km | circle\nMars | 6,779 km | circle\nVenus | 12,104 km | circle\nEarth | 12,742 km | circle\nNeptune | 49,244 km | circle\nUranus | 50,724 km | circle\nSaturn | 116,460 km | circle\nJupiter | 139,820 km | circle'
const row = placeRow(parseThings(PLANETS).things, {})
const tour = planTour(row, DEFAULT_TOUR, 46)
const total = framesFor(tour.total)
const legAt = (t) => tour.legs.find((l) => t < l.end) ?? tour.legs.at(-1)
const frames = Array.from({ length: total }, (_, f) => {
  const t = f / FPS
  const m = motionAt(row, tour, t)
  return { f, t, leg: legAt(t), m }
})

console.log('\nsettings')
check('an old save with no effects gets the defaults', JSON.stringify(fxOf(undefined)) === JSON.stringify(DEFAULT_FX))
check('one missing effect is filled in, the rest kept', fxOf({ blur: { on: false, amount: 10 } }).streak.on === true && fxOf({ blur: { on: false, amount: 10 } }).blur.amount === 10)
check('defaults: blur and streak on, low; lines, shake and depth blur off',
  DEFAULT_FX.blur.on && DEFAULT_FX.streak.on && DEFAULT_FX.blur.amount <= 35 && DEFAULT_FX.streak.amount <= 35 && !DEFAULT_FX.lines.on && !DEFAULT_FX.shake.on && !DEFAULT_FX.focus.on)
check('an effect switched off is nothing, whatever its amount', strength(fxOf({ blur: { on: false, amount: 100 } }), 'blur') === 0)
check('the master scales it: 50% master halves it', strength(fxOf({ master: 50 }), 'blur') === strength(DEFAULT_FX, 'blur') / 2)

console.log('\nmotion blur (planets)')
const blur = frames.map((x) => blurAt(DEFAULT_FX, x.m))
const heldBlur = frames.filter((x, i) => (x.leg.kind === 'hold' || x.leg.kind === 'empty') && x.t > x.leg.start + 1 / FPS && blur[i] > 0)
check('none while the camera holds or the frame is empty', heldBlur.length === 0, heldBlur.slice(0, 3).map((x) => x.f))
const moving = frames.filter((x, i) => blur[i] > 0)
const share = moving.length / total
check(`only on frames that move (${(share * 100).toFixed(0)}% of this video)`, share > 0.05 && share < 0.5)
const peak = Math.max(...blur)
check(`strongest on the fastest travel, and gentle at the default: ${peak.toFixed(1)} px at most`, peak > 5 && peak < 20, peak)
// The fly-in starts at full speed - it FLIES in - so its blur starts at full strength too; that
// is allowed on the frame it first appears (it was wholly off the left edge the frame before).
const fly = tour.legs.find((l) => l.kind === 'flyin')
const unseen = (i) => { const b = onScreen(row.items[0], tourCamera(row, tour, (i - 1) / FPS)); return frames[i].leg === fly && b.left + b.width < 0 }
let jump = 0, at = 0
for (let i = 1; i < total; i++) if (!unseen(i) && Math.abs(blur[i] - blur[i - 1]) > jump) { jump = Math.abs(blur[i] - blur[i - 1]); at = i }
check(`it fades in and out where it can be seen: biggest change in one frame ${jump.toFixed(1)} px (frame ${at})`, jump < 4, jump)
const landing = tour.legs.filter((l) => l.kind === 'travel' || l.kind === 'flyin').map((l) => blur[Math.min(total - 1, Math.round(l.end * FPS) - 1)])
check('it has all but gone by the moment of each arrival', landing.every((b) => b < 2), landing.map((b) => +b.toFixed(1)))
check('switched off, there is none at all', frames.every((x) => blurAt(fxOf({ blur: { on: false, amount: 30 } }), x.m) === 0))

console.log('\nstar streak (planets)')
const streak = frames.map((x) => streakAt(DEFAULT_FX, x.m))
check('none while the camera holds', frames.every((x, i) => !(x.leg.kind === 'hold' && x.t > x.leg.start + 1 / FPS) || streak[i].length === 0))
const longest = Math.max(...streak.map((s) => s.length))
check(`short lines at the default: ${longest.toFixed(0)} px at the fastest moment`, longest > 20 && longest <= 40, longest)
check('it trails BEHIND the movement: the picture slides right, the lines reach left',
  frames.every((x, i) => streak[i].length === 0 || Math.abs(x.m.pan) < 1 || streak[i].dir === -Math.sign(x.m.pan)))
let sj = 0
for (let i = 1; i < total; i++) if (!unseen(i)) sj = Math.max(sj, Math.abs(streak[i].length - streak[i - 1].length))
check(`it grows and dies away, never jumps: ${sj.toFixed(1)} px at most in one frame`, sj < 8, sj)
check('no movement, no streak (the scene passes none when there are no stars)', streakAt(DEFAULT_FX, { pan: 0, zoom: 0 }).length === 0)

console.log(failed ? `\n${failed} check(s) FAILED` : '\nAll effects checks passed.')
process.exit(failed ? 1 : 0)
