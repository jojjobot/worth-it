// npm run verify:zoom - the @zoomfrom opening (2026-10-04): the line is read apart from the
// objects (not counted, not numbered), only one, only a planet, only bigger than where it lands;
// the body sits at its TRUE size centred on the first object; the zoom is the entrance (its end is
// the first arrival, like any other) and lasts longer the further it goes; the body covers the
// picture and is gone in order, and is back for the last shot only when asked. Without the line
// nothing changes (the tour snapshot proves that byte for byte). What it LOOKS like:
// node scripts/render-zoom-test.mjs.
import { parseThings, MAX_THINGS } from '../src/lib/parse.ts'
import { DEFAULT_TOUR, FPS, ZOOM, captionAt, openingStage, zoomSpin, placeRow, planTour, tourCamera, zoomBodyAt, zoomCaptionAt, onScreen, coverOf, wideCamera } from '../src/lib/layout.ts'
import { counterAt, hookOf } from '../src/lib/hook.ts'

let failed = 0
const check = (what, ok, got) => {
  if (ok) console.log('  ok   ' + what)
  else { failed++; console.log('  FAIL ' + what + (got === undefined ? '' : '\n       got: ' + JSON.stringify(got))) }
}

const EARTH = '@zoomfrom Earth | 12742 km | sphere3d | earth.jpg'
const BRIEF = [EARTH, 'Tornado | 4.2 km | storm | funnel', 'Hurricane Katrina | 640 km | storm | hurricane', 'Great Red Spot | 16350 km | storm | oval', "Saturn's hexagon | 32000 km | storm | hexagon"].join('\n')

// 1. Reading the line.
let r = parseThings(BRIEF)
check('the brief reads: four objects and the body, no problems', r.things.length === 4 && r.zoomFrom?.name === 'Earth' && r.problems.length === 0, r.problems)
check('the body is not one of the objects', !r.things.some((t) => t.name === 'Earth'))
check('its texture and shape are read like any line', r.zoomFrom.texture === 'earth.jpg' && r.zoomFrom.shape === 'sphere3d' && r.zoomFrom.metres === 12742000)
const twelve = Array.from({ length: MAX_THINGS }, (_, i) => `T${i} | ${i + 1} m`).join('\n')
check(`it does not count towards the ${MAX_THINGS}`, parseThings(EARTH + '\n' + twelve).problems.length === 0)
check('"@zoom from" and any case work too', parseThings('@Zoom From Earth | 12742 km | sphere3d\nA | 1\nB | 2').zoomFrom?.name === 'Earth')
r = parseThings([EARTH, EARTH.replace('Earth |', 'Mars |'), '@zoomto Mars | 6779 km', 'A | 1', 'B | 2'].join('\n'))
check('a second one and an unknown @ line: refused, each by its line', r.problems.map((p) => p.line).join() === '2,3'
  && r.problems[0].message.includes('already') && r.problems[1].message.includes('@zoomfrom'), r.problems)
r = parseThings('@zoomfrom Bus | 12 | rect\nA | 1\nB | 2')
check('a body that is not a planet: refused', r.problems.length === 1 && r.problems[0].message.includes('sphere3d'), r.problems)
r = parseThings('@zoomfrom Moon | 3474 km | sphere3d\nEarth | 12742 km\nJupiter | 139820 km')
check('a body not bigger than the smallest object: refused (it would be a zoom OUT)', r.problems.length === 1 && r.problems[0].message.includes('bigger'), r.problems)

// 2. Placing it.
r = parseThings(BRIEF)
const opts = { ...DEFAULT_TOUR }
const row = placeRow(r.things, {}, {}, {}, { opts, fontSize: 46 }, r.zoomFrom)
const first = row.items[0]
check('at its TRUE size', row.zoom.w === 12742000 && row.zoom.h === 12742000)
check('centred on the first object (the dive lands on it)', Math.abs((row.zoom.x + row.zoom.w / 2) - (first.x + first.w / 2)) < 1e-6)
const rowPlain = placeRow(r.things, {}, {}, {}, { opts, fontSize: 46 })
check('the objects are placed exactly as without it', JSON.stringify(rowPlain.items.map((p) => [p.x, p.w])) === JSON.stringify(row.items.map((p) => [p.x, p.w])))

// 3. The plan.
const tour = planTour(row, opts, 46)
const z = tour.zoom
const [hold, entrance, hold0] = tour.legs
check('opens on the body (an empty leg - nothing of the list yet), held 1.5 s', hold.kind === 'empty' && hold.end - hold.start === ZOOM.hold, hold)
check('the dive IS the entrance, and its end is the first arrival', entrance.kind === 'entrance' && hold0.kind === 'hold' && hold0.index === 0 && hold0.start === entrance.end)
check('the dive lands exactly on the first arrival shot', JSON.stringify(tourCamera(row, tour, entrance.end - 1e-9)) === JSON.stringify(tourCamera(row, tour, entrance.end - 1e-9)) && Math.abs(tourCamera(row, tour, entrance.end - 1e-6).s / tour.cams[0].s - 1) < 1e-4)
check('frame 1 is the body framed big, on screen', Math.abs(tourCamera(row, tour, 0).s - z.cam.s) < 1e-12 && onScreen(row.zoom, z.cam).width > 700, onScreen(row.zoom, z.cam).width)
const lengths = ['Ant | 4 mm', 'Tornado | 4.2 km', 'Hurricane | 640 km'].map((l) => {
  const rr = parseThings(EARTH + '\n' + l + '\nX | 200000 km')
  return planTour(placeRow(rr.things, {}, {}, {}, { opts, fontSize: 46 }, rr.zoomFrom), opts, 46).zoom.seconds
})
check('the further it goes the longer it takes: ant > tornado > hurricane', lengths[0] > lengths[1] && lengths[1] > lengths[2], lengths)
check('Earth to a city-sized thing ~2 s (the agreed pace)', Math.abs(lengths[1] - 2) < 0.3, lengths[1])
const slow = planTour(row, { ...opts, zoomPace: 2 }, 46).zoom.seconds
check('the pace setting multiplies it', Math.abs(slow / z.seconds - 2) < 1e-9, [slow, z.seconds])

// 4. Covering, then gone - and in that order.
const body = (t) => zoomBodyAt(row, tour, t)
const covered = []
for (let f = 0; f < entrance.end * FPS; f++) covered.push(body(f / FPS))
check('fully there through the hold', covered.slice(0, Math.floor(hold.end * FPS)).every((b) => b && b.alpha === 1))
check('fully there through the whole dive - the tornado lands ON it', covered.every((b) => b && b.alpha === 1))
const holdOf = (i) => tour.legs.find((l) => l.kind === 'hold' && l.index === i)
// The brief: tornado (4.2 km) and Katrina (640 km) fit on Earth; the Great Red Spot (16,350 km) does not.
check('behind everything that fits: the tornado and Katrina, holds and the move between', [hold0.start + 0.5, tour.legs[3].start + 1, holdOf(1).start + 0.5].every((t) => body(t)?.alpha === 1))
check('still there beside the first one too big to fit (the Red Spot), for the comparison', body(holdOf(2).end - 0.05)?.alpha === 1)
const after = tour.legs[tour.legs.indexOf(holdOf(2)) + 1]
check('then gone, early in the move after it', body(after.start + 0.65 * (after.end - after.start)) === null && body(after.start + 0.3 * (after.end - after.start))?.alpha < 1)
const allFit = parseThings(EARTH + '\nTornado | 4.2 km\nKatrina | 640 km')
const afRow = placeRow(allFit.things, {}, {}, {}, { opts, fontSize: 46 }, allFit.zoomFrom)
const afTour = planTour(afRow, opts, 46)
check('everything fits: it never goes', afTour.legs.filter((l) => l.kind !== 'empty').every((l) => zoomBodyAt(afRow, afTour, (l.start + l.end) / 2)?.alpha === 1))
const finalLeg = tour.legs.find((l) => l.kind === 'final')
check('back in the last shot, fully by its end', body(finalLeg.end - 0.01)?.alpha === 1)
const noBack = planTour(row, { ...opts, zoomBack: false }, 46)
check('not back when switched off', zoomBodyAt(row, noBack, finalLeg.end - 0.01) === null)
const wideWith = tour.wide
const bodyOnWide = onScreen(row.zoom, wideWith)
check('the last shot widens to take it in whole', bodyOnWide.left >= -1 && bodyOnWide.left + bodyOnWide.width <= 1081, bodyOnWide)
check('switched off, the last shot is the usual one', JSON.stringify(noBack.wide) === JSON.stringify(wideCamera(row, 46)))

// 5. Captions and the counter.
check("the body's caption shows in the hold (counting up), gone soon after the dive starts",
  zoomCaptionAt(tour, 1.0)?.opacity > 0.9 && zoomCaptionAt(tour, 0.3)?.count < 1 && zoomCaptionAt(tour, entrance.start + 0.4) === null)
check('no object caption until the first arrival', captionAt(tour, 1.0) === null && captionAt(tour, entrance.end - 0.05) === null)
check('its name and size can be switched off (a video about what is ON it); the timing stays the same', planTour(row, { ...opts, zoomCaption: false }, 46).zoom.caption === false && zoomCaptionAt(planTour(row, { ...opts, zoomCaption: false }, 46), 1.0) === null && planTour(row, { ...opts, zoomCaption: false }, 46).total === tour.total)
check('the counter waits through the hold', counterAt(hookOf({ counter: true }), tour, 1.0) === null && counterAt(hookOf({ counter: true }), tour, hold0.start + 0.5)?.n === 1)

// 6. Biggest first: the zoom lands on the biggest - which must be smaller than the body.
r = parseThings(EARTH + '\nAnt | 4 mm\nJupiter | 139820 km')
const down = { ...opts, direction: 'descending' }
check('going down past the body: no zoom, the usual opening', planTour(placeRow(r.things, {}, {}, {}, { opts: down, fontSize: 46 }, r.zoomFrom), down, 46).zoom === null)
r = parseThings(EARTH + '\nAnt | 4 mm\nEverest | 8.8 km')
const dt = planTour(placeRow(r.things, {}, {}, {}, { opts: down, fontSize: 46 }, r.zoomFrom), down, 46)
check('going down under it: the zoom lands on the biggest', dt.zoom !== null && dt.legs[1].kind === 'entrance')

// 6b. The object is seen ON the body's surface first, and the dive lands on the chosen place.
{
  let seen = -1
  for (let f = 0; f < entrance.end * FPS; f++) {
    const t = f / FPS
    if (Math.max(first.w, first.h) * tourCamera(row, tour, t).s >= 6) { seen = t; break }
  }
  check('when the tornado first shows (6 px) it is standing on the body, fully there', seen > 0 && body(seen)?.alpha === 1, seen)
  const full = Math.max(first.w, first.h) * tour.cams[0].s
  let grown = -1
  for (let f = 0; f < entrance.end * FPS; f++) if (Math.max(first.w, first.h) * tourCamera(row, tour, f / FPS).s >= 0.3 * full) { grown = f / FPS; break }
  check('and still on it at 30% of its size - Earth gives way only as it gets big', body(grown)?.alpha === 1, body(grown))
  // three's SphereGeometry direction for a lat/lon, then the mesh's turn (about y) and tilt (about x).
  const aim = (lat, lon, { turn, tilt }) => {
    const phi = ((lon + 180) / 360) * 2 * Math.PI, la = (lat * Math.PI) / 180
    let [x, y, z] = [-Math.cos(phi) * Math.cos(la), Math.sin(la), Math.sin(phi) * Math.cos(la)]
    ;[x, z] = [Math.cos(turn) * x + Math.sin(turn) * z, -Math.sin(turn) * x + Math.cos(turn) * z]
    ;[y, z] = [Math.cos(tilt) * y - Math.sin(tilt) * z, Math.sin(tilt) * y + Math.cos(tilt) * z]
    return [x, y, z]
  }
  const tgt = tour.zoom.target
  const d = aim(tgt.lat, tgt.lon, zoomSpin(row, tour, tour.legs[1].start + 0.5))
  check(`the dive lands on its target (${tgt.lat}, ${tgt.lon} - Tornado Alley for a tornado): dead centre, facing the camera`, Math.abs(d[0]) < 1e-9 && Math.abs(d[1]) < 1e-9 && d[2] > 0.999999, d)
  check('the globe turns before the dive, then stands still for as long as objects are on it', zoomSpin(row, tour, tour.legs[1].start + 0.2).turn === zoomSpin(row, tour, holdOf(2).end).turn
    && zoomSpin(row, tour, 0.2).turn !== zoomSpin(row, tour, 1.2).turn)
  const hurricane = parseThings(EARTH + '\nKatrina | 640 km | storm | hurricane\nX | 200000 km')
  check('a hurricane lands over the Gulf of Mexico', planTour(placeRow(hurricane.things, {}, {}, {}, { opts, fontSize: 46 }, hurricane.zoomFrom), opts, 46).zoom.target.lon === -88)
}

// 7. The opening is framed centred whatever the layout - and still lands on the ground.
{
  const bt = parseThings(BRIEF)
  const g = { ...opts, layout: 'grounded' }
  const c = { ...opts, layout: 'centred', centre: 0.42 }
  const gRow = placeRow(bt.things, {}, {}, {}, { opts: g, fontSize: 46 }, bt.zoomFrom)
  const gTour = planTour(gRow, g, 46)
  const cTour = planTour(placeRow(bt.things, {}, {}, {}, { opts: c, fontSize: 46 }, bt.zoomFrom), c, 46)
  const at0 = (tour, row, stage) => { const b = onScreen(row.zoom, tour.zoom.cam, stage); return [b.width, b.top + b.height / 2] }
  check('grounded: the body is framed exactly as in the centred layout', JSON.stringify(at0(gTour, gRow, openingStage(gRow, gTour, 0)).map((v) => v.toFixed(3)))
    === JSON.stringify(at0(cTour, gRow, { layout: 'centred', centre: 0.42 }).map((v) => v.toFixed(3))))
  const gEnd = gTour.legs[1].end - 1e-6
  const landed = onScreen(gRow.items[0], tourCamera(gRow, gTour, gEnd), openingStage(gRow, gTour, gEnd))
  const grounded = onScreen(gRow.items[0], gTour.cams[0], { layout: 'grounded', centre: 0.42 })
  check('grounded: the dive lands with the object standing on the ground line, where the hold has it', Math.abs(landed.top - grounded.top) < 0.5 && Math.abs(landed.height - grounded.height) < 0.5, { landed, grounded })
  check('outside the opening, the layout\'s own stage again', openingStage(gRow, gTour, gTour.legs[2].start + 0.1) === null)
}

// 8. Sliding.
const sl = { ...opts, style: 'slide' }
const st = planTour(placeRow(parseThings(BRIEF).things, {}, {}, {}, { opts: sl, fontSize: 46 }, parseThings(BRIEF).zoomFrom), sl, 46)
check('sliding: the same hold and dive, then the slides', st.zoom && st.legs[0].kind === 'empty' && st.legs[1].kind === 'entrance' && Math.abs(st.legs[1].end - st.legs[1].start - st.zoom.seconds) < 1e-9)

console.log(failed ? `\n${failed} check(s) FAILED` : '\nAll zoom checks passed.')
process.exit(failed ? 1 : 0)
