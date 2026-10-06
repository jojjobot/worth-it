// The Static opening: frame 0 shows the first object at its full arrival size, wholly on screen,
// its caption written in full; nothing moves until its hold is over. Fly in is left as it was.
import { parseThings } from '../src/lib/parse.ts'
import { camerasAt, captionAt, DEFAULT_TOUR, FPS, HEIGHT, onScreen, placeRow, planTour, stageOf, WIDTH, punchAt } from '../src/lib/layout.ts'
import { shakeAt, DEFAULT_FX } from '../src/lib/effects.ts'

const FONT = 46
const lists = {
  craters: 'Meteor Crater | 1.2 km | circle | #b08968\nNördlinger Ries | 24 km | circle | #7d8c6a\nTycho | 85 km | circle | #e8e4dc\nChicxulub | 180 km | circle | #3d6e82\nMead | 270 km | circle | #c9a05a\nOdysseus | 445 km | circle | #dde6ea\nRembrandt | 716 km | circle | #8a7f72\nMare Imbrium | 1145 km | circle | #5a5a5e\nCaloris Planitia | 1550 km | circle | #b8ab98\nSouth Pole-Aitken | 2500 km | circle | #6b6560\nValhalla | 3800 km | circle | #a9c4d6\nMars | 6779 km | sphere3d | mars.jpg',
  planets: 'Mercury | 4,879 km | circle\nVenus | 12,104 km | circle\nEarth | 12,742 km | circle\nJupiter | 139,820 km | circle',
  tall: 'Human | 1.8\nBus | 12\nEiffel Tower | 330',
}
let bad = 0
const check = (ok, what) => { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++ }
const same = (a, b) => Math.abs(a.s - b.s) < 1e-9 && Math.abs(a.left - b.left) < 1e-6

for (const [name, paste] of Object.entries(lists)) for (const style of ['travel', 'slide']) for (const extras of [{}, { peek: true, punch: true, instantStart: false, drift: 60 }]) {
  const opts = { ...DEFAULT_TOUR, style, opening: 'static', ...extras }
  const { things } = parseThings(paste)
  const row = placeRow(things, {}, {}, {}, { opts, fontSize: FONT })
  const tour = planTour(row, opts, FONT)
  const flyin = planTour(row, { ...opts, opening: 'flyin' }, FONT)
  const label = `${name}, ${style}${extras.peek ? ', peek+punch+drift on' : ''}`
  console.log(label)
  const hold = tour.legs.find((l) => l.kind === 'hold')
  check(hold.start === 0 && hold.index === 0, 'the first hold starts at frame 0')
  const cam0 = camerasAt(row, tour, 0)[0]
  check(same(cam0, tour.cams[0]), 'frame 0 is the arrival shot itself (full size, not scaled down)')
  const box = onScreen(row.items[0], cam0, stageOf(opts))
  check(box.left >= 0 && box.left + box.width <= WIDTH && box.top >= 0 && box.top + box.height <= HEIGHT,
    `the first object is wholly on screen (${Math.round(box.width)} px wide, ${Math.round(box.width / WIDTH * 100)}% of the width)`)
  // Fly in ends on the same shot: Static is its last frame, shown from the start.
  const flyHold = flyin.legs.find((l) => l.kind === 'hold')
  check(same(cam0, camerasAt(row, flyin, flyHold.start)[0]), 'the same size and place Fly in lands on')
  const cap = captionAt(tour, 0)
  check(cap && cap.index === 0 && cap.opacity === 1 && cap.count === 1 && cap.rise === 0, 'its caption is written in full at frame 0 (name + final size)')
  let still = true
  for (let f = 0; f < Math.round(hold.end * FPS); f++) {
    const t = f / FPS
    if (!same(camerasAt(row, tour, t)[0], cam0)) still = false
    const s = shakeAt({ ...DEFAULT_FX, shake: { on: true, amount: 100 } }, tour, t)
    if (s.x || s.y) still = false
  }
  check(still, `no camera move or shake before the first hold ends (${hold.end.toFixed(2)} s)`)
  check(punchAt(tour) === null, 'no punch-in (or its whoosh) on the first frames')
  const next = Math.round(hold.end * FPS) + 3
  check(!same(camerasAt(row, tour, next / FPS)[0], cam0), 'the camera moves once the hold is over')
}
console.log(bad ? `\n${bad} check(s) FAILED` : '\nAll opening checks passed.')
process.exit(bad ? 1 : 0)
