// node scripts/render-direction-test.mjs [--slide] [--planets] [--final] [--paste "A | 1; B | 2"] - renders a BIGGEST TO
// SMALLEST video with your saved look, so the push-in can be watched before switching the page
// over. Default list: grain of sand down to a hydrogen atom (the brief). --planets = the eight
// planets, textured; --slide = the slide style; --final = with the wide shot at the end.
// The engine must be running. Your saved settings are only read, never changed.
import { readFileSync } from 'node:fs'
import { parseThings } from '../src/lib/parse.ts'
import { DEFAULT_TOUR, framesFor, placeRow, planTour, punchAt } from '../src/lib/layout.ts'
import { hookOf } from '../src/lib/hook.ts'

const ENGINE = 'http://127.0.0.1:5193'
const s = JSON.parse(readFileSync(new URL('../data/settings.json', import.meta.url), 'utf8'))
const has = (f) => process.argv.includes(f)
const PLANETS = ['Mercury | 4,879', 'Venus | 12,104', 'Earth | 12,742', 'Mars | 6,779', 'Jupiter | 139,820', 'Saturn | 116,460', 'Uranus | 50,724', 'Neptune | 49,244']
  .map((l) => l + ' km | sphere3d').join('\n')
const SMALL = 'Grain of sand | 500 µm | circle\nRed blood cell | 7 µm | circle\nInfluenza virus | 100 nm | circle\nDNA strand | 2.5 nm\nHydrogen atom | 0.1 nm | circle'
// --paste "Ant | 0.005; Everest | 8849" = any list, lines split by ";".
const pasteAt = process.argv.indexOf('--paste')
const things = parseThings(pasteAt > 0 ? process.argv[pasteAt + 1].split(';').join('\n') : has('--planets') ? PLANETS : SMALL).things

const list = await (await fetch(`${ENGINE}/api/textures`)).json()
const textures = {}
for (const [file, t] of Object.entries(list.files ?? {})) textures[file.toLowerCase()] = { url: `${ENGINE}/api/textures/file/${encodeURIComponent(file)}`, average: t.average }

const hook = hookOf(s.hook)
const tour = {
  ...DEFAULT_TOUR, hold: s.holdSeconds, speed: s.travelSpeed, finalShot: has('--final'), fill: s.arriveFill, keep: s.keepInView,
  layout: s.layout, centre: s.centreLine, instantStart: hook.instantStart, openingHold: s.openingHold, peek: hook.peek, punch: hook.punch, drift: s.drift,
  style: has('--slide') ? 'slide' : 'travel', slideSeconds: s.slideSeconds ?? 1, slideHold: s.slideHold ?? 1.5, slideEase: s.slideEase ?? 4, keepPrevious: s.keepPrevious ?? true,
  direction: 'descending',
}
const plan = planTour(placeRow(things, {}, {}, textures, { opts: tour, fontSize: s.fontSize }), tour, s.fontSize)
const scene = {
  things, shapes: {}, photos: {}, textures, threeD: true, tour, hook, still: false, fx: s.effects,
  look: { background: s.background, objectColor: s.objectColor, fontSize: s.fontSize, backdrop: s.backdrop, backdropBrightness: s.backdropBrightness, glow: s.glow, starspots: s.starspots, planetLabels: s.planetLabels ?? false },
}
const body = { scene, durationInFrames: framesFor(plan.total), firstOnly: false, whooshAt: punchAt(plan) }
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
console.log(JSON.stringify({ file: st.file, seconds: Math.round((Date.now() - started) / 1000), frames: body.durationInFrames, length: plan.total, legs: plan.legs.map((l) => `${l.kind}@${l.start.toFixed(2)}`) }))
