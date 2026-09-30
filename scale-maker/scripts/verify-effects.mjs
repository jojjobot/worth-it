// npm run verify:effects - the movement effects, checked frame by frame against the camera
// path they are worked out from: each is there while the camera moves, gone while it holds,
// and never jumps. Pure numbers - what the scene draws comes from these.
import { parseThings } from '../src/lib/parse.ts'
import { DEFAULT_TOUR, FPS, framesFor, HEIGHT, onScreen, placeRow, planTour, tourCamera } from '../src/lib/layout.ts'
import { blurAt, DEFAULT_FX, depthBlurAt, focusAt, fxOf, motionAt, shakeAt, speedLinesAt, streakAt, strength } from '../src/lib/effects.ts'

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
// The entrance never moves the camera, so nothing is ever unseen-then-seen; kept for the checks below.
// is allowed on the frame it first appears (it was wholly off the left edge the frame before).
const fly = tour.legs.find((l) => l.kind === 'entrance')
const unseen = (i) => { const b = onScreen(row.items[0], tourCamera(row, tour, (i - 1) / FPS)); return frames[i].leg === fly && b.left + b.width < 0 }
let jump = 0, at = 0
for (let i = 1; i < total; i++) if (!unseen(i) && Math.abs(blur[i] - blur[i - 1]) > jump) { jump = Math.abs(blur[i] - blur[i - 1]); at = i }
check(`it fades in and out where it can be seen: biggest change in one frame ${jump.toFixed(1)} px (frame ${at})`, jump < 4, jump)
const landing = tour.legs.filter((l) => l.kind === 'travel' || l.kind === 'entrance').map((l) => blur[Math.min(total - 1, Math.round(l.end * FPS) - 1)])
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

const ALL_ON = fxOf({ lines: { on: true, amount: 40 }, shake: { on: true, amount: 25 }, focus: { on: true, amount: 40 } })

console.log('\nspeed lines')
const lineSets = frames.map((x) => speedLinesAt(ALL_ON, x.m, x.f))
check('off by default', frames.every((x) => speedLinesAt(DEFAULT_FX, x.m, x.f).length === 0))
check('none while the camera holds', frames.every((x, i) => !(x.leg.kind === 'hold' && x.t > x.leg.start + 1 / FPS) || lineSets[i].length === 0))
check('only in the bands along the top and bottom edges', lineSets.flat().every((l) => l.y < 0.16 * HEIGHT || l.y > 0.84 * HEIGHT))
const lop = lineSets.map((ls) => Math.max(0, ...ls.map((l) => l.opacity)))
let lj = 0
for (let i = 1; i < total; i++) if (!unseen(i)) lj = Math.max(lj, Math.abs(lop[i] - lop[i - 1]))
check(`they fade in and out: opacity changes by ${lj.toFixed(2)} at most in a frame`, lj < 0.2, lj)
check('the same frame always draws the same lines (preview == export)', JSON.stringify(speedLinesAt(ALL_ON, frames[300].m, 300)) === JSON.stringify(lineSets[300]))

console.log('\ncamera shake')
const landings = tour.legs.filter((l) => l.kind === 'entrance' || l.kind === 'travel').map((l) => l.end)
const shakes = frames.map((x) => shakeAt(ALL_ON, tour, x.t))
check('off by default', frames.every((x) => { const s = shakeAt(DEFAULT_FX, tour, x.t); return s.x === 0 && s.y === 0 }))
check('only in the 0.18 s after a landing', frames.every((x, i) => (shakes[i].x === 0 && shakes[i].y === 0) || landings.some((a) => x.t >= a && x.t < a + 0.18)))
check(`on every landing (${landings.length})`, landings.every((a) => { const s = shakeAt(ALL_ON, tour, a + 1 / FPS); return Math.hypot(s.x, s.y) > 0.5 }))
const biggest = Math.max(...shakes.map((s) => Math.hypot(s.x, s.y)))
check(`small at its default: ${biggest.toFixed(1)} px at most`, biggest > 1 && biggest < 6, biggest)
check('it has died away by the end of it', landings.every((a) => { const s = shakeAt(ALL_ON, tour, a + 0.17); return Math.hypot(s.x, s.y) < 0.3 }))

console.log('\ndepth blur')
const n = row.items.length
check('off by default', DEFAULT_FX.focus.on === false)
const holdsOk = tour.legs.filter((l) => l.kind === 'hold').every((h) => {
  const f = focusAt(tour, (h.start + h.end) / 2, n)
  return f[h.index] === 1 && f.every((v, i) => i === h.index || v === 0)
})
check('holding: the one looked at is sharp, all the others soft', holdsOk)
const tr = tour.legs.find((l) => l.kind === 'travel')
const mid = focusAt(tour, (tr.start + tr.end) / 2, n)
check('mid-travel the focus is shared between the one left and the one arrived at', Math.abs(mid[tr.from] - 0.5) < 0.01 && Math.abs(mid[tr.to] - 0.5) < 0.01)
const endFocus = focusAt(tour, tour.total - 0.01, n)
check('the last wide shot ends with everything sharp', endFocus.every((v) => v > 0.999), endFocus)
check('full strength blurs a big object 4 px at the default, and a speck never beyond 12% of its size',
  Math.abs(depthBlurAt(ALL_ON, 0, 500) - 4) < 1e-9 && depthBlurAt(ALL_ON, 0, 10) <= 1.2)
let fj = 0
for (let f = 1; f < total; f++) {
  const a = focusAt(tour, (f - 1) / FPS, n), b = focusAt(tour, f / FPS, n)
  for (let i = 0; i < n; i++) fj = Math.max(fj, Math.abs(depthBlurAt(ALL_ON, a[i], 500) - depthBlurAt(ALL_ON, b[i], 500)))
}
check(`focus pulls smoothly: ${fj.toFixed(2)} px change at most in a frame`, fj < 1, fj)

console.log('\nthe master intensity')
const fast = frames.reduce((b, x) => (Math.abs(x.m.pan) > Math.abs(b.m.pan) ? x : b), frames[0])
const scaled = (master) => fxOf({ ...ALL_ON, master })
check('0% turns every effect off', blurAt(scaled(0), fast.m) === 0 && streakAt(scaled(0), fast.m).length === 0 && speedLinesAt(scaled(0), fast.m, fast.f).length === 0 && depthBlurAt(scaled(0), 0, 500) === 0)
check('150% is half as much again as 100%, for each one', Math.abs(depthBlurAt(scaled(150), 0, 500) - 1.5 * depthBlurAt(scaled(100), 0, 500)) < 1e-9 &&
  Math.abs(blurAt(scaled(150), { pan: 20 }) - 1.5 * blurAt(scaled(100), { pan: 20 })) < 1e-9)
check('an effect that is off stays off at any intensity', blurAt(fxOf({ blur: { on: false, amount: 100 }, master: 150 }), fast.m) === 0)

console.log(failed ? `\n${failed} check(s) FAILED` : '\nAll effects checks passed.')
process.exit(failed ? 1 : 0)
