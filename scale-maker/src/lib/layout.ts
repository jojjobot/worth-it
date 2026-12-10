/**
 * Where everything goes: every object on one line - centres on the centre line, or bottoms on
 * the ground - and the camera at every frame.
 *
 * The same discipline as ranking-maker's playback.ts: this file decides, the scene only
 * draws. The live preview and the rendered MP4 are the SAME React scene reading these
 * numbers, so the two cannot disagree about where a thing is or when a label appears.
 *
 * World units are metres, x runs left to right; the smallest object is always next to x = 0.
 * The camera is { s: pixels per metre, left: the screen x of world x = 0 }.
 */
import type { Thing } from './parse'
import { SUN_KELVIN, SURFACE_FILES } from './stars.ts'
import { holeBox, holeLook, type HoleLook } from './blackholes.ts'
import { MICRO_ASPECT, microLook, type MicroLook } from './micro.ts'
import { aspectOf, stormLook, type StormLook } from './storm.ts'
import { cosmicLook, type CosmicLook } from './cosmic.ts'
import { bodyMetres, ringBox, ringLook, type RingLook } from './ring.ts'
import { CRATER_BALL, craterLookIn, type CraterLook } from './crater.ts'
import { icyBox, icyLook, type IcyLook } from './icy.ts'
import { tiltOf } from './galaxy.ts'
import { structureAspect, structureTurn, type StructureKind } from './structure.ts'
import type { GalaxyKind } from './parse.ts'

export const WIDTH = 1080
export const HEIGHT = 1920
export const FPS = 30
/**
 * The ground line sits this far down the screen; below it is ground - and the big caption.
 * 64%, not the old 80%: at 80% the caption ran down to 96% of the height, under YouTube's own
 * title, channel name and music line, which cover roughly the bottom fifth of a Short. At 64%
 * the caption's last line ends about 78% down (1490 px at the default label size).
 */
export const GROUND_Y = Math.round(HEIGHT * 0.64)
/**
 * The big caption (name, size, comparison) is fixed to the SCREEN here, whatever the layout:
 * it starts just under where the ground line is, and scales with the label size.
 */
export const captionTop = (fontSize: number) => GROUND_Y + 34 * (fontSize / 46)
/**
 * Centred, an object may reach up to this close to the top of the frame, and down to this
 * close to the caption. Its size on arrival is held inside that room.
 */
const CENTRED_MARGIN = 40

/** A plain rectangle is this wide for its height. */
export const RECT_ASPECT = 0.25
/**
 * The gap between two neighbours, as a share of the SMALLER one's width (rings included).
 * Small things cluster, big ones stand further apart - and the gap stays small enough
 * that the object just left can still be seen beside the one arrived at.
 */
const GAP = 0.35
/** How much of the room above the ground the biggest fills in the final wide shot. */
const END_FILL = 0.88
/** Of the screen width. */
const END_WIDE = 0.9

export type Shape = { url: string; aspect: number }
export type Shapes = Record<string, Shape>
/** assets/textures, keyed by LOWER-CASE file name. `average` paints the flat stand-in. */
export type Texture = { url: string; average: string | null }
export type Textures = Record<string, Texture>

/** What is behind the objects: the plain colour, or one of two pictures of the sky. */
/** 'snow' is drawn in code (src/video/Snow.tsx), not a picture. */
export type Backdrop = 'plain' | 'stars' | 'milkyway' | 'nebula' | 'ember' | 'cobalt' | 'aurora' | 'pillars' | 'crimson' | 'snow' | 'halloween'
export type PictureBackdrop = Exclude<Backdrop, 'plain' | 'snow' | 'halloween'>
/**
 * The pictures, from the same folder as the planet textures: the short names that
 * `npm run fetch-textures` saves, then the names of the set as it downloads by hand.
 */
export const BACKDROP_FILES: Record<PictureBackdrop, string[]> = {
  stars: ['stars.jpg', '2k_stars.jpg'],
  milkyway: ['milkyway.jpg', '8k_stars_milky_way.jpg', '2k_stars_milky_way.jpg'],
  /** Painted background art (scripts/backdrop-art.mjs, 2026-12-08): violet/teal and ember/gold nebulae. */
  nebula: ['nebula-violet.jpg'],
  ember: ['nebula-ember.jpg'],
  cobalt: ['nebula-cobalt.jpg'],
  aurora: ['nebula-aurora.jpg'],
  pillars: ['nebula-pillars.jpg'],
  crimson: ['nebula-crimson.jpg'],
}
export const backdropIn = (textures: Textures, backdrop: Backdrop): Texture | null =>
  backdrop === 'plain' || backdrop === 'snow' || backdrop === 'halloween' ? null : BACKDROP_FILES[backdrop].map((f) => textures[f]).find(Boolean) ?? null

/**
 * What an object is drawn as. `box` is also the fallback for an `image` whose picture is
 * not in assets/objects - the page says which file it looked for.
 */
export type Draw =
  | { kind: 'box' }
  | { kind: 'silhouette'; url: string }
  | { kind: 'sphere' }
  | { kind: 'photo'; url: string }
  /** A textured 3D sphere (sphere3d with its texture found), with its rings if it has them. */
  | { kind: 'globe'; url: string; average: string | null; ring: RingDraw | null }
  /** A star (star3d): self-lit, wearing the Sun's texture recoloured by its temperature (`surface`, null = not found). */
  | { kind: 'star'; kelvin: number; surface: string | null }
  /** A black hole (blackhole): shadow, bent light and a glowing disc, drawn by its own shader. */
  | { kind: 'hole'; look: HoleLook }
  /** Something microscopic (micro): a cell, bacterium, virus, helix, atom or mineral, drawn by its own shader. */
  | { kind: 'micro'; look: MicroLook }
  /** A storm (storm): hurricane, oval, hexagon or funnel, drawn - and kept moving - by its own shader. */
  | { kind: 'storm'; look: StormLook }
  /** Neon line-work (cosmic): burst, wire, web or rings in turn, shimmering and pulsing, by its own shader. */
  | { kind: 'cosmic'; look: CosmicLook }
  /**
   * A ring system (ring): a tilted band with a hole, drawn by its own shader - and the body in its
   * middle if the line names one (`metres` = its true size, or 90% of the hole; `url` null = its
   * texture is not there, drawn as a plain ball).
   */
  | { kind: 'ring'; look: RingLook; body: { metres: number; url: string | null; average: string | null } | null; orbiter?: { url: string | null; average: string | null } | null }
  /** An impact crater seen from above (crater): a lit height map, made once by the engine as a picture. */
  | { kind: 'crater'; look: CraterLook }
  /** An icy moon (icy): a lit height field made once by the engine as a picture; rubble is lumpy, NOT round. */
  | { kind: 'icy'; look: IcyLook }
  /**
   * A galaxy (galaxy), painted from noise by galaxy.ts and tipped towards us: as WIDE as the size
   * (never turned in the picture's plane), as tall as the tilt leaves it. `turn` = seconds per turn.
   */
  | { kind: 'galaxy'; galaxy: GalaxyKind; incl: number; turn: number; palette: number; form: number }
  /**
   * A large-scale structure (structure), painted from points and gas by structure.ts: as WIDE as the size;
   * a wall's box is WALL_ASPECT x as wide as tall. `turn` = seconds per turn in its own plane (0 = still).
   */
  | { kind: 'structure'; structure: StructureKind; turn: number; palette: number }

export type Placed = {
  thing: Thing
  /** World position of the left edge, and size, in metres. */
  x: number
  w: number
  h: number
  /** Extra room kept clear on EACH side (Saturn's rings), in metres. The size stays w. */
  pad: number
  draw: Draw
}

/**
 * Saturn's rings, as multiples of the planet's radius: the C ring's inner edge to the A
 * ring's outer edge (74,658 and 136,775 km over a 60,268 km equatorial radius), which is
 * the span the ring texture covers. Tilted 27 degrees towards the viewer.
 */
export const RING = { inner: 1.24, outer: 2.27, tiltDegrees: 27 }

/**
 * Rings named on a line ("rings:generic-ring.png") with no sizes of their own get these -
 * the brief's defaults. Saturn found WITHOUT a rings: field keeps its measured RING above.
 */
export const RING_DEFAULTS = { inner: 1.2, outer: 2.3, tiltDegrees: 27 }

/** Rings as drawn: the picture, and inner/outer edge in planet radii, tipped `tilt` degrees. */
export type RingDraw = { url: string; inner: number; outer: number; tilt: number; moon?: { url: string | null } }
/**
 * `| orbit` / `| moon:<file>` (2026-11-22): drawn as a RING of orbit-line.png (a thin bright line), so it is laid out,
 * framed and passes behind the planet exactly like rings. NOT to scale - a real moon's orbit is tens of planet radii out.
 * The moon is `moon` x the planet's radius and goes round in `lap` s.
 */
export const ORBIT_DECO = { file: 'orbit-line.png', inner: 1.4, outer: 1.8, tilt: 16, moon: 0.17, lap: 9 }

/**
 * The ring pictures a planet looks for: the one its line names (and that picture's other
 * name), or else - with no rings: field - "saturn-ring.png" / "2k_saturn_ring_alpha.png".
 */
export function ringCandidates(thing: Thing): string[] {
  if (thing.rings) {
    const f = thing.rings.file.toLowerCase()
    const other = f === 'saturn-ring.png' ? '2k_saturn_ring_alpha.png' : f === '2k_saturn_ring_alpha.png' ? 'saturn-ring.png' : null
    return other ? [f, other] : [f]
  }
  const u = thing.slug.replace(/-/g, '_')
  return [`${thing.slug}-ring.png`, `2k_${u}_ring_alpha.png`]
}

export function ringFor(thing: Thing, textures: Textures): Texture | null {
  for (const file of ringCandidates(thing)) {
    const t = textures[file.toLowerCase()]
    if (t) return t
  }
  return null
}

/** The rings to draw round this planet, or null: none asked for, or the picture is not there. */
export function ringOf(thing: Thing, textures: Textures): RingDraw | null {
  if (thing.noRings) return null // `| norings` (2026-11-03): Saturn "without its rings"
  if (thing.orbit) {
    const line = textures[ORBIT_DECO.file]
    if (!line) return null
    const moon = thing.orbit.moon ? textures[thing.orbit.moon.toLowerCase()]?.url ?? null : null
    return { url: line.url, inner: ORBIT_DECO.inner, outer: ORBIT_DECO.outer, tilt: ORBIT_DECO.tilt, moon: { url: moon } }
  }
  const t = ringFor(thing, textures)
  if (!t) return null
  const spec = thing.rings
  const d = spec ? RING_DEFAULTS : RING
  return { url: t.url, inner: spec?.inner ?? d.inner, outer: spec?.outer ?? d.outer, tilt: spec?.tilt ?? d.tiltDegrees }
}

/** Lines whose rings: field names a picture that is not in assets/textures. Drawn without rings. */
export function missingRings(things: Thing[], textures: Textures): Thing[] {
  return things.filter((t) => t.shape === 'sphere3d' && t.rings && !ringFor(t, textures))
}

/**
 * The two names the same picture goes by: what `npm run fetch-textures` saves it as, and
 * what it is called in the set as it downloads by hand. A name not listed here pairs as
 * "jupiter.jpg" <-> "2k_jupiter.jpg". Either one, named on a line, finds the other.
 */
const SAME_PICTURE: [string, string][] = [
  ['venus.jpg', '2k_venus_atmosphere.jpg'],
  ['venus-surface.jpg', '2k_venus_surface.jpg'],
  ['earth.jpg', '2k_earth_daymap.jpg'],
]
function otherName(file: string): string | null {
  const f = file.toLowerCase()
  for (const [short, long] of SAME_PICTURE) {
    if (f === short) return long
    if (f === long) return short
  }
  const m = /^2k_([a-z0-9_]+)\.jpg$/.exec(f)
  if (m) return `${m[1].replace(/_/g, '-')}.jpg`
  const n = /^([a-z0-9-]+)\.jpg$/.exec(f)
  return n ? `2k_${n[1].replace(/-/g, '_')}.jpg` : null
}

/**
 * The files a sphere3d line looks for: the one it names, or else - from the name -
 * "jupiter.jpg" (what fetch-textures saves) and "2k_jupiter.jpg" (the set's own name),
 * plus the other name of whichever it names (so "Earth" finds 2k_earth_daymap.jpg).
 */
export function textureCandidates(thing: Thing): string[] {
  const named = thing.texture ? [thing.texture] : [`${thing.slug}.jpg`]
  const all = [...named, ...named.map(otherName)].filter((f): f is string => !!f)
  return [...new Set(all.map((f) => f.toLowerCase()))]
}

export function textureFor(thing: Thing, textures: Textures): Texture | null {
  for (const file of textureCandidates(thing)) {
    const t = textures[file.toLowerCase()]
    if (t) return t
  }
  return null
}

/** star3d lines when the star surface picture (sun.jpg) is not in assets/textures: plain discs. */
export function starsWithoutSurface(things: Thing[], textures: Textures): Thing[] {
  return SURFACE_FILES.some((f) => textures[f]) ? [] : things.filter((t) => t.shape === 'star3d')
}

/** The texture a ring's body: names, under either of its names. */
export function bodyTexture(file: string, textures: Textures): Texture | null {
  for (const f of [file, otherName(file)]) if (f && textures[f.toLowerCase()]) return textures[f.toLowerCase()]
  return null
}

/** ring lines whose body: picture is not in assets/textures. The body is drawn as a plain ball. */
export function missingBodies(things: Thing[], textures: Textures): Thing[] {
  return things.filter((t) => t.shape === 'ring' && t.ringSystem?.body && !bodyTexture(t.ringSystem.body.file, textures))
}

/** sphere3d lines whose texture is not in assets/textures. They are drawn as a flat circle. */
export function missingTextures(things: Thing[], textures: Textures): Thing[] {
  return things.filter((t) => t.shape === 'sphere3d' && !textureFor(t, textures))
}

function drawFor(thing: Thing, silhouettes: Shapes, photos: Shapes, textures: Textures, holeIndex = 0, onSurface = false, all: Thing[] = [thing], variety = 0): { draw: Draw; aspect: number } {
  if (thing.shape === 'circle') return { draw: { kind: 'sphere' }, aspect: 1 }
  // The k-th galaxy wears the k-th palette (counted like the black holes), so neighbours never match,
  // and the k-th galaxy of its KIND the k-th shape of that kind (two spirals never look alike).
  // The k-th structure wears the k-th palette (counted like the galaxies), so two spheres side by side never match.
  if (thing.shape === 'structure' && thing.structure) {
    return { draw: { kind: 'structure', structure: thing.structure, turn: structureTurn(thing.structure, thing.name), palette: holeIndex }, aspect: structureAspect(thing.structure) }
  }
  if (thing.shape === 'galaxy' && thing.galaxy) {
    const { incl, turn } = tiltOf(thing.galaxy, thing.name)
    const nth = all.filter((t) => t.shape === 'galaxy' && t.galaxy === thing.galaxy && t.order < thing.order).length + variety
    // An elliptical wears radio lobes ONLY when its note says the size is the lobes (Alcyoneus) - on any other galaxy
    // they would read as part of its size. The rest take turns between shells (0) and a jet (2).
    // The NAME counts too (2026-11-23: "Alcyoneus's radio lobes" with a note that never says lobes).
    const form = thing.galaxy !== 'elliptical' ? nth : /lobe/i.test(`${thing.caption ?? ''} ${thing.name}`) ? 1 : nth % 2 ? 2 : 0
    return { draw: { kind: 'galaxy', galaxy: thing.galaxy, incl, turn, palette: holeIndex, form }, aspect: 1 / Math.cos((incl * Math.PI) / 180) }
  }
  if (thing.shape === 'icy') {
    const style = thing.icy ?? 'cratered'
    const box = icyBox(style, thing.metres, thing.axes ?? null)
    return { draw: { kind: 'icy', look: icyLook(style, thing.name, thing.colour, thing.metres, thing.axes ?? null) }, aspect: box.w / box.h }
  }
  if (thing.shape === 'crater') return { draw: { kind: 'crater', look: craterLookIn(thing, all) }, aspect: 1 }
  if (thing.shape === 'blackhole') {
    const look = holeLook(holeIndex, thing.name, thing.colour)
    return { draw: { kind: 'hole', look: thing.noJets ? { ...look, jets: 0 } : thing.jetsOn ? { ...look, jets: 1 } : look }, aspect: 1 }
  }
  // The k-th cosmic object wears the k-th look (counted like the black holes), so neighbours never match.
  if (thing.shape === 'cosmic') return { draw: { kind: 'cosmic', look: cosmicLook(holeIndex, thing.name, thing.colour) }, aspect: 1 }
  if (thing.shape === 'micro') {
    const kind = thing.micro ?? 'cell'
    return { draw: { kind: 'micro', look: microLook(kind, thing.name, thing.colour, holeIndex) }, aspect: MICRO_ASPECT[kind] }
  }
  if (thing.shape === 'storm') {
    const kind = thing.storm ?? 'hurricane'
    const look = stormLook(kind, thing.name, thing.colour, thing.bands, onSurface)
    return { draw: { kind: 'storm', look }, aspect: aspectOf(look) }
  }
  if (thing.shape === 'ring' && thing.ringSystem) {
    const spec = thing.ringSystem
    const t = spec.body ? bodyTexture(spec.body.file, textures) : null
    const body = spec.body ? { metres: bodyMetres(spec, thing.metres), url: t?.url ?? null, average: t?.average ?? null } : null
    const o = spec.orbiter ? bodyTexture(spec.orbiter.file, textures) : null
    const orbiter = spec.orbiter ? { url: o?.url ?? null, average: o?.average ?? null } : null
    return { draw: { kind: 'ring', look: ringLook(spec, thing.name, thing.colour), body, orbiter }, aspect: 1 }
  }
  if (thing.shape === 'star3d') {
    const surface = SURFACE_FILES.map((f) => textures[f]).find(Boolean)?.url ?? null
    return { draw: { kind: 'star', kelvin: thing.kelvin ?? SUN_KELVIN, surface }, aspect: 1 }
  }
  if (thing.shape === 'sphere3d') {
    const t = textureFor(thing, textures)
    const ring = t ? ringOf(thing, textures) : null
    return { draw: t ? { kind: 'globe', url: t.url, average: t.average, ring } : { kind: 'sphere' }, aspect: 1 }
  }
  const photo = thing.shape === 'image' ? photos[thing.slug] : undefined
  if (photo) return { draw: { kind: 'photo', url: photo.url }, aspect: photo.aspect }
  // rect - and an image with no picture, which falls back to exactly what a rect does.
  const sil = silhouettes[thing.slug]
  if (sil) return { draw: { kind: 'silhouette', url: sil.url }, aspect: sil.aspect }
  return { draw: { kind: 'box' }, aspect: RECT_ASPECT }
}

/** Lines that asked for a picture that is not in assets/objects. */
export function missingPhotos(things: Thing[], photos: Shapes): Thing[] {
  return things.filter((t) => t.shape === 'image' && !photos[t.slug])
}

/**
 * Every picture the list asks for that is not on disk, as one sentence each naming the file, the
 * paste line and the stand-in that would be drawn instead. The page refuses to export while
 * this is not empty (2026-10-25: a substitute must never reach a video without saying so).
 */
export function missingPictures(things: Thing[], textures: Textures, photos: Shapes): string[] {
  const at = (t: Thing) => `Line ${t.line} (${t.name})`
  return [
    ...missingTextures(things, textures).map((t) => `${at(t)}: no ${textureCandidates(t).join(' or ')} in assets/textures - it would be a flat circle.`),
    ...missingBodies(things, textures).map((t) => `${at(t)}: the body "${t.ringSystem?.body?.file}" is not in assets/textures - it would be a plain ball.`),
    ...missingRings(things, textures).map((t) => `${at(t)}: the rings picture "${t.rings?.file}" is not in assets/textures - it would have no rings.`),
    ...starsWithoutSurface(things, textures).map((t) => `${at(t)}: stars are drawn with sun.jpg, which is not in assets/textures - it would be a plain disc.`),
    ...missingPhotos(things, photos).map((t) => `${at(t)}: no ${t.slug}.png or ${t.slug}.svg in assets/objects - it would be a rectangle.`),
  ]
}

/**
 * `start` = world x of the row's left edge: 0 going up; going down the SMALLEST sits at 0 (see placeRow).
 * `zoom` = the @zoomfrom body, placed in the SAME world at its true size with its centre on the
 * first object's (the camera dives into its face and lands on that object) - but NOT one of the
 * items, so nothing that walks the row (counter, captions, beats, labels, slides) ever sees it.
 */
export type Row = { items: Placed[]; width: number; start: number; tallest: number; zoom?: Placed | null }

/**
 * The number typed in is the object's BIGGEST measurement. A picture wider than it is tall
 * (a whale, a bus) takes it as its length and lies flat; everything else stands up to it.
 * A sphere is as wide as it is tall, so its diameter is the number.
 */
export function placeRow(things: Thing[], shapes: Shapes, photos: Shapes = {}, textures: Textures = {}, camera?: CloseUpSpacing, zoomFrom: Thing | null = null): Row {
  // Smaller than the @zoomfrom body = standing on its surface (a tornado is then seen from above).
  const row = placeRowItems(things, shapes, photos, textures, camera, zoomFrom ? zoomFrom.metres : 0)
  return zoomFrom ? { ...row, zoom: placeZoomBody(row, zoomFrom, shapes, photos, textures) } : row
}

/**
 * Where the @zoomfrom body sits: centred on the object the zoom lands on (the first one in play
 * order), at its true size. Null when that object is not smaller than the body - a zoom IN from
 * it would be a zoom out (going biggest first, the biggest can outgrow it; the page says so).
 */
function placeZoomBody(row: Row, body: Thing, shapes: Shapes, photos: Shapes, textures: Textures): Placed | null {
  const first = row.items[0]
  if (!first || body.metres <= first.thing.metres) return null
  const { draw } = drawFor(body, shapes, photos, textures)
  const w = body.metres
  return { thing: body, x: centreX(first) - w / 2, w, h: w, pad: draw.kind === 'globe' && draw.ring ? (draw.ring.outer - 1) * (w / 2) : 0, draw }
}

function placeRowItems(things: Thing[], shapes: Shapes, photos: Shapes = {}, textures: Textures = {}, camera?: CloseUpSpacing, surface = 0): Row {
  const variety = camera?.opts?.variety ?? 0
  let holes = variety
  let cosmics = variety
  let galaxies = variety
  let structures = variety
  let comets = variety
  // Descending: biggest first, so everything that walks the row by index (the camera, the
  // slides, captions, counter, beats) goes from the biggest down without knowing it.
  const ordered = isDescending(camera?.opts) ? [...things].sort((a, b) => b.metres - a.metres || a.order - b.order) : things
  const sized = ordered.map((thing) => {
    const { draw, aspect } = drawFor(thing, shapes, photos, textures, thing.shape === 'blackhole' ? holes++ : thing.shape === 'cosmic' ? cosmics++ : thing.shape === 'galaxy' ? galaxies++ : thing.shape === 'structure' ? structures++ : thing.micro === 'comet' ? comets++ : 0, thing.metres < surface, things, variety)
    // A black hole's room is its shadow (2.6x the horizon), the bent light above and below,
    // and its disc out to the sides - the label still says the horizon's size.
    if (draw.kind === 'hole') return { thing, ...holeBox(thing.metres, draw.look), draw }
    // A ring's width IS its outer diameter, whatever the tilt; only its height follows the tilt.
    if (draw.kind === 'ring' && thing.ringSystem) return { thing, ...ringBox(thing.ringSystem, thing.metres), pad: 0, draw }
    // An icy rubble body is drawn with its REAL axes: long x middle, whose mean is the size typed
    // (so its long side is longer than the number, as the real moon's is). Round looks: the size.
    if (draw.kind === 'icy') return { thing, ...icyBox(thing.icy ?? 'cratered', thing.metres, thing.axes ?? null), pad: 0, draw }
    // A storm's size is its WIDTH whatever its shape - a tornado 4.2 km wide stands taller than that.
    const byWidth = aspect > 1 || draw.kind === 'storm' || draw.kind === 'galaxy' || draw.kind === 'structure'
    const w = byWidth ? thing.metres : thing.metres * aspect
    const h = byWidth ? thing.metres / aspect : thing.metres
    // Rings reach 2.27x the radius: that much room is kept clear on each side, or they would
    // cut into the neighbours. The object itself - and its label's size - stays the planet.
    // Room round the size: a planet's rings, or the ball a crater sits on (the size is the crater's rim).
    const pad = draw.kind === 'globe' && draw.ring ? (draw.ring.outer - 1) * (w / 2) : draw.kind === 'crater' ? (CRATER_BALL - 1) * (w / 2) : 0
    return { thing, w, h, pad, draw }
  })
  // Close-up shows ONE object: the gap is widened wherever the neighbour would otherwise
  // still be in the arrival shot of either of the two.
  // Sliding never looks along the row - it only lines up for the last shot, at normal spacing.
  const closeUp = camera && keptInView(camera.opts) === 0 && camera.opts.style !== 'slide'
  const clear = (s: (typeof sized)[number], i: number) => {
    if (!closeUp) return 0
    const fill = i === 0 ? firstFill(camera.opts) : camera.opts.fill
    const scale = aloneScale(s, { ...camera.opts, fill }, camera.fontSize)
    const framed = framedPad(s)
    // From its framed edge to the screen's edge, less the ring it already keeps clear; a
    // little over, so nothing - a star's glow, a ring tip - shows at the very edge.
    return (WIDTH / scale - (s.w + 2 * framed)) / 2 - (s.pad - framed) + CLOSE_UP_CLEAR * WIDTH / scale
  }
  const gap = (i: number) => Math.max(GAP * Math.min(sized[i - 1].w + 2 * sized[i - 1].pad, sized[i].w + 2 * sized[i].pad), clear(sized[i - 1], i - 1), clear(sized[i], i))
  const tallest = Math.max(0, ...sized.map((p) => p.h))
  // One inside the next: every centre at 0, so the camera only ever zooms.
  if (isNested(camera?.opts)) {
    const reach = Math.max(...sized.map((p) => p.w / 2 + p.pad))
    return { items: sized.map((p) => ({ ...p, x: -p.w / 2 })), width: 2 * reach, start: -reach, tallest }
  }
  if (isDescending(camera?.opts)) {
    // Laid out from the RIGHT, the smallest ending at 0: every gap is then added at the size of
    // the small things beside it. Built from the left, an atom after a grain of sand sat 5e-4 m
    // out and shimmered 0.4 px at a 10^12 jump; at 10^14 it was drawn in the wrong place.
    const xs: number[] = []
    let r = 0
    for (let i = sized.length - 1; i >= 0; i--) {
      r -= sized[i].pad + sized[i].w
      xs[i] = r
      r -= sized[i].pad
      if (i > 0) r -= gap(i)
    }
    return { items: sized.map((s, i) => ({ ...s, x: xs[i] })), width: -r, start: r, tallest }
  }
  const items: Placed[] = []
  let x = 0
  sized.forEach((s, i) => {
    if (i > 0) x += gap(i)
    x += s.pad
    items.push({ ...s, x })
    x += s.w + s.pad
  })
  return { items, width: x, start: 0, tallest }
}

export type Camera = { s: number; left: number }

/** What placeRow needs to space a Close-up so no neighbour shows: the camera's size settings. */
export type CloseUpSpacing = { opts: Pick<TourOptions, 'fill' | 'keep' | 'style' | 'direction' | 'nested' | 'firstSame' | 'variety'> & Partial<Stage>; fontSize: number }
/** How far past the screen edge a Close-up neighbour is kept, as a share of the screen width. */
const CLOSE_UP_CLEAR = 0.06

/** A ringed planet is framed as if its rings reached RING_FRAMED radii - see arrivalCamera. */
const framedPad = (p: { w: number; pad: number }) => Math.min(p.pad, ((RING_FRAMED - 1) * p.w) / 2)

/** The zoom that shows `item` on its own: `fill` of the width, or all the room there is. */
export function aloneScale(
  item: { w: number; h: number; pad: number; draw?: { kind: string } }, opts: Pick<TourOptions, 'fill' | 'aimX'> & Partial<Stage>, fontSize = 46,
): number {
  // The info-box look (aimX) parks the object beside a box of facts: a black hole is framed by its WHOLE disc there,
  // or the disc runs under the box (2026-11-21, TON 618). Everywhere else only its framed room, as before.
  const whole = opts.aimX != null && item.draw?.kind === 'hole'
  const outer = item.w + 2 * (whole ? item.pad : framedPad(item))
  const fillH = Math.min(MAX_HEIGHT_FILL, opts.fill * HEIGHT_PER_FILL) * HEIGHT
  // Centred, a tall one also has to stay clear of the top of the frame and of the caption.
  const stage = stageOf(opts)
  const roomH = stage.layout === 'centred' ? Math.min(fillH, centredRoom(stage, fontSize)) : fillH
  return Math.min(roomH / item.h, (opts.fill * WIDTH) / outer)
}

/**
 * Where the objects stand. 'grounded': bottoms on the ground line (buildings, people,
 * mountains). 'centred': every CENTRE on one line `centre` of the way down the frame, so a big
 * one reaches above AND below a small one - it surrounds it (planets, anything in space).
 */
/**
 * `bottom`: the lowest screen y a centred object may reach. Left out: just above the caption under the ground line.
 * With the caption at the top left (Hook.captionPlace) there is nothing under the objects, so they may grow down to
 * BOTTOM_CLEAR - clear of YouTube's own writing (scene.ts sets it).
 */
export type Stage = { layout: 'centred' | 'grounded'; centre: number; bottom?: number }
/** The lowest an object may reach when no caption is under it: above YouTube's title/channel lines (~the bottom fifth). */
export const BOTTOM_CLEAR = Math.round(HEIGHT * 0.84)
export const DEFAULT_STAGE: Stage = { layout: 'centred', centre: 0.42 }

/**
 * Split screen (settings.split): two ordinary videos on one screen, cut by a white `line` across the middle - each
 * with its own hook line, like a normal video (2026-10-30, the user: "treat both these like normal vids just on the
 * same screen"). Each pane is an ordinary scene drawn in a whole 1080x1920 frame with its centre line at half height
 * (`centre`), moved so that line lands on the pane's own `objectY` and clipped to the pane; `half` = the tallest an
 * object may be over 2 (TourOptions.bottom). Pane-relative px: the bottom pane's hook bar hangs `hookY` under the
 * line and its caption `captionGap` under that bar (the bar would cover it); the top pane's hook hangs where the hook
 * panel says (barTop) and its caption sits `captionGap` above the line. The top pane's objects sit a little low (the
 * phone's own top bar), the bottom's a little high (YouTube's writing).
 */
export const SPLIT = { line: 4, half: 240, centre: 0.5, objectY: [490, 480], captionGap: 20, hookY: 14 }
/**
 * The info-box split (settings.split.info; 2026-11-21, measured off An-Ki's "Largest vs Smallest thing in the universe",
 * BS3yJwKma4g, at 1080 wide): the held object's centre `aim` across (theirs 36%), at most `fill` of the width and
 * 2 x `half` px tall (theirs ~490 px in a shorter pane - ours has the room, so bigger), and the box of facts from `boxX`
 * across: a thin white line, then the name, the size, the jump from the one before and the note (theirs: name, Size, Type,
 * a paragraph), `boxW` px wide, centred on the object's line. No background, like theirs.
 */
export const INFO_SPLIT = { aim: 0.36, fill: 0.66, half: 290, boxX: 0.705, boxW: 290 }

export type Pane = { top: number; height: number; objectY: number }
/** Where the two panes and the line are, px of the 1920 frame. */
export function splitPanes(): { panes: [Pane, Pane]; lineTop: number } {
  const height = (HEIGHT - SPLIT.line) / 2
  return {
    panes: [{ top: 0, height, objectY: SPLIT.objectY[0] }, { top: HEIGHT - height, height, objectY: SPLIT.objectY[1] }],
    lineTop: height,
  }
}
/** How far down a pane's whole-frame scene is moved: its centre line onto the pane's objectY. */
export const paneShift = (p: Pane) => p.objectY - HEIGHT * SPLIT.centre

/** An older saved setting has no layout: it gets the default. */
export const stageOf = (o: Partial<Stage>): Stage => ({
  layout: o.layout === 'grounded' ? 'grounded' : 'centred',
  centre: Math.min(0.6, Math.max(0.25, o.centre ?? DEFAULT_STAGE.centre)),
  ...(o.bottom != null ? { bottom: o.bottom } : {}),
})

export const centreY = (stage: Stage) => HEIGHT * stage.centre

/** The screen y of the top of something `height` px tall. */
export function topFor(height: number, stage: Stage): number {
  return stage.layout === 'grounded' ? GROUND_Y - height : centreY(stage) - height / 2
}

/**
 * Centred: the tallest an object may be on screen - twice the SMALLER of the room above the
 * centre line and the room down to the caption, so it never runs into the writing.
 */
export function centredRoom(stage: Stage, fontSize: number, topRoom = CENTRED_MARGIN): number {
  const c = centreY(stage)
  return 2 * Math.max(0, Math.min(c - topRoom, (stage.bottom ?? captionTop(fontSize) - CENTRED_MARGIN) - c))
}

/** Room for the objects in the wide shot, leaving the top for the labels. */
export function roomAbove(fontSize: number, stage: Stage = DEFAULT_STAGE): number {
  const labels = fontSize * 2.6 + 120
  return stage.layout === 'grounded' ? GROUND_Y - labels : centredRoom(stage, fontSize, labels)
}

/** The shot that fits the whole row: the "see the whole line-up" still, and the optional last shot. */
export function wideCamera(row: Row, fontSize: number, stage: Stage = DEFAULT_STAGE): Camera {
  const room = roomAbove(fontSize, stage)
  const s = Math.min((END_FILL * room) / row.tallest, (END_WIDE * WIDTH) / row.width)
  return { s, left: WIDTH / 2 - (row.start + row.width / 2) * s }
}

// ---------------------------------------------------------------------------------------
// The tour: ARRIVE on each object, HOLD, TRAVEL to the next, smallest to biggest
// ---------------------------------------------------------------------------------------

/**
 * Arriving, an object fills `fill` of the screen WIDTH (0.8 by default) or 7/8 of that of
 * the height (70%), whichever it hits first - a vertical frame is only 1080 px across, so
 * a planet is width-limited and a tower height-limited. On its own it sits dead centre.
 */
const HEIGHT_PER_FILL = 0.875
const MAX_HEIGHT_FILL = 0.75
/** With objects kept in view, the kept span may use this much of the width. */
const SPAN_FILL = 0.94
/**
 * Keeping the ones before in view: two similar planets side by side each got under half the
 * width and the tall frame was mostly empty. So when they do not all fit, the camera goes
 * in as far as this share of the close-up size, letting the older ones run off the left
 * edge - but never so far that the one just before shows less than KEEP_PREV_SHOWN of
 * itself. "Everyone in view" (KEEP_ALL) is exempt: seeing them all is its whole point.
 */
const KEEP_MAX_SIZE = 0.85
const KEEP_PREV_SHOWN = 0.4
/**
 * Framing a ringed planet counts its rings only out to this many radii (they really reach
 * RING.outer, 2.27) - counted in full, Saturn arrived at a third of the width, the frame
 * nearly all empty. The ring tips run off the sides instead, which is how Saturn is usually shown.
 */
const RING_FRAMED = 1.3
/**
 * Seconds: a base, plus this much for every doubling in size; clamped. Then / speed. The
 * cap is 7 s, not less: an ant to Everest is 20 doublings, and squeezed into 4 s that was
 * a 42%-a-frame blur.
 */
const TRAVEL = { base: 0.8, perDoubling: 1.2, min: 0.8, max: 7 }
/** The optional last shot: a pull-back to everything, then a moment still. */
const FINAL = { move: 2.2, still: 0.8, minPx: 3 }
/** The pull-back's length for this tour, and the one an option asks for (held to 1-10 s). */
const moveOf = (tour: Pick<Tour, 'finalMove'>) => tour.finalMove ?? FINAL.move
const finalMoveFor = (opts: Pick<TourOptions, 'finalMove'>) => (opts.finalMove == null ? FINAL.move : Math.min(10, Math.max(1, opts.finalMove)))
/** On arrival: the caption fades in, the size counts up; leaving, it fades out. */
export const CAPTION = { fadeIn: 0.35, count: 0.9, fadeOut: 0.3 }
/**
 * The first object's ENTRANCE. 2026-10-01, the user's call: it SLIDES IN FROM THE RIGHT (first
 * built from the left, then turned round the same day) and takes
 * about 2 s to settle - fast off the edge, braking all the way (ease-out, power `power`), never
 * past its place. (Before: a fade-and-grow on the spot, which read as "appearing from the back";
 * before that, a quick fly-in from the left whose overshoot and settle-back, and the blur and
 * streak it set off, read as messy - so this one has no overshoot and sets off no effects.)
 * Only the object moves into its own arrival shot; the sky stays still. With Instant start the
 * video begins `instantSkip` frames in, so frame 1 already shows it coming on - never empty.
 */
export const ENTRANCE = { frames: 60, power: 4, instantSkip: 2 }
/** The first object arrives at least this big (of the width), and centred. */
export const FIRST_FILL = 0.8
/** The fill the first object arrives at: FIRST_FILL at least, unless `firstSame` (the Mirror floor) keeps it like the rest. */
const firstFill = (o: Pick<TourOptions, 'fill' | 'firstSame'>) => (o.firstSame ? o.fill : Math.max(o.fill, FIRST_FILL))
/** The first caption waits this long after the entrance, then fades in over `fade` while rising `rise` px. */
export const FIRST_CAPTION = { delay: 0.12, fade: 0.3, rise: 36 }
/** The sneak peek: the biggest object, alone, for `seconds`; its last `fadeOut` sinks to the sky. */
export const PEEK = { seconds: 0.7, fadeOut: 0.2 }
/** The punch-in: the camera pushes in `zoom` (5%) over `seconds` as the first object settles, and stays there. */
export const PUNCH = { zoom: 0.05, seconds: 0.12 }
/**
 * The idle drift during a hold, at drift 20 (the default): a push-in of 0.25% a second around
 * the object and a sideways slide of 2 px a second, alternating left and right from one hold
 * to the next. A 2 s hold on an 864 px planet: about 4 px bigger, 4 px across - never frozen,
 * never seen to move. Scales with the setting (100 = five times that).
 */
const DRIFT = { per: 20, zoomPerSecond: 0.0025, pxPerSecond: 2 }

export type TourOptions = {
  /**
   * Where the looks handed out IN TURN start for this video (2026-10-24, the user: "change the textures around a bit
   * so we don't have the same ones every vid"): black holes, cosmic shapes, galaxies (palette and shape), stars and
   * plain spheres all begin `variety` steps along their lists. From the banner (scene.ts `varietyOf`), so each video
   * differs by itself and the page and the export agree. Neighbours still never match. Left out = 0 = as before.
   */
  variety?: number
  /**
   * The first object arrives at `fill` like every other, not at least FIRST_FILL (the Mirror floor, 2026-10-18:
   * as An-Ki's, and a first object 80% wide put its label above it under the white bars). Left out = FIRST_FILL.
   */
  firstSame?: boolean
  /**
   * 'One inside the next' (settings.layout 'nested', 2026-10-14, like An-Ki's universe Short): every
   * object on ONE centre, so a move is a pure zoom; only the one held shows, the one left shrinks to
   * a dot and dissolves while the next comes in round it (`nestedAlpha`). Travel style only.
   */
  nested?: boolean
  hold: number
  speed: number
  finalShot: boolean
  /** How much of the frame an object fills on arrival (of the width), 0.3-0.9. */
  fill: number
  /** How many of the objects before it stay in the shot on arrival: 0, 1, 2 ... 99 = all. */
  keep: number
  /** Hook: the video starts ON the first object's entrance. Off: `openingHold` seconds of empty sky first. */
  instantStart: boolean
  openingHold: number
  /** Hook: the biggest object for PEEK.seconds before anything else. */
  peek: boolean
  /** Hook: a quick 5% push-in as the first object settles. */
  punch: boolean
  /** The slow drift during holds: 0 = still, 20 = the default, 100 = the most. */
  drift: number
  /**
   * 'static' = frame 0 already shows the first object at its arrival size, centred, its caption
   * written in full; nothing moves until its hold is over (no entrance, empty sky, peek, punch
   * or drift on that first hold). 'flyin' = the slide-in entrance as before. Leaving it out is
   * 'flyin', so the verify scripts and their snapshots are unchanged; the APP's default is
   * 'static' (DEFAULT_HOOK.opening). A @zoomfrom line is its own opening and beats both.
   */
  opening?: Opening
  /**
   * HOW the objects come on: 'travel' = the camera moves along the laid-out row (the original);
   * 'slide' = each object slides in from the right and stops dead centre, the one before sliding
   * out to the left (see "The slide" below). Older settings have none: 'travel'.
   */
  style?: MoveStyle
  /** Slide: seconds a slide takes, seconds held once settled. */
  slideSeconds?: number
  slideHold?: number
  /** Slide: the ease-out's power - 2 gentle, 4 (quartic) the default, 6 the hardest stop. */
  slideEase?: number
  /** Slide: the one before stays parked at the left edge (on), or leaves completely (off). */
  keepPrevious?: boolean
  /** Slide: seconds of empty sky before the first slide (left out = SLIDE.empty). */
  slideEmpty?: number
  /**
   * Slide: where across the frame (share of the width) the held object's centre stops - 0.5 = dead centre (left out).
   * The info-box split (2026-11-21, copied from An-Ki's "Largest vs Smallest thing in the universe" BS3yJwKma4g) parks
   * it left of centre so a box of facts fits on its right. The last wide shot is still centred.
   */
  aimX?: number
  /** Slide: a parked black hole keeps room for its WHOLE disc, so it never lies over the object beside it (left out: discs may overlap). */
  apart?: boolean
  /** Slide: false = the camera stands still while an object is held (no slow zoom towards the next). Left out = as before. */
  holdZoom?: boolean
  /**
   * Slide only: a SWITCH (the next slide) starts exactly at each of these seconds (2026-11-22, the drop's beam - the user:
   * "make it so there is a switch every time you want to make a line"). The last object to have arrived by then is held until
   * that moment (longer or shorter than the others, never under SWITCH_MIN_HOLD), and everything after moves with it. Left out =
   * as before.
   */
  switchAt?: number[]
  /** Slide only: slides STARTING at or after `at` take `seconds` instead of slideSeconds (2026-11-22: faster after the drop). */
  slideAfter?: { at: number; seconds: number }
  /**
   * Slides going DOWN only (2026-11-22, the universe-to-atom video, the user: "don't make the movements relative to size ...
   * not on every jump such a crazy zoom"): a jump is SEEN to zoom at most this many times. The one leaving grows by that
   * much as it goes, the new one comes in that much smaller than its place and grows into it - each on its OWN camera,
   * so the two are not at one scale during the move, but every object still lands at its own size and the last pull-back
   * is true. Left out (or 0) = the true jump, exactly as before.
   */
  slideCap?: number
  /**
   * 'ascending' (smallest first, the camera pulls back - the original) or 'descending' (biggest
   * first, the camera pushes in to ever smaller things). Older settings have none: ascending.
   */
  direction?: Direction
  /**
   * The @zoomfrom opening (only when the paste has that line): seconds on the body before the
   * zoom, how long the zoom takes x this (1 = ZOOM's own pace, worked out from the distance), and
   * whether the body comes back for the last shot. Older settings have none: the defaults.
   */
  zoomHold?: number
  zoomPace?: number
  zoomBack?: boolean
  /** The body's name and size written under it in the opening. Off when the video is about what is ON it. */
  zoomCaption?: boolean
  /**
   * Seconds ADDED to the first object's hold (the hook gets longer to land), and the LAST
   * object's own hold in seconds (the end gets room). Left out: every hold the same, as before.
   * In the slide style the rest hold `slideHold`, in the travel `hold`.
   */
  firstExtra?: number
  lastHold?: number | null
  /** Seconds the last shot's pull-back to the whole row takes. Left out: FINAL.move (2.2). */
  finalMove?: number | null
  /**
   * The @zoomfrom body stays on screen from frame 0 to the last frame and never fades - not
   * after the first object too big to fit on it, not in the last shot. Left out: it fades (bodyWindow).
   */
  keepBody?: boolean
  /**
   * BEAT SYNC (stage 3): the second each object ARRIVES, by row order (the beat grid turned into
   * seconds by beatSeconds). Arrivals are the ordinary ones - the end of the entrance (the zoom
   * dive with a @zoomfrom line) and of every travel - only their lengths change: a travel keeps its
   * own length where the gap allows and the hold before it takes the rest, never under
   * BEAT_HOLD_SHARE of the gap. Travel style only. Left out / null: the tour's own timing.
   */
  arriveAt?: number[] | null
  /** With arriveAt: the video ends at this second (the last hold takes up the difference). */
  endAt?: number | null
  /**
   * With arriveAt and endAt: the second the last shot's pull-back STARTS and how long it takes (finalMove),
   * both on beats - the last object holds until then, the pull-back lands on a beat, and the still runs to
   * endAt. Left out: the pull-back gives way to the last hold as before.
   */
  pullAt?: number | null
  /**
   * With arriveAt: every hold is this long (s) and each travel takes the REST of its gap (never under
   * BEAT_TRAVEL_SHARE of it), so a jump given more beats is seen to take longer. Left out: as before.
   */
  beatHold?: number | null
  /**
   * The FIRST object's own hold (s), instead of the usual one (with beatHold too). Set to 0 for a video's
   * second part (settings.secondPart): its opener is the first part's last object, already held there. Left out: as before.
   */
  firstHold?: number | null
  /**
   * The SNAP move (2026-10-25, copied from An-Ki's "How Big is the Outerverse" Short, used by a video's second
   * part): the one being left whips away fast, the middle of the move passes while nothing is on screen, and the
   * next decelerates into place - instead of the smooth speed-up/slow-down (`ease`). See `snapEase`. Left out: smooth.
   */
  snap?: boolean
  /** A pair's move (scene.ts pairsOf): each of the two objects on its own measured camera (pairCameras). */
  pairMove?: boolean
  /** Seconds the pair's move starts later than measured (settings.pairs.hold). */
  pairDelay?: number
} & Stage
export type MoveStyle = 'travel' | 'slide'
export type Opening = 'static' | 'flyin' | 'flyleft'
export type Direction = 'ascending' | 'descending'
export const isDescending = (o?: { direction?: Direction }) => o?.direction === 'descending'
/**
 * How many before stay in view. Going DOWN always none (Close-up): the ones before are the
 * bigger ones, and kept beside the new one - measured - Everest covered 75% of the picture
 * next to the ant, and fitting them all in would leave the new one a dot.
 */
export const keptInView = (o: Pick<TourOptions, 'keep' | 'direction'>) => (isDescending(o) ? 0 : Math.max(0, Math.round(o.keep)))
export const DEFAULT_TOUR: TourOptions = {
  hold: 2, speed: 1, finalShot: true, fill: 0.8, keep: 0, instantStart: true, openingHold: 0.8, peek: false, punch: false, drift: 20, ...DEFAULT_STAGE,
  style: 'travel', slideSeconds: 1, slideHold: 1.5, slideEase: 4, keepPrevious: true,
}
export const KEEP_ALL = 99

/**
 * The legs of the tour, back to back. An ARRIVAL is the end of an 'entrance' or a 'travel' -
 * the entrance is an ordinary arrival, so anything that times arrivals (beats) treats it like
 * the rest. `from` is how far into the entrance the leg begins (Instant start skips a little).
 */
export type Leg =
  | { kind: 'peek'; start: number; end: number }
  | { kind: 'empty'; start: number; end: number }
  | { kind: 'entrance'; from: number; start: number; end: number }
  | { kind: 'hold'; index: number; start: number; end: number }
  | { kind: 'travel'; from: number; to: number; start: number; end: number }
  | { kind: 'final'; start: number; end: number }

export type Tour = {
  legs: Leg[]
  /** Seconds the last shot's pull-back takes (see TourOptions.finalMove); missing = FINAL.move. */
  finalMove?: number
  /** The arrival shot on each object. */
  cams: Camera[]
  /** The sneak peek: which object (the biggest) and the shot on it alone - or null, no peek. */
  peek: { index: number; cam: Camera } | null
  /** The punch-in is on. */
  punch: boolean
  /** Where the camera has drifted to by the END of each hold - the travel after it starts there. */
  leaving: Camera[]
  /** The drift setting, carried so tourCamera can drift the holds (and the last still). */
  drift: number
  wide: Camera
  /** Seconds. */
  total: number
  /** The last wide shot is in, but the smallest is under FINAL.minPx there - too small to see. */
  finalTiny: boolean
  /** 'travel', or 'slide' with what the slide needs (see "The slide"). */
  style: MoveStyle
  /** Biggest to smallest: a travel keeps the one it is GOING TO in view, not the one it leaves. */
  down?: boolean
  slide: SlidePlan | null
  /** The @zoomfrom opening, or null (no such line, or it could not apply). */
  zoom?: ZoomPlan | null
  /** The static opening: the first hold starts at 0 and its camera never moves (see TourOptions.opening). */
  still?: boolean
  /** The 'flyleft' opening: the first object slides in from the LEFT edge instead of the right. */
  fromLeft?: boolean
  /** Travels use snapEase instead of ease (TourOptions.snap). */
  snap?: boolean
  /** See TourOptions.pairMove. */
  pairMove?: boolean
  /** Seconds the pair's move starts later than measured (settings.pairs.hold). */
  pairDelay?: number
}

/**
 * The zoom-in opening. The video opens on the body alone (`cam`) for `hold` seconds, then dives
 * into its face for `seconds`, landing on the first object's own arrival shot. `coverAt` is how
 * far into the zoom (0-1, log scale) the body fills the whole picture. It does NOT fade in the dive:
 * the first object lands on its surface, and it stays behind everything that fits on it (bodyWindow).
 * `target` is the place on it the dive lands on.
 */
export type ZoomPlan = {
  cam: Camera; hold: number; seconds: number; doublings: number; coverAt: number; back: boolean
  /** Never fades: on screen from frame 0 to the end (TourOptions.keepBody). Implies `back`. */
  keep: boolean
  /** Its name and size written under it in the opening (zoomCaption). */
  caption: boolean
  target: { lat: number; lon: number }
  /**
   * The opening is ALWAYS framed centred, whatever the layout (the user's call: it should look the
   * same every time): the body's centre sits `from` of the way down the frame, and over the dive
   * that line moves to `to` - where the first object's centre is on its own arrival shot - so in
   * the grounded layout it still lands standing on the ground. Centred, the two are the same.
   */
  from: number; to: number
}

/**
 * The zoom's length is worked out from how far it goes, like a travel: `base` + `perDoubling`
 * for every doubling of the camera, held to min-max, then times the user's pace. Earth to a city
 * (10 doublings) ~2 s, Earth to a 640 km hurricane 1.2 s, Earth to an ant (31) ~5 s.
 */
export const ZOOM = { base: 0.6, perDoubling: 0.14, min: 1.2, max: 8, hold: 1.5 }

/**
 * The body turns once in this many seconds during the hold and the last shot, and NOT during the
 * dive: a globe 10^6 px across turning would sweep the ground past at 10^5 px a second. The
 * clouds drift on top, one extra turn in `cloudSeconds`.
 */
export const BODY_SPIN = { turnSeconds: 30, cloudSeconds: 600 }

/**
 * Where on the body the dive lands - turned and tipped to face the camera as the dive starts.
 * Picked for the first object: a hurricane over the Gulf of Mexico (Katrina's way in), anything
 * else in Tornado Alley, on land. Degrees; on a body that is not Earth it is just a place.
 */
export function diveTarget(first: Thing): { lat: number; lon: number } {
  if (first.storm === 'hurricane' || first.storm === 'oval') return { lat: 26, lon: -88 }
  return { lat: 35.5, lon: -97.5 }
}

/**
 * The turn (about the axis) and tilt (towards the viewer) that put `target` dead centre - for
 * three's SphereGeometry mapping (u = longitude from -180, x = -cos(phi) sin(theta), z = sin(phi) sin(theta)):
 * turn = pi/2 - phi brings it round to face the camera, tilt = its latitude tips it up to the middle.
 */
export function facing(target: { lat: number; lon: number }): { turn: number; tilt: number } {
  const phi = ((target.lon + 180) / 360) * 2 * Math.PI
  return { turn: Math.PI / 2 - phi, tilt: (target.lat * Math.PI) / 180 }
}

/** The body's turn, tilt and cloud drift at a moment: turning up to the dive, frozen through it, turning again after. */
export function zoomSpin(row: Row, tour: Tour, t: number): { turn: number; tilt: number; cloud: number } {
  const z = tour.zoom
  if (!z) return { turn: 0, tilt: 0, cloud: 0 }
  const dive = tour.legs.find((l) => l.kind === 'entrance')!
  const { turn, tilt } = facing(z.target)
  const w = (2 * Math.PI) / BODY_SPIN.turnSeconds
  const clouds = (2 * Math.PI) / BODY_SPIN.cloudSeconds
  // Still from the dive until it has gone: the objects on it must not be carried away.
  const gone = bodyWindow(row, tour).fadeEnd
  const since = t < dive.start ? t - dive.start : t > gone ? t - gone : 0
  return { turn: turn + w * since, tilt, cloud: clouds * Math.min(t, dive.start) }
}

/** How far a disc on screen covers the picture: 1 = it just reaches the farthest corner. */
export function coverOf(box: OnScreen): number {
  const cx = box.left + box.width / 2
  const cy = box.top + box.height / 2
  const far = Math.max(...[[0, 0], [WIDTH, 0], [0, HEIGHT], [WIDTH, HEIGHT]].map(([x, y]) => Math.hypot(x - cx, y - cy)))
  return box.width / 2 / far
}

/** The camera partway (log progress p, 0-1) from the shot on the body to the first arrival. */
function zoomAt(from: Camera, to: Camera, anchor: number, p: number): Camera {
  return between(from, to, anchor, p)
}

/** The zoom plan for a row - or null when there is no body, or it is switched to nothing. */
function planZoom(row: Row, opts: TourOptions, fontSize: number, arrive: Camera): ZoomPlan | null {
  const body = row.zoom
  if (!body || !row.items.length) return null
  const own = stageOf(opts)
  const first = row.items[0]
  const landed = onScreen(first, arrive, own)
  const from = own.layout === 'centred' ? own.centre : DEFAULT_STAGE.centre
  const to = own.layout === 'centred' ? own.centre : (landed.top + landed.height / 2) / HEIGHT
  const a = aloneScale(body, { ...opts, layout: 'centred', centre: from, fill: Math.max(opts.fill, FIRST_FILL) }, fontSize)
  const cam = { s: a, left: WIDTH / 2 - centreX(body) * a }
  const doublings = Math.log2(arrive.s / cam.s)
  const pace = clampTo(opts.zoomPace ?? 1, 0.25, 4)
  const seconds = clampTo(ZOOM.base + ZOOM.perDoubling * doublings, ZOOM.min, ZOOM.max) * pace
  // Where along the zoom the body covers the picture - sampled on the zoom's own path.
  const anchor = centreX(first)
  let coverAt = -1
  for (let i = 0; i <= 400 && coverAt < 0; i++) {
    const p = i / 400
    if (coverOf(onScreen(body, zoomAt(cam, arrive, anchor, p), lineAt(from, to, p))) >= 1) coverAt = p
  }
  if (coverAt < 0) coverAt = 1
  return {
    cam, hold: clampTo(opts.zoomHold ?? ZOOM.hold, 0, 6), seconds, doublings, coverAt,
    back: opts.zoomBack !== false || !!opts.keepBody, keep: !!opts.keepBody, caption: opts.zoomCaption !== false, from, to, target: diveTarget(first.thing),
  }
}

/** The opening's centred line partway (log progress p) through the dive. Not held to 25-60%: `to` is wherever the object lands. */
const lineAt = (from: number, to: number, p: number): Stage => ({ layout: 'centred', centre: from + (to - from) * clampTo(p, 0, 1) })

/**
 * How everything is placed up and down during the zoom opening - centred on the moving line -
 * or null outside it (then the layout's own stage holds).
 */
export function openingStage(row: Row, tour: Tour, t: number): Stage | null {
  const z = tour.zoom
  if (!z || !row.zoom) return null
  const leg = legAt(tour, t)
  if (leg.kind !== 'empty' && leg.kind !== 'entrance') return null
  const cam = zoomCamera(row, tour, t)
  return lineAt(z.from, z.to, Math.log(cam.s / z.cam.s) / Math.log(tour.cams[0].s / z.cam.s))
}

/** The row as the last wide shot sees it: with the body in it, when it comes back. */
function rowForWide(row: Row, zoom: ZoomPlan | null): Row {
  const body = row.zoom
  if (!zoom || !zoom.back || !body) return row
  const start = Math.min(row.start, body.x - body.pad)
  const end = Math.max(row.start + row.width, body.x + body.w + body.pad)
  return { ...row, start, width: end - start, tallest: Math.max(row.tallest, body.h) }
}

/** The camera through the zoom opening: the slow drift on the body, then the dive. */
function zoomCamera(row: Row, tour: Tour, t: number): Camera {
  const z = tour.zoom!
  const anchor = centreX(row.items[0])
  const leg = legAt(tour, t)
  const held0 = (age: number) => drifted(z.cam, anchor, age, 1, tour.drift)
  if (leg.kind === 'empty') return held0(t - leg.start)
  const u = clampTo((t - leg.start) / Math.max(1e-9, leg.end - leg.start), 0, 1)
  return zoomAt(held0(z.hold), tour.cams[0], anchor, ease(u))
}

/**
 * The body at a moment: the camera on it and how strongly it shows (0-1) - or null when it is
 * not drawn at all. In the opening it fades from where it covers the picture to where it is
 * gone, in LOG progress (on a 31-doubling zoom to an ant the colour of its face lingers, fading,
 * until the ant can be seen); in the last shot it fades back in, when switched on.
 */
/**
 * How long the body stays: behind every object that FITS on it (the user, 2026-10-04: "display the
 * tornadoes on it until they are too big to fit"). It stays through the hold of the first object
 * that does not fit - so that one is seen beside it - and fades over the first 60% of the move after.
 * Every object fits (or the move after is the last shot, with the body asked back): it never goes.
 */
export function bodyWindow(row: Row, tour: Tour): { holdEnd: number; fadeEnd: number } {
  const never = { holdEnd: Infinity, fadeEnd: Infinity }
  const body = row.zoom
  if (!body || !tour.zoom) return never
  const j = row.items.findIndex((p) => p.thing.metres >= body.thing.metres)
  if (j < 0) return never
  const at = tour.legs.findIndex((l) => l.kind === 'hold' && l.index === j)
  const next = tour.legs[at + 1]
  if (tour.zoom.keep || at < 0 || !next || (next.kind === 'final' && tour.zoom.back)) return never
  return { holdEnd: tour.legs[at].end, fadeEnd: next.start + BODY_FADE * (next.end - next.start) }
}
/** The share of the move after the first too-big object over which the body fades out. */
const BODY_FADE = 0.6

/**
 * The body at a moment: the camera on it, how strongly it shows (0-1) and the stage it is placed
 * on - or null when it is not drawn. Through the opening and the tour it is fully there, centred on
 * the line the dive landed on (`to`), so it never jumps; it fades out after the first object too big
 * to fit on it; in the last shot it comes back (at the layout's own stage) when switched on.
 */
export function zoomBodyAt(row: Row, tour: Tour, t: number): { cam: Camera; alpha: number; stage: Stage | null } | null {
  const z = tour.zoom
  if (!z || !row.zoom) return null
  const leg = legAt(tour, t)
  const landed = lineAt(z.from, z.to, 1)
  if (leg.kind === 'empty' || leg.kind === 'entrance') return { cam: zoomCamera(row, tour, t), alpha: 1, stage: null }
  const { holdEnd, fadeEnd } = bodyWindow(row, tour)
  const camNow = () => (tour.style === 'slide' ? camerasAt(row, tour, t)[leadAt(tour, t)] : tourCamera(row, tour, t))
  if (t < fadeEnd) {
    const alpha = t <= holdEnd ? 1 : 1 - smooth01(clampTo((t - holdEnd) / Math.max(1e-9, fadeEnd - holdEnd), 0, 1))
    if (leg.kind === 'final' && tour.style === 'slide') {
      const s = Math.exp(slideZoom(tour, t))
      return { cam: { s, left: WIDTH / 2 - (row.start + row.width / 2) * s }, alpha, stage: landed }
    }
    return alpha > 0.002 ? { cam: camNow(), alpha, stage: landed } : null
  }
  if (leg.kind === 'final' && z.back) {
    const u = (t - leg.start) / moveOf(tour)
    const alpha = smooth01(clampTo((u - 0.15) / 0.7, 0, 1))
    if (alpha <= 0.002) return null
    if (tour.style === 'slide') {
      // The objects line up round the middle of the row; the body takes its place in that line.
      const s = Math.exp(slideZoom(tour, t))
      return { cam: { s, left: WIDTH / 2 - (row.start + row.width / 2) * s }, alpha, stage: null }
    }
    return { cam: tourCamera(row, tour, t), alpha, stage: null }
  }
  return null
}

/** The body's caption in the opening: like the first object's - waits, rises in, counts up - and gone as the zoom starts. */
export function zoomCaptionAt(tour: Tour, t: number): { opacity: number; count: number; rise: number } | null {
  if (!tour.zoom || !tour.zoom.caption) return null
  const leg = legAt(tour, t)
  if (leg.kind !== 'empty' && leg.kind !== 'entrance') return null
  const hold = tour.legs.find((l) => l.kind === 'empty')!
  const since = t - hold.start - FIRST_CAPTION.delay
  if (since < 0) return null
  const e = easeOut(since / FIRST_CAPTION.fade)
  const out = leg.kind === 'entrance' ? Math.max(0, 1 - (t - leg.start) / CAPTION.fadeOut) : 1
  if (e * out <= 0.01) return null
  return { opacity: e * out, count: easeOut(since / CAPTION.count), rise: FIRST_CAPTION.rise * (1 - e) }
}

/**
 * The shot on arriving at item `i`. With `keep` > 0 the camera also fits the objects before
 * it (the last `keep`, or all of them) - so the comparison stays in the picture - which
 * means the new one comes out SMALLER than `fill` whenever they would not all fit.
 */
export function arrivalCamera(
  row: Row, i: number, opts: Pick<TourOptions, 'fill' | 'keep' | 'direction' | 'keepBody'> & Partial<Stage> = DEFAULT_TOUR, fontSize = 46,
): Camera {
  const item = row.items[i]
  const alone = aloneScale(item, opts, fontSize)
  const keep = keptInView(opts)
  const first = row.items[Math.max(0, i - keep)]
  if (first === item) {
    // On its own it is dead centre, right over the caption (2026-09-30: the old 3/4-of-the-
    // spare-to-the-left put it off to one side, with the one before showing beside it).
    return { s: alone, left: WIDTH / 2 - (item.x + item.w / 2) * alone }
  }
  // Keeping the @zoomfrom body on screen with everyone in view: once something too big to sit on
  // it arrives, the body is counted in the span too - otherwise it hung half off the left edge.
  const body = opts.keepBody && keep >= KEEP_ALL && row.zoom && item.thing.metres >= row.zoom.thing.metres ? row.zoom : null
  const from = Math.min(first.x - framedPad(first), body ? body.x : Infinity)
  const right = item.x + item.w + framedPad(item)
  const span = right - from
  const fitsAll = (SPAN_FILL * WIDTH) / span
  // Right-aligned, the one just before shows KEEP_PREV_SHOWN of itself at this zoom.
  const prev = row.items[i - 1]
  const prevShown = (WIDTH * (1 + SPAN_FILL)) / 2 / (right - (prev.x + prev.w) + KEEP_PREV_SHOWN * prev.w)
  const s = Math.min(alone, keep >= KEEP_ALL ? fitsAll : Math.max(fitsAll, Math.min(alone * KEEP_MAX_SIZE, prevShown)))
  // The kept span, centred - or, when it does not fit, the new one's right edge at the
  // margin and the older ones running off the left.
  if (s <= fitsAll + 1e-12) return { s, left: (WIDTH - span * s) / 2 - from * s }
  return { s, left: WIDTH * (1 + SPAN_FILL) / 2 - right * s }
}

/**
 * Longer for a bigger jump, on a log scale so the biggest do not run absurdly long. The size
 * of the jump either way: ten times smaller takes as long as ten times bigger.
 */
export function travelSeconds(a: Placed, b: Placed, speed: number): number {
  const doublings = Math.abs(Math.log2(b.thing.metres / a.thing.metres))
  const t = Math.min(TRAVEL.max, Math.max(TRAVEL.min, TRAVEL.base + TRAVEL.perDoubling * doublings))
  return t / Math.max(0.25, speed)
}

/**
 * Would the smallest still be visible in the wide shot? (Only said, never a reason to drop it.) Its BIGGEST side is what counts:
 * a person 3 px tall is still a person, even though they are under a pixel wide.
 */
function finalFits(row: Row, wide: Camera): boolean {
  // The smallest - first going up, last going down.
  const small = row.items.reduce((a, p) => (p.thing.metres < a.thing.metres ? p : a), row.items[0])
  return Math.max(small.w, small.h) * wide.s >= FINAL.minPx
}

/**
 * The whole path. `stretchTo` (seconds) makes the video at least that long by giving every
 * hold an equal share of the extra - so a narration longer than the tour is never cut off.
 */
export function planTour(row: Row, opts: TourOptions, fontSize: number, stretchTo = 0): Tour {
  if (opts.style === 'slide') return planSlide(row, opts, fontSize, stretchTo)
  const n = row.items.length
  const cams = row.items.map((_, i) => arrivalCamera(row, i, opts, fontSize))
  if (n) {
    // The first shot is the hook: at least FIRST_FILL of the width, and dead centre.
    const c = arrivalCamera(row, 0, { ...opts, keep: 0, fill: firstFill(opts) }, fontSize)
    cams[0] = { s: c.s, left: WIDTH / 2 - centreX(row.items[0]) * c.s }
  }
  let zoom = n ? planZoom(row, opts, fontSize, cams[0]) : null
  const wide = wideCamera(rowForWide(row, zoom), fontSize, stageOf(opts))
  const travels = row.items.slice(1).map((b, i) => travelSeconds(row.items[i], b, opts.speed))
  // Beat sync: the dive lands on the first beat asked for - the hold on the body keeps its own
  // length where it can, the dive takes the rest (the zoom IS the build-up to the first arrival).
  const beatsAt = arrivalsFor(opts, n)
  if (beatsAt && zoom) {
    const hold = Math.min(zoom.hold, Math.max(0, beatsAt[0] - ZOOM.min))
    zoom = { ...zoom, hold, seconds: Math.max(1 / FPS, beatsAt[0] - hold) }
  }
  const wantFinal = opts.finalShot && n > 1
  // Kept even when the smallest shrinks to nothing: that IS the point - the viewer sees how
  // big the difference is. The page only says so.
  const withFinal = wantFinal
  // The static opening: no empty sky, no peek, a zero-length entrance (still an ARRIVAL at 0, for beats).
  const still = !zoom && n > 0 && opts.opening === 'static'
  const instant = opts.instantStart !== false
  const openHold = instant || still ? 0 : Math.max(0, opts.openingHold ?? DEFAULT_TOUR.openingHold)
  // Where the video is going: the biggest going up, the smallest going down (found by size,
  // not simply taken as the last).
  const down = isDescending(opts)
  const big = row.items.reduce((b, p, i) => ((down ? p.thing.metres < row.items[b].thing.metres : p.thing.metres > row.items[b].thing.metres) ? i : b), 0)
  // With a zoom-in opening the body IS what frame 1 shows: no peek, no empty sky first.
  const peek = !zoom && !still && opts.peek && n > 1 && big !== 0 ? { index: big, cam: arrivalCamera(row, big, { ...opts, keep: 0 }, fontSize) } : null
  // After a peek the entrance plays whole: the peek, not the entrance, is what frame 1 shows.
  const from = still ? 1 : instant && !peek && !zoom ? ENTRANCE.instantSkip / ENTRANCE.frames : 0
  // The zoom is the entrance: the body held (an 'empty' leg - nothing of the list's own is
  // there yet), then the dive, whose end is the first ARRIVAL like any other (beats, shake, counter).
  const entrance = zoom ? zoom.seconds : ((1 - from) * ENTRANCE.frames) / FPS
  const opening = (zoom ? zoom.hold : openHold + (peek ? PEEK.seconds : 0)) + entrance
  let finalMove = finalMoveFor(opts)
  // Beat sync with a set end: the pull-back gives way first (down to 1 s), so the last object
  // keeps its own hold and its caption can be read before the video ends.
  const pullAt = beatsAt && opts.endAt != null && withFinal && opts.pullAt != null && opts.pullAt > beatsAt[n - 1] ? opts.pullAt : null
  if (beatsAt && opts.endAt != null && withFinal && pullAt === null) {
    finalMove = clampTo(opts.endAt - beatsAt[n - 1] - FINAL.still - (opts.lastHold ?? opts.hold), 1, finalMove)
  }
  const natural = opening + sum(holdLengths(n, opts.hold, opts)) + travels.reduce((a, b) => a + b, 0) + (withFinal ? finalMove + FINAL.still : 0)
  const holds = beatsAt
    ? beatHolds(beatsAt, opening, travels, holdLengths(n, opts.hold, opts)[n - 1], opts.endAt ?? null, pullAt !== null ? opts.endAt! - pullAt : withFinal ? finalMove + FINAL.still : 0, stretchTo, opts.beatHold ?? null, opts.firstHold ?? null)
    : holdLengths(n, opts.hold + Math.max(0, stretchTo - natural) / Math.max(1, n), opts, opts.hold)

  const legs: Leg[] = []
  let t = 0
  if (zoom) legs.push({ kind: 'empty', start: t, end: (t += zoom.hold) })
  else if (openHold > 0) legs.push({ kind: 'empty', start: t, end: (t += openHold) })
  if (peek) legs.push({ kind: 'peek', start: t, end: (t += PEEK.seconds) })
  legs.push({ kind: 'entrance', from, start: t, end: (t += entrance) })
  row.items.forEach((_, i) => {
    legs.push({ kind: 'hold', index: i, start: t, end: (t += holds[i]) })
    if (i < n - 1) legs.push({ kind: 'travel', from: i, to: i + 1, start: t, end: (t += travels[i]) })
  })
  // A beat-placed pull-back: the still after it runs on to the set end.
  if (withFinal) legs.push({ kind: 'final', start: t, end: (t += Math.max(finalMove + FINAL.still, pullAt !== null ? opts.endAt! - t : 0)) })
  const drift = Math.max(0, opts.drift ?? DEFAULT_TOUR.drift)
  const punch = !!opts.punch && !still
  const leaving = cams.map((_, i) => held({ cams, drift, punch, still }, row, i, holds[i]))
  return { legs, finalMove, cams, peek, punch, leaving, drift, wide, total: t, finalTiny: withFinal && !finalFits(row, wide), style: 'travel', slide: null, down: isDescending(opts), zoom, still, fromLeft: opts.opening === 'flyleft', ...(opts.snap ? { snap: true } : {}), ...(opts.pairMove ? { pairMove: true, pairDelay: opts.pairDelay ?? 0 } : {}) }
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)

/** Beat n of a steady grid, in seconds: the first beat at `offset`, `bpm` a minute. */
export const beatSeconds = (bpm: number, offset: number, beat: number) => offset + (beat * 60) / bpm
/** A synced hold never shrinks under this share of the gap between two arrivals - the travel gives way first. */
export const BEAT_HOLD_SHARE = 0.4
/** With a fixed beat hold (beatHold), a travel never gets under this share of its gap. */
export const BEAT_TRAVEL_SHARE = 0.3
/** The beat-sync arrival seconds when they can be used: travel style, one per object, each later than the one before. */
function arrivalsFor(opts: TourOptions, n: number): number[] | null {
  const at = opts.arriveAt
  if (!at || opts.style === 'slide' || at.length < n || n === 0) return null
  const used = at.slice(0, n)
  return used.every((t, i) => Number.isFinite(t) && t >= 0 && (i === 0 || t > used[i - 1])) ? used : null
}
/**
 * Beat sync's holds. `travels` is changed IN PLACE: between two arrivals the travel keeps its own
 * length when the gap allows, the hold before it takes the rest, and on a short gap the travel
 * shrinks so the hold keeps BEAT_HOLD_SHARE of it. The first arrival is wherever the opening ends
 * (with a @zoomfrom line, the dive was already fitted to its beat). The last hold runs to `endAt`
 * (less the last shot), else it is the usual last hold; any stretch goes on it alone, so no arrival moves.
 */
function beatHolds(at: number[], opening: number, travels: number[], lastHold: number, endAt: number | null, finalPart: number, stretchTo: number, fixed: number | null = null, first: number | null = null): number[] {
  const holds: number[] = []
  let arrived = opening
  for (let i = 0; i < at.length - 1; i++) {
    const gap = Math.max(2 / FPS, at[i + 1] - arrived)
    holds.push(i === 0 && first !== null ? Math.min(Math.max(0, first), (1 - BEAT_TRAVEL_SHARE) * gap)
      : fixed !== null ? Math.min(fixed, (1 - BEAT_TRAVEL_SHARE) * gap) : Math.max(gap - travels[i], BEAT_HOLD_SHARE * gap))
    travels[i] = gap - holds[i]
    arrived += gap
  }
  const last = endAt !== null ? Math.max(0.3, endAt - arrived - finalPart) : lastHold
  holds.push(last + Math.max(0, stretchTo - (arrived + last + finalPart)))
  return holds
}

/**
 * Every object's hold: `base` each, the first `firstExtra` longer, the last `lastHold` (when
 * given). A narration's stretch is already in `base`; it goes on the last one too, on top of
 * its own length, so `natural` is the base the stretch was worked out from.
 */
function holdLengths(n: number, base: number, opts: Pick<TourOptions, 'firstExtra' | 'lastHold' | 'firstHold'>, natural = base): number[] {
  const extra = Math.max(0, opts.firstExtra ?? 0)
  const last = opts.lastHold ?? null
  const first = opts.firstHold ?? null
  return Array.from({ length: n }, (_, i) =>
    i === 0 && first !== null && n > 1 ? Math.max(0, first)
      : (i === n - 1 && last !== null ? Math.max(0, last) + (base - natural) : base) + (i === 0 ? extra : 0))
}

/** Accelerates out of the hold, fast through the middle, eases into the arrival. */
export const ease = (u: number) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2)

/**
 * The SNAP move (TourOptions.snap), An-Ki's Outerverse rhythm: TWO ease-outs back to back. The first half
 * starts at full speed, so the one being left whips away to a dot at once; the second half starts at full
 * speed again - unseen, the new one is still screens wide then - and brakes it into place. Measured on
 * An-Ki's: gone ~0.15 s into a 1.9 s move, black, the next in view from ~1.0 s, settled at 1.9 s.
 */
export const snapEase = (u: number) => {
  const v = Math.min(1, Math.max(0, u))
  return v < 0.5 ? 0.5 * (1 - Math.pow(1 - 2 * v, 3)) : 0.5 + 0.5 * (1 - Math.pow(2 - 2 * v, 3))
}

/**
 * An-Ki's jump, frame by frame (their 31.0 s jump at 10 fps, 2026-10-25), as shares of a move: the old level shrinks
 * fast to a ~6 px dot (`dot`), the dot lingers, still shrinking, to ~2 px (`linger`) and is gone by `gone`; black;
 * the next appears at `appear` about SNAP.inScreens screens wide - faded in by `shown`, blurred - and brakes into
 * place, coming into focus as it settles. The zoom in the black stretch is unseen, so it simply runs on.
 */
export const SNAP = { dot: 0.13, linger: 0.28, gone: 0.33, appear: 0.56, shown: 0.64, dotPx: 6, lastPx: 2, inScreens: 2.2, blur: 26, captionOut: 0.07 }

/** Where a snap move's zoom is (0-1 of its log zoom) at share u, for that move's own sizes. Null when the sizes do not allow the phases. */
function snapPhases(row: Row, tour: Tour, from: number, to: number, u: number): number | null {
  const a = tour.leaving[from], b = tour.cams[to]
  const L = Math.log(b.s / a.s)
  if (!(L < 0)) return null
  const px = (i: number) => (row.items[i].w + 2 * row.items[i].pad) * a.s
  const at = (target: number, i: number) => Math.log(target / px(i)) / L // the e where item i is `target` px across
  const e6 = at(SNAP.dotPx, from), e2 = at(SNAP.lastPx, from), eIn = at(SNAP.inScreens * WIDTH, to)
  if (!(e6 > 0 && e6 < e2 && e2 < eIn && eIn < 1)) return null
  const v = Math.min(1, Math.max(0, u))
  if (v < SNAP.dot) return e6 * (1 - Math.pow(1 - v / SNAP.dot, 2))
  if (v < SNAP.linger) return e6 + (e2 - e6) * ((v - SNAP.dot) / (SNAP.linger - SNAP.dot))
  if (v < SNAP.appear) return e2 + (eIn - e2) * ((v - SNAP.linger) / (SNAP.appear - SNAP.linger))
  return eIn + (1 - eIn) * (1 - Math.pow(1 - (v - SNAP.appear) / (1 - SNAP.appear), 3))
}

/**
 * The defocus on the level arriving in a snap move (px of blur): strongest as it appears SNAP.inScreens screens wide,
 * none once it has settled - An-Ki's next level comes in soft and sharpens as it shrinks into place. 0 otherwise.
 */
export function snapBlur(row: Row, tour: Tour, t: number): number {
  if (!tour.snap) return 0
  const leg = legAt(tour, t)
  if (leg.kind !== 'travel') return 0
  if ((t - leg.start) / Math.max(1e-9, leg.end - leg.start) < SNAP.appear) return 0 // the one leaving stays sharp
  const cam = tourCamera(row, tour, t), arrived = tour.cams[leg.to]
  const ratio = cam.s / arrived.s // how many times its arrival size it is now
  const most = (SNAP.inScreens * WIDTH) / ((row.items[leg.to].w + 2 * row.items[leg.to].pad) * arrived.s)
  if (!(ratio > 1) || !(most > 1)) return 0
  return SNAP.blur * Math.min(1, Math.log(ratio) / Math.log(most))
}

/**
 * Between two shots. The zoom moves in LOG space (every doubling gets its share of the
 * time) and the object being LEFT glides in a straight line across the screen from where it
 * was to where it will be - so it never leaves the frame early and is seen to shrink. (Going
 * down, tourCamera anchors the one being ARRIVED at instead: it is seen to grow.)
 */
function between(a: Camera, b: Camera, anchorX: number, e: number): Camera {
  const s = Math.exp(Math.log(a.s) + (Math.log(b.s) - Math.log(a.s)) * e)
  const from = a.left + anchorX * a.s
  const to = b.left + anchorX * b.s
  return { s, left: from + (to - from) * e - anchorX * s }
}

const centreX = (p: Placed) => p.x + p.w / 2

/**
 * `cam` after drifting for `age` seconds: pushed in around world x `anchor` (which keeps its
 * place on screen) and slid sideways, left on even holds, right on odd ones.
 */
function drifted(cam: Camera, anchor: number, age: number, index: number, drift: number): Camera {
  if (drift <= 0 || age <= 0) return cam
  const k = drift / DRIFT.per
  const s = cam.s * (1 + DRIFT.zoomPerSecond * k * age)
  const slide = DRIFT.pxPerSecond * k * age * (index % 2 === 0 ? -1 : 1)
  return { s, left: cam.left + anchor * cam.s + slide - anchor * s }
}

/** Fast out, easing to a stop - and never past it. */
export const easeOut = (u: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, u)), 3)

/**
 * The shot `age` seconds into hold `i`: the drift, and on the first hold the punch-in on top.
 * The travel after a hold starts from this at the hold's end, so neither can make it jump.
 */
function held(tour: Pick<Tour, 'cams' | 'drift' | 'punch' | 'still'>, row: Row, i: number, age: number): Camera {
  // The static opening: the first shot does not move at all until its hold is over.
  if (i === 0 && tour.still) return tour.cams[0]
  const cam = drifted(tour.cams[i], centreX(row.items[i]), age, i, tour.drift)
  if (i !== 0 || !tour.punch) return cam
  const anchor = centreX(row.items[0])
  const s = cam.s * (1 + PUNCH.zoom * easeOut(age / PUNCH.seconds))
  return { s, left: cam.left + anchor * cam.s - anchor * s }
}

/** When the punch-in (and its whoosh) happens: the first object settling. Null when it is off. */
export function punchAt(tour: Tour): number | null {
  const first = tour.legs.find((l) => l.kind === 'hold')
  return tour.punch && first ? first.start : null
}

/**
 * The opening is on screen: before the first hold starts, only the first object (or, in the
 * sneak peek, only the biggest) is drawn, and no caption.
 */
export function inOpening(tour: Tour, t: number): boolean {
  const first = tour.legs.find((l) => l.kind === 'hold')
  return !!first && t < first.start
}

export const legAt = (tour: Tour, t: number): Leg => tour.legs.find((l) => t < l.end) ?? tour.legs[tour.legs.length - 1]

/**
 * During the opening: which object is drawn, how visible and how big (a CSS scale round its
 * centre, cx/cy in px). The peek fades out at its end; the entrance fades and grows in.
 * Null once the opening is over - everything is then drawn as it is.
 */
export function openingAt(row: Row, tour: Tour, t: number, stage: Stage = DEFAULT_STAGE): { index: number; opacity: number; scale: number; cx: number; cy: number } | null {
  if (!inOpening(tour, t)) return null
  // Sliding in IS the entrance: nothing fades or grows, the slide itself brings it on.
  if (tour.style === 'slide') return { index: 0, opacity: 1, scale: 1, cx: WIDTH / 2, cy: HEIGHT / 2 }
  const leg = legAt(tour, t)
  const index = leg.kind === 'peek' && tour.peek ? tour.peek.index : 0
  const box = onScreen(row.items[index], tourCamera(row, tour, t), stage)
  const at = { index, cx: box.left + box.width / 2, cy: box.top + box.height / 2 }
  if (leg.kind === 'peek') return { ...at, opacity: Math.min(1, (leg.end - t) / PEEK.fadeOut), scale: 1 }
  // The slide in does it all - waiting off the left edge, then sliding on: never faded or shrunk.
  if (leg.kind === 'empty' || leg.kind === 'entrance') return { ...at, opacity: 1, scale: 1 }
  return null
}

/**
 * The first object's shot partway (u, 0-1) into its slide in from the right: its own arrival
 * shot, moved so the object starts wholly off the RIGHT edge (rings and a star's glow too) and
 * brakes into place.
 */
function enteringCam(row: Row, tour: Tour, u: number): Camera {
  const cam = tour.cams[0]
  const it = row.items[0]
  const margin = it.draw.kind === 'star' ? 260 : 24
  // From the left (2026-10-13, the user's call for the ring video): wholly off the LEFT edge instead.
  const away = tour.fromLeft
    ? -(cam.left + (it.x + it.w + it.pad) * cam.s + margin)
    : WIDTH - (cam.left + (it.x - it.pad) * cam.s) + margin
  const e = 1 - Math.pow(1 - Math.min(1, Math.max(0, u)), ENTRANCE.power)
  return { s: cam.s, left: cam.left + away * (1 - e) }
}

/** The camera at a moment of the tour (seconds). */
export function tourCamera(row: Row, tour: Tour, t: number): Camera {
  // Sliding, every object has its own camera; "the" camera is the one on the object in front.
  if (tour.style === 'slide') return slideCameras(row, tour, t)[leadAt(tour, t)]
  const leg = legAt(tour, t)
  if (leg.kind === 'hold') return held(tour, row, leg.index, t - leg.start)
  if (tour.zoom && (leg.kind === 'empty' || leg.kind === 'entrance')) return zoomCamera(row, tour, t)
  // The entrance: the first object slides in from the right onto its own shot (in the opening
  // nothing else is drawn, so moving its shot moves only it).
  if (leg.kind === 'empty') return enteringCam(row, tour, 0)
  if (leg.kind === 'entrance') return enteringCam(row, tour, leg.from + (1 - leg.from) * ((t - leg.start) / Math.max(1e-9, leg.end - leg.start)))
  if (leg.kind === 'peek') return tour.peek ? drifted(tour.peek.cam, centreX(row.items[tour.peek.index]), t - leg.start, tour.peek.index, tour.drift) : tour.cams[0]
  // Each move starts where the drift of the hold before it left the camera.
  const last = tour.leaving[tour.leaving.length - 1]
  if (leg.kind === 'final') {
    const u = Math.min(1, Math.max(0, (t - leg.start) / moveOf(tour)))
    if (u < 1) return between(last, tour.wide, centreX(row.items[row.items.length - 1]), ease(u))
    // The last still drifts too, around the middle of the row.
    const middle = (row.items[0].x + row.items[row.items.length - 1].x + row.items[row.items.length - 1].w) / 2
    return drifted(tour.wide, middle, t - leg.start - moveOf(tour), row.items.length, tour.drift)
  }
  const u = Math.min(1, Math.max(0, (t - leg.start) / (leg.end - leg.start)))
  // Going up, the one being LEFT glides across the screen and is seen to shrink. Going down
  // that one leaves at once and the next is under a pixel until the end - measured: seconds of
  // empty sky in every 7 s move - so the mirror: the one being ARRIVED at glides in from the
  // edge and is seen to grow from a dot.
  return between(tour.leaving[leg.from], tour.cams[leg.to], centreX(row.items[tour.down ? leg.to : leg.from]), tour.snap ? snapPhases(row, tour, leg.from, leg.to, u) ?? snapEase(u) : ease(u))
}

/**
 * The big caption under the ground line: which object, how visible, and how far its size
 * has counted up (0-1). It arrives with the object and leaves as the next travel starts.
 */
export function captionAt(tour: Tour, t: number): { index: number; opacity: number; count: number; rise: number } | null {
  const holds = tour.legs.filter((l): l is Extract<Leg, { kind: 'hold' }> => l.kind === 'hold')
  if (!holds.length) return null
  // Nothing written during the opening: it comes in once the first object has settled.
  if (inOpening(tour, t)) return null
  let hold = holds[0]
  for (const h of holds) if (t >= h.start) hold = h
  const since = t - hold.start
  const isLast = hold.index === holds.length - 1
  // The last one stays up to the end, unless the wide shot pulls away from it.
  const leaving = isLast && !tour.legs.some((l) => l.kind === 'final') ? -1 : t - hold.end
  // A snap move (An-Ki's jump) takes the writing away the moment the level starts to go.
  const fadeOut = leaving < 0 ? 1 : Math.max(0, 1 - leaving / (tour.snap ? SNAP.captionOut : CAPTION.fadeOut))
  // The size must reach the number TYPED while the caption is fully up: on a short (beat-synced)
  // hold the count-up finishes within COUNT_SHARE of it. Holds of 1.5 s and more are unchanged.
  const short = COUNT_SHARE * (hold.end - hold.start)
  const count = short < CAPTION.count - 1e-6 ? short : CAPTION.count
  // The static opening: written in full from frame 0, the size already at its number.
  if (hold.index === 0 && tour.still) return { index: 0, opacity: fadeOut, count: 1, rise: 0 }
  if (hold.index === 0) {
    // The first waits for its object to settle, then fades in while sliding up into place.
    const since0 = since - FIRST_CAPTION.delay
    if (since0 < 0) return null
    const e = easeOut(since0 / FIRST_CAPTION.fade)
    return { index: 0, opacity: e * fadeOut, count: easeOut(since0 / (count < CAPTION.count ? Math.max(1e-9, count - FIRST_CAPTION.delay) : CAPTION.count)), rise: FIRST_CAPTION.rise * (1 - e) }
  }
  const fadeIn = Math.min(1, since / CAPTION.fadeIn)
  return { index: hold.index, opacity: fadeIn * fadeOut, count: easeOut(since / count), rise: 0 }
}
/** On a short hold the count-up takes at most this share of it (see captionAt). */
const COUNT_SHARE = 0.6

/**
 * `now` against the one `before` it: "5% bigger than Venus", "3.9 times bigger than Earth",
 * "29 times bigger than Mercury" - or, going down, "5% smaller than Earth", "1,000 times
 * smaller than Grain of sand". Either way the number is the bigger over the smaller.
 */
export function compareLine(now: Thing, before: Thing): string {
  const smaller = now.metres < before.metres
  const r = smaller ? before.metres / now.metres : now.metres / before.metres
  const word = smaller ? 'smaller' : 'bigger'
  if (r < 1.005) return `the same size as ${before.name}`
  // Under 1.5x it is a share of the one before: half the size is "50% smaller", not "100%".
  if (r < 1.5) return `${Math.round((smaller ? 1 - 1 / r : r - 1) * 100)}% ${word} than ${before.name}`
  if (r < 10) return `${r.toFixed(1).replace(/\.0$/, '')} times ${word} than ${before.name}`
  return `${Math.round(r).toLocaleString('en-US')} times ${word} than ${before.name}`
}

/**
 * The fact card's short comparison (settings.factCard, 2026-11-24): "2.4× Neptune", "1.4× Callisto", "880× Where Voyager 1
 * crossed" - going down "÷2.4 Neptune". The same number as compareLine, half the words, so the eye reads it in one glance.
 */
export function compareShort(now: Thing, before: Thing): string {
  const smaller = now.metres < before.metres
  const r = smaller ? before.metres / now.metres : now.metres / before.metres
  if (r < 1.005) return `≈ ${before.name}`
  const n = r < 10 ? r.toFixed(1).replace(/\.0$/, '') : Math.round(r).toLocaleString('en-US')
  return smaller ? `÷${n} ${before.name}` : `${n}× ${before.name}`
}

export type OnScreen = { left: number; width: number; top: number; height: number }

export function onScreen(item: Placed, cam: Camera, stage: Stage = DEFAULT_STAGE): OnScreen {
  const height = item.h * cam.s
  return { left: cam.left + item.x * cam.s, width: item.w * cam.s, top: topFor(height, stage), height }
}

/** One camera for every object (the travelling camera), or one each (sliding): object i's. */
export const camOf = (cam: Camera | Camera[], i: number): Camera => (Array.isArray(cam) ? cam[i] : cam)

/** Every object's camera at a moment: the same one for all while travelling, one each while sliding. */
/**
 * A pair's move, read frame by frame off An-Ki's "Smallest Vs Largest!" star pair (seconds from the pair's start). The small
 * one zooms out round ONE fixed point on screen, 29.5% across - where the giant's left edge ends up, so it finishes against
 * that edge - while the giant's edge comes in from the right and its curve shows for ~2 s. So during the move the two are NOT
 * at one scale (at 50,000x true scale the edge would be a flat wall until the last moment); once it lands, both are exact.
 * [second, value]: SMALL = log of the small one's size against its hold; EDGE = the giant's left edge (share of the width);
 * WIDE = log of the giant's width (in frame widths).
 */
const PAIR_SMALL = [[1, 0], [1.2, -0.15], [1.4, -0.54], [1.6, -0.87], [1.8, -1.1], [2, -1.27], [2.2, -1.5], [2.4, -1.7], [2.8, -2.2], [3, -2.4], [3.4, -3.1], [3.8, -4], [4.4, -6]]
const PAIR_EDGE = [[1, 1.6], [1.4, 1.1], [1.6, 0.97], [1.8, 0.85], [2, 0.76], [2.4, 0.62], [2.8, 0.5], [3.4, 0.38], [3.8, 0.31], [4.2, 0.295], [5, 0.295]]
const PAIR_WIDE = [[1, 4.6], [1.6, 3.9], [2, 3.2], [2.8, 2.1], [3.4, 1.1], [3.6, 0.64], [4.2, 0.22], [4.4, -0.1], [4.6, -0.42], [4.8, -0.67], [5, -0.89]]
const PAIR_POINT = 0.295
const PAIR_POP = { from: 0.73, seconds: 1 }
export const PAIR_LANDS = 5
function pairCurve(table: number[][], t: number): number {
  const at = (x: number) => {
    if (x <= table[0][0]) return table[0][1]
    for (let i = 1; i < table.length; i++) {
      if (x <= table[i][0]) return table[i - 1][1] + ((table[i][1] - table[i - 1][1]) * (x - table[i - 1][0])) / (table[i][0] - table[i - 1][0])
    }
    return table[table.length - 1][1]
  }
  // Averaged over a moment, or the corners of the table would show as jolts in the speed.
  return (at(t - 0.1) + at(t - 0.05) + at(t) + at(t + 0.05) + at(t + 0.1)) / 5
}
function pairCameras(row: Row, tour: Tour, time: number): Camera[] {
  // PAIRHOLD: the measured move simply starts later, so the small one's number can be read.
  const t = time - (tour.pairDelay ?? 0)
  const [small, giant] = row.items
  const [from, to] = tour.cams
  const point = PAIR_POINT * WIDTH
  // The small one: never smaller than true scale once landed, and on a small step it goes only as far as that.
  const truth = Math.log(to.s / from.s)
  const table = pairCurve(PAIR_SMALL, t) * Math.min(1, -truth / 6)
  const late = Math.min(1, Math.max(0, (t - 4.4) / (PAIR_LANDS - 4.4)))
  const r = Math.exp(-truth > 6 ? table + (truth + 6) * late : t >= PAIR_LANDS ? truth : table)
  const smallCam = { s: from.s * r, left: point + (from.left - point) * r }
  // The pop: 73% of its held size to all of it in the first second, ease-out. In the camera, not a CSS scale on the layer:
  // scaling the layer showed its edges as straight cuts through a black hole's disc.
  if (time < PAIR_POP.seconds) {
    const pop = PAIR_POP.from + (1 - PAIR_POP.from) * (1 - Math.pow(1 - Math.max(0, time) / PAIR_POP.seconds, 3))
    smallCam.s = from.s * pop
    smallCam.left = WIDTH / 2 + (from.left - WIDTH / 2) * pop
  }
  // The giant: its own width and edge, landing exactly on its arrival shot.
  const landed = pairCurve(PAIR_WIDE, PAIR_LANDS + 1)
  const grow = Math.exp(pairCurve(PAIR_WIDE, t) - landed)
  const s = to.s * grow
  // The edge that comes in is whatever it draws furthest out: a black hole's disc reaches far past its box, and at this
  // size it would lie over the small one's whole hold.
  const half = giant.w / 2 + (giant.draw.kind === 'hole' ? giant.pad : 0)
  const centre = WIDTH / 2 + (pairCurve(PAIR_EDGE, t) - PAIR_POINT) * WIDTH + half * (s - to.s)
  return [smallCam, { s, left: centre - (giant.x + giant.w / 2) * s }]
}

export function camerasAt(row: Row, tour: Tour, t: number): Camera[] {
  if (tour.pairMove && row.items.length === 2) return pairCameras(row, tour, t)
  if (tour.style === 'slide') return slideCameras(row, tour, t)
  const cam = tourCamera(row, tour, t)
  return row.items.map(() => cam)
}

export function framesFor(seconds: number): number {
  return Math.max(Math.round(seconds * FPS), 3 * FPS)
}

// ---------------------------------------------------------------------------------------
// Labels
// ---------------------------------------------------------------------------------------

/** A label fades in over this long once its object comes into view. */
const LABEL_FADE_SECONDS = 0.5
/** An object has to be at least this many pixels tall (and on screen) to count as "in view". */
const SEEN_PX = 6
/**
 * A label follows how big its object LOOKS right now (its bigger side, in pixels): full
 * strength and full size from FULL_PX up; down to FAINT (opacity) and SMALL (text size) at
 * FAINT_PX x the label size and under - "Earth is back there and tiny" without a pile of
 * full-size writing on the left - and gone altogether between GONE x the label size and
 * that plus GONE_BY. In between it moves smoothly, on a log scale, so nothing pops.
 */
const LABEL = { FULL_PX: 0.25 * WIDTH, FAINT_PX: 2.5, FAINT: 0.3, SMALL: 0.6, GONE: 0.3, GONE_BY: 0.25 }

export type LabelBox = {
  item: Placed; cx: number; top: number; width: number; height: number; opacity: number
  /** Text size, as a share of the label size setting. */
  scale: number
}

/** Roughly how wide a label is. Bold sans-serif runs a little over half its size per letter. */
function labelSize(item: Placed, fontSize: number, scale = 1) {
  fontSize *= scale
  const name = item.thing.name.length * fontSize * 0.6
  // "8,849 m" or "139,820 km" - the size line under the name
  const size = (item.thing.metres >= 1e4 ? 10 : 8) * fontSize * 0.72 * 0.6
  return { width: Math.max(name, size) + fontSize * 0.9, height: fontSize * 2.05 }
}

/** The first frame each object is in view - where its label starts to fade in. */
export function firstSeen(row: Row, camAt: (frame: number) => Camera | Camera[], totalFrames: number): number[] {
  const cams = Array.from({ length: totalFrames }, (_, f) => camAt(f))
  return row.items.map((item, i) => {
    for (let f = 0; f < totalFrames; f++) {
      const b = onScreen(item, camOf(cams[f], i))
      if (b.left < WIDTH && b.left + b.width > 0 && b.height >= SEEN_PX) return f
    }
    return totalFrames
  })
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}

/**
 * Every label at one frame, and how visible it is. Three things decide it, all smooth in
 * time so nothing pops:
 *  - it fades in over half a second from the frame its object comes into view;
 *  - it fades out again once its object has shrunk too small to be worth naming;
 *  - it gives way to a BIGGER object's label it would sit on top of.
 */
export function labelsAt(
  row: Row, cam: Camera | Camera[], frame: number, seen: number[], fontSize: number,
  /** 0-1 per object: how much the big caption has taken over its small label. */
  captioned: (i: number) => number = () => 0,
  stage: Stage = DEFAULT_STAGE,
): LabelBox[] {
  const faint = Math.log(LABEL.FAINT_PX * fontSize)
  const full = Math.log(LABEL.FULL_PX)
  const boxes: LabelBox[] = row.items.map((item, i) => {
    const b = onScreen(item, camOf(cam, i), stage)
    const px = Math.max(b.width, b.height)
    const presence = smooth(faint, full, Math.log(Math.max(px, 1e-9)))
    const scale = LABEL.SMALL + (1 - LABEL.SMALL) * presence
    const strength = (LABEL.FAINT + (1 - LABEL.FAINT) * presence) * smooth(LABEL.GONE * fontSize, (LABEL.GONE + LABEL.GONE_BY) * fontSize, px)
    const { width, height } = labelSize(item, fontSize, scale)
    // Kept on screen at the sides and the top, so a label is never half cut off.
    const cx = Math.min(WIDTH - width / 2 - 16, Math.max(width / 2 + 16, b.left + b.width / 2))
    const top = Math.max(40, b.top - 16 - height)
    const fadeIn = seen[i] === 0 ? 1 : clamp01((frame - seen[i]) / (LABEL_FADE_SECONDS * FPS))
    const onIt = b.left < WIDTH && b.left + b.width > 0 ? 1 : 0
    return { item, cx, top, width, height, scale, opacity: fadeIn * onIt * strength * (1 - captioned(i)) }
  })

  // Biggest first: a big object's label is never pushed aside by a small one's.
  const order = boxes.map((_, i) => i).sort((a, b) => row.items[b].h - row.items[a].h)
  const shown: LabelBox[] = []
  for (const i of order) {
    const me = boxes[i]
    let covered = 0
    for (const other of shown) {
      const ox = Math.max(0, Math.min(me.cx + me.width / 2, other.cx + other.width / 2) - Math.max(me.cx - me.width / 2, other.cx - other.width / 2))
      const oy = Math.max(0, Math.min(me.top + me.height, other.top + other.height) - Math.max(me.top, other.top))
      // Weighted x3: the smaller one is gone by the time the bigger one is a third of the
      // way in, so the two are never seen half-and-half on top of each other.
      covered = Math.max(covered, ((ox * oy) / (me.width * me.height)) * Math.min(1, other.opacity * 3))
    }
    me.opacity *= 1 - smooth(0.002, 0.025, covered)
    if (me.opacity > 0.01) shown.push(me)
  }
  return boxes
}

// ---------------------------------------------------------------------------------------
// The slide: each object slides in from the right and stops dead centre (2026-10-01)
// ---------------------------------------------------------------------------------------

/**
 * The other way of moving (`style: 'slide'`). No camera travels along a row: each object slides
 * in from off the RIGHT, fast and slowing all the way (ease-out, power `slideEase`), and stops
 * dead centre at its arrival size; the one before goes out to the LEFT on the same clock - either
 * parked at the left edge beside the new one (`keepPrevious`), or speeding up and leaving
 * altogether. One zoom for everything carries the scale: it eases from one arrival size to the
 * next, mostly during the slide (so the one leaving is seen to shrink as the new one comes in)
 * and a little during the hold (`SLIDE.holdShare`), so it never stops between objects.
 *
 * The legs are the SAME kinds as the travelling camera's - 'empty', then 'entrance' (the first
 * slide), 'hold', 'travel' (every slide after), 'final' - so the caption, the counter, the shake,
 * the punch-in and the beats treat an arrival here exactly like one there.
 *
 * Every object gets its OWN camera { s, left } (`slideCameras`): the same zoom, a different
 * place. onScreen() then works unchanged, and so does everything that draws.
 */
export const SLIDE = {
  /** Empty sky before the first object slides in (the user's call: 0.2 s, not 0.5). */
  empty: 0.2,
  /** Of the zoom from one arrival size to the next, this share happens during the hold before... */
  holdShare: 0.2,
  /** ...but never more than this much shrinking (or growing) in one hold, so it stays "a little". */
  holdMost: 1.25,
  /** Px between a parked object (rings and all) and the one beside it. */
  gap: 32,
  /** A step up bigger than this many times slides the new one's EDGE in, not its centre (see slideCameras). */
  revealOver: 20,
  /** Share of a galaxy's half-width that is visibly drawn - what an edge-first slide brings in. */
  galaxySeen: 0.6,
  /** The first object starts its slide-in at this share of its arrival size and grows into it. */
  entryFrom: 0.3,
}

export type SlidePlan = {
  /** The zoom on arriving at each object, as a log. */
  arrive: number[]
  /** How far the zoom moves (log) during each hold: the slow shrink towards the next. */
  holdBy: number[]
  /** The final shot's zoom (log). */
  wide: number
  ease: number
  keepPrevious: boolean
  /** Descending: the one leaving GROWS, so it goes first and the zoom waits for it (see DOWN_LEAVE). */
  down: boolean
  /** Descending, per slide (by the index arrived at): the rushed stretch while the new one is too small to see, or null. */
  dark: (DarkRush | null)[]
  /** Where across the frame a held object stops (TourOptions.aimX); 0.5 = dead centre. */
  aimX?: number
  apart?: boolean
  /** TourOptions.slideCap as a log: the most a slide down is seen to zoom. */
  cap?: number
}

/**
 * Going down, a huge jump left ~0.4 s with the one before gone and the new one under a few px:
 * dead air (the user's call, 2026-10-02: "speed the camera through that stretch rather than
 * extending the slide"). So when the push-in would spend longer than DOWN_DARK.most there, the
 * zoom gets there in DOWN_DARK.rush instead (ease-in from the hold), then eases out the rest of
 * the way at a matching speed (power `p`), landing at the size as before.
 */
type DarkRush = { start: number; at: number; z: number; p: number }
export const DOWN_DARK = { px: 7, most: 0.15, rush: 0.1 }

const clampTo = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
/** Fast, slowing all the way to a dead stop. `p` = 3 cubic, 4 quartic... */
export const slideOut = (u: number, p: number) => 1 - Math.pow(1 - clampTo(u, 0, 1), p)
/** Its mirror: still at first, speeding up to the end. */
export const slideIn = (u: number, p: number) => Math.pow(clampTo(u, 0, 1), p)

/**
 * Descending slides. Going down, the one leaving GROWS with the zoom - by the full jump, a
 * thousand times for sand to a cell - and anywhere on screen it would cover the picture. So it
 * leaves FIRST, speeding up and gone within this share of the slide, with the zoom still where
 * the hold left it; the zoom then pushes in over the rest (ease in and out), so the new one -
 * which by then has nearly braked to the middle - grows into its place.
 */
export const DOWN_LEAVE = 0.35
const leavingFirst = (u: number) => clampTo(u / DOWN_LEAVE, 0, 1)
const afterLeaving = (u: number) => clampTo((u - DOWN_LEAVE) / (1 - DOWN_LEAVE), 0, 1)
/** Smoothstep: eases in and out at half the top speed of `ease`, so the push-in never lurches. */
const smooth01 = (u: number) => u * u * (3 - 2 * u)

/**
 * Where in a slide down (0-1) the one leaving has left the picture - its BODY, which is what can
 * be seen: a black hole's disc or a star's glow lets the body go well before DOWN_LEAVE (a black
 * hole was gone at 29%, leaving five empty frames before any push-in began). The zoom is still
 * `from` then, and it leaves on slideIn(., 2), so this is exact.
 */
function leftAt(leaving: Placed, from: number): number {
  const S = Math.exp(from)
  const C = WIDTH / 2
  const reach = leaving.draw.kind === 'star' ? 260 : 4
  const k = (C + (leaving.w / 2) * S) / (C + (leaving.w / 2 + leaving.pad) * S + reach)
  return DOWN_LEAVE * Math.sqrt(clampTo(k, 0, 1))
}

/** The rushed stretch for one slide going down, or null when the new one shows soon enough anyway. */
function darkRush(from: number, to: number, leaving: Placed, item: Placed, slide: number): DarkRush | null {
  const z = Math.log(DOWN_DARK.px / Math.max(item.w, 1e-300))
  if (z <= from || z >= to) return null
  // When the smoothstep would get it to DOWN_DARK.px: v where smooth01(v) = share (it rises, so halve).
  const share = (z - from) / (to - from)
  let lo = 0, hi = 1
  for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (smooth01(m) < share) lo = m; else hi = m }
  const start = Math.min(DOWN_LEAVE, leftAt(leaving, from))
  // Dark from the moment the one before has gone until the new one reaches DOWN_DARK.px.
  if ((DOWN_LEAVE - start + hi * (1 - DOWN_LEAVE)) * slide <= DOWN_DARK.most) return null
  const d = Math.min(DOWN_DARK.rush / slide, (1 - start) / 2)
  const at = start + d
  // The ease-in ends at speed 2(z - from)/d; the ease-out 1-(1-x)^p starts at p(to - z)/(1 - at).
  // (The rush can start a little before DOWN_LEAVE: the body is gone, only its disc or glow swells.)
  const p = clampTo((2 * (z - from) * (1 - at)) / (d * (to - z)), 1.5, 12)
  return { start, at, z, p }
}

/** The shortest a hold may be squeezed to so a switch lands on a TourOptions.switchAt moment. */
export const SWITCH_MIN_HOLD = 0.8
/**
 * Moves switches onto `at` (seconds): for each moment, the last object that has arrived by then (with at least
 * SWITCH_MIN_HOLD of hold) is held until exactly that moment, so the slide after it starts there. `first` = when the first
 * object arrives; every slide takes `slide` s. Changes `holds` in place.
 */
function switchHolds(holds: number[], at: number[], first: number, slideFrom: (start: number) => number, withFinal: boolean) {
  // With a last wide shot, the last hold ends in a switch too (the pull-back).
  const last = withFinal ? holds.length : holds.length - 1
  for (const s of [...at].sort((a, b) => a - b)) {
    let arrive = first
    let pick = -1, pickAt = 0
    for (let i = 0; i < last; i++) {
      if (arrive + SWITCH_MIN_HOLD <= s + 1e-9) { pick = i; pickAt = arrive }
      arrive += holds[i] + slideFrom(arrive + holds[i])
    }
    if (pick >= 0) holds[pick] = s - pickAt
  }
}

function planSlide(row: Row, opts: TourOptions, fontSize: number, stretchTo: number): Tour {
  const n = row.items.length
  const stage = stageOf(opts)
  // Every arrival is the object ALONE, dead centre; the first at least FIRST_FILL, as in the tour.
  const cams = row.items.map((item, i) => {
    const s = aloneScale(item, { ...opts, fill: i === 0 ? firstFill(opts) : opts.fill }, fontSize)
    return { s, left: WIDTH * (opts.aimX ?? 0.5) - centreX(item) * s }
  })
  const zoom = n ? planZoom(row, opts, fontSize, cams[0]) : null
  const wide = wideCamera(rowForWide(row, zoom), fontSize, stage)
  const withFinal = !!opts.finalShot && n > 1
  const slide = clampTo(opts.slideSeconds ?? DEFAULT_TOUR.slideSeconds!, 0.3, 5)
  const baseHold = clampTo(opts.slideHold ?? DEFAULT_TOUR.slideHold!, 0.3, 6)
  // With a zoom-in opening the zoom replaces the empty sky and the first slide.
  const empty = clampTo(opts.slideEmpty ?? SLIDE.empty, 0, 2)
  const opening = zoom ? zoom.hold + zoom.seconds : empty + slide
  // The static opening: no empty sky and no first slide - the first object is already centred.
  const still = !zoom && n > 0 && opts.opening === 'static'
  // The holds' own extra length (a longer first or last one) on top of n equal ones.
  const finalMove = finalMoveFor(opts)
  const uneven = n ? Math.max(0, opts.firstExtra ?? 0) + (opts.lastHold != null ? Math.max(0, opts.lastHold) - baseHold : 0) : 0
  const natural = uneven + (zoom ? opening + baseHold + (n - 1) * (slide + baseHold) : still ? n * baseHold + (n - 1) * slide : empty + n * (slide + baseHold)) + (withFinal ? finalMove + FINAL.still : 0)
  const holds = holdLengths(n, baseHold + Math.max(0, stretchTo - natural) / Math.max(1, n), opts, baseHold)
  // Slides from `slideAfter.at` on are quicker (the drop's beam videos).
  const after = opts.slideAfter
  const slideFrom = (start: number) => (after && start >= after.at - 1e-6 ? clampTo(after.seconds, 0.3, 5) : slide)
  if (opts.switchAt?.length) switchHolds(holds, opts.switchAt, still ? 0 : opening, slideFrom, withFinal)

  const legs: Leg[] = []
  let t = 0
  if (still) legs.push({ kind: 'entrance', from: 1, start: 0, end: 0 })
  else {
    legs.push({ kind: 'empty', start: t, end: (t += zoom ? zoom.hold : empty) })
    legs.push({ kind: 'entrance', from: 0, start: t, end: (t += zoom ? zoom.seconds : slide) })
  }
  row.items.forEach((_, i) => {
    legs.push({ kind: 'hold', index: i, start: t, end: (t += holds[i]) })
    if (i < n - 1) legs.push({ kind: 'travel', from: i, to: i + 1, start: t, end: (t += slideFrom(t)) })
  })
  if (withFinal) legs.push({ kind: 'final', start: t, end: (t += finalMove + FINAL.still) })

  const arrive = cams.map((c) => Math.log(c.s))
  const most = Math.log(SLIDE.holdMost)
  const down = isDescending(opts)
  const cap = down && opts.slideCap && opts.slideCap > 1 ? Math.log(opts.slideCap) : null
  const holdBy = arrive.map((a, i) => {
    const next = i < n - 1 ? arrive[i + 1] : withFinal ? Math.log(wide.s) : a
    // With a cap the hold creeps towards the jump as SEEN, not the true one.
    const d = cap != null && i < n - 1 ? Math.sign(next - a) * Math.min(Math.abs(next - a), cap) : next - a
    // The static opening: the first hold's zoom stays put; the slide after it does the whole change.
    if (still && i === 0) return 0
    // No creeping zoom during holds (2026-11-21, the user: "we don't need 2 sec of zooming in on every single one"): the slide does it all.
    if (opts.holdZoom === false) return 0
    return Math.sign(d) * Math.min(Math.abs(d) * SLIDE.holdShare, most)
  })
  const startPunch = opts.punch && !still ? Math.log(1 + PUNCH.zoom) : 0
  const dark = row.items.map((item, i) => (down && i > 0 && cap == null ? darkRush(arrive[i - 1] + holdBy[i - 1] + (i === 1 ? startPunch : 0), arrive[i], row.items[i - 1], item, slide) : null))
  const plan: SlidePlan = {
    arrive, holdBy, wide: Math.log(wide.s), dark,
    ease: clampTo(opts.slideEase ?? DEFAULT_TOUR.slideEase!, 1.5, 8),
    // Parked beside the new one, a bigger one leaving would cover everything left of it.
    keepPrevious: opts.keepPrevious !== false && !isDescending(opts),
    down,
    ...(opts.aimX != null && opts.aimX !== 0.5 ? { aimX: opts.aimX } : {}),
    ...(opts.apart ? { apart: true } : {}),
    ...(cap != null ? { cap } : {}),
  }
  return {
    legs, finalMove, cams, peek: null, punch: !!opts.punch && !still, leaving: cams, drift: 0, wide, total: t,
    finalTiny: withFinal && !finalFits(row, wide), style: 'slide', slide: plan, zoom, still,
  }
}

/**
 * How much of what is on screen is microscopic, 0-1: 1 while a micro object is held, 0 while
 * anything else is, sliding between the two over a travel - so the microscope grid fades in and
 * out with them instead of popping.
 */
export function microShare(row: Row, tour: Tour, t: number): number {
  const m = (i: number) => (row.items[i]?.draw.kind === 'micro' ? 1 : 0)
  const leg = legAt(tour, t)
  const u = Math.min(1, Math.max(0, (t - leg.start) / Math.max(1e-9, leg.end - leg.start)))
  if (leg.kind === 'hold') return m(leg.index)
  if (leg.kind === 'travel') return m(leg.from) + (m(leg.to) - m(leg.from)) * ease(u)
  if (leg.kind === 'peek') return m(tour.peek?.index ?? 0)
  if (leg.kind === 'final') {
    const all = row.items.reduce((a, _, i) => a + m(i), 0) / Math.max(1, row.items.length)
    return m(row.items.length - 1) + (all - m(row.items.length - 1)) * ease(u)
  }
  return m(0)
}

/** The object in front: the one sliding in, or the one held. */
/** One inside the next is on (never with the slide style, which moves things sideways). */
export const isNested = (o?: Pick<TourOptions, 'nested' | 'style'>) => !!o?.nested && o.style !== 'slide'

/** The one-inside-the-next fades (see NESTED). */
export const NESTED = {
  /** The one being left dissolves between these shares of its travel... */
  outFrom: 0.6, outTo: 0.95,
  /** ...and as it shrinks from this many px across to this many: a dot that goes. */
  dotFrom: 20, dotTo: 3,
  /** The next comes in between these shares of the travel... */
  inFrom: 0.05, inTo: 0.5,
  /** ...and only once it is under this many screen HEIGHTS across (full at the second), or it would flood the frame. */
  bigFrom: 2.6, bigTo: 1.3,
}

/**
 * How strongly each object shows, one inside the next: only the one held; on a move the one left
 * (shrinking to a dot in the middle) and the next (coming in round it). Every other leg - the
 * opening, the last shot - shows them all, as before.
 */
export function nestedAlpha(row: Row, tour: Tour, t: number, cams: Camera[]): number[] {
  const leg = legAt(tour, t)
  if (leg.kind === 'hold') return row.items.map((_, i) => (i === leg.index ? 1 : 0))
  if (leg.kind !== 'travel') return row.items.map(() => 1)
  const u = (t - leg.start) / Math.max(1e-9, leg.end - leg.start)
  // The snap move: the dot fades as its lingering ends, the next fades in as it appears (SNAP) - by time, like An-Ki's.
  if (tour.snap && snapPhases(row, tour, leg.from, leg.to, u) !== null) {
    const out = 1 - smooth(SNAP.linger, SNAP.gone, u), into = smooth(SNAP.appear, SNAP.shown, u)
    return row.items.map((_, i) => (i === leg.from ? out : i === leg.to ? into : 0))
  }
  const px = (i: number) => (row.items[i].w + 2 * row.items[i].pad) * cams[i].s
  const out = Math.min(1 - smooth(NESTED.outFrom, NESTED.outTo, u), 1 - smooth(NESTED.dotFrom, NESTED.dotTo, px(leg.from)))
  const into = Math.min(smooth(NESTED.inFrom, NESTED.inTo, u), 1 - smooth(NESTED.bigTo * HEIGHT, NESTED.bigFrom * HEIGHT, px(leg.to)))
  return row.items.map((_, i) => (i === leg.from ? out : i === leg.to ? into : 0))
}

export function leadAt(tour: Tour, t: number): number {
  const leg = legAt(tour, t)
  if (leg.kind === 'hold') return leg.index
  if (leg.kind === 'travel') return leg.to
  if (leg.kind === 'final') return tour.cams.length - 1
  return 0
}

const punchLog = (tour: Tour, i: number, age: number) =>
  i === 0 && tour.punch ? Math.log(1 + PUNCH.zoom * easeOut(age / PUNCH.seconds)) : 0

/** The zoom (log) at the END of hold i - where the slide after it starts from. */
function slideHoldEnd(tour: Tour, i: number): number {
  const p = tour.slide!
  return p.arrive[i] + p.holdBy[i] + punchLog(tour, i, Infinity)
}

/**
 * The one zoom at a moment, as a log. Held at the first arrival size through the opening; in a
 * hold it starts still and gathers pace (u squared) towards the next size; in a slide it eases
 * out to the next arrival size on the slide's own curve, so the new one lands AT its size.
 */
/**
 * A capped slide down (TourOptions.slideCap): the jump as SEEN, D = at most the cap, on the usual push-in curve. The one
 * leaving goes from where its hold ended to D more; the new one from D under its place to its place.
 */
function capped(p: SlidePlan, a: number, b: number, u: number): { leave: number; into: number } {
  const D = Math.min(Math.abs(b - a), p.cap!) * Math.sign(b - a)
  const e = smooth01(afterLeaving(u))
  return { leave: a + D * e, into: b - D + D * e }
}

export function slideZoom(tour: Tour, t: number): number {
  const p = tour.slide!
  const leg = legAt(tour, t)
  const u = clampTo((t - leg.start) / Math.max(1e-9, leg.end - leg.start), 0, 1)
  if (leg.kind === 'hold') return p.arrive[leg.index] + p.holdBy[leg.index] * u * u + punchLog(tour, leg.index, t - leg.start)
  if (leg.kind === 'travel') {
    const a = slideHoldEnd(tour, leg.from)
    // Going down the push-in waits for the one leaving, then eases in AND out (smoothstep):
    // squeezed into the rest of the slide on the ease-out it jumped up to 11x in a frame, on
    // the cubic in-out still 1.2x what going up does; this never jumps more (verify:direction).
    const b = p.arrive[leg.to]
    if (p.cap != null) return capped(p, a, b, u).into
    const r = p.dark[leg.to]
    if (r && u > r.start) {
      if (u <= r.at) { const x = (u - r.start) / (r.at - r.start); return a + (r.z - a) * x * x }
      return r.z + (b - r.z) * slideOut((u - r.at) / (1 - r.at), r.p)
    }
    return a + (b - a) * (p.down ? smooth01(afterLeaving(u)) : slideOut(u, p.ease))
  }
  if (leg.kind === 'final') {
    const a = slideHoldEnd(tour, tour.cams.length - 1)
    return a + (p.wide - a) * ease(Math.min(1, (t - leg.start) / moveOf(tour)))
  }
  // The first slide comes in from DEEP - growing from SLIDE.entryFrom on the slide's own curve.
  // At one size all the way it read as "a screenshot pushed across" (the user, 2026-10-17).
  if (leg.kind === 'entrance' && !tour.zoom) return p.arrive[0] + Math.log(SLIDE.entryFrom) * (1 - slideOut(u, p.ease))
  return p.arrive[0]
}

/**
 * Every object's own camera at a moment. Objects still to come wait just off the right edge,
 * ones gone wait just off the left; a parked one sits SLIDE.gap left of the one beside it.
 */
export function slideCameras(row: Row, tour: Tour, t: number): Camera[] {
  const p = tour.slide!
  const items = row.items
  const n = items.length
  const s = Math.exp(slideZoom(tour, t))
  const C = WIDTH * (p.aimX ?? 0.5)
  // Half its width, rings included; a star's glow reaches up to 240 px further (stars.ts maxPx).
  // A black hole's disc reaches far past the next one - side by side they would never both
  // show - so beside a neighbour only its framed room counts and the discs pass behind.
  const halfAt = (j: number, zoom: number) => (items[j].w / 2 + (items[j].draw.kind === 'hole' && !p.apart ? framedPad(items[j]) : items[j].pad)) * zoom
  const half = (j: number) => halfAt(j, s)
  const whole = (j: number) => (items[j].w / 2 + items[j].pad) * s
  const reach = (j: number) => (items[j].draw.kind === 'star' ? 260 : 4)
  // Something over 1e12 px wide (the universe while Earth fills the screen) waits further out: the computer's own
  // rounding is thousands of px there, which put it in the picture at frame 0 and gave it every caption (2026-12-10).
  const right = (j: number) => WIDTH + whole(j) + reach(j) + (whole(j) > 1e12 ? whole(j) * 1e-9 : 0)
  const left = (j: number) => -whole(j) - reach(j)
  const park = (j: number, k: number, at: number) => at - half(k) - SLIDE.gap - half(j)

  const leg = legAt(tour, t)
  if (tour.zoom && (leg.kind === 'empty' || leg.kind === 'entrance')) {
    // The zoom-in opening: the first object dead centre on the zoom's own camera, every other
    // one waiting off the right edge at that zoom.
    const zc = zoomCamera(row, tour, t)
    return items.map((item, j) => (j === 0 ? zc : { s: zc.s, left: WIDTH + (items[j].w / 2 + items[j].pad) * zc.s + reach(j) - centreX(item) * zc.s }))
  }
  const u = clampTo((t - leg.start) / Math.max(1e-9, leg.end - leg.start), 0, 1)
  const out = slideOut(u, p.ease)
  const into = slideIn(u, p.ease)
  const lerp = (a: number, b: number, e: number) => a + (b - a) * e
  const cx = items.map((_, j) => right(j))
  const lead = leadAt(tour, t)
  for (let j = 0; j < lead; j++) cx[j] = left(j)

  if (leg.kind === 'entrance') cx[0] = lerp(right(0), C, out)
  else if (leg.kind === 'hold') {
    const i = leg.index
    cx[i] = C
    if (p.keepPrevious && i > 0) cx[i - 1] = park(i - 1, i, C)
  } else if (leg.kind === 'travel' && !p.down && p.arrive[leg.from] - p.arrive[leg.from + 1] > Math.log(SLIDE.revealOver)) {
    // A HUGE step up (Sun -> UY Scuti, 909x): centred on its own giant size the new one starts
    // hundreds of screens off the right, the one before is shoved off the left at once, and the
    // screen was black for ~1 s (the user, 2026-10-16: "sun disappears, big star appears out of
    // nowhere"). So its EDGE is what slides: in from just off the right to where it ends up,
    // a curved wall coming in, and the one before is pushed along in front of it, shrinking.
    // Measured with `half` like everything else here: with a black hole's whole disc (pad) the
    // slide ended 616 px left of centre and the hold then snapped it there (2026-10-17).
    const i = leg.from
    const final = halfAt(i + 1, Math.exp(p.arrive[i + 1]))
    // It starts where it waited (its whole disc just off the right), so nothing pops in at u = 0.
    // A galaxy's painted disc fades out from 62% of its box (galaxy.ts), so the box's edge is
    // empty sky: sliding THAT in left the screen black ~1.5 s on SS Leporis -> Black Eye Galaxy
    // (2026-11-02). For a galaxy the edge that slides in is the part that shows.
    const seen = items[i + 1].draw.kind === 'galaxy' ? SLIDE.galaxySeen : 1
    cx[i + 1] = seen < 1
      ? lerp(WIDTH + reach(i + 1), C - final * seen, out) + half(i + 1) * seen
      : lerp(WIDTH + reach(i + 1) + whole(i + 1) - half(i + 1), C - final, out) + half(i + 1)
    // On the same curve towards where it ends up parked (at the final zoom), so it moves at once.
    const parked = C - final - SLIDE.gap - halfAt(i, Math.exp(p.arrive[i + 1]))
    cx[i] = p.keepPrevious ? lerp(C, parked, out) : lerp(C, left(i), into)
    if (p.keepPrevious && i > 0) cx[i - 1] = lerp(park(i - 1, i, C), left(i - 1), into)
  } else if (leg.kind === 'travel') {
    const i = leg.from
    cx[i + 1] = lerp(right(i + 1), C, out)
    // Kept, it sweeps left on the SAME curve as the new one and settles at the edge (speeding
    // up into a dead stop would look like hitting a wall); not kept, it speeds up and is gone.
    cx[i] = p.down ? lerp(C, left(i), slideIn(leavingFirst(u), 2))
      : p.keepPrevious ? lerp(C, park(i, i + 1, C), out) : lerp(C, left(i), into)
    if (p.keepPrevious && i > 0) cx[i - 1] = lerp(park(i - 1, i, C), left(i - 1), into)
  } else if (leg.kind === 'final') {
    // Everything slides to its place in the whole line-up while the zoom pulls back to it -
    // the ones already gone come back in from the left, the side they left by.
    const last = n - 1
    const mid = row.start + row.width / 2
    const e = ease(Math.min(1, (t - leg.start) / moveOf(tour)))
    // Where each starts from: queued off the left in order, never all on one spot - two
    // lined-up states have nothing on top of each other, so nothing is in between either.
    const from = items.map(() => C)
    for (let j = last - 1; j >= 0; j--) {
      const behind = from[j + 1] - half(j + 1) - SLIDE.gap - half(j)
      from[j] = p.keepPrevious && j === last - 1 ? behind : Math.min(left(j), behind)
    }
    for (let j = 0; j < n; j++) cx[j] = lerp(from[j], WIDTH / 2 + (centreX(items[j]) - mid) * s, e)
  }
  // Never on top of each other: anything the next one catches up with is pushed along ahead of
  // it. (Not in the final shot: between two lined-up states nothing overlaps, and the row's own
  // gaps there can be narrower than SLIDE.gap.)
  if (leg.kind !== 'final') {
    for (let j = Math.min(lead, n - 1) - 1; j >= 0; j--) cx[j] = Math.min(cx[j], cx[j + 1] - half(j + 1) - SLIDE.gap - half(j))
  }
  // A capped slide down: the one leaving is on its OWN zoom (the shared one belongs to the new one).
  if (p.cap != null && leg.kind === 'travel') {
    const i = leg.from
    const sl = Math.exp(capped(p, slideHoldEnd(tour, i), p.arrive[i + 1], u).leave)
    // Its way out measured at its OWN size (at the new one's zoom it was thrown off at once), and still never on the new one.
    const leaveTo = -(items[i].w / 2 + items[i].pad) * sl - reach(i)
    const ownHalf = halfAt(i, sl)
    cx[i] = Math.min(lerp(C, leaveTo, slideIn(leavingFirst(u), 2)), cx[i + 1] - half(i + 1) - SLIDE.gap - ownHalf)
    return items.map((item, j) => (j === i ? { s: sl, left: cx[j] - centreX(item) * sl } : { s, left: cx[j] - centreX(item) * s }))
  }
  return items.map((item, j) => ({ s, left: cx[j] - centreX(item) * s }))
}

/** How fast the picture moves while sliding (motionAt's units): the object in front's slide, and the zoom. */
export function slideMotion(row: Row, tour: Tour, t: number): { pan: number; zoom: number } {
  if (t <= 0) return { pan: 0, zoom: 0 }
  const lead = leadAt(tour, t)
  const now = slideCameras(row, tour, t)[lead]
  const before = slideCameras(row, tour, t - 1 / FPS)[lead]
  const x = centreX(row.items[lead])
  return { pan: now.left + x * now.s - (before.left + x * before.s), zoom: Math.abs(Math.log(now.s / before.s)) * (WIDTH / 2) }
}
