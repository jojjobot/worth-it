// node scripts/render-micro-test.mjs [--brief] [--seconds N] [--grid] - renders the six microscopic
// kinds with your saved look, so their shaders can be watched. Default: all six at nearly the same
// size, so the camera shows each one big in turn; --brief = the brief's own list (sand down to an
// atom, every kind). --grid = with the microscope grid and scale bar.
// The engine must be running. Your saved settings are only read, never changed.
import { readFileSync } from 'node:fs'
import { parseThings } from '../src/lib/parse.ts'
import { DEFAULT_TOUR, framesFor, placeRow, planTour, punchAt } from '../src/lib/layout.ts'
import { hookOf } from '../src/lib/hook.ts'

const ENGINE = 'http://127.0.0.1:5193'
const s = JSON.parse(readFileSync(new URL('../data/settings.json', import.meta.url), 'utf8'))
const has = (f) => process.argv.includes(f)
const SAME = [
  'Red blood cell | 7 µm | micro | cell | #c0392b',
  'Bacterium | 7.2 µm | micro | bacterium | #7fb069',
  'Virus | 7.4 µm | micro | virus | #9b59b6',
  'DNA strand | 7.6 µm | micro | helix | #3498db',
  'Atom | 7.8 µm | micro | atom | #ecf0f1',
  'Grain | 8 µm | micro | mineral | #d9c7a0',
].join('\n')
const BRIEF = [
  'Red blood cell | 7 µm | micro | cell | #c0392b',
  'Bacterium | 2 µm | micro | bacterium | #7fb069',
  'Influenza virus | 100 nm | micro | virus | #9b59b6',
  'DNA strand | 2.5 nm | micro | helix | #3498db',
  'Hydrogen atom | 0.1 nm | micro | atom | #ecf0f1',
  'Grain of sand | 500 µm | micro | mineral | #d9c7a0',
].join('\n')
const things = parseThings(has('--brief') ? BRIEF : SAME).things

const hook = hookOf({ ...s.hook, text: false, titleBox: false, tease: false })
const tour = {
  ...DEFAULT_TOUR, hold: s.holdSeconds, speed: s.travelSpeed, finalShot: false, fill: 0.8, keep: 0,
  layout: s.layout, centre: s.centreLine, instantStart: true, openingHold: s.openingHold, peek: false, punch: false, drift: s.drift,
  style: 'travel', direction: has('--down') ? 'descending' : 'ascending',
}
const plan = planTour(placeRow(things, {}, {}, {}, { opts: tour, fontSize: s.fontSize }), tour, s.fontSize)
const scene = {
  things, shapes: {}, photos: {}, textures: {}, threeD: true, tour, hook, still: false, fx: s.effects,
  look: { background: s.background, objectColor: s.objectColor, fontSize: s.fontSize, backdrop: 'plain', backdropBrightness: s.backdropBrightness, glow: 0, starspots: false, planetLabels: false, microGrid: has('--grid') },
}
const at = process.argv.indexOf('--seconds')
const seconds = at > 0 ? Number(process.argv[at + 1]) : plan.total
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
