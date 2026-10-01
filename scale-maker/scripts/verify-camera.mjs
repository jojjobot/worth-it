// npm run verify:camera - the travelling camera, checked frame by frame against the brief:
// ARRIVE on each object big (70% of the height, or 80% of the width when it is round or
// wide), HOLD, TRAVEL to the next with the one just left staying in view and visibly
// shrinking, travel time growing with the size jump, and the optional last wide shot.
import { parseThings } from '../src/lib/parse.ts'
import {
  captionAt, captionTop, centredRoom, centreY, compareLine, DEFAULT_TOUR, ENTRANCE, FIRST_CAPTION, firstSeen, FPS, framesFor, HEIGHT, inOpening, labelsAt, onScreen, openingAt, PEEK, placeRow, planTour, PUNCH, punchAt,
  tourCamera, travelSeconds, WIDTH,
} from '../src/lib/layout.ts'

let failed = 0
const check = (what, ok, got) => {
  if (ok) console.log('  ok   ' + what)
  else { failed++; console.log('  FAIL ' + what + (got === undefined ? '' : '\n       got: ' + JSON.stringify(got))) }
}

const FONT = 46
const PLANETS = 'Mercury | 4,879 km | circle\nVenus | 12,104 km | circle\nEarth | 12,742 km | circle\nMars | 6,779 km | circle\nJupiter | 139,820 km | circle\nSaturn | 116,460 km | circle\nUranus | 50,724 km | circle\nNeptune | 49,244 km | circle'
const lists = {
  'the brief': 'Human | 1.8\nBus | 12\nBlue whale | 30\nStatue of Liberty | 93\nEiffel Tower | 330\nBurj Khalifa | 828',
  'all about the same size': 'A | 300\nB | 380\nC | 450\nD | 520\nE | 640\nF | 800',
  'just two': 'Ant | 0.005\nEverest | 8849',
  'twelve, 1 mm to 10 km': Array.from({ length: 12 }, (_, i) => `T${i} | ${String(+(0.001 * Math.pow(10, (i * 7) / 11)).toPrecision(3))}`).join('\n'),
  'the eight planets, as circles': PLANETS,
}

const onScreenAt = onScreen
const visible = (b) => b.left < WIDTH && b.left + b.width > 0 && Math.max(b.width, b.height) >= 1

for (const layout of ['grounded', 'centred']) for (const [title, paste] of Object.entries(lists)) {
  console.log(`\n${title} - ${layout}`)
  const { things, problems } = parseThings(paste)
  check('reads cleanly', problems.length === 0, problems)
  const opts = { ...DEFAULT_TOUR, layout }
  const row = placeRow(things, {}, {}, {}, { opts, fontSize: FONT })
  const stage = { layout, centre: opts.centre }
  const onScreen = (item, cam) => onScreenAt(item, cam, stage)
  const tour = planTour(row, opts, FONT)
  const total = framesFor(tour.total)
  const cams = Array.from({ length: total }, (_, f) => tourCamera(row, tour, f / FPS))
  const holds = tour.legs.filter((l) => l.kind === 'hold')
  const travels = tour.legs.filter((l) => l.kind === 'travel')

  check('one hold per object, one travel between each pair', holds.length === row.items.length && travels.length === row.items.length - 1)
  check('the legs run back to back with no gap', tour.legs.every((l, i) => i === 0 ? l.start === 0 : Math.abs(l.start - tour.legs[i - 1].end) < 1e-9))

  // ARRIVE: big, and wholly on screen.
  const framing = holds.map((h) => {
    const b = onScreen(row.items[h.index], cams[Math.round(((h.start + h.end) / 2) * FPS)])
    return { name: row.items[h.index].thing.name, hPct: b.height / HEIGHT, wPct: b.width / WIDTH, left: b.left, right: b.left + b.width }
  })
  // Centred, a tall one is held inside the room between the top and the caption instead.
  const tallest = layout === 'centred' ? Math.min(0.7, centredRoom(stage, FONT) / HEIGHT) : 0.7
  check(`every arrival fills ${(tallest * 100).toFixed(1)}% of the height or 80% of the width`, framing.every((f) => f.hPct > tallest - 0.005 || f.wPct > 0.795), framing)
  if (layout === 'centred') {
    // Every object's centre on the centre line, and nothing ever runs into the caption or off the top.
    let off = null
    for (let f = 0; f < total && !off; f++) for (const it of row.items) {
      const b = onScreen(it, cams[f])
      if (b.left > WIDTH || b.left + b.width < 0) continue
      if (Math.abs(b.top + b.height / 2 - centreY(stage)) > 1e-6) { off = { f, name: it.thing.name, why: 'off the centre line' }; break }
      // Only while it is the one being shown: an object passing through on its way to many
      // screens big is supposed to fill the frame.
      const leg = tour.legs.find((l) => f / FPS < l.end) ?? tour.legs.at(-1)
      const shown = leg.kind === 'hold' ? row.items[leg.index] === it : leg.kind === 'final'
      if (shown && (b.top < -0.5 || b.top + b.height > captionTop(FONT) + 0.5)) { off = { f, name: it.thing.name, top: b.top, bottom: b.top + b.height, why: 'into the caption or off the top' }; break }
    }
    check('centred: every centre on the centre line, and the one shown never runs into the caption', !off, off)
  }
  check('every arrival is wholly on screen', framing.every((f) => f.left >= -0.5 && f.right <= WIDTH + 0.5), framing)
  // During a hold the camera only DRIFTS: the object moves and grows by a few pixels at most.
  const drift = holds.map((h) => {
    const a = onScreen(row.items[h.index], tourCamera(row, tour, h.start)), b = onScreen(row.items[h.index], tourCamera(row, tour, h.end - 1e-6))
    return { name: row.items[h.index].thing.name, moved: Math.abs(b.left + b.width / 2 - (a.left + a.width / 2)), grew: b.width - a.width }
  })
  check('during a hold the camera only drifts: under 8 px across, under 8 px bigger', drift.every((d) => d.moved < 8 && d.grew >= 0 && d.grew < 8), drift)
  const still = planTour(row, { ...opts, drift: 0 }, FONT)
  check('with the drift off it holds perfectly still', still.legs.filter((l) => l.kind === 'hold').every((h) => {
    const a = tourCamera(row, still, h.start), b = tourCamera(row, still, h.end - 1e-6)
    return Math.abs(a.s - b.s) < 1e-12 && Math.abs(a.left - b.left) < 1e-6
  }))
  // Where a hold hands over to a move, the move starts from where the drift got to.
  const seams = tour.legs.filter((l) => l.kind === 'travel' || l.kind === 'final').map((l) => {
    const a = tourCamera(row, tour, l.start - 1e-6), b = tourCamera(row, tour, l.start + 1e-6)
    return Math.abs(Math.log(a.s / b.s)) < 1e-4 && Math.abs(a.left - b.left) < 0.5
  })
  check('no jump where a hold hands over to a move', seams.every(Boolean), seams)

  // TRAVEL: the object left stays in view and shrinks; the zoom moves smoothly.
  const leaving = travels.map((t) => {
    const from = row.items[t.from]
    const fs = []
    for (let f = Math.ceil(t.start * FPS); f < t.end * FPS; f++) fs.push(onScreen(from, cams[f]))
    const shrinks = fs.every((b, i) => i === 0 || b.height <= fs[i - 1].height + 1e-6)
    // Shrunk below a pixel counts as fine: the brief says to let those go.
    const inView = fs.filter((b) => visible(b) || Math.max(b.width, b.height) < 1).length / Math.max(1, fs.length)
    const landing = onScreen(from, tour.cams[t.to])
    return { name: from.thing.name, shrinks, inView, stillThere: visible(landing), endPx: Math.round(landing.width) }
  })
  check('the object being left always shrinks, never grows back', leaving.every((l) => l.shrinks), leaving.filter((l) => !l.shrinks))
  // Close-up (the default) shows ONE object: on arrival nothing else is in the picture, and it
  // is dead centre, over the caption. On the way it is seen to shrink before it goes.
  const alone = holds.map((h) => {
    const cam = tourCamera(row, tour, h.start)
    const others = row.items.filter((it, i) => i !== h.index && visible(onScreen(it, cam))).map((it) => it.thing.name)
    const b = onScreen(row.items[h.index], cam)
    return { name: row.items[h.index].thing.name, others, offCentre: Math.abs(b.left + b.width / 2 - WIDTH / 2) }
  })
  check('close-up: on every arrival no other object is in the picture', alone.every((a) => a.others.length === 0), alone.filter((a) => a.others.length))
  check('close-up: every arrival is dead centre', alone.every((a) => a.offCentre < 1), alone.filter((a) => a.offCentre >= 1))
  check('the object being left is in view for at least the first third of the travel', leaving.every((l) => l.inView >= 0.33), leaving.map((l) => [l.name, +l.inView.toFixed(2)]))
  console.log('       share of each travel the one left is still in view: ' + leaving.map((l) => `${l.name} ${Math.round(l.inView * 100)}%`).join(', '))
  let maxStep = 0
  for (let f = 1; f < total; f++) maxStep = Math.max(maxStep, Math.abs(Math.log(cams[f].s / cams[f - 1].s)))
  check(`smooth: the biggest one-frame zoom step is ${((Math.exp(maxStep) - 1) * 100).toFixed(1)}%`, Math.exp(maxStep) - 1 < 0.25)

  // Travel time follows the jump, in doublings.
  const pairs = travels.map((t) => ({ r: row.items[t.to].thing.metres / row.items[t.from].thing.metres, s: t.end - t.start }))
  check('a bigger jump never gets a shorter travel', pairs.every((a) => pairs.every((b) => !(a.r > b.r * 1.001 && a.s < b.s - 1e-9))), pairs)
  console.log('       travels: ' + travels.map((t) => `${row.items[t.from].thing.name}->${row.items[t.to].thing.name} ${(t.end - t.start).toFixed(1)}s`).join(', '))

  // The caption belongs to the object being held.
  check('the caption names the object held, at every hold', holds.every((h) => captionAt(tour, (h.start + h.end) / 2)?.index === h.index))

  // The last shot: always there when asked for, with everything in frame - even when the
  // smallest has shrunk to nothing (that is the comparison).
  check('the video ends on the wide shot', tour.legs.at(-1).kind === 'final')
  const boxes = row.items.map((it) => onScreen(it, cams[total - 1]))
  check('the last shot has EVERY object in frame', boxes.every((b) => b.left >= -0.5 && b.left + b.width <= WIDTH + 0.5))
  const smallPx = Math.max(row.items[0].w, row.items[0].h) * cams[total - 1].s
  check('finalTiny says whether the smallest is under 3 px there', tour.finalTiny === smallPx < 3)
  if (tour.finalTiny) console.log(`       ${row.items[0].thing.name} is ${smallPx.toFixed(2)} px in the last shot - kept anyway`)

  // Labels: never two readable ones on top of each other, at ANY frame.
  const seen = firstSeen(row, (f) => cams[Math.min(f, total - 1)], total)
  let clash = null
  for (let f = 0; f < total && !clash; f++) {
    const cap = captionAt(tour, f / FPS)
    const ls = labelsAt(row, cams[f], f, seen, FONT, (i) => (cap?.index === i ? cap.opacity : 0), stage).filter((l) => l.opacity > 0.5)
    for (let a = 0; a < ls.length && !clash; a++) for (let b = a + 1; b < ls.length; b++) {
      const ox = Math.min(ls[a].cx + ls[a].width / 2, ls[b].cx + ls[b].width / 2) - Math.max(ls[a].cx - ls[a].width / 2, ls[b].cx - ls[b].width / 2)
      const oy = Math.min(ls[a].top + ls[a].height, ls[b].top + ls[b].height) - Math.max(ls[a].top, ls[b].top)
      if (ox > 0 && oy > 0 && ox * oy > 0.03 * Math.min(ls[a].width * ls[a].height, ls[b].width * ls[b].height)) { clash = { frame: f, a: ls[a].item.thing.name, b: ls[b].item.thing.name }; break }
    }
  }
  check('no two readable labels overlap, at any frame', !clash, clash)
  console.log(`       ${tour.total.toFixed(1)} s in all`)
}

// --- keeping the smaller ones in view, and the object size ---------------------------------
{
  const row = placeRow(parseThings(PLANETS).things, {})
  for (const [label, keep] of [['the one before', 1], ['all of them', 99]]) {
    console.log(`\nplanets, keeping ${label} in view`)
    const tour = planTour(row, { ...DEFAULT_TOUR, keep }, FONT)
    const total = framesFor(tour.total)
    let lost = null
    for (let f = 0; f < total && !lost; f++) {
      const t = f / FPS
      const cam = tourCamera(row, tour, t)
      const leg = tour.legs.find((l) => t < l.end) ?? tour.legs.at(-1)
      if (inOpening(tour, t)) continue // the opening has its own checks
      const current = leg.kind === 'hold' ? leg.index : leg.kind === 'travel' ? leg.from : row.items.length - 1
      // Everything that must be in view at this moment: while held, the kept ones before it;
      // while travelling, the ones still kept at the NEXT object (the oldest may go).
      const from = Math.max(0, (leg.kind === 'travel' ? leg.to : current) - keep)
      for (let i = from; i <= current; i++) {
        const b = onScreen(row.items[i], cam)
        if (!(b.left >= -0.5 && b.left + b.width <= WIDTH + 0.5)) { lost = { t: t.toFixed(2), name: row.items[i].thing.name }; break }
      }
    }
    if (keep >= 99) check('the kept ones are wholly in the picture at every frame', !lost, lost)
    else {
      // Side by side: the camera goes in closer than "fit them all" - the one before may run
      // off the left, but keeps at least 40% of itself in the picture.
      const close = planTour(row, { ...DEFAULT_TOUR, keep: 0 }, FONT)
      const ratio = tour.cams.map((c, i) => +(c.s / close.cams[i].s).toFixed(2))
      check('the new one stays at least 70% of its close-up size', ratio.every((r) => r >= 0.695), ratio)
      console.log('       size against the close-up: ' + ratio.join(', '))
      const part = tour.cams.slice(1).map((c, i) => {
        const b = onScreen(row.items[i], c)
        return (Math.min(WIDTH, b.left + b.width) - Math.max(0, b.left)) / b.width
      })
      check('and the one before keeps at least 40% of itself in the picture', part.every((p) => p >= 0.399), part.map((p) => +p.toFixed(2)))
    }
    const sizes = tour.cams.map((c, i) => Math.round((row.items[i].w * c.s) / WIDTH * 100))
    console.log(`       each one's width on arrival, % of the frame: ${sizes.join(', ')}`)
  }
  const small = planTour(row, { ...DEFAULT_TOUR, fill: 0.4 }, FONT)
  const w = row.items.map((it, i) => (it.w * small.cams[i].s) / WIDTH)
  const room0 = Math.min(0.7 * HEIGHT, centredRoom({ layout: 'centred', centre: DEFAULT_TOUR.centre }, FONT)) / WIDTH
  check(`object size 40%: every planet after the first arrives at 40% of the width - the first, the hook, as big as the room allows (${Math.round(Math.min(0.8, room0) * 100)}%)`,
    w.slice(1).every((x) => Math.abs(x - 0.4) < 0.01) && Math.abs(w[0] - Math.min(0.8, room0)) < 0.01, w)
}

// --- the opening: the first object slides in from the left over 2 s ------------------------
for (const [title, paste] of [['planets', PLANETS], ['the brief', lists['the brief']]]) {
  console.log(`
the opening - ${title}`)
  const row = placeRow(parseThings(paste).things, {})
  const tour = planTour(row, DEFAULT_TOUR, FONT)
  const [ent, hold0] = tour.legs
  check('Instant start (the default): it starts ON the entrance, then the first hold', ent.kind === 'entrance' && hold0.kind === 'hold' && hold0.index === 0)
  check(`the entrance is ${ENTRANCE.frames} frames (${ENTRANCE.frames / FPS} s), of which Instant start skips ${ENTRANCE.instantSkip}`, Math.abs(ent.end * FPS - (ENTRANCE.frames - ENTRANCE.instantSkip)) < 1e-6)
  const home = onScreen(row.items[0], tour.cams[0])
  const boxes = []
  for (let f = 0; f <= Math.ceil(ent.end * FPS); f++) boxes.push(onScreen(row.items[0], tourCamera(row, tour, f / FPS)))
  check(`frame 1 already shows it coming on from the left (right edge at ${Math.round(boxes[0].left + boxes[0].width)} px)`, boxes[0].left + boxes[0].width > 0 && boxes[0].left < home.left - 50)
  check('frame 1 is drawn whole and full size', openingAt(row, tour, 0).opacity === 1 && openingAt(row, tour, 0).scale === 1)
  const steps = boxes.slice(1).map((b, i) => b.left - boxes[i].left)
  check('it only ever moves right, and never past its place', steps.every((d) => d >= -1e-9) && boxes.every((b) => b.left <= home.left + 1e-6))
  check('it brakes all the way: every step no bigger than the one before', steps.every((d, i) => i === 0 || d <= steps[i - 1] + 1e-9), steps.slice(0, 4).map(Math.round))
  check('the size never changes during the entrance', boxes.every((b) => Math.abs(b.width - home.width) < 1e-6))
  const late = onScreen(row.items[0], tourCamera(row, tour, ent.end - 0.5))
  check('half a second before the end it is still gliding in (within 2% of the width)', late.left < home.left && home.left - late.left < 0.02 * WIDTH, home.left - late.left)
  const land = tourCamera(row, tour, hold0.start)
  check('no jump into the first hold: it lands exactly on its shot', Math.abs(land.s - tour.cams[0].s) < 1e-9 && Math.abs(land.left - tour.cams[0].left) < 1e-6)
  const box = home
  // As big as it can be: 80% of the width, or - if that would run it into the caption or off
  // the top - the full height of the room between them.
  const room = Math.min(0.7 * HEIGHT, centredRoom({ layout: 'centred', centre: DEFAULT_TOUR.centre }, FONT))
  check(`the first object is centred and as big as the room allows: ${Math.round((box.width / WIDTH) * 100)}% of the width, ${Math.round(box.height)} of ${Math.round(room)} px tall`,
    Math.abs(box.left + box.width / 2 - WIDTH / 2) < 1 && (Math.abs(box.width - 0.8 * WIDTH) < 1 || Math.abs(box.height - room) < 1), box)
  check('the other objects are hidden until the first has settled', inOpening(tour, ent.end - 0.01) && !inOpening(tour, hold0.start))
  check(`no caption until ${FIRST_CAPTION.delay}s after it settles`, captionAt(tour, hold0.start + 0.05) === null && captionAt(tour, hold0.start + FIRST_CAPTION.delay + 0.02)?.index === 0)
  const c1 = captionAt(tour, hold0.start + FIRST_CAPTION.delay + 0.02), c2 = captionAt(tour, hold0.start + FIRST_CAPTION.delay + FIRST_CAPTION.fade + 0.01)
  check('the caption fades in while sliding up, then sits still', c1.opacity < 0.5 && c1.rise > 0 && c2.opacity > 0.99 && c2.rise < 0.01)

  const slow = planTour(row, { ...DEFAULT_TOUR, instantStart: false }, FONT)
  check('Instant start off: empty sky first (0.8 s), then the whole entrance', slow.legs[0].kind === 'empty' && Math.abs(slow.legs[0].end - 0.8) < 1e-9 && slow.legs[1].kind === 'entrance' && slow.legs[1].from === 0)
  check('Instant start off: in the empty sky it waits wholly off the left edge', (() => { const b = onScreen(row.items[0], tourCamera(row, slow, 0.4)); return b.left + b.width + row.items[0].pad * b.width / row.items[0].w < 0 })())

  const pk = planTour(row, { ...DEFAULT_TOUR, peek: true }, FONT)
  const big = row.items.reduce((b, p, i) => (p.thing.metres > row.items[b].thing.metres ? i : b), 0)
  check(`sneak peek: the biggest (${row.items[big].thing.name}) for ${PEEK.seconds} s, then the whole entrance`, pk.legs[0].kind === 'peek' && Math.abs(pk.legs[0].end - PEEK.seconds) < 1e-9 && pk.legs[1].kind === 'entrance' && pk.legs[1].from === 0 && pk.peek.index === big)
  check('sneak peek: frame 1 shows it fully', openingAt(row, pk, 0).index === big && openingAt(row, pk, 0).opacity === 1)
  check('sneak peek: it sinks away at the end, and the first begins off the left edge', openingAt(row, pk, PEEK.seconds - 0.05).opacity < 0.5 && openingAt(row, pk, PEEK.seconds).index === 0 && onScreen(row.items[0], tourCamera(row, pk, PEEK.seconds)).left + onScreen(row.items[0], tourCamera(row, pk, PEEK.seconds)).width < 0)
  check('sneak peek: the peek shot shows the biggest wholly, centred-ish', (() => { const b = onScreen(row.items[big], pk.peek.cam); return b.left >= 0 && b.left + b.width <= WIDTH })())

  const pu = planTour(row, { ...DEFAULT_TOUR, punch: true }, FONT)
  const at = punchAt(pu)
  const s0 = tourCamera(row, pu, at).s, s1 = tourCamera(row, pu, at + PUNCH.seconds).s
  check(`punch-in: ${(PUNCH.zoom * 100).toFixed(0)}% closer within ${PUNCH.seconds}s of the first object settling`, Math.abs(s1 / s0 - 1 - PUNCH.zoom) < 0.01, s1 / s0)
  const endHold = pu.legs.find((l) => l.kind === 'hold')
  const before = tourCamera(row, pu, endHold.end - 1e-6), after = tourCamera(row, pu, endHold.end + 1e-6)
  check('punch-in: the travel after it starts where it left off (no jump back)', Math.abs(before.s / after.s - 1) < 1e-3)
  check('punch-in off: no punch time', punchAt(tour) === null)
}

// --- labels follow how big their object looks ----------------------------------------------
{
  console.log('\nlabels on the eight planets, centred')
  const row = placeRow(parseThings(PLANETS).things, {})
  const tour = planTour(row, DEFAULT_TOUR, FONT)
  const total = framesFor(tour.total)
  const last = tourCamera(row, tour, (total - 1) / FPS)
  const ls = labelsAt(row, last, total - 1, row.items.map(() => 0), FONT)
  const by = Object.fromEntries(ls.map((l) => [l.item.thing.name, l]))
  const px = (n) => Math.round(onScreen(by[n].item, last).width)
  console.log('       last shot: ' + ls.map((l) => `${l.item.thing.name} ${px(l.item.thing.name)}px -> ${Math.round(l.opacity * 100)}% at ${Math.round(l.scale * 100)}% size`).join(', '))
  check('the biggest (Jupiter) keeps a full-strength, full-size label', by.Jupiter.opacity > 0.99 && by.Jupiter.scale > 0.99, by.Jupiter)
  check('a small one left behind (Earth) is faint and smaller', by.Earth.opacity < 0.5 && by.Earth.opacity > 0.1 && by.Earth.scale < 0.75, by.Earth)
  check('the smallest (Mercury) has no label at all', by.Mercury.opacity < 0.01, by.Mercury)
  check('never fainter than 30% while still shown', ls.every((l) => l.opacity < 0.01 || l.opacity >= 0.3 - 1e-9 || onScreen(l.item, last).width < 1.3 * FONT))
  // While an object is being left behind, its label only ever dims and shrinks.
  let grew = null
  for (const t of tour.legs.filter((l) => l.kind === 'travel')) {
    let prev = null
    for (let f = Math.ceil(t.start * FPS) + 12; f < t.end * FPS; f++) {
      const l = labelsAt(row, tourCamera(row, tour, f / FPS), f, row.items.map(() => 0), FONT)[t.from]
      if (prev && (l.scale > prev.scale + 1e-9)) { grew = { from: row.items[t.from].thing.name, f }; break }
      prev = l
    }
  }
  check('the label of the object being left only ever shrinks', !grew, grew)
}

// --- the comparison line ------------------------------------------------------------------
const t = (name, metres) => ({ name, metres })
check('compare: 5% bigger', compareLine(t('Earth', 12742), t('Venus', 12104)) === '5% bigger than Venus', compareLine(t('Earth', 12742), t('Venus', 12104)))
check('compare: 3.9 times', compareLine(t('Neptune', 49244), t('Earth', 12742)) === '3.9 times bigger than Earth', compareLine(t('Neptune', 49244), t('Earth', 12742)))
check('compare: whole numbers from 10x', compareLine(t('Jupiter', 139820), t('Mercury', 4879)) === '29 times bigger than Mercury')
check('compare: 2 times, not 2.0', compareLine(t('B', 2), t('A', 1)) === '2 times bigger than A', compareLine(t('B', 2), t('A', 1)))
check('compare: same size', compareLine(t('B', 1), t('A', 1)) === 'the same size as A')

// --- stretching for a narration -------------------------------------------------------------
{
  const row = placeRow(parseThings(PLANETS).things, {})
  const plain = planTour(row, DEFAULT_TOUR, FONT)
  const long = planTour(row, DEFAULT_TOUR, FONT, plain.total + 8)
  check('a longer narration stretches the tour to fit it exactly', Math.abs(long.total - (plain.total + 8)) < 1e-6, [plain.total, long.total])
  check('by lengthening the holds, not the travels', long.legs.filter((l) => l.kind === 'travel').every((l, i) => Math.abs((l.end - l.start) - (plain.legs.filter((p) => p.kind === 'travel')[i].end - plain.legs.filter((p) => p.kind === 'travel')[i].start)) < 1e-9))
  check('speed 2 halves every travel', Math.abs(travelSeconds(row.items[0], row.items[4], 2) * 2 - travelSeconds(row.items[0], row.items[4], 1)) < 1e-9)
}

console.log(failed ? `\n${failed} check(s) FAILED` : '\nAll camera checks passed.')
process.exit(failed ? 1 : 0)
