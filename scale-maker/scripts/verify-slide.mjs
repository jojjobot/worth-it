// npm run verify:slide - the slide-in style, checked frame by frame against the brief:
// 0.2 s of empty sky; each object shoots in from off the RIGHT and brakes to a stop dead centre
// at its arrival size; the one before goes out to the LEFT on the same clock - parked at the
// left edge (keepPrevious) or speeding up and gone; one zoom that never jumps, a little of it
// during the holds; nothing ever on top of anything else; the last shot is the whole line-up.
import { existsSync, readFileSync } from 'node:fs'
import { parseThings } from '../src/lib/parse.ts'
import {
  captionAt, DEFAULT_TOUR, FPS, framesFor, onScreen, placeRow, planTour, punchAt, SLIDE, slideCameras, slideZoom, stageOf, WIDTH,
} from '../src/lib/layout.ts'
import { motionAt } from '../src/lib/effects.ts'

let failed = 0
const check = (what, ok, got) => {
  if (ok) console.log('  ok   ' + what)
  else { failed++; console.log('  FAIL ' + what + (got === undefined ? '' : '\n       got: ' + JSON.stringify(got))) }
}

const FONT = 46
const lists = {
  'the eight planets': 'Mercury | 4,879 km | circle\nVenus | 12,104 km | circle\nEarth | 12,742 km | circle\nMars | 6,779 km | circle\nJupiter | 139,820 km | circle\nSaturn | 116,460 km | circle\nUranus | 50,724 km | circle\nNeptune | 49,244 km | circle',
  'the brief': 'Human | 1.8\nBus | 12\nBlue whale | 30\nStatue of Liberty | 93\nEiffel Tower | 330\nBurj Khalifa | 828',
  'all about the same size': 'A | 300\nB | 380\nC | 450\nD | 520\nE | 640\nF | 800',
  'just two, ant to Everest': 'Ant | 0.005\nEverest | 8849',
}
// The user's own list and settings, when there are any (data/ is theirs - only read).
let saved = null
if (existsSync('data/settings.json')) {
  try { saved = JSON.parse(readFileSync('data/settings.json', 'utf8')) } catch { /* unreadable: skip */ }
  if (saved?.paste && parseThings(saved.paste).problems.length === 0) lists['your own list'] = saved.paste
}

const visible = (b) => b.left < WIDTH && b.left + b.width > 0
const shown = (b) => Math.max(0, Math.min(WIDTH, b.left + b.width) - Math.max(0, b.left))

for (const keepPrevious of [true, false]) for (const [title, paste] of Object.entries(lists)) {
  console.log(`\n${title} - ${keepPrevious ? 'keeping the one before' : 'the one before leaves'}`)
  const { things } = parseThings(paste)
  const base = title === 'your own list' && saved
    ? { ...DEFAULT_TOUR, fill: saved.arriveFill ?? DEFAULT_TOUR.fill, layout: saved.layout ?? 'centred', centre: saved.centreLine ?? DEFAULT_TOUR.centre }
    : DEFAULT_TOUR
  const opts = { ...base, style: 'slide', keepPrevious }
  const stage = stageOf(opts)
  const row = placeRow(things, {}, {}, {}, { opts, fontSize: FONT })
  const tour = planTour(row, opts, FONT)
  const n = row.items.length
  const total = framesFor(tour.total)
  const boxes = Array.from({ length: total }, (_, f) => slideCameras(row, tour, f / FPS).map((c, i) => onScreen(row.items[i], c, stage)))
  const scale = Array.from({ length: total }, (_, f) => Math.exp(slideZoom(tour, f / FPS)))
  const cx = (b) => b.left + b.width / 2
  const frameOf = (t) => Math.round(t * FPS)

  // 1. The empty opening.
  const emptyFrames = Math.round(SLIDE.empty * FPS)
  check(`nothing on screen for the first ${SLIDE.empty} s (${emptyFrames} frames)`, boxes.slice(0, emptyFrames).every((bs) => bs.every((b) => !visible(b))))

  // 2. Every arrival: in from the right, braking all the way, stopping dead centre at its size.
  const arrivals = tour.legs.filter((l) => l.kind === 'entrance' || l.kind === 'travel')
  const badIn = [], badStop = [], badBrake = []
  for (const l of arrivals) {
    const i = l.kind === 'entrance' ? 0 : l.to
    const f0 = Math.ceil(l.start * FPS), f1 = Math.floor(l.end * FPS)
    if (boxes[f0][i].left < WIDTH - 1) badIn.push(row.items[i].thing.name)
    const end = slideCameras(row, tour, l.end + 1e-6).map((c, k) => onScreen(row.items[k], c, stage))[i]
    if (Math.abs(cx(end) - WIDTH / 2) > 0.5 || Math.abs(end.width / (row.items[i].w * tour.cams[i].s) - 1) > 0.01) badStop.push(row.items[i].thing.name)
    // Speed (px a frame, leftwards) never goes UP during the slide - fast at the edge, slowing to a stop.
    const speeds = []
    for (let f = f0 + 1; f <= f1; f++) speeds.push(cx(boxes[f - 1][i]) - cx(boxes[f][i]))
    if (speeds.some((v, k) => k > 0 && v > speeds[k - 1] + 0.5) || speeds[0] < 4 * speeds[speeds.length - 1]) badBrake.push([row.items[i].thing.name, speeds.map((v) => Math.round(v))])
  }
  check('each one starts wholly off the right edge', badIn.length === 0, badIn)
  check('each one stops dead centre at its arrival size', badStop.length === 0, badStop)
  check('each one is fastest at the edge and slows all the way (ease-out)', badBrake.length === 0, badBrake)

  // 3. The one before leaves to the LEFT on the same clock: parked partly in view, or gone.
  const badOut = []
  for (const l of tour.legs.filter((x) => x.kind === 'travel')) {
    const f0 = Math.ceil(l.start * FPS), f1 = Math.floor(l.end * FPS)
    // Leaving, it speeds up from still (or is pushed along by the new one): moving within a quarter.
    const moved = cx(boxes[f0 + Math.max(1, Math.round((f1 - f0) / 4))][l.from]) < cx(boxes[f0][l.from]) - 2
    const after = slideCameras(row, tour, l.end + 1e-6).map((c, k) => onScreen(row.items[k], c, stage))[l.from]
    const leftOf = after.left + after.width <= WIDTH / 2
    const part = keepPrevious ? shown(after) > 0 && after.left + after.width <= cx(boxes[f1][l.to]) : !visible(after)
    if (!moved || !leftOf || !part) badOut.push({ name: row.items[l.from].thing.name, moved, leftOf, inView: Math.round(shown(after)) })
  }
  check(keepPrevious ? 'the one before moves left at once and is parked, partly in view, at the left' : 'the one before moves left at once and is gone by the end', badOut.length === 0, badOut)
  if (keepPrevious) {
    // (Unless it is under 2 px at this zoom - an ant beside Everest cannot show.)
    const hidden = tour.legs.filter((l) => l.kind === 'hold' && l.index > 0)
      .filter((l) => { const b = boxes[frameOf(l.start) + 1][l.index - 1]; return b.width >= 2 && shown(b) < 1 })
    check('during every hold the one before shows at the left edge', hidden.length === 0, hidden.map((l) => row.items[l.index].thing.name))
  }

  // 4. Nothing on top of anything else.
  let overlap = null
  for (let f = 0; f < total && !overlap; f++) {
    const on = boxes[f].map((b, i) => ({ b, i })).filter((x) => visible(x.b) && x.b.width > 0.5).sort((a, b) => a.b.left - b.b.left)
    for (let k = 1; k < on.length; k++) {
      if (on[k - 1].b.left + on[k - 1].b.width > on[k].b.left + 0.5) { overlap = { frame: f, a: row.items[on[k - 1].i].thing.name, b: row.items[on[k].i].thing.name }; break }
    }
  }
  check('no two objects ever overlap', !overlap, overlap)

  // 5. One zoom, never jumping, a little of it in each hold.
  const steps = scale.slice(1).map((s, f) => Math.abs(Math.log(s / scale[f])))
  const holds = tour.legs.filter((l) => l.kind === 'hold')
  const holdMove = holds.map((h) => scale[frameOf(h.end) - 1] / scale[frameOf(h.start) + 1])
  check('the zoom moves in every hold but the last without a final shot (never frozen)',
    holds.every((h, k) => (k === holds.length - 1 && !tour.legs.some((l) => l.kind === 'final')) || Math.abs(Math.log(holdMove[k])) > 1e-4), holdMove.map((v) => v.toFixed(3)))
  check(`a hold changes the size by at most ${Math.round((SLIDE.holdMost - 1) * 100)}%`, holdMove.every((v) => v >= 1 / SLIDE.holdMost - 1e-3 && v <= SLIDE.holdMost + 1e-3), holdMove.map((v) => v.toFixed(3)))
  const holdSteps = holds.flatMap((h) => steps.slice(frameOf(h.start) + 1, frameOf(h.end) - 1))
  check('in a hold the zoom never changes more than 1% in a frame', Math.max(0, ...holdSteps) < Math.log(1.01), Math.max(...holdSteps))
  check('the one leaving shrinks while the next comes in (bigger next)', tour.legs.filter((l) => l.kind === 'travel' && row.items[l.to].thing.metres > row.items[l.from].thing.metres)
    .every((l) => boxes[Math.floor(l.end * FPS)][l.from].width < boxes[Math.ceil(l.start * FPS)][l.from].width))

  // 6. The caption appears once it has stopped, never while sliding.
  const early = arrivals.filter((l) => { const c = captionAt(tour, (l.start + l.end) / 2); return c && c.opacity > 0.3 && c.index === (l.kind === 'entrance' ? 0 : l.to) })
  check('the caption never shows for an object still sliding in', early.length === 0, early.length)

  // 7. The last shot: the whole line-up, as the wide camera has it.
  const fin = tour.legs.find((l) => l.kind === 'final')
  if (fin) {
    const end = slideCameras(row, tour, tour.total - 1e-6)
    const off = end.map((c, i) => Math.abs(onScreen(row.items[i], c, stage).left - onScreen(row.items[i], tour.wide, stage).left))
    check('it ends on the whole line-up (each object where the wide shot has it)', off.every((d) => d < 0.5), off.map((d) => d.toFixed(2)))
    check('every object is in the picture at the end', end.every((c, i) => { const b = onScreen(row.items[i], c, stage); return b.left >= -0.5 && b.left + b.width <= WIDTH + 0.5 }))
  }

  // 8. Effects read the slide: motion while sliding, none in the empty opening.
  const m = motionAt(row, tour, (arrivals[0].start + 2 / FPS))
  check('motion blur sees the first slide (moving left)', m.pan < -10, m)
  check('and nothing moves in the empty opening', motionAt(row, tour, 0.1).pan === 0)
  if (title === 'the eight planets' && keepPrevious) {
    console.log('  info length ' + tour.total.toFixed(1) + ' s; arrival widths ' + row.items.map((p, i) => Math.round(p.w * tour.cams[i].s)).join(', ') + ' px')
    const pu = planTour(row, { ...opts, punch: true }, FONT)
    check('the punch-in still lands on the first object settling', Math.abs(punchAt(pu) - pu.legs.find((l) => l.kind === 'hold').start) < 1e-9)
  }
}

// 9. The slide settings do what they say.
console.log('\nsettings')
{
  const { things } = parseThings(lists['the eight planets'])
  const opts = { ...DEFAULT_TOUR, style: 'slide' }
  const row = placeRow(things, {}, {}, {}, { opts, fontSize: FONT })
  const a = planTour(row, opts, FONT), b = planTour(row, { ...opts, slideSeconds: 2, slideHold: 3 }, FONT)
  const len = (t, kind) => t.legs.find((l) => l.kind === kind).end - t.legs.find((l) => l.kind === kind).start
  check('slide 1 s and hold 1.5 s by default', Math.abs(len(a, 'travel') - 1) < 1e-9 && Math.abs(len(a, 'hold') - 1.5) < 1e-9)
  check('the sliders change them', Math.abs(len(b, 'travel') - 2) < 1e-9 && Math.abs(len(b, 'hold') - 3) < 1e-9)
  // A harder brake covers more of the way early on.
  const at = (p) => { const t = planTour(row, { ...opts, slideEase: p }, FONT); const l = t.legs.find((x) => x.kind === 'entrance'); const box = onScreen(row.items[0], slideCameras(row, t, l.start + 0.25 * (l.end - l.start))[0], stageOf(opts)); return box.left + box.width / 2 }
  check('harder braking = further in after a quarter of the slide', at(6) < at(4) && at(4) < at(2), [at(2), at(4), at(6)].map(Math.round))
  const stretched = planTour(row, opts, FONT, a.total + 8)
  check('a longer narration stretches the holds, never the slides', Math.abs(stretched.total - (a.total + 8)) < 1e-6 && Math.abs(len(stretched, 'travel') - 1) < 1e-9)
  check('the travelling camera is still the default', planTour(row, DEFAULT_TOUR, FONT).style === 'travel')
}

console.log(failed ? `\n${failed} check(s) FAILED` : '\nall checks passed')
process.exit(failed ? 1 : 0)
