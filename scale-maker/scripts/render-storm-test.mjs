// node scripts/render-storm-test.mjs [--brief] [--only <kind>] [--seconds N] [--circle] [--centre 0.42] - renders the
// storm kinds with your saved look, so their shaders can be watched (and timed). Default: all four at
// nearly the same width, so the camera shows each one big in turn; --brief = the brief's own list
// (tornado up to Saturn's hexagon, the Great Red Spot with its bands). --only hurricane = that kind
// alone, held long enough to see it turn. --circle = the same sizes as plain circles, the yardstick
// for what the storms cost. The engine must be running. Your saved settings are only read.
import { readFileSync } from 'node:fs'
import { parseThings } from '../src/lib/parse.ts'
import { DEFAULT_TOUR, framesFor, placeRow, planTour, punchAt } from '../src/lib/layout.ts'
import { hookOf } from '../src/lib/hook.ts'

const ENGINE = 'http://127.0.0.1:5193'
const s = JSON.parse(readFileSync(new URL('../data/settings.json', import.meta.url), 'utf8'))
const has = (f) => process.argv.includes(f)
const arg = (f) => { const i = process.argv.indexOf(f); return i > 0 ? process.argv[i + 1] : null }
const SAME = [
  'Hurricane Katrina | 640 km | storm | hurricane | #7d8fa3',
  'Red Spot | 660 km | storm | oval | #c1502e | bands',
  'Hexagon | 680 km | storm | hexagon | #d9c08a',
  'Tornado | 700 km | storm | funnel | #6b7a8c',
]
const BRIEF = [
  'Hurricane Katrina | 640 km | storm | hurricane | #7d8fa3',
  "Jupiter's Great Red Spot | 16350 km | storm | oval | #c1502e | bands",
  "Saturn's hexagon | 32000 km | storm | hexagon | #d9c08a",
  'Tornado | 4.2 km | storm | funnel | #6b7a8c',
]
let lines = has('--brief') ? BRIEF : SAME
const only = arg('--only')
// A kind alone: twice, a little apart in size, so the tour has two stops and a long first hold.
if (only) lines = [lines.find((l) => l.includes('| ' + only)), lines.find((l) => l.includes('| ' + only)).replace(/^[^|]+\|\s*([\d.]+)/, (m, n) => `Same again | ${Number(n) * 1.05}`)]
if (has('--circle')) lines = lines.map((l) => l.split('|').slice(0, 2).join('|') + '| circle | #7d8fa3')
const things = parseThings(lines.join('\n')).things

const hook = hookOf({ ...s.hook, text: false, titleBox: false, tease: false })
const tour = {
  ...DEFAULT_TOUR, hold: only ? 6 : s.holdSeconds, speed: s.travelSpeed, finalShot: !only, fill: 0.8, keep: 0,
  layout: s.layout, centre: arg('--centre') ? Number(arg('--centre')) : s.centreLine, instantStart: true, openingHold: s.openingHold, peek: false, punch: false, drift: s.drift,
  style: 'travel', direction: 'ascending',
}
const plan = planTour(placeRow(things, {}, {}, {}, { opts: tour, fontSize: s.fontSize }), tour, s.fontSize)
const scene = {
  things, shapes: {}, photos: {}, textures: {}, threeD: true, tour, hook, still: false, fx: s.effects,
  look: { background: s.background, objectColor: s.objectColor, fontSize: s.fontSize, backdrop: 'plain', backdropBrightness: s.backdropBrightness, glow: 0, starspots: false, planetLabels: false, microGrid: false },
}
const seconds = arg('--seconds') ? Number(arg('--seconds')) : plan.total
const body = { scene, durationInFrames: framesFor(Math.min(seconds, plan.total)), firstOnly: false, whooshAt: punchAt(plan) }
const started = Date.now()
const r = await fetch(`${ENGINE}/api/render`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
const { id, error } = await r.json()
if (error) throw new Error(error)
let st
do {
  await new Promise((ok) => setTimeout(ok, 1500))
  st = await (await fetch(`${ENGINE}/api/render/${id}`)).json()
} while (!st.done)
if (st.error) throw new Error(st.error)
console.log(JSON.stringify({ file: st.file, seconds: Math.round((Date.now() - started) / 1000), frames: body.durationInFrames, holds: plan.legs.filter((l) => l.kind === 'hold').map((l) => +((l.start + l.end) / 2).toFixed(2)) }))
