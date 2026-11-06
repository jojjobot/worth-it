// Textures for bodies never photographed up close, BORROWED from a real map already in
// assets/textures (like apophis.jpg borrows Eros) - turned upside down (flipped both ways, so the
// map's wrap seam stays at the back and the two never match in one video) and put through a ramp
// to the body's own look, with an optional soft spot whose edge the surface itself roughens.
//
//  - haumea.jpg from rhea.jpg (Cassini): one of the brightest things in the outer Solar System,
//    crystalline water ice, faintly blue-white, with its one known marking, the Dark Red Spot
//    (Lacerda 2009). Craters kept visible - too pale and it read as a plain white disc beside a
//    white ring (2026-10-25).
//  - chariklo.jpg from callisto.jpg (Galileo/Voyager): a centaur, very dark and reddish. Lifted
//    well above its real darkness, or it vanishes on the black sky; Callisto's bright craters
//    stay as speckle.
//  - quaoar.jpg from oberon.jpg (Voyager 2): a large Kuiper-belt world, reddish (like Pluto's
//    darker parts), with patchy surface ice. Made 2026-10-29 for the rings video (Quaoar's two rings).
//
//   node scripts/borrowed-textures.mjs [--force]
//
// Offline (works from files on disk), fixed numbers = the same files every time.
import { spawnSync } from 'node:child_process'
import { existsSync, renameSync, rmSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const W = 2048
const H = 1024
const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'textures')

/**
 * from -> save. `ramp` = dark / middle / light; `contrast` widens (>1) or squeezes the brightness
 * round the middle first; `spot` = centre (share of width / height), half-size, colour, strength.
 */
const BORROWED = [
  { save: 'haumea.jpg', from: 'rhea.jpg', ramp: [[92, 104, 128], [178, 190, 210], [248, 250, 253]], contrast: 1.1,
    spot: { u: 0.45, v: 0.54, ru: 0.1, rv: 0.17, colour: [156, 74, 56], strength: 0.9 } },
  { save: 'chariklo.jpg', from: 'callisto.jpg', ramp: [[62, 44, 36], [128, 96, 78], [206, 182, 160]], contrast: 1.15 },
  { save: 'quaoar.jpg', from: 'oberon.jpg', ramp: [[78, 46, 38], [150, 98, 80], [222, 190, 170]], contrast: 1.2 },
  // 2026-11-03 (Saturn's moons + Pluto videos): no Tethys / Charon map on disk, and the brief forbade downloading.
  //  - tethys.jpg from rhea.jpg: Tethys is bright, nearly pure water ice, faintly cream - a neutral pale ramp.
  //  - charon.jpg from titania.jpg (Voyager 2): grey water ice with the red-brown polar cap (Mordor Macula).
  { save: 'tethys.jpg', from: 'rhea.jpg', ramp: [[104, 102, 98], [190, 187, 180], [250, 248, 242]], contrast: 1.15 },
  { save: 'charon.jpg', from: 'titania.jpg', ramp: [[70, 70, 74], [146, 145, 148], [222, 220, 220]], contrast: 1.2,
    spot: { u: 0.5, v: 0.02, ru: 0.9, rv: 0.16, colour: [128, 66, 48], strength: 0.85 } },
  // 2026-11-03 (Uranus's moons video): no Miranda / Ariel map on disk, downloading forbidden by the brief.
  //  - miranda.jpg from triton.jpg: Triton's patchy 'cantaloupe' ground read as Miranda's patchwork, made neutral grey.
  //  - ariel.jpg from rhea.jpg: Ariel is the brightest Uranian moon - pale, cool grey (Tethys and Haumea use rhea too, other videos).
  { save: 'miranda.jpg', from: 'triton.jpg', ramp: [[58, 60, 64], [136, 138, 142], [214, 214, 216]], contrast: 1.35 },
  { save: 'ariel.jpg', from: 'rhea.jpg', ramp: [[96, 104, 114], [176, 184, 192], [240, 244, 248]], contrast: 1.25 },
  // 2026-11-06 (lightest vs heaviest): Eris has never been seen up close. From titania.jpg (Voyager 2), very pale: one of the brightest bodies known.
  // 2026-11-06 (the user: "give Uranus a texture"): the real map is a nearly blank cyan. Illustrative: Saturn's bands in Uranus's colours.
  { save: 'uranus-bands.jpg', from: 'saturn.jpg', ramp: [[52, 128, 150], [120, 205, 218], [222, 250, 248]], contrast: 1.7 },
  { save: 'eris.jpg', from: 'titania.jpg', ramp: [[120, 118, 116], [205, 203, 198], [252, 251, 248]], contrast: 1.2 },
]

function make(b) {
  const read = spawnSync('ffmpeg', ['-v', 'error', '-i', path.join(DIR, b.from), '-vf', `scale=${W}:${H}:flags=lanczos,setsar=1`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 28, windowsHide: true })
  if (read.status !== 0) throw new Error(`ffmpeg could not read ${b.from}`)
  const src = read.stdout

  const luma = new Float32Array(W * H)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const p = 3 * ((H - 1 - y) * W + (W - 1 - x))
      luma[y * W + x] = 0.299 * src[p] + 0.587 * src[p + 1] + 0.114 * src[p + 2]
    }
  }

  // Stretch 1st-99th percentile, then widen or squeeze round the middle.
  const sorted = Float32Array.from(luma).sort()
  const lo = sorted[Math.floor(0.01 * sorted.length)]
  const hi = Math.max(lo + 1, sorted[Math.floor(0.99 * sorted.length)])
  const out = Buffer.alloc(W * H * 3)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x
      const t0 = Math.min(1, Math.max(0, (luma[i] - lo) / (hi - lo)))
      const t = Math.min(1, Math.max(0, 0.5 + (t0 - 0.5) * b.contrast))
      const [lo3, hi3, k] = t < 0.5 ? [b.ramp[0], b.ramp[1], t * 2] : [b.ramp[1], b.ramp[2], t * 2 - 1]
      let s = 0
      if (b.spot) {
        // A soft ellipse whose edge the surface itself pushes in and out.
        let du = x / W - b.spot.u
        du -= Math.round(du)
        const d = Math.hypot(du / b.spot.ru, (y / H - b.spot.v) / b.spot.rv) + (t0 - 0.5) * 0.5
        s = b.spot.strength * Math.min(1, Math.max(0, (1.15 - d) / 0.5))
      }
      for (let c = 0; c < 3; c++) {
        const base = lo3[c] + (hi3[c] - lo3[c]) * k
        const spot = b.spot ? b.spot.colour[c] * (0.75 + 0.5 * t) : base
        out[3 * i + c] = Math.round(base + (spot - base) * s)
      }
    }
  }

  const dest = path.join(DIR, b.save)
  const tmp = dest + '.part.jpg'
  const save = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${W}x${H}`, '-i', '-', '-q:v', '3', tmp], { input: out, windowsHide: true })
  if (save.status !== 0) { rmSync(tmp, { force: true }); throw new Error(`ffmpeg could not save ${b.save}`) }
  renameSync(tmp, dest)
}

const force = process.argv.includes('--force')
for (const b of BORROWED) {
  if (existsSync(path.join(DIR, b.save)) && !force) { console.log(`${b.save} is there already (--force to make it again)`); continue }
  if (!existsSync(path.join(DIR, b.from))) { console.log(`${b.save}: ${b.from} is missing - run npm run fetch-textures first`); continue }
  make(b)
  console.log(`made ${b.save} (${b.from}'s surface upside down${b.spot ? ', with its spot' : ''})`)
}
