// node scripts/render-zoom-test.mjs [--ant] [--slide] [--down] [--seconds N] [--centre 0.42] [--pace 1] [--no-back] [--natural] [--planets]
// Renders the @zoomfrom opening through the running engine, with your saved look and the real
// textures. Default: Earth down to a tornado, then up through the brief's storms (the Great Red
// Spot and Saturn's hexagon outgrow Earth, so the last shot shows it again). --ant = Earth all the
// way down to an ant (31 doublings), then up to Jupiter. Your saved settings are only read.
import { readFileSync } from 'node:fs'
import { parseThings } from '../src/lib/parse.ts'
import { DEFAULT_TOUR, framesFor, placeRow, planTour, punchAt } from '../src/lib/layout.ts'
import { hookOf } from '../src/lib/hook.ts'

const ENGINE = 'http://127.0.0.1:5193'
const s = JSON.parse(readFileSync(new URL('../data/settings.json', import.meta.url), 'utf8'))
const has = (f) => process.argv.includes(f)
const arg = (f) => { const i = process.argv.indexOf(f); return i > 0 ? process.argv[i + 1] : null }
const STORMS = [
  '@zoomfrom Earth | 12742 km | sphere3d | earth.jpg',
  'Tornado | 4.2 km | storm | funnel | #6b7a8c',
  'Hurricane Katrina | 640 km | storm | hurricane | #7d8fa3',
  "Jupiter's Great Red Spot | 16350 km | storm | oval | #c1502e | bands",
  "Saturn's hexagon | 32000 km | storm | hexagon | #d9c08a",
]
const ANT = [
  '@zoomfrom Earth | 12742 km | sphere3d | earth.jpg',
  'Ant | 4 mm',
  'Everest | 8.8 km',
  'Moon | 3474 km | sphere3d | moon.jpg',
  'Jupiter | 139820 km | sphere3d | jupiter.jpg',
]
// --planets: no zoom, for judging the Style - a hurricane, Mars, Neptune, Saturn's rings, Jupiter.
const PLANETS = [
  'Hurricane Katrina | 640 km | storm | hurricane | #7d8fa3',
  'Mars | 6779 km | sphere3d | mars.jpg',
  'Neptune | 49244 km | sphere3d | neptune.jpg',
  'Saturn | 116460 km | sphere3d | saturn.jpg',
  'Jupiter | 139820 km | sphere3d | jupiter.jpg',
]
const r = parseThings((has('--planets') ? PLANETS : has('--ant') ? ANT : STORMS).join('\n'))
if (r.problems.length) throw new Error(JSON.stringify(r.problems))

const list = await (await fetch(`${ENGINE}/api/textures`)).json()
const textures = {}
for (const [file, t] of Object.entries(list.files ?? {})) textures[file.toLowerCase()] = { url: `${ENGINE}/api/textures/file/${encodeURIComponent(file)}`, average: t.average }

const hook = hookOf({ ...s.hook, text: false, titleBox: false, tease: false })
const tour = {
  ...DEFAULT_TOUR, hold: s.holdSeconds, speed: s.travelSpeed, finalShot: true, fill: s.arriveFill, keep: 0,
  layout: s.layout, centre: arg('--centre') ? Number(arg('--centre')) : s.centreLine, instantStart: true, openingHold: s.openingHold, peek: false, punch: false, drift: s.drift,
  style: has('--slide') ? 'slide' : 'travel', direction: has('--down') ? 'descending' : 'ascending',
  slideSeconds: s.slideSeconds, slideHold: s.slideHold, slideEase: s.slideEase, keepPrevious: s.keepPrevious,
  zoomHold: s.zoomHold ?? 1.5, zoomPace: arg('--pace') ? Number(arg('--pace')) : s.zoomPace ?? 1, zoomBack: !has('--no-back'),
}
const plan = planTour(placeRow(r.things, {}, {}, textures, { opts: tour, fontSize: s.fontSize }, r.zoomFrom), tour, s.fontSize)
const scene = {
  things: r.things, zoomFrom: r.zoomFrom, shapes: {}, photos: {}, textures, threeD: true, tour, hook, still: false, fx: s.effects,
  look: { background: s.background, objectColor: s.objectColor, fontSize: s.fontSize, backdrop: s.backdrop, backdropBrightness: s.backdropBrightness, glow: 0, starspots: false, planetLabels: false, microGrid: false, style: has('--natural') ? 'natural' : 'punch', punch: s.punch },
}
const seconds = arg('--seconds') ? Number(arg('--seconds')) : plan.total
const body = { scene, durationInFrames: framesFor(Math.min(seconds, plan.total)), firstOnly: false, whooshAt: punchAt(plan) }
const started = Date.now()
const res = await fetch(`${ENGINE}/api/render`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
const { id, error } = await res.json()
if (error) throw new Error(error)
let st
do {
  await new Promise((ok) => setTimeout(ok, 1500))
  st = await (await fetch(`${ENGINE}/api/render/${id}`)).json()
} while (!st.done)
if (st.error) throw new Error(st.error)
const z = plan.zoom
console.log(JSON.stringify({
  file: st.file, seconds: Math.round((Date.now() - started) / 1000), frames: body.durationInFrames,
  zoom: z && { hold: z.hold, seconds: +z.seconds.toFixed(2), doublings: +z.doublings.toFixed(1), coverAt: +z.coverAt.toFixed(2), fadeAt: +z.fadeAt.toFixed(2), goneAt: +z.goneAt.toFixed(2), target: z.target },
  legs: plan.legs.map((l) => `${l.kind}${'index' in l ? l.index : ''} ${l.start.toFixed(2)}-${l.end.toFixed(2)}`),
}))
