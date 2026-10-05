// node scripts/render-ring-test.mjs [--brief] [--globe] [--natural] [--seconds N] - renders ring
// systems with your saved look, so the shader can be watched (and timed). Default: the brief's four
// rings (Saturn's main rings with Saturn in the middle, the faint E and Phoebe rings, busy J1407b).
// --globe = the same sizes as textured 3D planets: the fair yardstick for what rings cost (--circle =
// plain circles, which go down the slower flat path and are no yardstick). --natural = the
// Natural style instead of Punch. The engine must be running. Your saved settings are only read.
import { readFileSync } from 'node:fs'
import { parseThings } from '../src/lib/parse.ts'
import { DEFAULT_TOUR, framesFor, placeRow, planTour, punchAt } from '../src/lib/layout.ts'
import { hookOf } from '../src/lib/hook.ts'

const ENGINE = 'http://127.0.0.1:5193'
const s = JSON.parse(readFileSync(new URL('../data/settings.json', import.meta.url), 'utf8'))
const has = (f) => process.argv.includes(f)
const arg = (f) => { const i = process.argv.indexOf(f); return i > 0 ? process.argv[i + 1] : null }
const BRIEF = [
  "Saturn's main rings | 270000 km | ring | 0.43 | #d9c08a | body:saturn.jpg 116460 km",
  "Saturn's E ring | 960000 km | ring | 0.38 | #c9d6e0 | faint",
  "Saturn's Phoebe ring | 25000000 km | ring | 0.62 | #6b6b78 | faint",
  "J1407b's rings | 120000000 km | ring | 0.25 | #b0845a | busy",
]
let lines = BRIEF
if (has('--circle')) lines = lines.map((l) => l.split('|').slice(0, 2).join('|') + '| circle | #d9c08a')
if (has('--globe')) lines = lines.map((l) => l.split('|').slice(0, 2).join('|') + '| sphere3d | saturn.jpg')
const parsed = parseThings(lines.join('\n'))
if (parsed.problems.length) throw new Error(JSON.stringify(parsed.problems))
const things = parsed.things
const textures = await (await fetch(`${ENGINE}/api/textures`)).json()

const hook = hookOf({ ...s.hook, text: false, titleBox: false, tease: false })
const tour = {
  ...DEFAULT_TOUR, hold: s.holdSeconds, speed: s.travelSpeed, finalShot: true, fill: 0.8, keep: 0,
  layout: s.layout, centre: s.centreLine, instantStart: true, openingHold: s.openingHold, peek: false, punch: false, drift: s.drift,
  style: 'travel', direction: 'ascending',
}
const plan = planTour(placeRow(things, {}, {}, textures, { opts: tour, fontSize: s.fontSize }), tour, s.fontSize)
const scene = {
  things, shapes: {}, photos: {}, textures, threeD: true, tour, hook, still: false, fx: s.effects,
  look: { background: s.background, objectColor: s.objectColor, fontSize: s.fontSize, backdrop: s.backdrop ?? 'plain', backdropBrightness: s.backdropBrightness, glow: 0, starspots: false, planetLabels: false, microGrid: false, style: has('--natural') ? 'natural' : s.style, punch: s.punch },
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
