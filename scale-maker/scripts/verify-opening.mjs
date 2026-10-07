// The Static opening: frame 0 shows the first object at its full arrival size, wholly on screen,
// its caption written in full; nothing moves until its hold is over. Fly in is left as it was.
import { parseThings } from '../src/lib/parse.ts'
import { camerasAt, captionAt, DEFAULT_TOUR, FPS, HEIGHT, onScreen, placeRow, planTour, stageOf, WIDTH, punchAt } from '../src/lib/layout.ts'
import { shakeAt, DEFAULT_FX } from '../src/lib/effects.ts'
import { DEFAULT_HOOK, hookTextAt, titleBoxAt } from '../src/lib/hook.ts'

const FONT = 46
const lists = {
  craters: 'Meteor Crater | 1.2 km | circle | #b08968\nNördlinger Ries | 24 km | circle | #7d8c6a\nTycho | 85 km | circle | #e8e4dc\nChicxulub | 180 km | circle | #3d6e82\nMead | 270 km | circle | #c9a05a\nOdysseus | 445 km | circle | #dde6ea\nRembrandt | 716 km | circle | #8a7f72\nMare Imbrium | 1145 km | circle | #5a5a5e\nCaloris Planitia | 1550 km | circle | #b8ab98\nSouth Pole-Aitken | 2500 km | circle | #6b6560\nValhalla | 3800 km | circle | #a9c4d6\nMars | 6779 km | sphere3d | mars.jpg',
  planets: 'Mercury | 4,879 km | circle\nVenus | 12,104 km | circle\nEarth | 12,742 km | circle\nJupiter | 139,820 km | circle',
  tall: 'Human | 1.8\nBus | 12\nEiffel Tower | 330',
  // 2026-10-07: 4 x 10^18 from end to end, run biggest first - frame 0 is the Sun.
  sunToAtom: 'Carbon atom | 340 pm | micro | atom\nInfluenza A virus | 100 nm | micro | virus\nRed blood cell | 7 µm | micro | cell\nGrain of sand | 0.4 mm | micro | mineral\nBasketball | 24 cm | circle | #d2691e\nFAST telescope dish | 500 m | circle | #b8c4cc\nMeteor Crater | 1.2 km | crater | #b08968 | fresh\nOlympus Mons | 600 km | circle | #a0522d\nMoon | 3474 km | sphere3d | moon.jpg\nEarth | 12742 km | sphere3d | earth.jpg\nJupiter | 139772 km | sphere3d | jupiter.jpg\nSun | 1391400 km | star3d',
}
let bad = 0
const check = (ok, what) => { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++ }
// Relative on the scale: on a carbon atom it is ~2.4e12 px per metre, so 1e-9 absolute is the 22nd digit.
const same = (a, b) => Math.abs(a.s - b.s) <= 1e-12 * Math.abs(b.s) && Math.abs(a.left - b.left) < 1e-6

for (const [name, paste] of Object.entries(lists)) for (const direction of ['ascending', 'descending']) for (const style of ['travel', 'slide']) for (const extras of [{}, { peek: true, punch: true, instantStart: false, drift: 60 }]) {
  const opts = { ...DEFAULT_TOUR, style, direction, opening: 'static', ...extras }
  const { things } = parseThings(paste)
  const row = placeRow(things, {}, {}, {}, { opts, fontSize: FONT })
  const tour = planTour(row, opts, FONT)
  const flyin = planTour(row, { ...opts, opening: 'flyin' }, FONT)
  const label = `${name}, ${direction}, ${style}${extras.peek ? ', peek+punch+drift on' : ''}`
  console.log(label)
  const hold = tour.legs.find((l) => l.kind === 'hold')
  const first = 0 // going down the row is stored biggest first, so the first shown is always item 0
  check(hold.start === 0 && hold.index === first, `the first hold starts at frame 0, on ${row.items[first].thing.name}`)
  check(tour.legs.every((l) => l.start >= hold.start || l.end <= 0), 'nothing with any length before it (no empty sky, no fly-in)')
  const cam0 = camerasAt(row, tour, 0)[first]
  check(same(cam0, tour.cams[first]), 'frame 0 is the arrival shot itself (full size, not scaled down)')
  const box = onScreen(row.items[first], cam0, stageOf(opts))
  check(box.left >= 0 && box.left + box.width <= WIDTH && box.top >= 0 && box.top + box.height <= HEIGHT,
    `the first object is wholly on screen (${Math.round(box.width)} px wide, ${Math.round(box.width / WIDTH * 100)}% of the width)`)
  // Fly in ends on the same shot: Static is its last frame, shown from the start.
  const flyHold = flyin.legs.find((l) => l.kind === 'hold')
  check(same(cam0, camerasAt(row, flyin, flyHold.start)[first]), 'the same size and place Fly in lands on')
  const cap = captionAt(tour, 0)
  check(cap && cap.index === first && cap.opacity === 1 && cap.count === 1 && cap.rise === 0, 'its caption is written in full at frame 0 (name + final size)')
  let still = true
  for (let f = 0; f < Math.round(hold.end * FPS); f++) {
    const t = f / FPS
    if (!same(camerasAt(row, tour, t)[first], cam0)) still = false
    const s = shakeAt({ ...DEFAULT_FX, shake: { on: true, amount: 100 } }, tour, t)
    if (s.x || s.y) still = false
  }
  check(still, `no camera move or shake before the first hold ends (${hold.end.toFixed(2)} s)`)
  check(punchAt(tour) === null, 'no punch-in (or its whoosh) on the first frames')
  const next = Math.round(hold.end * FPS) + 3
  check(!same(camerasAt(row, tour, next / FPS)[first], cam0), 'the camera moves once the hold is over')
}
// The banner and the hook question: already hanging in place on frame 0 with the Static opening,
// leaving when they always did; Fly in keeps its drop.
console.log('the white bars')
const bars = { ...DEFAULT_HOOK, titleText: 'FROM THE SUN TO AN ATOM', question: 'THE LAST ONE YOU CANNOT SEE' }
check(titleBoxAt(bars, 0, true)?.y === 0 && hookTextAt(bars, 0, 'Q', true)?.y === 0, 'Static: both in place at frame 0')
check(titleBoxAt(bars, 0, false).y > 0 && hookTextAt(bars, 0, 'Q', false).y > 0, 'Fly in: both still drop in')
check([3, 4.3, 4.39].every((t) => titleBoxAt(bars, t, true)?.y === titleBoxAt(bars, t, false)?.y) && titleBoxAt(bars, 4.4, true) === null
  && [2.5, 3.0, 3.59].every((t) => hookTextAt(bars, t, 'Q', true)?.y === hookTextAt(bars, t, 'Q', false)?.y) && hookTextAt(bars, 3.6, 'Q', true) === null,
  'Static: they leave on exactly the same frames as before')
console.log(bad ? `\n${bad} check(s) FAILED` : '\nAll opening checks passed.')
process.exit(bad ? 1 : 0)
