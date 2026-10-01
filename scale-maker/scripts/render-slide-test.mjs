// node scripts/render-slide-test.mjs [--leave] [--planets] - renders your saved list and look in the SLIDE
// style (each object sliding in from the right), so it can be watched before switching the page
// over. --leave = the one before leaves the picture instead of staying at the left edge;
// --planets = the eight planets (Earth to Jupiter is the biggest jump) instead of your list.
// The engine must be running. Your saved settings are only read, never changed.
import { readFileSync } from 'node:fs'
import { parseThings } from '../src/lib/parse.ts'
import { DEFAULT_TOUR, framesFor, placeRow, planTour, punchAt } from '../src/lib/layout.ts'
import { hookOf } from '../src/lib/hook.ts'

const ENGINE = 'http://127.0.0.1:5193'
const s = JSON.parse(readFileSync(new URL('../data/settings.json', import.meta.url), 'utf8'))
const PLANETS = ['Mercury | 4,879', 'Venus | 12,104', 'Earth | 12,742', 'Mars | 6,779', 'Jupiter | 139,820', 'Saturn | 116,460', 'Uranus | 50,724', 'Neptune | 49,244']
  .map((l) => l + ' km | sphere3d').join('\n')
// --holes = five black holes, Sagittarius A* to the Phoenix A cluster.
const HOLES = ['Sagittarius A* | 23600000', 'Messier 87* | 38000000000', 'Phoenix A | 118000000000', 'TON 618 | 390000000000', 'Phoenix A Cluster | 590000000000']
  .map((l) => l + ' km | blackhole').join('\n')
const things = parseThings(process.argv.includes('--planets') ? PLANETS : process.argv.includes('--holes') ? HOLES : s.paste).things
if (things.length < 2) throw new Error('The saved list has fewer than two objects.')
// --title "Biggest black holes" = try the title box with these words.
const titleAt = process.argv.indexOf('--title')
const hook = hookOf(titleAt > 0 ? { ...s.hook, titleBox: true, titleText: process.argv[titleAt + 1] ?? '' } : s.hook)
const tour = {
  ...DEFAULT_TOUR, hold: s.holdSeconds, speed: s.travelSpeed, finalShot: s.finalShot, fill: s.arriveFill, keep: s.keepInView,
  layout: s.layout, centre: s.centreLine, instantStart: hook.instantStart, openingHold: s.openingHold, peek: hook.peek, punch: hook.punch, drift: s.drift,
  style: 'slide', slideSeconds: s.slideSeconds ?? 1, slideHold: s.slideHold ?? 1.5, slideEase: s.slideEase ?? 4, keepPrevious: !process.argv.includes('--leave'),
}
const plan = planTour(placeRow(things, {}, {}, {}, { opts: tour, fontSize: s.fontSize }), tour, s.fontSize)
const scene = {
  things, shapes: {}, photos: {}, textures: {}, threeD: true, tour, hook, still: false, fx: s.effects,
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
console.log(JSON.stringify({ file: st.file, seconds: Math.round((Date.now() - started) / 1000), frames: body.durationInFrames, length: plan.total }))
