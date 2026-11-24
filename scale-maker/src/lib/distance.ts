// DISTANCE videos (2026-10-19, copied from ZENITH SPACE's "How far is our nearest galaxy" Short):
// one HUB object (`@from Earth | sphere3d | earth.jpg`) and a list of things at their distance from
// it. Each flies in, a yellow line draws out from the hub to it, and its distance fades in along the
// line; the camera pulls back so everything shown stays in the picture; the end fades to black.
//
//   @from Earth | sphere3d | earth.jpg
//   Moon | 384,400 km | sphere3d | moon.jpg
//   Proxima Centauri | 4.2465 ly | star3d | 3042K
//   Andromeda | 2.5 million ly | galaxy | spiral
//
// The DISTANCE is shown exactly as typed ("~25.72 billion km"), only "ly" is written out
// ("light-years"). The lines are NOT to scale (the user's call: "like theirs" - true scale cannot fit
// on one screen): each line a little longer than the one before. Objects are not to scale either.
// The look fields after the distance are read by parse.ts's own line reader (so sphere3d, star3d,
// blackhole... work exactly as in a size video); `galaxy` and `spacecraft` are this mode's own.
// Plain TS with no enums, so node runs it directly.
import { NOTE_FIELD, NOTE_MAX, parseThings, slugOf, type Thing } from './parse.ts'

// The galaxy kinds live in parse.ts since size videos draw galaxies too (2026-10-24).
import { GALAXY_KINDS, type GalaxyKind } from './parse.ts'
export { GALAXY_KINDS, type GalaxyKind }

/** One line of a distance video: the thing, how far, and how it is drawn. */
export type Far = {
  /** As parse.ts reads it (shape, texture, kelvin...), so the 3D drawer takes it as it is. `galaxy` / `spacecraft` are set here. */
  thing: Thing
  /** Metres from the hub - only for the order. */
  metres: number
  /** What the line's label says: the distance as typed, "ly" written out. */
  label: string
  galaxy: GalaxyKind | null
  spacecraft: boolean
  /** spacecraft only: which drawing (`spacecraft | gps`); left out = the Voyager-style probe. */
  craft?: CraftKind
  /** `| note:...` (always the last field, as typed): small print under the object while it is the newest. */
  note: string | null
}

/** The spacecraft drawings: station (ISS-like truss), gps (satellite, two blue wings), comsat (big gold box, long wings, dishes), newhorizons (triangle body, dish, RTG), probe (Voyager). */
export const CRAFT_KINDS = ['probe', 'station', 'gps', 'comsat', 'newhorizons', 'jwst'] as const
export type CraftKind = (typeof CRAFT_KINDS)[number]

export type DistanceRead = { hub: Far | null; items: Far[]; problems: { line: number; text: string; message: string }[] }

const FROM_LINE = /^@\s*from\b\s*/i
/** A paste is a distance video when it has a `@from` line. */
export const isDistancePaste = (paste: string) => paste.split(/\r?\n/).some((l) => FROM_LINE.test(l.trim()))

const LY = 9.4607304725808e15
const AU = 1.495978707e11
const UNIT: Record<string, { m: number; word: (one: boolean) => string }> = {}
const unit = (m: number, word: (one: boolean) => string, ...names: string[]) => names.forEach((n) => (UNIT[n] = { m, word }))
unit(LY, (one) => (one ? 'light-year' : 'light-years'), 'ly', 'light-year', 'light-years', 'light year', 'light years', 'lightyear', 'lightyears')
unit(AU, () => 'AU', 'au')
unit(1000, () => 'km', 'km', 'kilometre', 'kilometres', 'kilometer', 'kilometers')
unit(1, () => 'm', 'm', 'metre', 'metres', 'meter', 'meters')
unit(1609.344, (one) => (one ? 'mile' : 'miles'), 'mi', 'mile', 'miles')
const TIMES: Record<string, number> = { thousand: 1e3, million: 1e6, billion: 1e9, trillion: 1e12, quadrillion: 1e15, quintillion: 1e18 }

/** "384,400 km", "~25.72 billion km", "2.5 million ly", "1 AU" -> metres and the label to show. */
export function readDistance(raw: string): { ok: true; metres: number; label: string } | { ok: false; message: string } {
  const typed = raw.trim().replace(/\s+/g, ' ')
  const m = /^(~|≈|about |around |roughly )?([0-9][0-9,.]*)\s*(thousand|million|billion|trillion|quadrillion|quintillion)?\s*(.*)$/i.exec(typed)
  if (!m) return { ok: false, message: `"${typed}" is not a distance. Write it like 384,400 km, 1 AU, 4.2465 ly or 2.5 million ly.` }
  const digits = m[2].replace(/[,.]$/, '')
  // Commas are thousands here (distances are typed in English: 384,400); a dot is the decimal point.
  if (!/^\d{1,3}(,\d{3})*(\.\d+)?$|^\d+(\.\d+)?$/.test(digits)) return { ok: false, message: `"${m[2]}" is not a number I can read. Write it like 384,400 or 4.2465.` }
  const value = Number(digits.replace(/,/g, ''))
  const u = UNIT[m[4].trim().toLowerCase().replace(/\.$/, '')]
  if (!m[4].trim()) return { ok: false, message: `"${typed}" has no unit. Write it with one: km, AU or ly (light-years).` }
  if (!u) return { ok: false, message: `I don't know the unit "${m[4].trim()}". Use km, AU or ly (light-years).` }
  const times = m[3] ? TIMES[m[3].toLowerCase()] : 1
  const metres = value * times * u.m
  if (!(metres > 0)) return { ok: false, message: 'A distance has to be more than 0.' }
  const one = value === 1 && !m[3]
  return { ok: true, metres, label: `${m[1] ?? ''}${m[2].replace(/[,.]$/, '')}${m[3] ? ' ' + m[3].toLowerCase() : ''} ${u.word(one)}` }
}

/** The look fields of a line (everything after the distance) through parse.ts, as if it were a size line. */
function lookOf(name: string, fields: string[], line: number): { far: Omit<Far, 'metres' | 'label' | 'note'> } | { message: string } {
  const first = (fields[0] ?? '').trim().toLowerCase()
  const base = (shape: Thing['shape']): Thing => ({ name, metres: 1, unit: null, line, order: line, slug: slugOf(name), shape, colour: null, texture: null, kelvin: null, rings: null, micro: null, storm: null, bands: false, ringSystem: null, crater: null })
  if (first === 'galaxy') {
    const kind = (fields[1] ?? '').trim().toLowerCase()
    if (!(GALAXY_KINDS as readonly string[]).includes(kind)) return { message: `After galaxy put its kind: ${GALAXY_KINDS.join(', ')}. Write it like: Andromeda | 2.5 million ly | galaxy | spiral` }
    if (fields.length > 3) return { message: 'A galaxy line takes its kind and, if you like, a colour - nothing more.' }
    const colour = fields[2]?.trim() || null
    if (colour && !/^#[0-9a-f]{6}$/i.test(colour)) return { message: `"${colour}" is not a colour I can use on a galaxy. Write it like #9cc4ff.` }
    return { far: { thing: { ...base('circle'), colour }, galaxy: kind as GalaxyKind, spacecraft: false } }
  }
  if (first === 'spacecraft') {
    const kind = (fields[1] ?? '').trim().toLowerCase()
    if (fields.length > 2 || (kind && !(CRAFT_KINDS as readonly string[]).includes(kind))) return { message: `After spacecraft put nothing, or one of: ${CRAFT_KINDS.join(', ')}. Write it like: GPS satellites | 20200 km | spacecraft | gps` }
    return { far: { thing: base('rect'), galaxy: null, spacecraft: true, ...(kind ? { craft: kind as CraftKind } : {}) } }
  }
  // parse.ts wants two objects at least: a second, throwaway line, and only line 1's reading is kept.
  const read = parseThings(`${name} | 1 m${fields.length ? ' | ' + fields.join(' | ') : ''}\nfiller | 2 m`)
  const problem = read.problems.find((p) => p.line === 1)
  if (problem) return { message: problem.message }
  const note = read.notes.find((n) => n.line === 1)
  if (note) return { message: `${note.message} Write the line so it says exactly what is meant.` }
  const t = read.things.find((x) => x.line === 1)
  if (!t) return { message: 'This line could not be read.' }
  if (!['sphere3d', 'star3d', 'blackhole'].includes(t.shape)) return { message: `In a distance video a thing is drawn as sphere3d, star3d, blackhole, galaxy or spacecraft - not ${t.shape}.` }
  return { far: { thing: { ...t, line, order: line }, galaxy: null, spacecraft: false } }
}

/** Reads a distance paste. Every bad line comes back with its line number; nothing is skipped quietly. */
export function parseDistance(paste: string): DistanceRead {
  const problems: DistanceRead['problems'] = []
  let hub: Far | null = null
  const items: Far[] = []
  paste.replace(/\r\n?/g, '\n').split('\n').forEach((raw, i) => {
    const text = raw.trim()
    const line = i + 1
    if (!text) return
    const isHub = FROM_LINE.test(text)
    // The note is cut off first, like in a size line, so it may hold anything (even a |).
    const n = NOTE_FIELD.exec(text)
    const note = n ? n[1].trim() : null
    if (n && !note) return problems.push({ line, text, message: 'There is nothing after note: - write the words to show, like: note:The nearest star to the Sun' })
    if (note && note.length > NOTE_MAX) return problems.push({ line, text, message: `This note is ${note.length} characters; the most is ${NOTE_MAX}. Make it shorter.` })
    if (note && isHub) return problems.push({ line, text, message: 'The @from line takes no note - put notes on the things it measures to.' })
    const fields = (n ? text.slice(0, n.index) : text).replace(FROM_LINE, '').split('|').map((f) => f.trim())
    const name = fields[0]
    if (!name) return problems.push({ line, text, message: 'The line has no name before the first |.' })
    if (isHub) {
      if (hub) return problems.push({ line, text, message: `There is already a @from line (line ${hub.thing.line}). A video measures from one thing.` })
      const look = lookOf(name, fields.slice(1), line)
      if ('message' in look) return problems.push({ line, text, message: look.message })
      hub = { ...look.far, metres: 0, label: '', note: null }
      return
    }
    if (fields.length < 2) return problems.push({ line, text, message: `Put the distance after the name: ${name} | 384,400 km | sphere3d | moon.jpg` })
    const d = readDistance(fields[1])
    if (!d.ok) return problems.push({ line, text, message: d.message })
    const look = lookOf(name, fields.slice(2), line)
    if ('message' in look) return problems.push({ line, text, message: look.message })
    items.push({ ...look.far, metres: d.metres, label: d.label, note })
  })
  if (!hub && (items.length || problems.length)) problems.push({ line: 0, text: '', message: 'There is no @from line - the thing every distance is measured from. Write it like: @from Earth | sphere3d | earth.jpg' })
  items.sort((a, b) => a.metres - b.metres || a.thing.line - b.thing.line)
  return { hub, items, problems }
}

// ---------------------------------------------------------------------------------------------
// Where and when. World units are px at zoom 1; the hub sits at (0, 0).

export const DISTANCE = {
  /** Drawn sizes (world px, diameters) - NOT to scale, like theirs. */
  hubSize: 420,
  size: { globe: 200, star: 210, hole: 240, galaxy: 400, spacecraft: 190 },
  /** The first line's length and how much longer each next one is. 1.55 (2026-10-19) made the last line 21x the first, so
   * the near ones were crushed round the hub in specks; 1.32 (2026-10-20, the user: "farther apart but bigger so u can
   * read the names") still crowded them with everything in view. Since each shot frames only the newest (cameraAt), 1.32 again. */
  firstLine: 430, grow: 1.32,
  /** The fan reaches this many degrees up and down from straight right (fanAngles spreads the lines over it). */
  fan: 85,
  /** Seconds: the hub alone first, then one object every `step`; the end holds, then fades to black. */
  firstHold: 1.2, step: 3.2, lastHold: 3.2, fadeOut: 1.4,
  /** Within an object's step (s): it flies in, the line draws, the label fades in; the camera moves. */
  fly: 1.1, lineFrom: 0.75, lineTo: 1.75, labelFrom: 1.75, labelTo: 2.25, camera: 1.6,
  /** Where the picture may go: under the title, above the footer. */
  box: { left: 70, right: 1010, top: 330, bottom: 1500 },
  /** Kept free inside the box when fitting (px each side) - fit() counts what is drawn, this is for the slow drift. */
  fitMargin: { x: 20, y: 30 },
  /** The hub alone is drawn at most this wide on screen. */
  hubMaxPx: 640,
  /** The whole fan keeps slowly pulling back (share of zoom lost a second), so nothing sits still. */
  /** How many of the newest objects each shot keeps in view, and the last pull-back to everything (s after the last one starts, s long). */
  keep: 1, finalAt: 2.9, finalMove: 1.5,
  /** Far back, object i is no nearer the hub (screen px) than the hub's edge + its own radius + 40 (at least `ladderFrom`), x `ladderGrow` ^ i.
   * The end shot never fits at any zoom, so it is ALL ladder: an even ladder (ring 440 + 12 a step, earlier the same day)
   * drew every line the same length - the user: "not to scale but i want there to be a clearer difference between them".
   * Now each line is 14% longer than the one before; any steeper and the far ones run out of the frame's width. */
  ladderFrom: 300, ladderGrow: 1.14,
  /** The steepest pair of lines (degrees off straight right) and the flattest; see fanAngles. */
  fanFlat: 14,
  drift: 0.002, // was 0.006: by the end of a 45 s video that shrank the whole fan 22% (2026-10-20, names unreadable)
  /** Orbit mode (Timing.orbit, today.txt ORBIT: yes; 2026-10-30, the user: "the planets actually orbit the sun ... and it
   * also shows the line of orbit"): the first object goes round once in `lap` s, each next one slower by its line's length
   * ^ `power` - inner ones faster, like real orbits, but NOT real speeds (Mercury vs Neptune is 680x; here ~7x). */
  orbit: { lap: 16, power: 1 },
} as const

/**
 * `at` (optional): the second each object's line CONNECTS, one per object - so the lines land on a soundtrack's own
 * sounds (2026-10-19: ZENITH's track has a sweep at every connection; their 8 = our 8). `end` = the video's length then.
 * Without them: firstHold, then one object every `step`.
 */
export type Timing = { firstHold: number; step: number; lastHold: number; fadeOut: number; at?: number[] | null; end?: number | null; orbit?: boolean
  /** SCALE: yes - every line at its true length (see TRUE_SCALE). */
  scale?: boolean
  /** Seconds of the Milky Way opening before anything else (0 = none); CONNECT: / END: stay whole-video seconds. */
  intro?: number }
export const timingOf = (t?: Partial<Timing>): Timing => ({ firstHold: t?.firstHold ?? DISTANCE.firstHold, step: t?.step ?? DISTANCE.step, lastHold: t?.lastHold ?? DISTANCE.lastHold, fadeOut: t?.fadeOut ?? DISTANCE.fadeOut, at: t?.at?.length ? t.at : null, end: t?.end ?? null, orbit: !!t?.orbit, scale: !!t?.scale, intro: t?.intro ?? 0 })

/** The Milky Way opening's length (s): INTRO: milkyway (DistanceScene IntroLayer). */
export const INTRO_SECONDS = 7
/**
 * SCALE: yes (2026-11-24, the user: "the differences actually around to scale"): every line is as long as the true distance,
 * from the hub's SURFACE (hub radius + distance), with the hub drawn at its true size (`hubKm`, Earth's 12,742 km) on the same
 * scale - so the space station hangs just over Earth's limb, and by Voyager every earlier line has shrunk into Earth. The
 * objects are drawn big enough to see (`newest` px for the one just arrived, MIN_PX for the rest) - NOT to scale.
 */
export const TRUE_SCALE = { hubKm: 12742, newest: 250, craft: 300, finalBack: 0.55, hubMin: 96 }

/** The drawn diameter (world px) of a thing. */
export function sizeOf(f: Far): number {
  if (f.galaxy) return DISTANCE.size.galaxy * (f.galaxy === 'elliptical' ? 0.7 : 1)
  if (f.spacecraft) return DISTANCE.size.spacecraft
  if (f.thing.shape === 'star3d') return DISTANCE.size.star
  if (f.thing.shape === 'blackhole') return DISTANCE.size.hole
  return DISTANCE.size.globe
}

/**
 * Each line's angle (degrees, 0 = right, minus = up), in distance order: up, down, up, down... the NEAREST pair steepest
 * (DISTANCE.fan) and each next pair flatter, down to DISTANCE.fanFlat. Short lines fit steep (the frame is only so tall),
 * the long ones point out sideways where there is room - so the end shot can show each line clearly longer than the last
 * (2026-10-23; before, the longest lines took the steep slots and every line in the end shot was the same length).
 */
export function fanAngles(n: number): number[] {
  if (n <= 1) return [-20]
  const pairs = Math.ceil(n / 2)
  return Array.from({ length: n }, (_, i) => {
    const k = Math.floor(i / 2)
    const off = pairs > 1 ? DISTANCE.fan - ((DISTANCE.fan - DISTANCE.fanFlat) * k) / (pairs - 1) : 30
    return i % 2 ? off : -off
  })
}

export type Spot = { x: number; y: number; size: number; angle: number; length: number; name: string; min: number }
/** Where each object sits (world px), in distance order. */
export function spotsOf(items: Far[], scale = false): Spot[] {
  const angles = fanAngles(items.length)
  const perKm = DISTANCE.hubSize / TRUE_SCALE.hubKm
  return items.map((f, i) => {
    const angle = angles[i]
    if (scale) {
      const length = (TRUE_SCALE.hubKm / 2 + f.metres / 1000) * perKm
      const a = (angle * Math.PI) / 180
      return { x: Math.cos(a) * length, y: Math.sin(a) * length, size: 0, angle, length, name: f.thing.name, min: f.spacecraft ? TRUE_SCALE.craft : TRUE_SCALE.newest }
    }
    const length = DISTANCE.firstLine * DISTANCE.grow ** i
    const a = (angle * Math.PI) / 180
    return { x: Math.cos(a) * length, y: Math.sin(a) * length, size: sizeOf(f), angle, length, name: f.thing.name, min: f.galaxy ? GALAXY_MIN_PX : MIN_PX * 1.3 }
  })
}

/**
 * Orbit mode: every spot turned round the hub to where it is at t. Each one is at its fan angle the moment its line
 * connects (so names, notes and the shot are worked out as without orbits at that moment), anticlockwise on screen,
 * and it is already turning while it flies in - it spirals in instead of stopping and then setting off.
 */
export function spotsAt(spots: Spot[], t: number, timing: Timing): Spot[] {
  if (!timing.orbit) return spots
  return spots.map((s, i) => {
    const lap = DISTANCE.orbit.lap * (s.length / DISTANCE.firstLine) ** DISTANCE.orbit.power
    const angle = s.angle - (360 * (t - startOf(i, timing) - DISTANCE.lineTo)) / lap
    const a = (angle * Math.PI) / 180
    return { ...s, angle, x: Math.cos(a) * s.length, y: Math.sin(a) * s.length }
  })
}

export const totalSeconds =(n: number, t: Timing) => (t.at && t.end ? t.end : (t.intro ?? 0) + t.firstHold + n * t.step + t.lastHold + t.fadeOut)
/** When object i starts to come in. */
export const startOf = (i: number, t: Timing) => (t.at && t.at[i] != null ? t.at[i] - DISTANCE.lineTo : (t.intro ?? 0) + t.firstHold + i * t.step)

/** CONNECT: times that cannot work: one per object, rising, each line able to finish drawing before the next starts. Empty = fine. */
export function connectProblem(at: number[], n: number, end: number | null, intro = 0): string | null {
  if (at.length !== n) return `CONNECT has ${at.length} times but there are ${n} objects - give one per object.`
  if (at[0] < intro + DISTANCE.lineTo) return `The first line cannot connect before ${intro + DISTANCE.lineTo} s (it takes that long to fly in and draw${intro ? ', after the intro' : ''}).`
  for (let i = 1; i < n; i++) if (at[i] - at[i - 1] < DISTANCE.labelTo) return `Lines ${i} and ${i + 1} connect only ${(at[i] - at[i - 1]).toFixed(2)} s apart; they need ${DISTANCE.labelTo} s at least.`
  if (end === null) return "With CONNECT, give END: too - the video's length in seconds."
  if (end < at[n - 1] + 2) return `END (${end} s) is too soon after the last line connects (${at[n - 1]} s).`
  return null
}

export type Cam = { s: number; x: number; y: number }
const ease = (u: number) => (u <= 0 ? 0 : u >= 1 ? 1 : u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2)
const easeOut = (u: number) => (u <= 0 ? 0 : u >= 1 ? 1 : 1 - (1 - u) ** 3)

/** No object is drawn smaller than this on screen (px; round ones 1.3x, the hub 1.6x) - far back they would be specks. */
export const MIN_PX = 92
/** Galaxies never under this (2026-10-23, the user: "make the galaxies bigger" - at MIN_PX they were smudges in the end shot). */
export const GALAXY_MIN_PX = 150
/**
 * A ladder near the hub: once pulled far back, the near ones would sit on top of it and of each other, so on screen
 * object i is never closer than the hub's edge plus its own radius plus i steps of MIN_PX. In SCREEN px, so fit() has to
 * work it out too - when it did not, the ladder pushed Sagittarius A* up into the title (2026-10-20).
 */
export const ladderLeast = (hubPx: number, px: number, i: number) => Math.max(Math.max(hubPx, MIN_PX * 1.6) / 2 + Math.max(px, MIN_PX * 1.3) / 2 + 40, DISTANCE.ladderFrom) * DISTANCE.ladderGrow ** i
/** A name's font size for something drawn px across (the hub's names are a little smaller); ~0.55 em a letter. */
export const nameSize = (px: number, hub: boolean) => Math.max(27, Math.min(54, px * (hub ? 0.13 : 0.17)))

/**
 * The shot that fits the hub and objects from..n-1 into DISTANCE.box AS DRAWN: at their minimum size, pushed out by the
 * ladder, names above (or, below the hub, under) them. The biggest scale that fits, found by halving.
 */
function fit(spots: Spot[], n: number, from = 0, scale = false): Cam {
  const b = DISTANCE.box, m = DISTANCE.fitMargin
  const room = { w: b.right - b.left - 2 * m.x, h: b.bottom - b.top - 2 * m.y }
  const extent = (s: number) => {
    const hubPx = Math.max(DISTANCE.hubSize * s, scale ? TRUE_SCALE.hubMin : MIN_PX * 1.6)
    const hubName = nameSize(hubPx, true)
    let x0 = -hubPx / 2, x1 = hubPx / 2, y0 = -hubPx * 0.6 - hubName * 1.3, y1 = hubPx / 2
    for (let i = from; i < n; i++) {
      const p = spots[i]
      const d = scale ? p.length * s : Math.max(p.length * s, ladderLeast(DISTANCE.hubSize * s, Math.max(p.size * s, p.min), i))
      const a = (p.angle * Math.PI) / 180
      const cx = Math.cos(a) * d, cy = Math.sin(a) * d
      const px = Math.max(p.size * s, p.min), r = px * 0.65
      const fs = nameSize(px, false)
      const half = Math.max(r, (p.name.length * fs * 0.55) / 2)
      const name = fs * 1.3
      x0 = Math.min(x0, cx - half); x1 = Math.max(x1, cx + half)
      y0 = Math.min(y0, cy - r - (cy < 0 ? name : 0)); y1 = Math.max(y1, cy + r + (cy < 0 ? 0 : name))
    }
    return { x0, x1, y0, y1 }
  }
  const fits = (s: number) => { const e = extent(s); return e.x1 - e.x0 <= room.w && e.y1 - e.y0 <= room.h }
  let lo = scale ? 1e-13 : 0.001, hi = DISTANCE.hubMaxPx / DISTANCE.hubSize
  if (fits(hi)) lo = hi
  // Nothing fits even with every object on the ladder: take the closest-in scale at which the farthest one is just on it.
  // NOT the 0.001 the search bottoms out at - the centre is divided by the scale, and gliding from a real shot to a centre
  // 1000x out swept everything off the screen for 2 s (2026-10-23).
  else if (!fits(lo)) {
    let floor = hi
    for (let i = from; i < n; i++) floor = Math.min(floor, ladderLeast(MIN_PX * 1.6, spots[i].min, i) / spots[i].length)
    lo = floor
  } else for (let k = 0; k < 40; k++) { const mid = Math.sqrt(lo * hi); if (fits(mid)) lo = mid; else hi = mid }
  const e = extent(lo)
  // The middle of what is drawn (screen px from the hub) goes to the middle of the box.
  return { s: lo, x: (e.x0 + e.x1) / 2 / lo, y: (e.y0 + e.y1) / 2 / lo }
}

/**
 * The camera at t. While objects come in it frames the hub and only the newest DISTANCE.keep of them, so what just
 * arrived is big enough to read (2026-10-20, the user: "bigger so u can actually read the names and see them" - with
 * all eight in view they were specks, and eight readable ones never fit one frame); older ones may leave the picture.
 * DISTANCE.finalAt s after the last one starts, it pulls back over DISTANCE.finalMove s to show everything.
 * Each change of shot eases in; the whole thing always drifts back a little.
 */
export function cameraAt(still: Spot[], t: number, timing: Timing): Cam {
  // With orbits every shot frames where things are NOW, so the camera follows them round.
  const spots = spotsAt(still, t, timing)
  const n = spots.length
  // With orbits there is no last pull-back: eight whole orbits never fit a phone screen, and pulling back to everything
  // pushed Neptune half off the edge (2026-10-30) - the shot stays on the hub and the last one while they go round.
  const sc = !!timing.scale
  // True scale: the last shot already frames everything that is not inside Earth, so the end pull-back steps back FINAL_BACK
  // further (the drawing shrinks the last object with it) - it held still for 5 s otherwise.
  const back = (c: Cam): Cam => ({ ...c, s: c.s * TRUE_SCALE.finalBack })
  const shot = (k: number) => (k > n ? (timing.orbit ? fit(spots, n, Math.max(0, n - DISTANCE.keep), sc) : sc ? back(fit(spots, n, n - 1, sc)) : fit(spots, n, 0, sc)) : fit(spots, k, Math.max(0, k - DISTANCE.keep), sc))
  // Shot k (1..n) starts as object k-1 starts to come in; shot n+1 is the last pull-back.
  const startAt = (k: number) => (k > n ? startOf(n - 1, timing) + DISTANCE.finalAt : startOf(k - 1, timing))
  let k = 0
  while (k < n + 1 && n > 0 && t >= startAt(k + 1)) k++
  let cam = shot(k)
  if (k > 0) {
    const u = ease((t - startAt(k)) / (k > n ? DISTANCE.finalMove : DISTANCE.camera))
    if (u < 1) {
      const from = shot(k - 1)
      const s = Math.exp(Math.log(from.s) + (Math.log(cam.s) - Math.log(from.s)) * u)
      if (sc) {
        // True scale: shots differ up to 1000x in zoom, so the HUB's place on screen glides (not the world centre, which
        // swept everything off the screen when the zoom changed that much).
        const hx = -from.x * from.s + (-cam.x * cam.s + from.x * from.s) * u, hy = -from.y * from.s + (-cam.y * cam.s + from.y * from.s) * u
        cam = { s, x: -hx / s, y: -hy / s }
      } else cam = { s, x: from.x + (cam.x - from.x) * u, y: from.y + (cam.y - from.y) * u }
    }
  }
  return { ...cam, s: cam.s * Math.exp(-DISTANCE.drift * t) }
}

/** World -> screen. */
export const toScreen = (cam: Cam, x: number, y: number) => {
  const b = DISTANCE.box
  return { x: (b.left + b.right) / 2 + (x - cam.x) * cam.s, y: (b.top + b.bottom) / 2 + (y - cam.y) * cam.s }
}

/** Object i at t: where it is (world, flying in from far out along its own line), how far the line is drawn, the label's strength. */
export function objectAt(spot: Spot, i: number, t: number, timing: Timing) {
  const local = t - startOf(i, timing)
  if (local < 0) return null
  const u = easeOut(local / DISTANCE.fly)
  // From 1.9x its distance out along its own direction (off screen) to its place.
  const k = 1 + 0.9 * (1 - u)
  const line = ease((local - DISTANCE.lineFrom) / (DISTANCE.lineTo - DISTANCE.lineFrom))
  const label = Math.min(1, Math.max(0, (local - DISTANCE.labelFrom) / (DISTANCE.labelTo - DISTANCE.labelFrom)))
  return { x: spot.x * k, y: spot.y * k, line, label, arrived: local >= DISTANCE.fly }
}

/** The black over everything at the end (0 = none). */
export function fadeAt(t: number, n: number, timing: Timing): number {
  const end = totalSeconds(n, timing)
  return Math.min(1, Math.max(0, (t - (end - timing.fadeOut)) / timing.fadeOut))
}
