// npm run verify:camera - the pull-back, checked frame by frame against the brief:
// starts tight on the smallest, widens smoothly and never back in, ends with the WHOLE row
// in frame, holds the last 2 seconds still, and brings each object in one after another.
import { parseThings } from '../src/lib/parse.ts'
import {
  cameraAt, cameraEnds, firstSeen, FPS, framesFor, GROUND_Y, HOLD_SECONDS, labelsAt, onScreen, placeRow, progressAt, roomAbove, WIDTH,
} from '../src/lib/layout.ts'

let failed = 0
const check = (what, ok, got) => {
  if (ok) console.log('  ok   ' + what)
  else { failed++; console.log('  FAIL ' + what + (got === undefined ? '' : '\n       got: ' + JSON.stringify(got))) }
}

const FONT = 46
const lists = {
  'the brief': 'Human | 1.8\nBus | 12\nBlue whale | 30\nStatue of Liberty | 93\nEiffel Tower | 330\nBurj Khalifa | 828',
  'all about the same size': 'A | 300\nB | 380\nC | 450\nD | 520\nE | 640\nF | 800',
  'just two': 'Ant | 0.005\nEverest | 8849',
  'the eight planets, as circles': 'Mercury | 4,879 km | circle\nVenus | 12,104 km | circle\nEarth | 12,742 km | circle\nMars | 6,779 km | circle\nJupiter | 139,820 km | circle\nSaturn | 116,460 km | circle\nUranus | 50,724 km | circle\nNeptune | 49,244 km | circle',
  'twelve, 1 mm to 10 km': Array.from({ length: 12 }, (_, i) => `T${i} | ${String(+(0.001 * Math.pow(10, (i * 7) / 11)).toPrecision(3))}`).join('\n'),
}

for (const [title, paste] of Object.entries(lists)) {
  console.log(`\n${title}`)
  const { things, problems } = parseThings(paste)
  check('reads cleanly', problems.length === 0, problems)
  const row = placeRow(things, {})
  if (things.some((t) => t.shape === 'circle')) {
    check('circles: a sphere, as wide as it is tall, diameter = the size', row.items.every((p) =>
      p.draw.kind === 'sphere' && p.w === p.thing.metres && p.h === p.thing.metres), row.items.map((p) => [p.draw.kind, p.w, p.h]))
  }
  const ends = cameraEnds(row, FONT)
  const total = framesFor(25)
  const room = roomAbove(FONT)
  const cams = Array.from({ length: total }, (_, f) => cameraAt(ends, progressAt(f, total)))

  const first = onScreen(row.items[0], cams[0])
  const firstCentre = first.left + first.width / 2
  check('frame 0: the smallest is centred', Math.abs(firstCentre - WIDTH / 2) < 1, firstCentre)
  check('frame 0: the smallest fills a good part of the screen',
    first.height >= 0.5 * room || first.width >= 0.6 * WIDTH, { height: first.height, width: first.width })

  let widening = true
  for (let f = 1; f < total; f++) if (cams[f].s > cams[f - 1].s * (1 + 1e-9)) widening = false
  check('the camera only ever pulls back', widening)

  // No jumps: the zoom from one frame to the next never changes by more than a set share.
  let worst = 0
  for (let f = 1; f < total; f++) worst = Math.max(worst, Math.abs(Math.log(cams[f].s / cams[f - 1].s)))
  check(`smooth: the biggest one-frame zoom step is ${(Math.exp(worst) * 100 - 100).toFixed(1)}%`, Math.exp(worst) < 1.25, worst)

  const holdFrom = total - HOLD_SECONDS * FPS - 1
  const held = cams.slice(holdFrom).every((c) => c.s === cams[total - 1].s && c.left === cams[total - 1].left)
  check(`the last ${HOLD_SECONDS} seconds are held still`, held)

  const last = cams[total - 1]
  const boxes = row.items.map((it) => onScreen(it, last))
  const inFrame = boxes.every((b) => b.left >= 0 && b.left + b.width <= WIDTH && b.top >= GROUND_Y - room)
  check('the final shot has EVERY object in frame', inFrame, boxes.map((b) => [Math.round(b.left), Math.round(b.width)]))
  const tallest = Math.max(...boxes.map((b) => b.height))
  const wide = row.items.at(-1).x + row.items.at(-1).w
  console.log(`       final shot: tallest ${Math.round(tallest)} px of ${Math.round(room)} px room; row ${Math.round(wide * last.s)} px of ${WIDTH}`)

  // When does each one come into view? It should be one after another, spread out.
  const enters = row.items.map((it) => {
    for (let f = 0; f < total; f++) {
      const b = onScreen(it, cams[f])
      if (b.left < WIDTH && b.left + b.width > 0 && b.height >= 6) return f / FPS
    }
    return null
  })
  check('every object comes into view', enters.every((t) => t !== null), enters)
  console.log('       comes into view at: ' + row.items.map((it, i) => `${it.thing.name} ${enters[i]?.toFixed(1)}s`).join(', '))

  // Labels: never two readable ones on top of each other, at ANY frame; each one fades in
  // after its object arrives; and the biggest is always named at the end.
  const seen = firstSeen(row, ends, total)
  let clash = null
  for (let f = 0; f < total && !clash; f++) {
    const ls = labelsAt(row, cams[f], f, seen, FONT).filter((l) => l.opacity > 0.5)
    for (let a = 0; a < ls.length && !clash; a++) for (let b = a + 1; b < ls.length; b++) {
      const ox = Math.min(ls[a].cx + ls[a].width / 2, ls[b].cx + ls[b].width / 2) - Math.max(ls[a].cx - ls[a].width / 2, ls[b].cx - ls[b].width / 2)
      const oy = Math.min(ls[a].top + ls[a].height, ls[b].top + ls[b].height) - Math.max(ls[a].top, ls[b].top)
      if (ox > 0 && oy > 0 && ox * oy > 0.03 * Math.min(ls[a].width * ls[a].height, ls[b].width * ls[b].height)) { clash = { frame: f, a: ls[a].item.thing.name, b: ls[b].item.thing.name }; break }
    }
  }
  check('no two readable labels overlap, at any frame', !clash, clash)
  const early = row.items.findIndex((_, i) => seen[i] > 0 && labelsAt(row, cams[seen[i]], seen[i], seen, FONT)[i].opacity > 0.01)
  check('a label is invisible on the frame its object arrives, then fades in', early === -1, early)
  const endLabels = labelsAt(row, last, total - 1, seen, FONT)
  check('the biggest object is named in the final shot', endLabels.at(-1).opacity > 0.99, endLabels.at(-1).opacity)
  console.log('       named in the final shot: ' + endLabels.filter((l) => l.opacity > 0.5).map((l) => l.item.thing.name).join(', '))

  // Half of the zoom (in doublings) should not be over in the first moment, nor the last.
  const halfway = Math.sqrt(ends.start.s * ends.end.s)
  const halfFrame = cams.findIndex((c) => c.s <= halfway)
  console.log(`       half the zoom (in doublings) is done at ${(halfFrame / FPS).toFixed(1)}s of ${(total / FPS).toFixed(0)}s`)
}

console.log(failed ? `\n${failed} check(s) FAILED` : '\nAll camera checks passed.')
process.exit(failed ? 1 : 0)
