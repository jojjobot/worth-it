// node scripts/render-hook-tests.mjs [--first] - renders the SAME list and look you have saved
// twice: once with the hook's default switches and once with all seven on, so the two can be
// compared side by side. The engine must be running (Start Scale Maker). Your saved settings
// are only read, never changed. --first makes 3-second tests instead of whole videos.
import { readFileSync } from 'node:fs'
import { parseThings } from '../src/lib/parse.ts'
import { DEFAULT_TOUR, framesFor, FPS, placeRow, planTour, punchAt } from '../src/lib/layout.ts'
import { DEFAULT_HOOK, FIRST_SECONDS, hookOf } from '../src/lib/hook.ts'

const ENGINE = 'http://127.0.0.1:5193'
const first = process.argv.includes('--first')
const s = JSON.parse(readFileSync(new URL('../data/settings.json', import.meta.url), 'utf8'))
const things = parseThings(s.paste).things
if (things.length < 2) throw new Error('The saved list has fewer than two objects.')

const versions = {
  'default hook': hookOf({ ...DEFAULT_HOOK, question: s.hook?.question ?? '' }),
  'all hook options on': hookOf({ ...DEFAULT_HOOK, question: s.hook?.question ?? '', instantStart: true, hookText: true, peek: true, counter: true, sizeNumber: true, punch: true, tease: true }),
}

for (const [name, hook] of Object.entries(versions)) {
  const tour = {
    ...DEFAULT_TOUR, hold: s.holdSeconds, speed: s.travelSpeed, finalShot: s.finalShot, fill: s.arriveFill, keep: s.keepInView,
    layout: s.layout, centre: s.centreLine, instantStart: hook.instantStart, openingHold: s.openingHold, peek: hook.peek, punch: hook.punch, drift: s.drift,
    style: s.moveStyle, slideSeconds: s.slideSeconds, slideHold: s.slideHold, slideEase: s.slideEase, keepPrevious: s.keepPrevious,
  }
  const plan = planTour(placeRow(things, {}, {}, {}, { opts: tour, fontSize: s.fontSize }), tour, s.fontSize)
  const whole = framesFor(Math.max(plan.total, s.voice?.seconds ?? 0))
  const scene = {
    things, shapes: {}, photos: {}, textures: {}, threeD: true, tour, hook, still: false, fx: s.effects,
    look: { background: s.background, objectColor: s.objectColor, fontSize: s.fontSize, backdrop: s.backdrop, backdropBrightness: s.backdropBrightness, glow: s.glow, starspots: s.starspots, planetLabels: s.planetLabels ?? false },
    ...(first ? { planSeconds: whole / FPS } : {}),
  }
  const body = { scene, durationInFrames: first ? Math.min(whole, FIRST_SECONDS * FPS) : whole, firstOnly: first, whooshAt: punchAt(plan) }
  const started = Date.now()
  const r = await fetch(`${ENGINE}/api/render`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const { id, error } = await r.json()
  if (error) throw new Error(error)
  let st
  do {
    await new Promise((ok) => setTimeout(ok, 1500))
    st = await (await fetch(`${ENGINE}/api/render/${id}`)).json()
  } while (!st.done)
  if (st.error) throw new Error(`${name}: ${st.error}`)
  console.log(JSON.stringify({ name, file: st.file, seconds: Math.round((Date.now() - started) / 1000), frames: body.durationInFrames }))
}
