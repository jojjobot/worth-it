// The texture credit line for ONE video, built only from the pictures that video actually uses (2026-11-24, the user:
// "never write a blanket texture credit"). Reads today.txt + its preset's sky; writes nothing.
//   node scripts/credit.mjs videos/77-how-far-to-scale/today.txt      (npm run credit -- <file>)
// Exit 1 (and no credit line) when a used picture's source is unknown - fix TEXTURE_SOURCES first.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseThings } from '../src/lib/parse.ts'
import { readToday } from '../src/lib/today.ts'
import { BACKDROP_FILES, bodyTexture, ringFor, textureFor } from '../src/lib/layout.ts'
import { SURFACE_FILES } from '../src/lib/stars.ts'
import { craterLookIn } from '../src/lib/crater.ts'
import { isDistancePaste, parseDistance } from '../src/lib/distance.ts'
import { presetFile } from '../src/lib/presets.ts'
import { OBJECT_SOURCES, sourceOf } from '../src/lib/textureSources.ts'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const file = process.argv[2]
if (!file || !existsSync(file)) { console.log('Give a today.txt: node scripts/credit.mjs videos/x/today.txt'); process.exit(1) }
const read = readToday(readFileSync(file, 'utf8'))
if (!read.today) { console.log('today.txt does not read - run the loader to see why.'); process.exit(1) }
const today = read.today

const textures = {}
for (const f of readdirSync(path.join(ROOT, 'assets', 'textures'))) if (/\.(jpe?g|png|webp)$/i.test(f)) textures[f.toLowerCase()] = { url: f.toLowerCase(), average: null }

/** file -> why it is in the video */
const used = new Map()
const use = (f, why) => { if (f && textures[f.toLowerCase()]) used.set(f.toLowerCase(), [...(used.get(f.toLowerCase()) ?? []), why]) }
const isEarth = (f) => f === 'earth.jpg' || f === '2k_earth_daymap.jpg'
const earthExtras = (why) => { if (textures['earth-clouds.jpg']) for (const f of ['earth-8k.jpg', 'earth-clouds.jpg', 'earth-night.jpg']) use(f, `${why} (detailed Earth)`) }
const unknownPictures = []
/** assets/objects pictures with a recorded source: file -> [source, why] */
const pictureSources = new Map()

function sphere(t, why) {
  const tex = textureFor(t, textures)
  if (!tex) return
  use(tex.url, why)
  if (isEarth(tex.url) && !t.rings) earthExtras(why)
  if (!t.noRings && !t.orbit) { const r = ringFor(t, textures); if (r) use(r.url, `${why} rings`) }
  if (t.orbit) { use('orbit-line.png', `${why} orbit`); if (t.orbit.moon) use(t.orbit.moon, `${why} moon`) }
}
function thing(t, all) {
  const why = t.name
  if (t.shape === 'sphere3d') sphere(t, why)
  else if (t.shape === 'star3d') use(SURFACE_FILES.find((f) => textures[f]), `${why} (every star wears the Sun's surface)`)
  else if (t.shape === 'ring') {
    const b = t.ringSystem?.body ? bodyTexture(t.ringSystem.body.file, textures) : null
    if (b) use(b.url, `${why} body`)
    if (t.ringSystem?.orbiter) use(t.ringSystem.orbiter.file, `${why} orbiter`)
  } else if (t.shape === 'crater') use(craterLookIn(t, all).ground, `${why} ground`)
  else if (t.shape === 'image') {
    const f = `${t.slug}.png`
    if (OBJECT_SOURCES[f]) pictureSources.set(f, [OBJECT_SOURCES[f], why])
    else unknownPictures.push(`${t.name} (a picture from assets/objects - its source is not recorded)`)
  }
}

if (isDistancePaste(today.objects)) {
  const d = parseDistance(today.objects)
  for (const f of [d.hub, ...d.items].filter(Boolean)) {
    const t = f.thing
    if (f.galaxy || f.spacecraft) continue
    if (t.shape === 'sphere3d') sphere(t, t.name)
    else thing(t, [])
  }
  if (today.intro) { use('milkyway-faceon.jpg', 'Milky Way intro'); use('milkyway.jpg', 'sky after the intro') }
} else {
  const r = parseThings(today.objects, 30)
  for (const t of r.things) thing(t, r.things)
  if (r.zoomFrom) thing(r.zoomFrom, r.things)
  const pf = path.join(ROOT, 'presets', `${presetFile(today.preset)}.json`)
  const sky = existsSync(pf) ? JSON.parse(readFileSync(pf, 'utf8')).background : null
  if (sky === 'stars' || sky === 'milkyway' || sky === 'nebula' || sky === 'ember' || sky === 'cobalt' || sky === 'aurora' || sky === 'pillars' || sky === 'crimson') use(BACKDROP_FILES[sky].find((f) => textures[f]), `background (${today.preset})`)
}

console.log(`${path.relative(ROOT, path.resolve(file))}`)
console.log('Pictures this video uses:')
for (const [f, why] of used) { const s = sourceOf(f); console.log(`  ${f.padEnd(22)} ${s.kind.padEnd(7)} ${[...new Set(why)].join(', ')}`) }
for (const [f, [src, why]] of pictureSources) console.log(`  ${('objects/' + f).padEnd(22)} ${src.kind.padEnd(7)} ${why} (${src.changed ?? 'picture'})`)
if (!used.size && !pictureSources.size) console.log('  none')

const unknown = [...used.keys()].filter((f) => sourceOf(f).kind === 'unknown').map((f) => `${f} (${sourceOf(f).licence})`).concat(unknownPictures)
if (unknown.length) {
  console.log('\nSTOPPED - no credit line: the source of these is unknown:')
  for (const u of unknown) console.log(`  ${u}`)
  console.log('Find out where they came from (or swap them), add them to src/lib/textureSources.ts, then run this again.')
  process.exit(1)
}

const lines = []
const sss = [...used.keys()].filter((f) => sourceOf(f).kind === 'sss')
const sssPictures = [...pictureSources.values()].filter(([src]) => src.kind === 'sss')
if (sss.length || sssPictures.length) {
  const changed = sss.filter((f) => sourceOf(f).changed).length + sssPictures.length
  lines.push(`Planet textures by Solar System Scope (solarsystemscope.com), CC BY 4.0${changed ? ' - some changed by Scalecraft' : ''}`)
}
// Everyone else, one line per picture: what it shows, what was done to it, who to credit and the licence.
const NAMES = { 'milkyway-faceon.jpg': 'Milky Way illustration' }
for (const f of used.keys()) {
  const s = sourceOf(f)
  if (s.kind !== 'nasa' && s.kind !== 'other') continue
  const name = NAMES[f] ?? `${f.replace(/\.(jpe?g|png)$/, '').replace(/(^|-)([a-z])/g, (m, a, b) => (a ? ' ' : '') + b.toUpperCase())} map`
  lines.push(`${name}${s.changed ? ` (${s.changed})` : ''}: ${s.by}${s.licence === 'public domain' ? '' : `, ${s.licence}`}`)
}
console.log('')
if (!lines.length) console.log('Credit line: none needed - every picture in this video is made by the app (or there are none).')
else {
  if (lines.length === 1 && (sss.length || sssPictures.length)) console.log('Only Solar System Scope textures. Credit line:')
  else console.log('Mixed sources. Credit lines:')
  for (const l of lines) console.log(`  ${l}`)
}
