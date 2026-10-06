// node scripts/render-opening-test.mjs [--flyin] [--full] [--list "<paste>"] - renders the first 3 seconds of
// your saved look with the STATIC opening (or --flyin, the old one) through the running engine, the
// same way the page's "Test the first 3 seconds" does. Default list: the impact craters. Your saved
// settings are only read, never changed.
import { readFileSync } from 'node:fs'
import { parseThings } from '../src/lib/parse.ts'
import { DEFAULT_TOUR, FPS, framesFor, placeRow, planTour, punchAt } from '../src/lib/layout.ts'
import { hookOf } from '../src/lib/hook.ts'

const ENGINE = 'http://127.0.0.1:5193'
const CRATERS = 'Meteor Crater | 1.2 km | circle | #b08968\nNördlinger Ries | 24 km | circle | #7d8c6a\nTycho | 85 km | circle | #e8e4dc\nChicxulub | 180 km | circle | #3d6e82\nMead | 270 km | circle | #c9a05a\nOdysseus | 445 km | circle | #dde6ea\nRembrandt | 716 km | circle | #8a7f72\nMare Imbrium | 1145 km | circle | #5a5a5e\nCaloris Planitia | 1550 km | circle | #b8ab98\nSouth Pole-Aitken | 2500 km | circle | #6b6560\nValhalla | 3800 km | circle | #a9c4d6\nMars | 6779 km | sphere3d | mars.jpg'
const s = JSON.parse(readFileSync(new URL('../data/settings.json', import.meta.url), 'utf8'))
const at = process.argv.indexOf('--list')
const { things, zoomFrom } = parseThings(at > 0 ? process.argv[at + 1] : CRATERS)
const hook = hookOf({ ...s.hook, opening: process.argv.includes('--flyin') ? 'flyin' : 'static' })
const tour = {
  ...DEFAULT_TOUR, hold: s.holdSeconds, speed: s.travelSpeed, finalShot: s.direction === 'descending' ? s.finalShotDown : s.finalShot, direction: s.direction,
  fill: s.arriveFill, keep: s.keepInView, layout: s.layout, centre: s.centreLine,
  opening: hook.opening, instantStart: hook.instantStart, openingHold: s.openingHold, peek: hook.peek, punch: hook.punch, drift: s.drift,
  style: s.moveStyle, slideSeconds: s.slideSeconds, slideHold: s.slideHold, slideEase: s.slideEase, keepPrevious: s.keepPrevious,
  zoomHold: s.zoomHold, zoomPace: s.zoomPace, zoomBack: s.zoomBack, zoomCaption: s.zoomCaption,
}
const list = await (await fetch(`${ENGINE}/api/textures`)).json()
const textures = {}
for (const [file, t] of Object.entries(list.files)) textures[file.toLowerCase()] = { url: `/api/textures/file/${encodeURIComponent(file)}`, average: t.average }
const plan = planTour(placeRow(things, {}, {}, textures, { opts: tour, fontSize: s.fontSize }, zoomFrom), tour, s.fontSize)
const total = framesFor(plan.total)
const scene = {
  things, zoomFrom, shapes: {}, photos: {}, textures, threeD: true, tour, hook, still: false, fx: s.effects, planSeconds: total / FPS,
  look: { background: s.background, objectColor: s.objectColor, fontSize: s.fontSize, backdrop: s.backdrop, backdropBrightness: s.backdropBrightness, glow: s.glow, starspots: s.starspots, planetLabels: s.planetLabels ?? false, microGrid: s.microGrid, style: s.style, punch: s.punch },
}
const full = process.argv.includes('--full')
const body = { scene, durationInFrames: full ? total : Math.min(total, 3 * FPS), firstOnly: !full, whooshAt: punchAt(plan) }
const r = await fetch(`${ENGINE}/api/render`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
const { id, error } = await r.json()
if (error) throw new Error(error)
let st
do {
  await new Promise((ok) => setTimeout(ok, 1500))
  st = await (await fetch(`${ENGINE}/api/render/${id}`)).json()
} while (!st.done)
if (st.error) throw new Error(st.error)
console.log(JSON.stringify({ file: st.file, opening: hook.opening, videoSeconds: +plan.total.toFixed(1) }))
