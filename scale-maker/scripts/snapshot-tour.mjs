// Prints a hash of every camera, caption and label at every frame for a fixed set of lists
// and settings - run before and after a change that must not alter ascending videos.
import { createHash } from 'node:crypto'
import { parseThings, formatMetres } from '../src/lib/parse.ts'
import { captionAt, camerasAt, compareLine, DEFAULT_TOUR, FPS, framesFor, labelsAt, placeRow, planTour } from '../src/lib/layout.ts'

const FONT = 46
const lists = [
  'Mercury | 4,879 km | circle\nVenus | 12,104 km | circle\nEarth | 12,742 km | circle\nMars | 6,779 km | circle\nJupiter | 139,820 km | circle\nSaturn | 116,460 km | circle\nUranus | 50,724 km | circle\nNeptune | 49,244 km | circle',
  'Human | 1.8\nBus | 12\nBlue whale | 30\nStatue of Liberty | 93\nEiffel Tower | 330\nBurj Khalifa | 828',
  'Ant | 0.005\nEverest | 8849',
  'Grain | 0.5 mm\nPin | 2 cm\nCar | 4.5 m\nRoad | 8.8 km',
]
const variants = []
for (const style of ['travel', 'slide']) for (const keep of [0, 1, 99]) for (const finalShot of [true, false])
  variants.push({ style, keep, finalShot, peek: keep === 1, punch: keep === 0, keepPrevious: keep !== 99 })
let h
let frames = 0
for (const paste of lists) { h = createHash("sha256"); for (const v of variants) {
  const { things } = parseThings(paste)
  const opts = { ...DEFAULT_TOUR, ...v }
  const row = placeRow(things, {}, {}, {}, { opts, fontSize: FONT })
  const tour = planTour(row, opts, FONT)
  h.update(JSON.stringify(row.items.map((p) => [p.x, p.w, p.h, formatMetres(p.thing.metres)])))
  h.update(JSON.stringify(row.items.slice(1).map((p, i) => compareLine(p.thing, row.items[i].thing))))
  for (let f = 0; f < framesFor(tour.total); f++) {
    const t = f / FPS
    h.update(JSON.stringify([camerasAt(row, tour, t), captionAt(tour, t), labelsAt(row, tour, t, FONT)], (k, v) => (k === 'unit' || k === 'micro' || k === 'storm' || k === 'bands' || k === 'ringSystem' || k === 'crater' ? undefined : v)))
    frames++
  }
}
console.log(paste.split('\n')[0].padEnd(28), h.digest('hex').slice(0, 16)) }
console.log(frames, "frames")
