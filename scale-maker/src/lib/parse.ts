/**
 * Reading the paste box: one object per line, a name, a separator, a size in metres.
 *
 * This file decides what the words ARE and nothing else does - the list on screen, the
 * still picture and the render all read what comes back from here, so a paste can never
 * mean one thing in the preview and another in the video.
 *
 * Forgiving about how a line is written (pipe, comma or tab; "30", "30m", "30 metres",
 * "8,849 m", "1,8"; km/cm/feet converted), never forgiving about being wrong QUIETLY:
 * anything it cannot read comes back as a problem carrying the 1-based line number and
 * the line quoted back, and no line is ever skipped without saying so.
 *
 * Plain TypeScript with no enums, so `node` can run it directly (scripts/verify-parse.mjs).
 */

import { hexRgb, lumaOf, TOO_DARK } from './blackholes.ts'
import { STRUCTURE_KINDS, type StructureKind } from './structure.ts'
import { SURFACES, type Surface } from './mottle.ts'
import { guessMicroKind, MICRO_KINDS, readMicroKind, type MicroKind } from './micro.ts'
import { KELVIN_TYPED as KELVIN_RANGE, SUN_KELVIN } from './stars.ts'
import { guessStormKind, isBandsFlag, readStormKind, STORM_KINDS, type StormKind } from './storm.ts'
import { CRATER_STYLES, readCraterStyle, type CraterStyle } from './crater.ts'
import { ICY_STYLES, readIcyStyle, RUBBLE_DEFAULT, type IcyStyle } from './icy.ts'
import { BODY_BIG, BODY_FILL, bodyName, RING_HOLE, RING_TILT, type RingSpec as RingSystemSpec } from './ring.ts'

export const MIN_THINGS = 2
export const MAX_THINGS = 30 // 12 until 2026-11-21: the user asked for "a bunch more objects" (An-Ki-style fast ladders)
/** A split-screen video is two lists: 12 for each half (kept at 24 in all). */
export const SPLIT_MAX_THINGS = 24

export type Thing = {
  name: string
  /** Real size in metres, after any unit was converted. */
  metres: number
  /** The unit it was typed in, which its label is written in ("nm"); null = metres or none, auto-formatted. */
  unit: string | null
  /** 1-based line in the paste, for pointing back at it. */
  line: number
  /** Where it came in the paste, before sorting. Breaks ties between equal sizes. */
  order: number
  /** "Blue whale" -> "blue-whale": the picture file it will look for. */
  slug: string
  /** How it is drawn. Not given means rect. */
  shape: ShapeKind
  /** '#rrggbb', or null for "the object colour in the settings". */
  colour: string | null
  /** sphere3d only: the texture file named on the line, or null to guess one from the name. */
  texture: string | null
  /** star3d only: surface temperature in kelvin - its colour and look come from this alone. */
  kelvin: number | null
  /** sphere3d only: rings named on the line ("rings:generic-ring.png 1.2-2.3 27deg"); null = none named. */
  rings: RingSpec | null
  /** micro only: which kind of microscopic thing (cell, bacterium, virus, helix, atom, mineral). */
  micro: MicroKind | null
  /** storm only: which kind of storm (hurricane, oval, hexagon, funnel). */
  storm: StormKind | null
  /** storm oval only: the planet's cloud bands drawn behind it (`| bands` on the line). */
  bands: boolean
  /** ring only: the hole, tilt, body in the middle, faint / busy (src/lib/ring.ts). The size is the OUTER diameter. */
  ringSystem: RingSystemSpec | null
  /** crater only: its style (fresh, eroded, flooded, multiring); fresh when the line names none. */
  crater: CraterStyle | null
  /**
   * `| note:Mean - long axis is 137 km` (always the LAST field): a line of small print shown under
   * the size in the caption, exactly as typed (not uppercased), at most two lines. Null/absent = none.
   */
  caption?: string | null
  /** icy only: its variant (cratered, cracked, rubble, hazy); cratered when the line names none. */
  icy?: IcyStyle | null
  /** icy rubble only: the three real axes in metres, longest first (`axes:137x81x56`); null = a made-up potato. */
  axes?: [number, number, number] | null
  /** blackhole only: `| nojets` - its look's jets switched off. Absent = the look decides. */
  noJets?: boolean
  /** sphere3d only: `| norings` - no rings even where the name would find a ring picture (Saturn "without its rings", 2026-11-03). */
  noRings?: boolean
  /** sphere3d only: `| orbit` / `| moon:<file>` (2026-11-22) - a thin orbit circle round the planet with a small moon (a glowing dot without a file) riding it. Decoration, NOT to scale: the size is still the planet's. */
  orbit?: { moon: string | null }
  /** blackhole only: `| jets` - full-strength jets whichever look it gets in turn (2026-10-24, the user: bring back the light out of the black hole). */
  jetsOn?: boolean
  /** galaxy only: which kind (spiral, barred, elliptical, irregular), painted by galaxy.ts. The size is its WIDTH. */
  galaxy?: GalaxyKind | null
  /** structure only: cluster, supercluster, wall or sphere, painted by structure.ts. The size is its WIDTH (a wall's length). */
  structure?: StructureKind | null
  /** circle only: `| face:goblin` - a creature's face drawn on the ball (MonsterFace.tsx). Absent = none. */
  face?: FaceKind
  /** circle only: `| surface:cratered` - this ball's surface instead of the one handed out in turn (2026-11-03). */
  surface?: Surface
}

/** Faces a plain `circle` can wear (`| face:pumpkin`, the Halloween planets, 2026-10-30). */
export const FACE_KINDS = ['goblin', 'skeleton', 'zombie', 'witch', 'werewolf', 'vampire', 'ghost', 'pumpkin'] as const
export type FaceKind = (typeof FACE_KINDS)[number]
const FACE_FIELD = /^face\s*:\s*(.*)$/i
/** `| surface:cratered` on a circle line: pick its surface (mottle.ts SURFACES). */
const SURFACE_FIELD = /^surface\s*:\s*(.*)$/i

/** The galaxy looks (galaxy.ts paints them) - shared with the distance videos. */
export const GALAXY_KINDS = ['spiral', 'barred', 'elliptical', 'irregular'] as const
export type GalaxyKind = (typeof GALAXY_KINDS)[number]
/** Large-scale structures (structure.ts paints them). */
const readStructureKind = (raw: string): StructureKind | null => (STRUCTURE_KINDS as readonly string[]).includes(raw.toLowerCase()) ? raw.toLowerCase() as StructureKind : null
const readGalaxyKind = (raw: string): GalaxyKind | null => (GALAXY_KINDS as readonly string[]).includes(raw.toLowerCase()) ? raw.toLowerCase() as GalaxyKind : null

/**
 * Rings asked for on a line. The sizes are multiples of the planet's radius; any left out
 * (null) take the defaults in layout.ts (1.2 - 2.3, tipped 27 degrees).
 */
export type RingSpec = { file: string; inner: number | null; outer: number | null; tilt: number | null }
export const RING_LIMITS = { outerMax: 5, tiltMax: 180 }

export type ShapeKind = 'rect' | 'circle' | 'image' | 'sphere3d' | 'star3d' | 'blackhole' | 'micro' | 'storm' | 'ring' | 'crater' | 'icy' | 'cosmic' | 'galaxy' | 'structure'
export const SHAPES: ShapeKind[] = ['rect', 'circle', 'image', 'sphere3d', 'star3d', 'blackhole', 'micro', 'storm', 'ring', 'crater', 'icy', 'cosmic', 'galaxy', 'structure']
/** Drawn by the 3D layer in the export (and in the preview with "3D preview" ticked). */
export const is3D = (t: Pick<Thing, 'shape'>) => t.shape === 'sphere3d' || t.shape === 'star3d' || t.shape === 'blackhole' || t.shape === 'micro' || t.shape === 'storm' || t.shape === 'ring' || t.shape === 'cosmic'

export type Problem = {
  /** 1-based line number; 0 means the paste as a whole. */
  line: number
  text: string
  message: string
}

/** Read fine, but worth saying out loud (a unit converted, a comma read as a decimal point). */
export type Note = Problem

export type ParseResult = {
  /** Smallest first. Only the lines that read cleanly. */
  things: Thing[]
  problems: Problem[]
  notes: Note[]
  /**
   * `@zoomfrom Earth | 12742 km | sphere3d | earth.jpg`: the body the video OPENS on and zooms
   * down into the first object from - at its true size, but not one of the objects (not counted,
   * no caption of its own in the list, no number). Null = the usual opening.
   */
  zoomFrom: Thing | null
}

/** Shapes a zoom-from body may be: a planet, textured or flat. */
export const ZOOM_SHAPES: ShapeKind[] = ['sphere3d', 'circle']
/** "@zoomfrom", "@zoom from", "@zoom-from" (any case) at the start of a line. */
const ZOOM_LINE = /^@\s*zoom\s*-?\s*from\b\s*/i

// Every unit is turned into metres. Anything not on this list is a problem, not a guess:
// stripping "km" off "8.8 km" and calling it 8.8 metres would be wrong by a thousand times.
// Each also has the short name a label writes it in: a size is SHOWN in the unit it was
// typed in ("100 nm", never "0.0000001 m") - except plain metres, which are auto-formatted.
const UNITS: Record<string, { factor: number; short: string }> = {}
function unit(factor: number, short: string, ...names: string[]) {
  for (const n of names) UNITS[n] = { factor, short }
}
unit(1, 'm', 'm', 'metre', 'metres', 'meter', 'meters', 'mtr', 'mtrs')
unit(1000, 'km', 'km', 'kilometre', 'kilometres', 'kilometer', 'kilometers')
unit(0.01, 'cm', 'cm', 'centimetre', 'centimetres', 'centimeter', 'centimeters')
unit(0.001, 'mm', 'mm', 'millimetre', 'millimetres', 'millimeter', 'millimeters')
// The micro sign (U+00B5) and the Greek mu (U+03BC) look the same and both get typed.
unit(1e-6, 'µm', 'µm', 'μm', 'um', 'micron', 'microns', 'micrometre', 'micrometres', 'micrometer', 'micrometers')
unit(1e-9, 'nm', 'nm', 'nanometre', 'nanometres', 'nanometer', 'nanometers')
unit(1e-12, 'pm', 'pm', 'picometre', 'picometres', 'picometer', 'picometers')
unit(0.3048, 'ft', 'ft', 'foot', 'feet', "'")
unit(0.0254, 'in', 'in', 'inch', 'inches', '"')
unit(1609.344, 'mi', 'mi', 'mile', 'miles')
// Light-years (Julian year x c, exact): for galaxies (2026-10-24). Shown as typed: "18,900 ly".
unit(9460730472580800, 'ly', 'ly', 'light-year', 'light-years', 'lightyear', 'lightyears')
// Weights (2026-11-06, lightest vs heaviest): the number drives the drawing exactly as a length does, so the heavier
// thing is drawn bigger in proportion. Only compare like with like: a kg and a solar mass are NOT converted to each other.
unit(1, 'kg', 'kg', 'kilogram', 'kilograms')
unit(1, 'solar masses', 'solar masses', 'solar mass')
unit(1, 'tons', 'tons', 'ton', 'tonne', 'tonnes') // metric: 1,000 kg

export const isMass = (typed: string | null | undefined) => typed === 'kg' || typed === 'tons' || typed === 'solar masses'
const MASS_WORDS: [number, string][] = [[1e27, 'octillion'], [1e24, 'septillion'], [1e21, 'sextillion'], [1e18, 'quintillion'], [1e15, 'quadrillion'], [1e12, 'trillion'], [1e9, 'billion'], [1e6, 'million']]
/** 1.4819e23 kg -> "148.19 sextillion kg", 550000 -> "550,000 solar masses", 0.081 -> "0.081 solar masses". */
function formatMass(v: number, typed: string): string {
  const word = MASS_WORDS.find(([s]) => v >= s)
  const n = Number((word ? v / word[0] : v).toPrecision(6))
  return `${n.toLocaleString('en-US', { maximumFractionDigits: 5 })} ${word ? word[1] + ' ' : ''}${typed}`
}

/** Every short unit a label can be written in, and how many metres one of it is. */
const FACTOR: Record<string, number> = Object.fromEntries(Object.values(UNITS).map((u) => [u.short, u.factor]))

// Words people write around a size that change nothing about it.
const BEFORE = /^(?:~|≈|about|around|roughly|approx\.?|approximately|ca\.?|c\.|circa)\s*/
const AFTER = /\s*(?:tall|long|high|wide|deep|across|in height|in length|high\.?)\.?$/

type SizeRead = { ok: true; metres: number; unit: string | null; note?: string } | { ok: false; message: string }

/** "30", "30m", "30 metres", "8,849 m", "1,8", "8.8 km" -> metres. */
export function readSize(raw: string): SizeRead {
  let s = raw.trim().toLowerCase().replace(/\s+/g, ' ')
  if (!s) return { ok: false, message: 'There is no size after the separator. Put the size in metres there, like 30.' }
  s = s.replace(BEFORE, '').replace(/\.$/, '').replace(AFTER, '').trim()

  const numMatch = /^[0-9][0-9 ,.'’]*/.exec(s)
  if (!numMatch) {
    if (/^-\s*[0-9]/.test(s)) return { ok: false, message: 'A size cannot be below zero.' }
    return { ok: false, message: `"${raw.trim()}" is not a number. Write the size in metres, like 30 or 30 m.` }
  }

  // The number runs until the unit starts. A trailing space or apostrophe belongs to the
  // unit side ("6'" is six feet), so hand those back.
  let numText = numMatch[0].replace(/[ ,.'’]+$/, '')
  let unitText = s.slice(numText.length).trim()

  const number = readNumber(numText)
  if (!number.ok) return number

  let factor = 1
  let shown: string | null = null
  if (unitText) {
    const u = unitText.replace(/\.$/, '')
    if (!(u in UNITS)) {
      return {
        ok: false,
        message: `I don't know the unit "${unitText}". Write the size in metres, like 30 or 30 m (km, cm, mm, µm, nm, pm, feet and ly also work).`,
      }
    }
    factor = UNITS[u].factor
    // Plain metres are auto-formatted, as they always were ("12742000 m" says 12,742 km).
    shown = UNITS[u].short === 'm' ? null : UNITS[u].short
  }

  const metres = number.value * factor
  if (!(metres > 0)) return { ok: false, message: 'A size has to be more than 0.' }

  // No "8.8 km read as 8,800 m" any more: the label now SAYS 8.8 km, so there is nothing to explain.
  return { ok: true, metres, unit: shown, note: number.note }
}

type NumberRead = { ok: true; value: number; note?: string } | { ok: false; message: string }

function readNumber(text: string): NumberRead {
  // Spaces and apostrophes between digits are thousands separators ("10 994", "1'000").
  let t = text.replace(/(?<=\d)[ '’](?=\d)/g, '')
  if (/[ '’]/.test(t)) return { ok: false, message: `"${text}" is not a number I can read. Write it like 30 or 8849.` }
  let note: string | undefined

  const commas = (t.match(/,/g) ?? []).length
  const dots = (t.match(/\./g) ?? []).length

  if (commas && dots) {
    // Both: whichever comes LAST is the decimal point ("8,849.5" and "8.849,5").
    if (t.lastIndexOf(',') > t.lastIndexOf('.')) t = t.replace(/\./g, '').replace(',', '.')
    else t = t.replace(/,/g, '')
  } else if (commas) {
    if (/^\d{1,3}(,\d{3})+$/.test(t)) t = t.replace(/,/g, '') // 8,849 -> 8849
    else if (commas === 1) {
      note = `${text} read as ${t.replace(',', '.')} (the comma taken as a decimal point)`
      t = t.replace(',', '.')
    } else return { ok: false, message: `"${text}" has commas in places I can't make sense of. Write it like 8849 or 8,849.` }
  } else if (dots > 1) {
    if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '') // 1.000.000
    else return { ok: false, message: `"${text}" has more than one decimal point.` }
  }

  const value = Number(t)
  if (!Number.isFinite(value)) return { ok: false, message: `"${text}" is not a number I can read. Write it like 30 or 8849.` }
  return { ok: true, value, note }
}

/** "Blue whale" -> "blue-whale", "Café Müller" -> "cafe-muller". */
export function slugOf(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

// ---------------------------------------------------------------------------------------
// Shape and colour: the two optional fields after the size
// ---------------------------------------------------------------------------------------

const SHAPE_WORDS: Record<string, ShapeKind> = {
  rect: 'rect', rectangle: 'rect', box: 'rect',
  circle: 'circle', sphere: 'circle', ball: 'circle',
  image: 'image', picture: 'image', photo: 'image',
  sphere3d: 'sphere3d', globe: 'sphere3d', '3d': 'sphere3d',
  star3d: 'star3d', star: 'star3d',
  blackhole: 'blackhole', 'black-hole': 'blackhole', 'black hole': 'blackhole', hole: 'blackhole',
  micro: 'micro', microscopic: 'micro',
  storm: 'storm',
  cosmic: 'cosmic', neon: 'cosmic',
  galaxy: 'galaxy',
  structure: 'structure', superstructure: 'structure',
  crater: 'crater', 'impact crater': 'crater',
  icy: 'icy', 'icy moon': 'icy',
  ring: 'ring', 'ring system': 'ring', 'ring-system': 'ring', ringsystem: 'ring',
}

/** "2k_jupiter.jpg" - a texture is recognised by being a picture FILE name. */
const TEXTURE_FILE = /^[^/\:*?"<>|]+\.(?:jpe?g|png|webp)$/i

/** A field that is meant as rings, right or wrong: "rings:..." (or "ring:..."). */
export const isRingsField = (raw: string) => /^rings?\s*:/i.test(raw.trim())

/**
 * "rings:generic-ring.png", "rings:saturn-ring.png 1.24-2.27", "rings:uranus-ring.png 1.6-2 98deg"
 * (the degree sign, "deg" or a bare number). Anything not quite that is a sentence saying why.
 */
export function readRings(raw: string): { ok: true; rings: RingSpec } | { ok: false; message: string } {
  const how = 'Write it like: rings:generic-ring.png, or with sizes and a tilt: rings:generic-ring.png 1.2-2.3 27\u00b0'
  const m = /^rings?\s*:\s*(\S+)(.*)$/i.exec(raw.trim())
  if (!m) return { ok: false, message: how }
  const file = m[1]
  if (!/\.(png|webp)$/i.test(file)) {
    return { ok: false, message: `Rings need a PNG picture (with see-through gaps), not "${file}". ${how}` }
  }
  let rest = m[2].trim()
  let inner: number | null = null
  let outer: number | null = null
  let tilt: number | null = null
  const span = /^(\d+(?:[.,]\d+)?)\s*-\s*(\d+(?:[.,]\d+)?)(.*)$/.exec(rest)
  if (span) {
    inner = Number(span[1].replace(',', '.'))
    outer = Number(span[2].replace(',', '.'))
    rest = span[3].trim()
    if (!(inner >= 1 && outer > inner && outer <= RING_LIMITS.outerMax)) {
      return { ok: false, message: `Rings ${inner}-${outer} will not work: the inside must be at least 1 (the planet's own edge), the outside bigger than the inside and at most ${RING_LIMITS.outerMax} times the planet's radius.` }
    }
  }
  if (rest) {
    const t = /^(-?\d+(?:[.,]\d+)?)\s*(?:\u00b0|deg|degrees?)?$/i.exec(rest)
    if (!t) return { ok: false, message: `I don't know "${rest}" after the ring picture. ${how}` }
    tilt = Number(t[1].replace(',', '.'))
    if (!(tilt >= 0 && tilt <= RING_LIMITS.tiltMax)) {
      return { ok: false, message: `A ring tilt of ${tilt}\u00b0 will not work: give 0 (seen edge-on) to ${RING_LIMITS.tiltMax}.` }
    }
  }
  return { ok: true, rings: { file, inner, outer, tilt } }
}

/** A ring's small body is not to scale: the caption says so after the note (the note itself is kept as typed). */
function smallBodyCaption(caption: string | null, sys: RingSystemSpec | null): string | null {
  const names = [sys?.body?.small ? bodyName(sys.body.file) : null, sys?.orbiter ? bodyName(sys.orbiter.file) : null].filter(Boolean)
  if (!names.length) return caption
  const line = `${names.join(' and ')} not to scale`
  return caption ? `${caption} · ${line}` : line
}

/** "body:saturn.jpg" or "body:saturn.jpg 116460 km" - the planet in the middle of a ring. */
export const isBodyField = (raw: string) => /^body\s*:/i.test(raw.trim())
/** "orbiter:jupiter.jpg" - a planet riding on a ring (ORBITER in ring.ts), drawn small, not to scale. */
const ORBITER_FIELD = /^orbiter\s*:\s*(\S*)\s*$/i
/** "tilt:40", "tilt: 40°", "tilt:40deg" */
export const isTiltField = (raw: string) => /^tilt\s*:/i.test(raw.trim())
/** The two words a ring can carry. */
export const ringWord = (raw: string): 'faint' | 'busy' | null => {
  const w = raw.trim().toLowerCase()
  return w === 'faint' || w === 'busy' ? w : null
}
/** "0.43", "0,43", ".43", "43%" -> 0.43: a ring's hole. Anything else -> null. */
export function readHole(raw: string): number | null {
  const s = raw.trim()
  const pc = /^(\d+(?:[.,]\d+)?)\s*%$/.exec(s)
  if (pc) return Number(pc[1].replace(',', '.')) / 100
  const m = /^(\d*[.,]\d+|\d+)$/.exec(s)
  return m ? Number(m[1].replace(',', '.')) : null
}

function readBody(raw: string): { ok: true; file: string; metres: number | null; small?: boolean; share?: number } | { ok: false; message: string } {
  const how = 'Write it like: body:saturn.jpg 116460 km (true size), body:saturn.jpg small or body:saturn.jpg big (not to scale)'
  const m = /^body\s*:\s*(\S+)(.*)$/i.exec(raw.trim())
  if (!m) return { ok: false, message: `There is no picture after body:. ${how}` }
  if (!TEXTURE_FILE.test(m[1])) return { ok: false, message: `"${m[1]}" is not a picture file. The body in the middle wears a texture like saturn.jpg. ${how}` }
  const rest = m[2].trim()
  if (!rest) return { ok: true, file: m[1], metres: null }
  if (/^small$/i.test(rest)) return { ok: true, file: m[1], metres: null, small: true }
  if (/^big$/i.test(rest)) return { ok: true, file: m[1], metres: null, small: true, share: BODY_BIG }
  const size = readSize(rest)
  if (!size.ok) return { ok: false, message: `The body's size: ${size.message} ${how}` }
  return { ok: true, file: m[1], metres: size.metres }
}

function readTilt(raw: string): { ok: true; tilt: number } | { ok: false; message: string } {
  const m = /^tilt\s*:\s*(\d+(?:[.,]\d+)?)\s*(?:°|deg|degrees?)?$/i.exec(raw.trim())
  if (!m) return { ok: false, message: `Write the tilt like tilt:40 (degrees, ${RING_TILT.min} to ${RING_TILT.max}).` }
  const tilt = Number(m[1].replace(',', '.'))
  if (!(tilt >= RING_TILT.min && tilt <= RING_TILT.max)) {
    return { ok: false, message: `A tilt of ${tilt}° will not work: give ${RING_TILT.min} (nearly edge-on) to ${RING_TILT.max} (nearly face-on).` }
  }
  return { ok: true, tilt }
}

/** "3500K", "5,778 K", "12100k" -> kelvin; anything else -> null. */
export function readKelvin(raw: string): number | null {
  const m = /^([0-9][0-9,]*(?:\.[0-9]+)?)\s*k$/i.exec(raw.trim())
  return m ? Number(m[1].replace(/,/g, '')) : null
}

export function readShape(raw: string): ShapeKind | null {
  return SHAPE_WORDS[raw.trim().toLowerCase()] ?? null
}

// The standard web colour names, so "blue" or "light blue" works as well as "#4a90d9".
const NAMED = Object.fromEntries(
  ('aliceblue f0f8ff antiquewhite faebd7 aqua 00ffff aquamarine 7fffd4 azure f0ffff beige f5f5dc bisque ffe4c4 ' +
  'black 000000 blanchedalmond ffebcd blue 0000ff blueviolet 8a2be2 brown a52a2a burlywood deb887 cadetblue 5f9ea0 ' +
  'chartreuse 7fff00 chocolate d2691e coral ff7f50 cornflowerblue 6495ed cornsilk fff8dc crimson dc143c cyan 00ffff ' +
  'darkblue 00008b darkcyan 008b8b darkgoldenrod b8860b darkgray a9a9a9 darkgreen 006400 darkgrey a9a9a9 darkkhaki bdb76b ' +
  'darkmagenta 8b008b darkolivegreen 556b2f darkorange ff8c00 darkorchid 9932cc darkred 8b0000 darksalmon e9967a ' +
  'darkseagreen 8fbc8f darkslateblue 483d8b darkslategray 2f4f4f darkslategrey 2f4f4f darkturquoise 00ced1 darkviolet 9400d3 ' +
  'deeppink ff1493 deepskyblue 00bfff dimgray 696969 dimgrey 696969 dodgerblue 1e90ff firebrick b22222 floralwhite fffaf0 ' +
  'forestgreen 228b22 fuchsia ff00ff gainsboro dcdcdc ghostwhite f8f8ff gold ffd700 goldenrod daa520 gray 808080 grey 808080 ' +
  'green 008000 greenyellow adff2f honeydew f0fff0 hotpink ff69b4 indianred cd5c5c indigo 4b0082 ivory fffff0 khaki f0e68c ' +
  'lavender e6e6fa lavenderblush fff0f5 lawngreen 7cfc00 lemonchiffon fffacd lightblue add8e6 lightcoral f08080 lightcyan e0ffff ' +
  'lightgoldenrodyellow fafad2 lightgray d3d3d3 lightgreen 90ee90 lightgrey d3d3d3 lightpink ffb6c1 lightsalmon ffa07a ' +
  'lightseagreen 20b2aa lightskyblue 87cefa lightslategray 778899 lightslategrey 778899 lightsteelblue b0c4de lightyellow ffffe0 ' +
  'lime 00ff00 limegreen 32cd32 linen faf0e6 magenta ff00ff maroon 800000 mediumaquamarine 66cdaa mediumblue 0000cd ' +
  'mediumorchid ba55d3 mediumpurple 9370db mediumseagreen 3cb371 mediumslateblue 7b68ee mediumspringgreen 00fa9a ' +
  'mediumturquoise 48d1cc mediumvioletred c71585 midnightblue 191970 mintcream f5fffa mistyrose ffe4e1 moccasin ffe4b5 ' +
  'navajowhite ffdead navy 000080 oldlace fdf5e6 olive 808000 olivedrab 6b8e23 orange ffa500 orangered ff4500 orchid da70d6 ' +
  'palegoldenrod eee8aa palegreen 98fb98 paleturquoise afeeee palevioletred db7093 papayawhip ffefd5 peachpuff ffdab9 ' +
  'peru cd853f pink ffc0cb plum dda0dd powderblue b0e0e6 purple 800080 rebeccapurple 663399 red ff0000 rosybrown bc8f8f ' +
  'royalblue 4169e1 saddlebrown 8b4513 salmon fa8072 sandybrown f4a460 seagreen 2e8b57 seashell fff5ee sienna a0522d ' +
  'silver c0c0c0 skyblue 87ceeb slateblue 6a5acd slategray 708090 slategrey 708090 snow fffafa springgreen 00ff7f ' +
  'steelblue 4682b4 tan d2b48c teal 008080 thistle d8bfd8 tomato ff6347 turquoise 40e0d0 violet ee82ee wheat f5deb3 ' +
  'white ffffff whitesmoke f5f5f5 yellow ffff00 yellowgreen 9acd32')
    .split(' ')
    .reduce<[string, string][]>((out, w, i, all) => (i % 2 ? out : [...out, [w, '#' + all[i + 1]]]), []),
)

/** "#4a90d9", "4A90D9", "#49d", "blue", "Light Blue" -> "#rrggbb"; anything else -> null. */
export function readColour(raw: string): string | null {
  const s = raw.trim().toLowerCase()
  // Without a # it needs a letter in it, or a size like 123456 would read as a colour.
  const six = /^#([0-9a-f]{6})$/.exec(s) ?? (/[a-f]/.test(s) ? /^([0-9a-f]{6})$/.exec(s) : null)
  if (six) return '#' + six[1]
  const three = /^#([0-9a-f]{3})$/.exec(s)
  if (three) return '#' + three[1].split('').map((c) => c + c).join('')
  return NAMED[s.replace(/[\s_-]+/g, '')] ?? null
}

/** `axes:137x81x56.2` (or with a unit, `axes:9.8x8.4x5.6 km`): an irregular body's three real axes. */
type AxesSpec = { values: [number, number, number]; unit: string | null }
export const isAxesField = (raw: string) => /^axes\s*:/i.test(raw.trim())
function readAxes(raw: string): { ok: true; axes: AxesSpec } | { ok: false; message: string } {
  const how = 'Write the axes like axes:137x81x56 (the three real axes, in the same unit as the size, or add one: axes:9.8x8.4x5.6 km).'
  const m = /^axes\s*:\s*([0-9.,]+)\s*[x×*]\s*([0-9.,]+)\s*[x×*]\s*([0-9.,]+)\s*([a-zµμ]*)\s*$/i.exec(raw.trim())
  if (!m) return { ok: false, message: how }
  const values = [m[1], m[2], m[3]].map((v) => Number(v.replace(',', '.'))) as [number, number, number]
  if (values.some((v) => !(v > 0))) return { ok: false, message: how }
  let unit: string | null = null
  if (m[4]) {
    const u = UNITS[m[4].toLowerCase().replace('μ', 'µ')]
    if (!u) return { ok: false, message: `I don't know the unit "${m[4]}" on the axes. ${how}` }
    unit = u.short
  }
  return { ok: true, axes: { values, unit } }
}

type Extras = { ok: true; shape: ShapeKind; colour: string | null; texture: string | null; kelvin: number | null; rings: RingSpec | null; micro: MicroKind | null; storm: StormKind | null; bands: boolean; ringSystem: RingSystemSpec | null; crater: CraterStyle | null; icy?: IcyStyle | null; axes?: AxesSpec | null; noJets?: boolean; jetsOn?: boolean; noRings?: boolean; orbit?: { moon: string | null }; galaxy?: GalaxyKind | null; structure?: StructureKind | null; face?: FaceKind; surface?: Surface } | { ok: false; message: string }

/** `| nojets` on a blackhole line: no jets, whichever look it gets in turn (a jet reads as size). */
const NO_JETS = /^no[\s-]?jets$/i
/** `| jets` on a blackhole line: full jets out of the poles, whichever look it gets. */
const JETS_ON = /^jets$/i
/** `| norings` on a sphere3d line: the planet alone, no rings drawn (2026-11-03). */
const NO_RINGS = /^no[\s-]?rings$/i
/** A decorative orbit is not to scale: the caption says so after the typed note. */
const orbitCaption = (caption: string | null, orbit: { moon: string | null } | undefined) => (orbit ? (caption ? `${caption} · Orbit not to scale` : 'Orbit not to scale') : caption)
/** `| orbit` and `| moon:charon.jpg` on a sphere3d line: an orbit drawn round it, a moon (or a dot) riding it (2026-11-22). */
const ORBIT_WORD = /^orbit$/i
const MOON_FIELD = /^moon\s*:\s*(.+)$/i

/** The fields after the size. Each one is a shape or a colour, in either order, at most one of each. */
function readExtras(parts: string[]): Extras {
  let shape: ShapeKind | null = null
  let colour: string | null = null
  let texture: string | null = null
  let kelvin: number | null = null
  let rings: RingSpec | null = null
  let micro: MicroKind | null = null
  let storm: StormKind | null = null
  let crater: CraterStyle | null = null
  let icy: IcyStyle | null = null
  let galaxy: GalaxyKind | null = null
  let structure: StructureKind | null = null
  let axes: AxesSpec | null = null
  let bands = false
  let hole: number | null = null
  let tilt: number | null = null
  let body: { file: string; metres: number | null } | null = null
  let orbiter: { file: string } | null = null
  let faint = false
  let busy = false
  let noJets = false
  let jetsOn = false
  let noRings = false
  let orbit: { moon: string | null } | null = null
  let face: FaceKind | null = null
  let surface: Surface | null = null
  for (const raw of parts) {
    const part = raw.trim()
    if (!part) continue // "Bus | 12 |" - an empty field is just nothing
    const fm = FACE_FIELD.exec(part)
    if (fm) {
      const f = fm[1].trim().toLowerCase()
      if (!(FACE_KINDS as readonly string[]).includes(f)) return { ok: false, message: `"${fm[1].trim()}" is not a face I can draw. Use one of: ${FACE_KINDS.join(', ')}. Write it like: Pumpkin | 142984 km | circle | #e8701a | face:pumpkin` }
      if (face) return { ok: false, message: `This line has face: twice. Give it one.` }
      face = f as FaceKind
      continue
    }
    const sm = SURFACE_FIELD.exec(part)
    if (sm) {
      const f = sm[1].trim().toLowerCase()
      if (!(SURFACES as readonly string[]).includes(f)) return { ok: false, message: `"${sm[1].trim()}" is not a surface I can draw. Use one of: ${SURFACES.join(', ')}. Write it like: Janus | 179 km | circle | #cdb994 | surface:cratered` }
      if (surface) return { ok: false, message: `This line has surface: twice. Give it one.` }
      surface = f as Surface
      continue
    }
    // A structure's kind is read first: "sphere" on its own would be a circle.
    const stk = readStructureKind(part)
    if (stk && parts.some((p) => readShape(p.trim()) === 'structure')) {
      if (structure) return { ok: false, message: `This line has two structure kinds ("${structure}" and "${part}"). Give it one: ${STRUCTURE_KINDS.join(', ')}.` }
      structure = stk
      continue
    }
    if (NO_JETS.test(part)) {
      noJets = true
      continue
    }
    if (JETS_ON.test(part)) {
      jetsOn = true
      continue
    }
    if (NO_RINGS.test(part)) {
      noRings = true
      continue
    }
    if (ORBIT_WORD.test(part)) {
      if (orbit) return { ok: false, message: `This line has its orbit twice. Give it one: orbit, or moon:charon.jpg.` }
      orbit = { moon: null }
      continue
    }
    const mm = MOON_FIELD.exec(part)
    if (mm) {
      if (orbit) return { ok: false, message: `This line has its orbit twice. Give it one: orbit, or moon:charon.jpg.` }
      if (!TEXTURE_FILE.test(mm[1].trim())) return { ok: false, message: `"${mm[1].trim()}" is not a picture file. Write it like: moon:charon.jpg (a small moon riding an orbit round the planet).` }
      orbit = { moon: mm[1].trim() }
      continue
    }
    if (isBodyField(part)) {
      if (body) return { ok: false, message: `This line has body: twice. A ring has one body in the middle.` }
      const b = readBody(part)
      if (!b.ok) return b
      body = { file: b.file, metres: b.metres, ...(b.small ? { small: true } : {}), ...(b.share ? { share: b.share } : {}) }
      continue
    }
    const om = ORBITER_FIELD.exec(part)
    if (om) {
      if (orbiter) return { ok: false, message: `This line has orbiter: twice. A ring carries one planet.` }
      if (!TEXTURE_FILE.test(om[1])) return { ok: false, message: `"${om[1]}" is not a picture file. Write it like: orbiter:jupiter.jpg (the planet riding on the ring, drawn small).` }
      orbiter = { file: om[1] }
      continue
    }
    if (isTiltField(part)) {
      if (tilt !== null) return { ok: false, message: `This line has tilt: twice. Give it one, like tilt:40.` }
      const t = readTilt(part)
      if (!t.ok) return t
      tilt = t.tilt
      continue
    }
    const word = ringWord(part)
    if (word) {
      if (word === 'faint') faint = true
      else busy = true
      continue
    }
    const h = readHole(part)
    if (h !== null) {
      if (hole !== null) return { ok: false, message: `This line has two numbers after the size. A ring takes one: its hole, like 0.43.` }
      hole = h
      continue
    }
    if (isBandsFlag(part)) {
      bands = true
      continue
    }
    if (isRingsField(part)) {
      if (rings) return { ok: false, message: `This line has rings twice. Give it one rings: field.` }
      const r = readRings(part)
      if (!r.ok) return r
      rings = r.rings
      continue
    }
    if (isAxesField(part)) {
      if (axes) return { ok: false, message: `This line has axes: twice. Give it one, like axes:137x81x56.` }
      const a = readAxes(part)
      if (!a.ok) return a
      axes = a.axes
      continue
    }
    // "irregular" is also an icy look (rubble): on a galaxy line it is the galaxy's kind.
    const gk = readGalaxyKind(part)
    if (gk && (!readIcyStyle(part) || parts.some((p) => readShape(p.trim()) === 'galaxy'))) {
      if (galaxy) return { ok: false, message: `This line has two galaxy kinds ("${galaxy}" and "${part}"). Give it one: ${GALAXY_KINDS.join(', ')}.` }
      galaxy = gk
      continue
    }
    const is = readIcyStyle(part)
    if (is) {
      if (icy) return { ok: false, message: `This line has two icy looks ("${icy}" and "${part}"). Give it one: ${ICY_STYLES.join(', ')}.` }
      icy = is
      continue
    }
    const cs = readCraterStyle(part)
    if (cs) {
      if (crater) return { ok: false, message: `This line has two crater styles ("${crater}" and "${part}"). Give it one: ${CRATER_STYLES.join(', ')}.` }
      crater = cs
      continue
    }
    const s = readShape(part)
    const mk = s ? null : readMicroKind(part)
    const sk = s || mk ? null : readStormKind(part)
    const c = s || mk || sk ? null : readColour(part)
    const k = s || mk || sk || c ? null : readKelvin(part)
    if (sk) {
      if (storm) return { ok: false, message: `This line has two kinds of storm ("${storm}" and "${part}"). Give it one: ${STORM_KINDS.join(', ')}.` }
      storm = sk
    } else if (mk) {
      if (micro) return { ok: false, message: `This line has two kinds ("${micro}" and "${part}"). Give it one: ${MICRO_KINDS.join(', ')}.` }
      micro = mk
    } else if (s) {
      if (shape) return { ok: false, message: `This line has two shapes ("${shape}" and "${part}"). Give it one: rect, circle or image.` }
      shape = s
    } else if (c) {
      if (colour) return { ok: false, message: `This line has two colours. Give it one, like blue or #4a90d9.` }
      colour = c
    } else if (k !== null) {
      if (kelvin !== null) return { ok: false, message: `This line has two temperatures. Give it one, like 3500K.` }
      if (k < KELVIN_RANGE.min || k > KELVIN_RANGE.max) {
        return { ok: false, message: `${part} is not a star's temperature I can draw. Give one from ${KELVIN_RANGE.min.toLocaleString('en-US')}K to ${KELVIN_RANGE.max.toLocaleString('en-US')}K (the Sun is 5778K).` }
      }
      kelvin = k
    } else if (TEXTURE_FILE.test(part)) {
      if (texture) return { ok: false, message: `This line has two texture files. Give it one, like 2k_jupiter.jpg.` }
      texture = part
    } else if (part.startsWith('#')) {
      return { ok: false, message: `"${part}" is not a colour I can read. Write it like #4a90d9, or a colour name like blue.` }
    } else if (shape === 'icy' || parts.some((p) => readShape(p.trim()) === 'icy')) {
      return { ok: false, message: `"${part}" is not an icy look I know. Use one of: ${ICY_STYLES.join(', ')} (or leave it off for cratered).` }
    } else if (shape === 'crater' || parts.some((p) => readShape(p.trim()) === 'crater')) {
      return { ok: false, message: `"${part}" is not a crater style I know. Use one of: ${CRATER_STYLES.join(', ')} (or leave it off for fresh).` }
    } else {
      return {
        ok: false,
        message: `I don't know "${part}". After the size you can put a shape (rect, circle, image, sphere3d, star3d, blackhole, micro, storm, ring, crater, icy, cosmic, galaxy or structure) and a colour (like blue or #4a90d9). After micro: ${MICRO_KINDS.join(', ')}. After storm: ${STORM_KINDS.join(', ')}. After crater: ${CRATER_STYLES.join(', ')}. After icy: ${ICY_STYLES.join(', ')}.`,
      }
    }
  }
  if (surface && shape !== 'circle') {
    return { ok: false, message: `surface: only goes with circle (a plain coloured ball). Write it like: Janus | 179 km | circle | #cdb994 | surface:cratered` }
  }
  if (face && shape !== 'circle') {
    return { ok: false, message: `face: only goes with circle (a plain coloured ball). Write it like: Pumpkin | 142984 km | circle | #e8701a | face:pumpkin` }
  }
  const structureHow = 'Write it like: Laniakea | 500000000 ly | structure | supercluster'
  if (shape === 'structure') {
    if (!structure) return { ok: false, message: `After structure put its kind: ${STRUCTURE_KINDS.join(', ')}. ${structureHow}` }
    if (galaxy || micro || storm || kelvin !== null || rings || texture || bands || crater || icy || axes || noJets || jetsOn || noRings) {
      return { ok: false, message: `A structure is painted for you from its kind and colour - leave everything else off. ${structureHow}` }
    }
    return { ok: true, shape, colour, texture: null, kelvin: null, rings: null, micro: null, storm: null, bands: false, ringSystem: null, crater: null, structure }
  }
  const galaxyHow = 'Write it like: Andromeda | 152000 ly | galaxy | spiral'
  if (galaxy && shape && shape !== 'galaxy') {
    return { ok: false, message: `"${galaxy}" is a kind of galaxy and goes with galaxy, not ${shape}. ${galaxyHow}` }
  }
  if (galaxy && !shape) shape = 'galaxy'
  if (shape === 'galaxy') {
    if (!galaxy) return { ok: false, message: `After galaxy put its kind: ${GALAXY_KINDS.join(', ')}. ${galaxyHow}` }
    if (micro || storm || kelvin !== null || rings || texture || bands || crater || icy || axes || noJets || jetsOn || noRings) {
      return { ok: false, message: `A galaxy is painted for you from its kind and colour - leave everything else off. ${galaxyHow}` }
    }
    return { ok: true, shape, colour, texture: null, kelvin: null, rings: null, micro: null, storm: null, bands: false, ringSystem: null, crater: null, galaxy }
  }
  const icyHow = 'Write it like: Enceladus | 504 km | icy | #eef4f8 | cracked'
  if (icy && shape && shape !== 'icy') {
    return { ok: false, message: `"${icy}" is an icy look and goes with icy, not ${shape}. ${icyHow}` }
  }
  if (icy && !shape) shape = 'icy'
  if (shape === 'icy') {
    if (micro || storm || kelvin !== null || rings || texture || bands || crater) {
      return { ok: false, message: `An icy moon is drawn for you from its look and colour - leave the ${micro ? 'micro kind' : storm ? 'storm kind' : kelvin !== null ? 'temperature' : rings ? 'rings' : texture ? 'texture file (for a real map use sphere3d)' : crater ? 'crater style' : 'bands'} off. ${icyHow}` }
    }
    if (axes && (icy ?? 'cratered') !== 'rubble') {
      return { ok: false, message: `axes: only goes with rubble - the round looks are spheres. Write it like: Prometheus | 85.6 km | icy | #cdd8e2 | rubble | axes:137x81x56.2` }
    }
    return { ok: true, shape, colour, texture: null, kelvin: null, rings: null, micro: null, storm: null, bands: false, ringSystem: null, crater: null, icy: icy ?? 'cratered', axes }
  }
  if (axes) {
    return { ok: false, message: `axes: only goes with icy rubble. Write it like: Prometheus | 85.6 km | icy | #cdd8e2 | rubble | axes:137x81x56.2` }
  }
  if (crater && shape && shape !== 'crater') {
    return { ok: false, message: `"${crater}" is a crater style and goes with crater, not ${shape}. Write it like: Tycho | 85 km | crater | #e8e4dc | fresh` }
  }
  if (crater && !shape) shape = 'crater'
  if (shape === 'crater') {
    if (micro || storm || kelvin !== null || rings || texture || bands) {
      return { ok: false, message: `A crater is drawn for you from its style and colour - leave the ${micro ? 'micro kind' : storm ? 'storm kind' : kelvin !== null ? 'temperature' : rings ? 'rings' : texture ? 'texture file' : 'bands'} off. Write it like: Tycho | 85 km | crater | #e8e4dc | fresh` }
    }
    return { ok: true, shape, colour, texture: null, kelvin: null, rings: null, micro: null, storm: null, bands: false, ringSystem: null, crater: crater ?? 'fresh' }
  }
  // "Virus | 100 nm | virus": a kind on its own is enough to mean micro.
  if (micro && !shape) shape = 'micro'
  // "Tornado | 4.2 km | funnel": a storm's kind on its own is enough to mean storm.
  if (storm && !shape) shape = 'storm'
  if (storm && shape !== 'storm') {
    return { ok: false, message: `"${storm}" is a kind of storm and goes with storm, not ${shape}. Write it like: Hurricane Katrina | 640 km | storm | hurricane | #7d8fa3` }
  }
  if (bands && !(shape === 'storm' && storm === 'oval')) {
    return { ok: false, message: `bands only goes with an oval storm - it puts the planet's cloud bands behind the spot. Write it like: Jupiter's Great Red Spot | 16350 km | storm | oval | #c1502e | bands` }
  }
  if (shape === 'storm' && (micro || kelvin !== null || rings || texture)) {
    return { ok: false, message: `A storm is drawn for you from its kind and colour - leave the ${micro ? 'micro kind' : kelvin !== null ? 'temperature' : rings ? 'rings' : 'texture file'} off. Write it like: Hurricane Katrina | 640 km | storm | hurricane | #7d8fa3` }
  }
  if (micro && shape !== 'micro') {
    return { ok: false, message: `"${micro}" is a kind of microscopic thing and goes with micro, not ${shape}. Write it like: Influenza virus | 100 nm | micro | virus | #9b59b6` }
  }
  if (texture && shape !== 'sphere3d' && shape !== 'ring') {
    return { ok: false, message: `A texture file only goes with sphere3d. Write it like: Jupiter | 139820 km | sphere3d | ${texture}` }
  }
  if (kelvin !== null && shape !== 'star3d') {
    return { ok: false, message: `A temperature only goes with star3d. Write it like: Betelgeuse | 1063030000 km | star3d | ${kelvin}K` }
  }
  if (jetsOn && noJets) {
    return { ok: false, message: `jets and nojets cannot both be on one line - keep the one you want.` }
  }
  if (jetsOn && shape !== 'blackhole') {
    return { ok: false, message: `jets only goes with blackhole (it shines light out of the poles). Write it like: M87* | 38350000000 km | blackhole | jets` }
  }
  if (noRings && shape !== 'sphere3d') {
    return { ok: false, message: `norings only goes with sphere3d (it leaves a planet's rings off). Write it like: Saturn | 120536 km | sphere3d | saturn.jpg | norings` }
  }
  if (noRings && rings) {
    return { ok: false, message: `rings: and norings cannot both be on one line - keep the one you want.` }
  }
  if (noJets && shape !== 'blackhole') {
    return { ok: false, message: `nojets only goes with blackhole (it switches off the glow out of the poles). Write it like: M87* | 38350000000 km | blackhole | nojets` }
  }
  if (rings && shape === 'blackhole') {
    return { ok: false, message: `A black hole's glowing disc is drawn for it - leave the rings: field off.` }
  }
  if (rings && shape === 'star3d') {
    return { ok: false, message: `Stars do not get rings - rings are for planets. Use sphere3d for a ringed planet.` }
  }
  const ringHow = "Write it like: Saturn's main rings | 270000 km | ring | 0.43 | #d9c08a"
  if (shape === 'ring') {
    if (rings) return { ok: false, message: `A ring system is drawn for you from its hole and colour - leave the rings: field off (that is for a planet WITH rings). ${ringHow}` }
    if (texture) return { ok: false, message: `A ring does not wear a texture. For a planet in the middle, put body: in front of it: body:${texture} and its size. ${ringHow} | body:saturn.jpg 116460 km` }
    if (micro || storm || kelvin !== null) return { ok: false, message: `A ring is drawn from its hole and colour alone - leave the ${micro ? 'micro kind' : storm ? 'storm kind' : 'temperature'} off. ${ringHow}` }
    if (hole === null) return { ok: false, message: `A ring needs the size of its hole: after ring, the hole as a share of the outer width (0.43 = the hole is 43% of it). ${ringHow}` }
    if (!(hole >= RING_HOLE.min && hole <= RING_HOLE.max)) {
      return { ok: false, message: `A hole of ${hole} will not work: give ${RING_HOLE.min} to ${RING_HOLE.max} of the outer width (0.43 = 43%). ${ringHow}` }
    }
    return { ok: true, shape, colour, texture: null, kelvin: null, rings: null, micro: null, storm: null, bands: false, ringSystem: { hole, tilt, body, faint, busy, ...(orbiter ? { orbiter } : {}) }, crater: null }
  }
  if (hole !== null) {
    return { ok: false, message: `A bare number after the size only goes with ring (it is the ring's hole). For a ring: ${ringHow}` }
  }
  if (body || orbiter || tilt !== null || faint || busy) {
    const what = body ? 'body:' : orbiter ? 'orbiter:' : tilt !== null ? 'tilt:' : faint ? 'faint' : 'busy'
    return { ok: false, message: `${what} only goes with ring. ${ringHow}` }
  }
  if (orbit && shape !== 'sphere3d') {
    return { ok: false, message: `orbit / moon: only go with sphere3d (the orbit passes BEHIND the planet). Write it like: Pluto | 2376 km | sphere3d | pluto.jpg | moon:charon.jpg` }
  }
  if (orbit && rings) {
    return { ok: false, message: `A planet gets rings: or an orbit, not both. Leave one off.` }
  }
  if (rings && shape !== 'sphere3d') {
    return { ok: false, message: `Rings only go with sphere3d: they pass BEHIND the planet, which a flat shape cannot do. Write it like: Saturn | 116460 km | sphere3d | saturn.jpg | rings:${rings.file}` }
  }
  return { ok: true, shape: shape ?? 'rect', colour, texture, kelvin, rings, micro, storm, bands, ringSystem: null, crater: null, ...(noJets ? { noJets } : {}), ...(jetsOn ? { jetsOn } : {}), ...(noRings ? { noRings } : {}), ...(orbit ? { orbit } : {}), ...(face ? { face } : {}), ...(surface ? { surface } : {}) }
}

/**
 * The unit a size is written in on screen: the one it was typed in, or - for plain metres or
 * no unit - whichever gives a readable figure: km from 10 km up, m down to 10 cm, then cm, mm,
 * µm, nm and pm. "0.0000001 m" is never written.
 */
export function unitFor(metres: number, typed: string | null = null): string {
  if (typed && typed in FACTOR) return typed
  if (metres >= 10000) return 'km'
  if (metres >= 0.1) return 'm'
  if (metres >= 0.01) return 'cm'
  if (metres >= 1e-3) return 'mm'
  if (metres >= 1e-6) return 'µm'
  if (metres >= 1e-9) return 'nm'
  return 'pm'
}

const digitsFor = (v: number) => (v >= 100 ? 0 : v >= 10 ? 1 : v >= 1 ? 2 : 4)

/**
 * A size partway through counting up to `final`, written in FINAL's unit and decimals - so
 * a count to "12,742 km" never starts out in metres and jumps unit halfway.
 */
export function formatLike(value: number, final: number, typed: string | null = null): string {
  if (isMass(typed)) return formatMass(value, typed!)
  const u = unitFor(final, typed)
  const f = FACTOR[u]
  if (u === 'km' && !typed) {
    const d = final / 1000 >= 100 ? 0 : 1
    return `${Number((value / 1000).toFixed(d)).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })} km`
  }
  const digits = digitsFor(final / f)
  return `${Number((value / f).toFixed(digits)).toLocaleString('en-US', { maximumFractionDigits: digits })} ${u}`
}

/** 1.8 -> "1.8 m", 8849 -> "8,849 m", 0.004 -> "4 mm", 12742000 -> "12,742 km"; 1e-7 typed in nm -> "100 nm". */
export function formatMetres(m: number, typed: string | null = null): string {
  if (isMass(typed)) return formatMass(m, typed!)
  const u = unitFor(m, typed)
  const v = m / FACTOR[u]
  // A planet in metres is a wall of digits; from 10 km up it is said in km.
  const digits = u === 'km' && !typed ? (v >= 100 ? 0 : 1) : digitsFor(v)
  return `${Number(v.toFixed(digits)).toLocaleString('en-US', { maximumFractionDigits: digits })} ${u}`
}

type LineRead = { ok: true; name: string; metres: number; unit: string | null; note?: string } | { ok: false; message: string }

function readName(raw: string): { ok: true; name: string } | { ok: false; message: string } {
  // A pasted list often comes with bullets. Numbers are left alone ("Boeing 747").
  const name = raw.replace(/^\s*(?:[-•*·–—]\s+)/, '').replace(/\s+/g, ' ').trim()
  if (!name) return { ok: false, message: 'There is no name before the size. Write it like: Bus | 12' }
  return { ok: true, name }
}

type Read =
  | { ok: true; name: string; metres: number; unit: string | null; note?: string; caption?: string; shape: ShapeKind; colour: string | null; texture: string | null; kelvin: number | null; rings: RingSpec | null; micro: MicroKind | null; storm: StormKind | null; bands: boolean; ringSystem: RingSystemSpec | null; crater: CraterStyle | null; icy?: IcyStyle | null; axes?: AxesSpec | null; noJets?: boolean; jetsOn?: boolean; noRings?: boolean; orbit?: { moon: string | null }; galaxy?: GalaxyKind | null; structure?: StructureKind | null; face?: FaceKind; surface?: Surface }
  | { ok: false; message: string }

/**
 * "Name | size | shape | colour". The shape and colour are peeled off the RIGHT first, then
 * the name and size are read exactly as they always were - so every older rule (commas in
 * names, "8,849", "1,8") still holds with the new fields on the end.
 */
/**
 * "... | note:Mean - long axis is 137 km": the note is always the LAST field and is cut off the
 * line before anything else is read, so it may hold anything - commas, "×", even a | - without
 * being taken for a size, shape or colour.
 */
export const NOTE_FIELD = /\s*[|\t,]\s*note\s*:(.*)$/i
export const NOTE_MAX = 120

function readLine(line: string): Read {
  const m = NOTE_FIELD.exec(line)
  if (!m) return readFields(line)
  const caption = m[1].trim()
  if (!caption) return { ok: false, message: 'There is nothing after note: - write the words to show, like: note:Mean - long axis is 137 km' }
  if (caption.length > NOTE_MAX) return { ok: false, message: `This note is ${caption.length} characters; the most is ${NOTE_MAX} (it has to fit on two lines under the size). Make it shorter.` }
  const r = readFields(line.slice(0, m.index))
  return r.ok ? { ...r, caption } : r
}

function readFields(line: string): Read {
  const text = line.trim() // an indent, even a tab, is not a separator
  for (const sep of ['|', '\t']) {
    if (!text.includes(sep)) continue
    const parts = text.split(sep)
    // name | size | shape | kind | colour | bands - six at most; a ring can carry nine
    // (name | size | ring | hole | colour | body: | tilt: | faint | busy).
    if (parts.length > 10) {
      return { ok: false, message: `This line has too many ${sep === '|' ? '|' : 'tabs'}. Write it like: Earth | 12742 km | circle | blue` }
    }
    const extras = readExtras(parts.slice(2))
    if (!extras.ok) return extras
    const r = readNameAndSize(parts[0], parts[1])
    return r.ok ? { ...r, shape: extras.shape, colour: extras.colour, texture: extras.texture, kelvin: extras.kelvin, rings: extras.rings, micro: extras.micro, storm: extras.storm, bands: extras.bands, ringSystem: extras.ringSystem, crater: extras.crater, icy: extras.icy ?? null, axes: extras.axes ?? null, ...(extras.noJets ? { noJets: true } : {}), ...(extras.jetsOn ? { jetsOn: true } : {}), ...(extras.noRings ? { noRings: true } : {}), ...(extras.orbit ? { orbit: extras.orbit } : {}), ...(extras.galaxy ? { galaxy: extras.galaxy } : {}), ...(extras.structure ? { structure: extras.structure } : {}), ...(extras.face ? { face: extras.face } : {}), ...(extras.surface ? { surface: extras.surface } : {}) } : r
  }

  if (text.includes(',')) return commaLine(text)
  const r = readPlainLine(text)
  return r.ok ? { ...r, shape: 'rect', colour: null, texture: null, kelvin: null, rings: null, micro: null, storm: null, bands: false, ringSystem: null, crater: null } : r
}

function readNameAndSize(nameText: string, sizeText: string): LineRead {
  const name = readName(nameText)
  if (!name.ok) return name
  const size = readSize(sizeText)
  if (!size.ok) return size
  return { ok: true, name: name.name, metres: size.metres, unit: size.unit, note: size.note }
}

/** "Earth, 12742 km, circle, blue": a trailing field is taken as a shape or colour only if it IS one. */
function commaLine(text: string): Read {
  const extras: string[] = []
  let rest = text
  while (extras.length < 8) {
    let cut = rest.lastIndexOf(',')
    if (cut === -1) break
    let last = rest.slice(cut + 1)
    // "12,100K": the comma in a temperature is a thousands comma, not a field break.
    if (/^\d{3}(?:\.\d+)?\s*k$/i.test(last.trim())) {
      const before = rest.lastIndexOf(',', cut - 1)
      if (before !== -1 && /^\s*\d{1,3}$/.test(rest.slice(before + 1, cut))) {
        cut = before
        last = rest.slice(cut + 1)
      }
    }
    // A ring's hole ("0.43") is a bare number - taken as one only straight after the word ring,
    // or "Thing, A, 0.5" would lose its size.
    const holeAfterRing = readHole(last) !== null && readShape(rest.slice(rest.lastIndexOf(',', cut - 1) + 1, cut)) === 'ring'
    if (!holeAfterRing && !isBodyField(last) && !isTiltField(last) && !ringWord(last) && !readShape(last) && !readMicroKind(last) && !readStormKind(last) && !readCraterStyle(last) && !readIcyStyle(last) && !readGalaxyKind(last.trim()) && !isAxesField(last) && !isBandsFlag(last) && !readColour(last) && readKelvin(last) === null && !TEXTURE_FILE.test(last.trim()) && !isRingsField(last)) break
    // Only if something with a size is still left in front of it ("Bus, red" is not a size).
    if (!rest.slice(0, cut).includes(',')) break
    extras.unshift(last)
    rest = rest.slice(0, cut)
  }
  const r = readPlainLine(rest)
  if (r.ok) {
    const e = readExtras(extras)
    return e.ok ? { ...r, shape: e.shape, colour: e.colour, texture: e.texture, kelvin: e.kelvin, rings: e.rings, micro: e.micro, storm: e.storm, bands: e.bands, ringSystem: e.ringSystem, crater: e.crater, icy: e.icy ?? null, axes: e.axes ?? null } : e
  }
  // "Earth, 12742 km, sphre": the front reads fine, the word on the end is what is wrong.
  const cut = rest.lastIndexOf(',')
  const last = rest.slice(cut + 1).trim()
  if (cut !== -1 && /^[#a-z]/i.test(last) && readPlainLine(rest.slice(0, cut)).ok) {
    const e = readExtras([last, ...extras])
    if (!e.ok) return e
  }
  return r
}

/** A line with no shape or colour on it: the reading that was here before those existed. */
function readPlainLine(text: string): LineRead {
  const halves = (at: number, width: number): LineRead => readNameAndSize(text.slice(0, at), text.slice(at + width))

  if (text.includes(',')) {
    // A name can hold a comma and so can a size ("8,849"), so try every comma from the
    // left and take the first split whose right-hand side really is a size.
    let firstFail: LineRead | null = null
    for (let i = text.indexOf(','); i !== -1; i = text.indexOf(',', i + 1)) {
      const tried = halves(i, 1)
      if (tried.ok) return tried
      if (!firstFail && /^\s*[-~≈0-9]/.test(text.slice(i + 1))) firstFail = tried
    }
    return firstFail ?? { ok: false, message: 'I couldn\'t find a size after the comma. Write it like: Bus, 12' }
  }

  // No separator at all. If the line ends in a size, say exactly what to write - but
  // do not guess ("Boeing 747 70" could be split in more than one place).
  const tail = /^(.*?\S)\s+([0-9][0-9.,]*\s*[a-z]*\.?)$/i.exec(text.trim())
  if (tail && readSize(tail[2]).ok) {
    return { ok: false, message: `There is no | between the name and the size. Did you mean: ${tail[1]} | ${tail[2]}` }
  }
  return { ok: false, message: 'I couldn\'t find where the name ends and the size begins. Put a | between them, like: Bus | 12' }
}

export function parseThings(paste: string, max: number = MAX_THINGS): ParseResult {
  const problems: Problem[] = []
  const notes: Note[] = []
  const read: Thing[] = []
  let zoomFrom: Thing | null = null
  let zoomLine = 0

  const lines = paste.replace(/\r\n?/g, '\n').split('\n')
  lines.forEach((text, i) => {
    if (!text.trim()) return // blank lines are just spacing
    const line = i + 1
    // The opening: "@zoomfrom" and then an ordinary line. Read like any other line, kept apart.
    if (text.trim().startsWith('@')) {
      const how = 'Write it like: @zoomfrom Earth | 12742 km | sphere3d | earth.jpg'
      if (!ZOOM_LINE.test(text.trim())) {
        problems.push({ line, text: text.trim(), message: `A line starting with @ has to be the opening line, @zoomfrom. ${how}` })
        return
      }
      if (zoomLine) {
        problems.push({ line, text: text.trim(), message: `There is already a @zoomfrom on line ${zoomLine} - a video opens on one body. Take one out.` })
        return
      }
      zoomLine = line
      const z = readLine(text.trim().replace(ZOOM_LINE, ''))
      if (!z.ok) {
        problems.push({ line, text: text.trim(), message: z.message })
        return
      }
      if (!ZOOM_SHAPES.includes(z.shape)) {
        problems.push({ line, text: text.trim(), message: `The video zooms down into a planet's face, so @zoomfrom needs sphere3d (or circle), not ${z.shape}. ${how}` })
        return
      }
      if (z.note) notes.push({ line, text: text.trim(), message: z.note })
      zoomFrom = { name: z.name, metres: z.metres, unit: z.unit, line, order: -1, slug: slugOf(z.name), shape: z.shape, colour: z.colour, texture: z.texture, kelvin: null, rings: z.rings, micro: null, storm: null, bands: false, ringSystem: null, crater: null }
      return
    }
    const r = readLine(text)
    if (!r.ok) {
      problems.push({ line, text: text.trim(), message: r.message })
      return
    }
    if (r.note) notes.push({ line, text: text.trim(), message: r.note })
    if (r.shape === 'star3d' && r.kelvin === null) {
      notes.push({ line, text: text.trim(), message: `No temperature given, so it is drawn at the Sun's ${SUN_KELVIN}K. Add one after star3d, like: star3d | 3500K` })
    }
    let micro = r.micro
    if (r.shape === 'micro' && !micro) {
      micro = guessMicroKind(r.name)
      notes.push({ line, text: text.trim(), message: `No kind given after micro, so it is drawn as a ${micro} (from its name). Add one: ${MICRO_KINDS.join(', ')}.` })
    }
    let storm = r.storm
    if (r.shape === 'storm' && !storm) {
      storm = guessStormKind(r.name)
      notes.push({ line, text: text.trim(), message: `No kind given after storm, so it is drawn as a ${storm} (from its name). Add one: ${STORM_KINDS.join(', ')}.` })
    }
    let colour = r.colour
    if (r.shape === 'blackhole' && colour) {
      // On a black hole a colour tints its glowing disc - so it has to be one that can glow.
      const rgb = hexRgb(colour)
      if (!rgb) {
        notes.push({ line, text: text.trim(), message: `A black hole's colour tints its glowing disc and has to be written like #ff8800 - "${colour}" is left off, so it gets its own colours.` })
        colour = null
      } else if (lumaOf(rgb) < TOO_DARK) {
        notes.push({ line, text: text.trim(), message: `${colour} is too dark to glow, so this black hole gets its own colours. (The black middle is drawn for you; a colour here tints the glowing disc round it.)` })
        colour = null
      }
    }
    let axes: [number, number, number] | null = null
    if (r.shape === 'icy' && r.icy === 'rubble') {
      if (r.axes) {
        const f = FACTOR[r.axes.unit ?? r.unit ?? 'm'] ?? 1
        axes = r.axes.values.map((v) => v * f).sort((a, b) => b - a) as [number, number, number]
        // The axes' mean should BE the size: say so when it is not (a typo, or a different kind of mean).
        const mean = Math.cbrt(axes[0] * axes[1] * axes[2])
        if (Math.abs(mean / r.metres - 1) > 0.03) {
          notes.push({ line, text: text.trim(), message: `The axes give a mean of ${formatMetres(mean, r.unit)}, but the size says ${formatMetres(r.metres, r.unit)}. It is drawn with these axes (${formatMetres(axes[0], r.unit)} long) - check the two agree.` })
        }
      } else {
        notes.push({ line, text: text.trim(), message: `No axes given, so it is drawn as a made-up potato (${RUBBLE_DEFAULT.join(' : ')}) whose mean is the size. For its real shape add them, like axes:137x81x56.` })
      }
    }
    const sys = r.ringSystem
    if (sys?.body) {
      const b = sys.body
      if (b.small) {
        // Asked for by name, so no note - the caption says it instead (see read.push below).
      } else if (b.metres === null) {
        notes.push({ line, text: text.trim(), message: `No size given for ${b.file}, so it fills ${Math.round(BODY_FILL * 100)}% of the hole - which is NOT its true size. Give its real size, like body:${b.file} 116460 km.` })
      } else if (b.metres >= r.metres) {
        problems.push({ line, text: text.trim(), message: `The body in the middle (${formatMetres(b.metres)}) is as big as the whole ring (${formatMetres(r.metres, r.unit)}) or bigger - it has to fit inside the hole. Check the two sizes.` })
        return
      } else if (b.metres > sys.hole * r.metres * 1.02) {
        notes.push({ line, text: text.trim(), message: `${b.file} at ${formatMetres(b.metres)} is wider than the hole (${formatMetres(sys.hole * r.metres, r.unit)}), so it reaches into the rings. Drawn at its true size anyway.` })
      }
    }
    read.push({ name: r.name, metres: r.metres, unit: r.unit, line, order: read.length, slug: slugOf(r.name), shape: r.shape, colour, texture: r.texture, kelvin: r.shape === 'star3d' ? r.kelvin ?? SUN_KELVIN : null, rings: r.rings, micro, storm, bands: r.bands && storm === 'oval', ringSystem: sys, crater: r.shape === 'crater' ? r.crater ?? 'fresh' : null, caption: orbitCaption(smallBodyCaption(r.caption ?? null, sys), r.orbit), icy: r.shape === 'icy' ? r.icy ?? 'cratered' : null, axes, ...(r.noJets ? { noJets: true } : {}), ...(r.jetsOn ? { jetsOn: true } : {}), ...(r.noRings ? { noRings: true } : {}), ...(r.orbit ? { orbit: r.orbit } : {}), ...(r.galaxy ? { galaxy: r.galaxy } : {}), ...(r.structure ? { structure: r.structure } : {}), ...(r.face ? { face: r.face } : {}), ...(r.surface ? { surface: r.surface } : {}) })
  })

  // The same name twice is allowed (two sizes of one thing), but worth pointing out.
  const seen = new Map<string, number>()
  for (const t of read) {
    const key = t.name.toLowerCase()
    const first = seen.get(key)
    if (first !== undefined) {
      notes.push({ line: t.line, text: t.name, message: `"${t.name}" is also on line ${first} - it will be drawn twice.` })
    } else seen.set(key, t.line)
  }

  // Count the lines that were MEANT as objects, broken ones included, so fixing a line
  // never suddenly tips the list over the limit.
  const meant = read.length + problems.length
  if (meant > 0 && meant < MIN_THINGS) {
    problems.push({ line: 0, text: '', message: `A comparison needs at least ${MIN_THINGS} objects. Add another line.` })
  }
  if (meant > max) {
    problems.push({
      line: 0,
      text: '',
      message: `That is ${meant} objects. The most one video can hold is ${max} - take ${meant - max} out.`,
    })
  }

  const things = [...read].sort((a, b) => a.metres - b.metres || a.order - b.order)
  // A zoom IN: the body has to be bigger than where it lands. Going smallest first that is the
  // smallest; going biggest first the page says so if the biggest outgrows it (zoomFromSkipped).
  const z = zoomFrom as Thing | null
  if (z && things.length && z.metres <= things[0].metres) {
    problems.push({ line: z.line, text: `@zoomfrom ${z.name}`, message: `The video zooms IN from ${z.name} down to the first object, so ${z.name} has to be bigger than the smallest object - ${things[0].name} is not smaller than it.` })
  }
  return { things, problems, notes, zoomFrom: z }
}
