// npm run verify:direction - biggest-to-smallest videos (2026-10-02), frame by frame:
// biggest first; each one still arrives big (the last, tiniest one too); a jump down takes as
// long as the same jump up; the bigger one being LEFT never floods the picture; the slides
// still come in from the right and stop dead centre; captions say "smaller"; every arrival is
// an ordinary leg (what beat sync will snap); and ascending is untouched (snapshot-tour.mjs).
import { existsSync, readFileSync } from 'node:fs'
import { parseThings, formatMetres } from '../src/lib/parse.ts'
import {
  aloneScale, camerasAt, captionAt, compareLine, DEFAULT_TOUR, FIRST_FILL, FPS, framesFor, leadAt, onScreen, placeRow, planTour,
  stageOf, travelSeconds, WIDTH, HEIGHT, DOWN_DARK,
} from '../src/lib/layout.ts'

let failed = 0
const check = (what, ok, got) => {
  if (ok) console.log('  ok   ' + what)
  else { failed++; console.log('  FAIL ' + what + (got === undefined ? '' : '\n       got: ' + JSON.stringify(got))) }
}

const FONT = 46
const lists = {
  'sand to atom (the brief)': 'Grain of sand | 500 µm\nRed blood cell | 7 µm\nInfluenza virus | 100 nm\nDNA strand | 2.5 nm\nHydrogen atom | 0.1 nm',
  'the eight planets': 'Mercury | 4,879 km | sphere3d\nVenus | 12,104 km | sphere3d\nEarth | 12,742 km | sphere3d\nMars | 6,779 km | sphere3d\nJupiter | 139,820 km | sphere3d\nSaturn | 116,460 km | sphere3d\nUranus | 50,724 km | sphere3d\nNeptune | 49,244 km | sphere3d',
  'buildings': 'Human | 1.8\nBus | 12\nBlue whale | 30\nStatue of Liberty | 93\nEiffel Tower | 330\nBurj Khalifa | 828',
  'just two, Everest to ant': 'Ant | 0.005\nEverest | 8849',
  'stars': 'Sun | 1391400 km | star3d | 5778K\nBetelgeuse | 1063030000 km | star3d | 3500K\nRigel | 109781000 km | star3d | 12100K',
}
let saved = null
if (existsSync('data/settings.json')) {
  try { saved = JSON.parse(readFileSync('data/settings.json', 'utf8')) } catch { /* unreadable: skip */ }
  if (saved?.paste && parseThings(saved.paste).problems.length === 0) lists['your own list'] = saved.paste
}

const covered = (b) => Math.max(0, Math.min(WIDTH, b.left + b.width) - Math.max(0, b.left)) * Math.max(0, Math.min(HEIGHT, b.top + b.height) - Math.max(0, b.top))
const SCREEN = WIDTH * HEIGHT

for (const style of ['travel', 'slide']) for (const keep of style === 'slide' ? [0] : [0, 1]) for (const [title, paste] of Object.entries(lists)) {
  console.log(`\n${title} - ${style}${style === 'travel' ? ', keep ' + keep : ''}, biggest to smallest`)
  const { things } = parseThings(paste)
  const base = title === 'your own list' && saved
    ? { ...DEFAULT_TOUR, fill: saved.arriveFill ?? DEFAULT_TOUR.fill, layout: saved.layout ?? 'centred', centre: saved.centreLine ?? DEFAULT_TOUR.centre }
    : DEFAULT_TOUR
  const opts = { ...base, style, keep, direction: 'descending', finalShot: false }
  const stage = stageOf(opts)
  const row = placeRow(things, {}, {}, {}, { opts, fontSize: FONT })
  const tour = planTour(row, opts, FONT)
  const n = row.items.length

  // 1. Order.
  check('biggest first, smallest last', row.items.every((p, i) => i === 0 || p.thing.metres <= row.items[i - 1].thing.metres), row.items.map((p) => p.thing.name))

  // 2. Each one arrives big - the smallest as big on screen as anything (the brief: ~70%).
  const alone = row.items.map((p, i) => aloneScale(p, { ...opts, fill: i === 0 ? Math.max(opts.fill, FIRST_FILL) : opts.fill }, FONT))
  const atArrival = row.items.map((p, i) => {
    const l = tour.legs.find((x) => (i === 0 ? x.kind === 'hold' && x.index === 0 : x.kind === 'travel' && x.to === i))
    const at = i === 0 ? l.start : l.end
    const b = onScreen(p, camerasAt(row, tour, at)[i], stage)
    return b.width / (p.w * alone[i])
  })
  check('every one arrives at 85%+ of its close-up size (nothing ends as a dot)', atArrival.every((r) => r > 0.84), atArrival.map((r) => r.toFixed(2)))
  const last = row.items[n - 1]
  const lastW = onScreen(last, camerasAt(row, tour, tour.total - 1e-6)[n - 1], stage)
  console.log(`  info the smallest (${last.thing.name}) ends ${Math.round(lastW.width)} px wide = ${Math.round((lastW.width / WIDTH) * 100)}% of the width, ${Math.round((lastW.height / HEIGHT) * 100)}% of the height`)

  // 3. Travel time: the same jump takes as long either way.
  const travels = tour.legs.filter((l) => l.kind === 'travel')
  if (style === 'travel') {
    const same = travels.every((l) => Math.abs((l.end - l.start) - travelSeconds(row.items[l.to], row.items[l.from], opts.speed)) < 1e-9)
    check('each move down takes as long as the same move up', same)
    check('a bigger jump takes longer (not all the 0.8 s minimum)', n < 3 || new Set(travels.map((l) => (l.end - l.start).toFixed(3))).size > 1 || travels.every((l) => row.items[l.from].thing.metres / row.items[l.to].thing.metres < 1.3),
      travels.map((l) => (l.end - l.start).toFixed(2)))
  }

  // 4. The bigger one being LEFT never floods the picture: at no frame does an object that is
  //    not the one arriving/held cover more of the screen than it did when the move began.
  const frames = framesFor(tour.total)
  let flood = null, worst = 0
  for (const l of travels) {
    const f0 = Math.ceil(l.start * FPS), f1 = Math.floor(l.end * FPS)
    const start = covered(onScreen(row.items[l.from], camerasAt(row, tour, f0 / FPS)[l.from], stage))
    for (let f = f0; f <= f1; f++) {
      const cams = camerasAt(row, tour, f / FPS)
      for (let j = 0; j < n; j++) {
        if (j === l.to) continue
        const c = covered(onScreen(row.items[j], cams[j], stage))
        worst = Math.max(worst, c / SCREEN)
        if (c > Math.max(0.6 * SCREEN, start) && !flood) flood = { frame: f, leaving: row.items[l.from].thing.name, obj: row.items[j].thing.name, share: +(c / SCREEN).toFixed(2), atStart: +(start / SCREEN).toFixed(2) }
      }
    }
  }
  check('nothing but the arriving one ever covers over 60% of the picture (the one left swells a little, then goes)', !flood, flood)
  console.log(`  info the most of the screen anything but the arriving one covers during a move: ${Math.round(worst * 100)}%`)

  // 4b. Never empty sky in a move: something at least 6 px across is on screen in every frame.
  //     A jump of a million times leaves everything under 6 px for a while going UP as well, so
  //     the bar is the same list going up: travelling exactly that, sliding at most 0.5 s more.
  const emptyOf = (r, tr) => {
    let empty = 0
    for (const l of tr.legs.filter((x) => x.kind === 'travel')) for (let f = Math.ceil(l.start * FPS); f <= Math.floor(l.end * FPS); f++) {
      const cams = camerasAt(r, tr, f / FPS)
      if (!r.items.some((p, j) => { const b = onScreen(p, cams[j], stage); return b.width >= 6 && b.left < WIDTH && b.left + b.width > 0 })) empty++
    }
    return empty
  }
  const upO = { ...opts, direction: 'ascending', keep: 0 }
  const upR = placeRow(things, {}, {}, {}, { opts: upO, fontSize: FONT })
  const emptyDown = emptyOf(row, tour), emptyUp = emptyOf(upR, planTour(upR, upO, FONT))
  console.log(`  info frames in moves with nothing 6 px+ on screen: ${emptyDown} (the same list going up: ${emptyUp})`)
  if (style === 'travel') check('no more empty-sky frames than going up', emptyDown <= emptyUp, [emptyDown, emptyUp])
  else {
    // The user's cap (2026-10-02): no slide down may show nothing for more than 0.15 s in a row.
    let run = 0, longest = 0
    for (const l of travels) for (let f = Math.ceil(l.start * FPS); f <= Math.floor(l.end * FPS); f++) {
      const cams = camerasAt(row, tour, f / FPS)
      const seen = row.items.some((p, j) => { const b = onScreen(p, cams[j], stage); return b.width >= 6 && b.left < WIDTH && b.left + b.width > 0 })
      run = seen ? 0 : run + 1
      longest = Math.max(longest, run)
    }
    check(`no slide shows nothing for longer than ${DOWN_DARK.most} s in a row`, longest / FPS <= DOWN_DARK.most + 1e-9, `${longest} frames`)
    if (tour.slide.dark.some(Boolean)) console.log(`  info rushed through the too-small-to-see stretch on ${tour.slide.dark.filter(Boolean).length} slide(s)`)
  }

  // 5. During the holds, nothing bigger sits over the held one's half of the picture.
  let crowd = null
  for (const l of tour.legs.filter((x) => x.kind === 'hold' && x.index > 0)) {
    const cams = camerasAt(row, tour, (l.start + l.end) / 2)
    for (let j = 0; j < l.index; j++) {
      const b = onScreen(row.items[j], cams[j], stage)
      const shown = Math.max(0, Math.min(WIDTH, b.left + b.width) - Math.max(0, b.left))
      if (shown > 0.2 * WIDTH && !crowd) crowd = { held: row.items[l.index].thing.name, bigger: row.items[j].thing.name, px: Math.round(shown) }
    }
  }
  check('in a hold, a bigger one before shows at most an edge (under 20% of the width)', !crowd, crowd)
  if (keep > 0) {
    const close = planTour(placeRow(things, {}, {}, {}, { opts: { ...opts, keep: 0 }, fontSize: FONT }), { ...opts, keep: 0 }, FONT)
    check('going down, keep-in-view is the Close-up (the same shots)', JSON.stringify(close.cams) === JSON.stringify(tour.cams))
  }

  // 6. The zoom never jumps.
  const stepOf = (r, tr) => {
    let m = 0
    for (let f = 1; f < framesFor(tr.total); f++) {
      const lead = style === 'slide' ? leadAt(tr, f / FPS) : 0
      m = Math.max(m, Math.abs(Math.log(camerasAt(r, tr, f / FPS)[lead].s / camerasAt(r, tr, (f - 1) / FPS)[lead].s)))
    }
    return m
  }
  const maxStep = stepOf(row, tour)
  const upOpts = { ...opts, direction: 'ascending', keep: 0 }
  const upRow = placeRow(things, {}, {}, {}, { opts: upOpts, fontSize: FONT })
  const upStep = stepOf(upRow, planTour(upRow, upOpts, FONT))
  const pct = (m) => ((Math.exp(m) - 1) * 100).toFixed(0) + '%'
  console.log(`  info biggest zoom change in one frame: ${pct(maxStep)} (the same list going up: ${pct(upStep)})`)
  // A slide rushed through its too-small stretch jumps on purpose (the user chose abrupt over empty).
  if (style === 'travel' || !tour.slide.dark.some(Boolean)) check('the zoom never jumps more in a frame than the same list going up does (+10%)', maxStep <= upStep * 1.1 + 1e-9, [pct(maxStep), pct(upStep)])

  // 7. Slides: in from the right, dead centre, the one before gone.
  if (style === 'slide') {
    let bad = []
    for (const l of travels) {
      const startBox = onScreen(row.items[l.to], camerasAt(row, tour, Math.ceil(l.start * FPS) / FPS)[l.to], stage)
      const endCams = camerasAt(row, tour, l.end + 1e-6)
      const endBox = onScreen(row.items[l.to], endCams[l.to], stage)
      const prev = onScreen(row.items[l.from], endCams[l.from], stage)
      const centred = Math.abs(endBox.left + endBox.width / 2 - WIDTH / 2) < 0.5
      if (startBox.left < WIDTH - 1 || !centred || prev.left + prev.width > 0) bad.push({ to: row.items[l.to].thing.name, fromRight: startBox.left >= WIDTH - 1, centred, prevGone: prev.left + prev.width <= 0 })
    }
    check('each slides in from off the right, stops dead centre, and the bigger one before is gone', bad.length === 0, bad)
  }

  // 8. Captions: "smaller than", and the size in the unit typed.
  const lines = row.items.slice(1).map((p, i) => compareLine(p.thing, row.items[i].thing))
  check('every comparison says "smaller than" the one before (or "the same size")', lines.every((s) => / smaller than |the same size/.test(s)), lines)
  if (title.startsWith('sand')) {
    console.log('  info ' + lines.join(' / '))
    check('labels in the unit typed', row.items.map((p) => formatMetres(p.thing.metres, p.thing.unit)).join(', ') === '500 µm, 7 µm, 100 nm, 2.5 nm, 0.1 nm', row.items.map((p) => formatMetres(p.thing.metres, p.thing.unit)))
  }
  const capEnd = captionAt(tour, tour.total - 1e-6)
  check('it ends on the smallest, its caption still up', capEnd?.index === n - 1 && capEnd.opacity > 0.99, capEnd)

  // 9. Beat sync's anchor: one ordinary arrival leg per object, in order.
  const arrivals = tour.legs.filter((l) => l.kind === 'entrance' || l.kind === 'travel')
  check('one arrival (entrance or travel) per object, in order', arrivals.length === n && arrivals.every((l, k) => (k === 0 ? l.kind === 'entrance' : l.to === k)))
}

// 10. The sneak peek shows where the video is going: the SMALLEST.
{
  const opts = { ...DEFAULT_TOUR, direction: 'descending', peek: true }
  const row = placeRow(parseThings(lists['the eight planets']).things, {}, {}, {}, { opts, fontSize: FONT })
  const tour = planTour(row, opts, FONT)
  check('\nthe sneak peek going down shows the smallest (Mercury)', row.items[tour.peek?.index]?.thing.name === 'Mercury', tour.peek)
}

// 11. The optional wide shot going down still works when ticked.
{
  const opts = { ...DEFAULT_TOUR, direction: 'descending', finalShot: true }
  const row = placeRow(parseThings(lists['sand to atom (the brief)']).things, {}, {}, {}, { opts, fontSize: FONT })
  const tour = planTour(row, opts, FONT)
  check('the wide shot can still be ticked on going down (and says the atom vanishes)', tour.legs.at(-1).kind === 'final' && tour.finalTiny, { last: tour.legs.at(-1).kind, tiny: tour.finalTiny })
}

console.log(failed ? `\n${failed} check(s) FAILED` : '\nAll direction checks passed.')
process.exit(failed ? 1 : 0)
