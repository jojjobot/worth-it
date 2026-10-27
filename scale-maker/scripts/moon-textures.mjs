// The moons and dwarf planets Solar System Scope has no texture for, MADE from real
// spacecraft maps on Wikimedia Commons (NASA / USGS / LPI, and Björn Jónsson's Ganymede).
// Real maps rather than invented ones - made-up surfaces were rejected as unnatural - but a
// real map is never ready to wrap round a globe as it comes:
//
//  - parts were never photographed (Pluto's south, Triton's north) and come as flat black.
//    Those are FILLED: the colour is carried in from the edges (a push-pull pyramid, wrapping
//    round east-west), and the surface grain is borrowed from the mirrored latitude, so the
//    patch has texture instead of a smooth smear. It is feathered in over a few pixels.
//  - some come with a legend and axis labels round them (Triton) - cut off.
//  - some are black-and-white (Europa, Callisto) - coloured from their brightness on a
//    three-colour ramp picked from colour photos of each.
//  - Titan's map is of the SURFACE, in infrared - but the Titan everyone knows is an orange
//    ball of haze. Its markings are kept faint under the haze colour, as Venus is shown by
//    its clouds.
//  - asteroid maps are mosaics of photos lit from one side, so they darken towards the poles
//    (Vesta's north was in polar night). Rows too dark to hold anything are filled like the
//    unseen parts, then every row is evened out to the same brightness (`flatten`): the app
//    lights the globe itself, and a lit map would be lit twice.
//  - Apophis and the Chicxulub impactor were never photographed close up at all. They BORROW
//    the surface of a real asteroid of the same kind, flipped and turned (`borrow`), so they
//    can sit in one video beside the one they came from without matching it.
//
// Everything is 2048x1024, like the rest of the set. ffmpeg decodes and encodes; the pixel
// work is plain JS here, so there is nothing to install.
import { spawnSync } from 'node:child_process'
import { renameSync, rmSync } from 'node:fs'


const W = 2048
const H = 1024

/**
 * save -> the file on Commons and what it needs. `ramp` = dark / middle / light colour for a
 * black-and-white map; `contrast` squeezes the brightness round the middle before the ramp.
 * `from` = how wide to ask Commons for it (a thumbnail, not the 10 MB original).
 */
export const MOONS = [
  { save: 'pluto.jpg', file: 'Pluto color mapmosaic.jpg', credit: 'NASA / JHUAPL / SwRI (New Horizons)', fill: true },
  // Voyager's orange-green-blue filters make the map greenish; Triton itself is a pale pinkish grey.
  { save: 'triton.jpg', file: 'PIA18668 Map of Triton.jpg', credit: 'NASA / JPL / LPI, Paul Schenk (Voyager 2)', legend: true, gridLines: true, fill: true, from: 4096,
    ramp: [[104, 88, 84], [186, 166, 158], [242, 230, 224]] },
  { save: 'europa.jpg', file: 'Europa Voyager GalileoSSI global mosaic.jpg', credit: 'USGS / NASA (Voyager, Galileo)', fill: true,
    ramp: [[112, 82, 58], [196, 178, 152], [246, 241, 230]] },
  { save: 'io.jpg', file: 'Io map projection PIA00319.jpg', credit: 'NASA / JPL / USGS (Galileo)' },
  { save: 'callisto.jpg', file: 'Callisto USGS global small.jpg', credit: 'USGS Astrogeology (Voyager, Galileo)', fill: true,
    ramp: [[46, 38, 31], [104, 92, 78], [214, 206, 192]] },
  { save: 'ganymede.jpg', file: 'Map of Ganymede by Björn Jónsson.jpg', credit: 'Björn Jónsson, from NASA images - credit him', },
  { save: 'titan.jpg', file: 'PIA22770-SaturnMoon-Titan-Surface-20181206.jpg', credit: 'NASA / JPL-Caltech / Univ. Arizona (Cassini)',
    ramp: [[170, 112, 44], [214, 156, 72], [236, 190, 112]], contrast: 0.3 },
  // Cassini's colour map is ENHANCED (infrared-green-ultraviolet: olive and lilac patches);
  // Rhea itself is a bright, nearly neutral grey, so it goes through a grey ramp. Its map's first THREE
  // columns are dark or too bright - a line down the back of the turning globe (found by npm run textures, 2026-10-25).
  { save: 'rhea.jpg', file: 'Rhea Color Map.jpg', credit: 'NASA / JPL / Space Science Institute, Lunar and Planetary Institute (Cassini)', cropLeft: 3,
    ramp: [[118, 114, 109], [192, 188, 182], [244, 242, 238]] },
  // Mimas (2026-10-27, the "one of everything" video opens on its crater Herschel, then Mimas): NASA's
  // 2017 Cassini map on a black sheet with labels. `turn` moves Herschel (0.186 of the way across
  // the map) to 0.37, the point facing the camera 8.8 s in - mid-arrival of object 2 in
  // anki-rings-copy-144bpm (a globe turns once per 10 s and shows u = 0.25 - t/10 at t s).
  { save: 'mimas.jpg', file: 'Map of Mimas 2017-01 PIA17214.jpg', credit: 'NASA / JPL-Caltech / Space Science Institute / LPI (Cassini)', legend: 'black', from: 4096,
    turn: 0.816, ramp: [[58, 58, 58], [148, 147, 145], [230, 229, 226]] },
  // Uranus' moons were seen ONCE, by Voyager 2 in 1986, with their south poles to the Sun:
  // over half of each is black. Oberon is a darker, slightly reddish grey; Titania a lighter grey.
  { save: 'oberon.jpg', file: 'Oberon map JPL USGS.jpg', credit: 'NASA / JPL / USGS (Voyager 2)', fill: true, search: true, grow: 14, cropRight: 1,
    ramp: [[62, 55, 50], [139, 129, 120], [206, 198, 190]] },
  { save: 'titania.jpg', file: 'Titania map JPL USGS.jpg', credit: 'NASA / JPL / USGS (Voyager 2)', fill: true, search: true, grow: 14, cropRight: 1,
    ramp: [[78, 74, 70], [163, 157, 150], [226, 222, 216]] },

  // Asteroids and Ceres (2026-10-03). Every map is black-and-white or false colour, so all go
  // through a ramp; the middle colour of each is the one the user gave that object.
  { save: 'vesta.jpg', file: 'Vesta map for GeoHack.png', credit: 'NASA / JPL-Caltech / UCLA / MPS / DLR / IDA (Dawn)', fill: true, darkRows: 0.5, inward: 0.2, flatten: true,
    ramp: [[82, 76, 67], [181, 168, 148], [232, 224, 210]] },
  // A colourised map: the green and yellow at the poles is where Dawn had no colour, so it is
  // treated as unseen and filled - and the real part goes through a ramp like the rest.
  { save: 'ceres.jpg', file: 'PIA20354-Ceres-DwarfPlanet-MercatorMap-HAMO-20160322-0DegreeLongitude.jpg', credit: 'NASA / JPL-Caltech / UCLA / MPS / DLR / IDA (Dawn)',
    fill: true, colourful: 30, darkRows: 0.5, inward: 0.25, flatten: true,
    ramp: [[60, 57, 54], [142, 136, 128], [212, 208, 202]] },
  { save: 'phobos.jpg', file: 'Phobos Viking Mosaic DLRcontrol 7200.jpg', credit: 'NASA / PDS, mosaic by Phil Stooke (Viking)', fill: true, flatten: true,
    ramp: [[46, 42, 37], [110, 102, 92], [190, 182, 172]] },
  { save: 'eros.jpg', file: 'Eros map by Askaniy.png', credit: 'Askaniy Anpilogov, Phil Stooke, from NASA NEAR images - CC BY-SA 3.0, credit them', flatten: true,
    ramp: [[72, 62, 50], [156, 138, 114], [222, 210, 192]] },
  { save: 'bennu.jpg', file: 'Bennu global mosaic reduced size.png', credit: 'NASA / Goddard / University of Arizona (OSIRIS-REx)', fill: true, darkRows: 0.55, inward: 0.12, flatten: true,
    ramp: [[40, 37, 33], [107, 99, 88], [178, 172, 162]] },
  { save: 'ryugu.jpg', file: 'Ryugu albedo map by Askaniy (enhanced).png', credit: 'Askaniy Anpilogov, from JAXA Hayabusa2 data (Yokota et al.) - CC BY-SA 3.0, credit them', flatten: true,
    ramp: [[34, 32, 30], [90, 85, 80], [160, 155, 150]] },
  // Never photographed: Apophis is a stony (S-type) asteroid like Eros; the impactor that ended
  // the dinosaurs was most likely carbon-rich, like Bennu.
  { save: 'apophis.jpg', file: 'Eros map by Askaniy.png', credit: 'Eros map by Askaniy Anpilogov, Phil Stooke (NASA NEAR) - CC BY-SA 3.0 - borrowed, Apophis has no map', flatten: true,
    borrow: { flip: true, turn: 0.5 }, ramp: [[64, 57, 48], [138, 125, 107], [214, 204, 188]] },
  { save: 'chicxulub.jpg', file: 'Bennu global mosaic reduced size.png', credit: 'NASA / Goddard / University of Arizona (OSIRIS-REx) - borrowed from Bennu, the impactor has no map',
    fill: true, darkRows: 0.55, inward: 0.12, flatten: true, borrow: { flip: true, turn: 0.37 }, ramp: [[50, 42, 32], [122, 106, 85], [196, 184, 166]] },
]

/** ffmpeg: any picture in, raw RGB out at `vf`'s size. */
function decode(ffmpeg, file, vf) {
  const r = spawnSync(ffmpeg, ['-v', 'error', '-i', file, '-vf', vf, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 28, windowsHide: true })
  if (r.status !== 0) throw new Error('ffmpeg could not read the picture')
  return r.stdout
}

function size(ffmpeg, file) {
  const probe = ffmpeg.replace(/ffmpeg(\.exe)?$/i, (m, exe) => 'ffprobe' + (exe ?? ''))
  const r = spawnSync(probe, ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', file], { encoding: 'utf8', windowsHide: true })
  const [w, h] = r.stdout.trim().split(',').map(Number)
  if (!w || !h) throw new Error('ffprobe could not measure the picture')
  return { w, h }
}

function encode(ffmpeg, rgb, dest) {
  const tmp = dest + '.part.jpg'
  const r = spawnSync(ffmpeg, ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${W}x${H}`, '-i', '-', '-q:v', '3', tmp], { input: rgb, windowsHide: true })
  if (r.status !== 0) { rmSync(tmp, { force: true }); throw new Error('ffmpeg could not save the picture') }
  renameSync(tmp, dest)
}

/**
 * The map itself inside a sheet with a legend: rows and then columns that are mostly NOT
 * white paper. The labels and scale bar are thin, so they never make a row "mostly".
 */
function mapBox(rgb, w, h, sheet = 'white') {
  // `sheet: 'black'`: a map on a black page (NASA's PIA Mimas map) - ink is anything lit.
  const ink = sheet === 'black'
    ? (x, y) => { const i = (y * w + x) * 3; return rgb[i] > 8 || rgb[i + 1] > 8 || rgb[i + 2] > 8 }
    : (x, y) => { const i = (y * w + x) * 3; return rgb[i] < 235 || rgb[i + 1] < 235 || rgb[i + 2] < 235 }
  const rows = []
  // On a black page the map is under 92% of the width, and its polar rows hold dark smears: rows
  // are judged over the middle half only, at a lower share.
  const [x0, x1, share] = sheet === 'black' ? [w >> 2, (3 * w) >> 2, 0.6] : [0, w, 0.9]
  for (let y = 0; y < h; y++) { let n = 0; for (let x = x0; x < x1; x += 2) n += ink(x, y); if (n / ((x1 - x0) / 2) > share) rows.push(y) }
  // The biggest run of such rows.
  let best = [0, 0], start = rows[0]
  for (let i = 1; i <= rows.length; i++) {
    if (i === rows.length || rows[i] !== rows[i - 1] + 1) {
      if (rows[i - 1] - start > best[1] - best[0]) best = [start, rows[i - 1]]
      start = rows[i]
    }
  }
  const [top, bottom] = best
  let left = 0, right = w - 1
  const colInk = (x) => { let n = 0; for (let y = top; y <= bottom; y += 2) n += ink(x, y); return n / ((bottom - top) / 2) }
  // The map starts where 8 columns in a row are inked - a thin frame line drawn round it is not the map.
  const solid = (x, step) => { for (let k = 0; k < 8; k++) if (colInk(x + k * step) < 0.9) return false; return true }
  while (left < w / 2 && !solid(left, 1)) left++
  while (right > w / 2 && !solid(right, -1)) right--
  // A few pixels in, off any frame line drawn round it.
  const inset = Math.round(w * 0.002)
  return { x: left + inset, y: top + inset, w: right - left + 1 - 2 * inset, h: bottom - top + 1 - 2 * inset }
}

const luma = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b

/**
 * Never-photographed = near-black AND joined to the edge of the map. A dark patch of real
 * surface in the middle is not joined to the edge, so it is kept. Grown by a few pixels to
 * take the JPEG fringe along the border with it.
 */
function unseenMask(rgb, grow = 4, { colourful = 0, darkRows = 0 } = {}) {
  const dark = new Uint8Array(W * H)
  for (let p = 0; p < W * H; p++) {
    const hi = Math.max(rgb[3 * p], rgb[3 * p + 1], rgb[3 * p + 2]), lo = Math.min(rgb[3 * p], rgb[3 * p + 1], rgb[3 * p + 2])
    // `colourful`: false colour standing in for "no data" (Ceres' green and yellow poles).
    dark[p] = hi < 14 || (colourful && hi - lo > colourful) ? 1 : 0
  }
  // `darkRows`: rows from the top or bottom edge too dark to hold anything (polar night) -
  // under that share of the map's middle row brightness - are unseen as a whole.
  // With `colourful`, so is a row from the edge whose AVERAGE is false colour: grey islands
  // inside the no-data band are not joined to the edge and would otherwise be kept as streaks.
  if (darkRows || colourful) {
    const means = rowMeans(rgb)
    const sat = rowSaturation(rgb)
    const mid = [...means].sort((a, b) => a - b)[H >> 1]
    const unseenRow = (y) => means[y] < darkRows * mid || (colourful && sat[y] > colourful / 4)
    for (const [from, step] of [[0, 1], [H - 1, -1]]) {
      for (let y = from; y >= 0 && y < H && unseenRow(y); y += step) dark.fill(1, y * W, y * W + W)
    }
  }
  const mask = new Uint8Array(W * H)
  const stack = []
  for (let x = 0; x < W; x++) { stack.push(x, (H - 1) * W + x) }
  for (let y = 0; y < H; y++) { stack.push(y * W, y * W + W - 1) }
  while (stack.length) {
    const p = stack.pop()
    if (mask[p] || !dark[p]) continue
    mask[p] = 1
    const x = p % W, y = (p - x) / W
    stack.push(y * W + ((x + 1) % W), y * W + ((x + W - 1) % W))
    if (y > 0) stack.push(p - W)
    if (y < H - 1) stack.push(p + W)
  }
  // Grown, to take the JPEG fringe (or a ragged, over-bright terminator) along with it.
  let m = mask
  for (let k = 0; k < grow; k++) {
    const n = m.slice()
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const p = y * W + x
      if (m[p]) continue
      if (m[y * W + ((x + 1) % W)] || m[y * W + ((x + W - 1) % W)] || (y > 0 && m[p - W]) || (y < H - 1 && m[p + W])) n[p] = 1
    }
    m = n
  }
  return m
}

function rowMeans(rgb) {
  const means = new Float32Array(H)
  for (let y = 0; y < H; y++) {
    let sum = 0
    for (let x = 0; x < W; x++) { const i = 3 * (y * W + x); sum += luma(rgb[i], rgb[i + 1], rgb[i + 2]) }
    means[y] = sum / W
  }
  return means
}

function rowSaturation(rgb) {
  const sat = new Float32Array(H)
  for (let y = 0; y < H; y++) {
    let sum = 0
    for (let x = 0; x < W; x++) { const i = 3 * (y * W + x); sum += Math.max(rgb[i], rgb[i + 1], rgb[i + 2]) - Math.min(rgb[i], rgb[i + 1], rgb[i + 2]) }
    sat[y] = sum / W
  }
  return sat
}

/**
 * Every row brought to the same average brightness, so the light the photos were taken in
 * (darker towards the terminator and the poles) is not painted onto the globe. The gain is
 * smoothed over neighbouring rows so it makes no band of its own.
 */
function flattenRows(rgb) {
  const means = rowMeans(rgb)
  const mid = [...means].sort((a, b) => a - b)[H >> 1]
  const R = 12
  for (let y = 0; y < H; y++) {
    let sum = 0, n = 0
    for (let k = -R; k <= R; k++) { const yy = y + k; if (yy >= 0 && yy < H) { sum += means[yy]; n++ } }
    const gain = Math.min(3, Math.max(0.4, mid / Math.max(1, sum / n)))
    for (let i = 3 * y * W; i < 3 * (y + 1) * W; i++) rgb[i] = Math.min(255, Math.round(rgb[i] * gain))
  }
}

/** Another asteroid's surface, flipped north-south and turned `turn` of the way round. */
function borrowSurface(rgb, { flip = false, turn = 0 }) {
  const src = Buffer.from(rgb)
  const shift = Math.round(turn * W)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const from = 3 * ((flip ? H - 1 - y : y) * W + (x + shift) % W), to = 3 * (y * W + x)
    rgb[to] = src[from]; rgb[to + 1] = src[from + 1]; rgb[to + 2] = src[from + 2]
  }
}

/** Box blur of one float channel, wrapping east-west, clamped at the poles; run 3x ~ gaussian. */
function blur(src, w, h, r) {
  let a = src, b = new Float32Array(w * h)
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < h; y++) {
      let s = 0
      for (let k = -r; k <= r; k++) s += a[y * w + ((k % w) + w) % w]
      for (let x = 0; x < w; x++) {
        b[y * w + x] = s / (2 * r + 1)
        s += a[y * w + (x + r + 1) % w] - a[y * w + ((x - r) % w + w) % w]
      }
    }
    ;[a, b] = [b, new Float32Array(w * h)]
    for (let x = 0; x < w; x++) {
      let s = 0
      for (let k = -r; k <= r; k++) s += a[Math.min(h - 1, Math.max(0, k)) * w + x]
      for (let y = 0; y < h; y++) {
        b[y * w + x] = s / (2 * r + 1)
        s += a[Math.min(h - 1, y + r + 1) * w + x] - a[Math.max(0, y - r) * w + x]
      }
    }
    ;[a, b] = [b, new Float32Array(w * h)]
  }
  return a
}

/** Push-pull: the missing part's colour carried in smoothly from everything around it. */
function pushPull(ch, weight, w, h) {
  if (w <= 2 || h <= 2) {
    let s = 0, n = 0
    for (let p = 0; p < w * h; p++) { s += ch[p] * weight[p]; n += weight[p] }
    return new Float32Array(w * h).fill(n ? s / n : 0)
  }
  const w2 = w >> 1, h2 = h >> 1
  const c2 = new Float32Array(w2 * h2), m2 = new Float32Array(w2 * h2)
  for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) {
    let s = 0, n = 0
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const p = (2 * y + dy) * w + 2 * x + dx; s += ch[p] * weight[p]; n += weight[p] }
    c2[y * w2 + x] = n ? s / n : 0
    m2[y * w2 + x] = Math.min(1, n)
  }
  const coarse = pushPull(c2, m2, w2, h2)
  const out = new Float32Array(w * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    // Bilinear from the coarse level, wrapping east-west.
    const fx = (x - 0.5) / 2, fy = Math.min(h2 - 1, Math.max(0, (y - 0.5) / 2))
    const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0
    const at = (xx, yy) => coarse[Math.min(h2 - 1, yy) * w2 + ((xx % w2) + w2) % w2]
    const up = (at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx) * (1 - ty) + (at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx) * ty
    const p = y * w + x
    out[p] = weight[p] * ch[p] + (1 - weight[p]) * up
  }
  return out
}

/**
 * Grain for a missing pixel when MORE than half the globe is missing (Uranus' moons): the
 * mirrored latitude is often missing too, and taking whichever longitude happens to be
 * photographed copies one crater over and over, with a seam wherever the pick changes. So
 * EVERY photographed candidate (other longitudes, rows further south) is summed and divided
 * by the root of how many there were - independent surfaces laid over each other keep the
 * contrast of one, no single feature stands out, and a candidate dropping out is a soft change.
 */
// Uneven on purpose, and different for each row: evenly spaced turns (k/12) add up to a
// pattern that repeats every twelfth of the way round.
const TURNS = [
  [0.5, 0.137, 0.861, 0.318, 0.709, 0.053, 0.941, 0.412, 0.583],
  [0.271, 0.644, 0.902, 0.176, 0.463, 0.788, 0.029],
  [0.381, 0.817, 0.094, 0.552, 0.226, 0.687],
]
function blendedGrain(detail, mask, x, y) {
  const m = H - 1 - y
  let sum = 0, n = 0
  for (const [i, row] of [m, m + 0.11 * H, m + 0.23 * H].entries()) {
    const r = Math.round(row)
    if (r < 0 || r >= H * 0.88) continue // the last eighth is the smeared south pole
    for (const t of TURNS[i]) { const q = r * W + (x + Math.round(t * W)) % W; if (!mask[q]) { sum += detail[q]; n++ } }
  }
  return n ? sum / Math.sqrt(n) : null
}

/** Fills what `mask` marks: pyramid colour + grain from the mirrored latitude, feathered in. Returns the share filled. */
function fillUnseen(rgb, { search = false, grow = 4, colourful = 0, darkRows = 0, inward = 0 } = {}) {
  const mask = unseenMask(rgb, grow, { colourful, darkRows })
  let missing = 0
  for (let p = 0; p < W * H; p++) missing += mask[p]
  if (!missing) return 0
  const known = new Float32Array(W * H)
  for (let p = 0; p < W * H; p++) known[p] = 1 - mask[p]
  const soft = blur(Float32Array.from(mask), W, H, 3) // 0-1, for the feather
  for (let c = 0; c < 3; c++) {
    const ch = new Float32Array(W * H)
    for (let p = 0; p < W * H; p++) ch[p] = rgb[3 * p + c]
    const base = pushPull(ch, known, W, H)
    // Grain: the surface minus its own blur, taken from the mirrored latitude (then from the
    // other side of the globe) wherever that was photographed.
    const detail = new Float32Array(W * H)
    // A wide blur, so the borrowed part carries real features (craters, streaks, plains),
    // not just grain; only the broad colour comes from the pyramid.
    // Blurred over the FILLED picture: blurring the black in would make every photographed
    // pixel near the edge read as "brighter than its surroundings" and borrow a bright halo.
    const smooth = blur(ch.map((v, p) => (mask[p] ? base[p] : v)), W, H, 24)
    for (let p = 0; p < W * H; p++) detail[p] = ch[p] - smooth[p]
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const p = y * W + x
      if (soft[p] <= 0 && !mask[p]) continue
      // Turned half a globe round as well, so it never reads as a mirror image.
      const mirror = (H - 1 - y) * W + (x + W / 2) % W, across = y * W + (x + W / 4) % W
      const blended = search && mask[p] ? blendedGrain(detail, mask, x, y) : null
      // `inward`: both poles unseen (Ceres, Bennu) leave a cap with no mirror to borrow from -
      // so a band nearer the equator, a third of the way round.
      const step = Math.round(inward * H) * (y < H / 2 ? 1 : -1)
      const nearer = inward ? Math.min(H - 1, Math.max(0, y + step)) * W + (x + Math.round(W / 3)) % W : -1
      const grain = blended !== null ? blended
        : !mask[mirror] ? detail[mirror] : !mask[across] ? detail[across] : nearer >= 0 && !mask[nearer] ? detail[nearer] : 0
      const filled = base[p] + grain
      const a = mask[p] ? 1 : Math.min(1, soft[p] * 2)
      rgb[3 * p + c] = Math.max(0, Math.min(255, Math.round(rgb[3 * p + c] * (1 - a) + filled * a)))
    }
  }
  return missing / (W * H)
}

/** Black-and-white -> colour: brightness stretched (1st-99th percentile), squeezed by `contrast`, then the ramp. */
function colourise(rgb, ramp, contrast = 1) {
  const hist = new Uint32Array(256)
  for (let p = 0; p < W * H; p++) hist[Math.round(luma(rgb[3 * p], rgb[3 * p + 1], rgb[3 * p + 2]))]++
  const pct = (q) => { let s = 0; for (let v = 0; v < 256; v++) { s += hist[v]; if (s >= q * W * H) return v } return 255 }
  const lo = pct(0.01), hi = Math.max(lo + 1, pct(0.99))
  for (let p = 0; p < W * H; p++) {
    let u = (luma(rgb[3 * p], rgb[3 * p + 1], rgb[3 * p + 2]) - lo) / (hi - lo)
    u = Math.min(1, Math.max(0, 0.5 + (Math.min(1, Math.max(0, u)) - 0.5) * contrast))
    const [a, b, t] = u < 0.5 ? [ramp[0], ramp[1], u * 2] : [ramp[1], ramp[2], u * 2 - 1]
    for (let c = 0; c < 3; c++) rgb[3 * p + c] = Math.round(a[c] + (b[c] - a[c]) * t)
  }
}

/** Makes one texture from the downloaded map at `src`. Returns notes for the summary. */
export function makeMoon(moon, src, dest, ffmpeg) {
  const notes = []
  let vf = `scale=${W}:${H}:flags=lanczos,setsar=1`
  // A dark last column (the USGS Voyager maps) would be a dark line where the globe wraps.
  if (moon.cropRight) vf = `crop=iw-${moon.cropRight}:ih:0:0,${vf}`
  if (moon.cropLeft) vf = `crop=iw-${moon.cropLeft}:ih:${moon.cropLeft}:0,${vf}`
  if (moon.legend) {
    const { w, h } = size(ffmpeg, src)
    const box = mapBox(decode(ffmpeg, src, 'null'), w, h, moon.legend === 'black' ? 'black' : 'white')
    vf = `crop=${box.w}:${box.h}:${box.x}:${box.y},${vf}`
    notes.push('legend cut off')
  }
  // The latitude/longitude lines printed across the map: thin, so a median wipes them out
  // while every feature wider than a few pixels stays.
  if (moon.gridLines) {
    vf = vf.replace(/(scale=)/, 'median=radius=3,$1')
    notes.push('grid lines removed')
  }
  const rgb = decode(ffmpeg, src, vf)
  if (moon.fill) {
    const share = fillUnseen(rgb, moon)
    if (share > 0.001) notes.push(`${Math.round(share * 100)}% never photographed, filled in`)
  }
  if (moon.flatten) { flattenRows(rgb); notes.push('lighting evened out') }
  if (moon.borrow) { borrowSurface(rgb, moon.borrow); notes.push('surface borrowed, flipped and turned') }
  if (moon.turn) { borrowSurface(rgb, { turn: moon.turn }); notes.push('turned') }
  if (moon.ramp) {
    colourise(rgb, moon.ramp, moon.contrast)
    notes.push(moon.contrast ? 'haze colour' : 'coloured')
  }
  encode(ffmpeg, rgb, dest)
  return notes
}

/** For the API: which widths to ask Commons for. */
export const widthFor = (moon) => moon.from ?? W

