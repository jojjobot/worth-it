/**
 * Where everything goes: every object on the ground line, and the camera at every frame.
 *
 * The same discipline as ranking-maker's playback.ts: this file decides, the scene only
 * draws. The live preview and the rendered MP4 are the SAME React scene reading these
 * numbers, so the two cannot disagree about where a thing is or when a label appears.
 *
 * World units are metres, x runs left to right from the smallest object's left edge.
 * The camera is { s: pixels per metre, left: the screen x of world x = 0 }.
 */
import type { Thing } from './parse'

export const WIDTH = 1080
export const HEIGHT = 1920
export const FPS = 30
/** The ground line sits this far down the screen; below it is ground. */
export const GROUND_Y = Math.round(HEIGHT * 0.8)
/** The final wide shot is held this long. */
export const HOLD_SECONDS = 2

/** A plain rectangle is this wide for its height. */
export const RECT_ASPECT = 0.25
/** The gap between two neighbours, as a share of their average width. */
const GAP = 0.3
/** How much of the room above the ground the smallest fills at the start, and the biggest at the end. */
const START_FILL = 0.62
const END_FILL = 0.88
/** Of the screen width. */
const START_WIDE = 0.7
const END_WIDE = 0.9
/**
 * Ease-out: the pull-back starts fast and slows as it widens. Applied to the zoom in LOG
 * space, so every doubling of size gets its share of the time - zooming evenly in metres
 * would lose the human in the first second and spend the rest crawling past the tower.
 */
const EASE_POWER = 2.2

export type Shape = { url: string; aspect: number }
export type Shapes = Record<string, Shape>
/** assets/textures, keyed by LOWER-CASE file name. `average` paints the flat stand-in. */
export type Texture = { url: string; average: string | null }
export type Textures = Record<string, Texture>

/** The starfield picture, from the same folder as the planet textures. */
export const STARS_FILES = ['2k_stars.jpg', 'stars.jpg']
export const starsIn = (textures: Textures): Texture | null =>
  STARS_FILES.map((f) => textures[f]).find(Boolean) ?? null

/**
 * What an object is drawn as. `box` is also the fallback for an `image` whose picture is
 * not in assets/objects - the page says which file it looked for.
 */
export type Draw =
  | { kind: 'box' }
  | { kind: 'silhouette'; url: string }
  | { kind: 'sphere' }
  | { kind: 'photo'; url: string }
  /** A textured 3D sphere (sphere3d with its texture found), with its ring picture if it has one. */
  | { kind: 'globe'; url: string; average: string | null; ring: string | null }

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

/** "saturn-ring.png" (the brief) or "2k_saturn_ring_alpha.png" (the downloaded set). */
export function ringCandidates(thing: Thing): string[] {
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

/**
 * The files a sphere3d line looks for: the one it names, or else - from the name -
 * "2k_jupiter.jpg" (how the downloaded set is named) and then "jupiter.jpg".
 */
export function textureCandidates(thing: Thing): string[] {
  if (thing.texture) return [thing.texture]
  return [`2k_${thing.slug.replace(/-/g, '_')}.jpg`, `${thing.slug}.jpg`]
}

export function textureFor(thing: Thing, textures: Textures): Texture | null {
  for (const file of textureCandidates(thing)) {
    const t = textures[file.toLowerCase()]
    if (t) return t
  }
  return null
}

/** sphere3d lines whose texture is not in assets/textures. They are drawn as a flat circle. */
export function missingTextures(things: Thing[], textures: Textures): Thing[] {
  return things.filter((t) => t.shape === 'sphere3d' && !textureFor(t, textures))
}

function drawFor(thing: Thing, silhouettes: Shapes, photos: Shapes, textures: Textures): { draw: Draw; aspect: number } {
  if (thing.shape === 'circle') return { draw: { kind: 'sphere' }, aspect: 1 }
  if (thing.shape === 'sphere3d') {
    const t = textureFor(thing, textures)
    const ring = t ? ringFor(thing, textures)?.url ?? null : null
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

export type Row = { items: Placed[]; width: number; tallest: number }

/**
 * The number typed in is the object's BIGGEST measurement. A picture wider than it is tall
 * (a whale, a bus) takes it as its length and lies flat; everything else stands up to it.
 * A sphere is as wide as it is tall, so its diameter is the number.
 */
export function placeRow(things: Thing[], shapes: Shapes, photos: Shapes = {}, textures: Textures = {}): Row {
  const sized = things.map((thing) => {
    const { draw, aspect } = drawFor(thing, shapes, photos, textures)
    const w = aspect > 1 ? thing.metres : thing.metres * aspect
    const h = aspect > 1 ? thing.metres / aspect : thing.metres
    // Rings reach 2.27x the radius: that much room is kept clear on each side, or they would
    // cut into the neighbours. The object itself - and its label's size - stays the planet.
    const pad = draw.kind === 'globe' && draw.ring ? (RING.outer - 1) * (w / 2) : 0
    return { thing, w, h, pad, draw }
  })
  const items: Placed[] = []
  let x = 0
  sized.forEach((s, i) => {
    const prev = sized[i - 1]
    if (prev) x += GAP * ((prev.w + 2 * prev.pad + s.w + 2 * s.pad) / 2)
    x += s.pad
    items.push({ ...s, x })
    x += s.w + s.pad
  })
  return { items, width: x, tallest: Math.max(0, ...items.map((p) => p.h)) }
}

export type Camera = { s: number; left: number }

/** Room above the ground for the objects, leaving the top for the labels. */
export function roomAbove(fontSize: number): number {
  return GROUND_Y - (fontSize * 2.6 + 120)
}

/** The opening close-up on the smallest, and the final shot that fits the whole row. */
export function cameraEnds(row: Row, fontSize: number): { start: Camera; end: Camera } {
  const room = roomAbove(fontSize)
  const first = row.items[0]
  const endS = Math.min((END_FILL * room) / row.tallest, (END_WIDE * WIDTH) / row.width)
  // Never zoom IN: if everything is about the same size, the "close-up" is the wide shot.
  const startS = Math.max(endS, Math.min((START_FILL * room) / first.h, (START_WIDE * WIDTH) / first.w))
  return {
    start: { s: startS, left: WIDTH / 2 - (first.x + first.w / 2) * startS },
    end: { s: endS, left: WIDTH / 2 - (row.width / 2) * endS },
  }
}

/** 0 at the first frame, 1 once the pull-back is done (the last HOLD_SECONDS stay at 1). */
export function progressAt(frame: number, totalFrames: number): number {
  const moving = Math.max(1, totalFrames - HOLD_SECONDS * FPS - 1)
  const u = Math.min(1, Math.max(0, frame / moving))
  return 1 - Math.pow(1 - u, EASE_POWER)
}

export function cameraAt(ends: { start: Camera; end: Camera }, p: number): Camera {
  const { start, end } = ends
  return {
    s: Math.exp(Math.log(start.s) + (Math.log(end.s) - Math.log(start.s)) * p),
    // In screen pixels, so the smallest glides from the middle to its final place while
    // the bigger ones come in from the right.
    left: start.left + (end.left - start.left) * p,
  }
}

export type OnScreen = { left: number; width: number; top: number; height: number }

export function onScreen(item: Placed, cam: Camera): OnScreen {
  const height = item.h * cam.s
  return { left: cam.left + item.x * cam.s, width: item.w * cam.s, top: GROUND_Y - height, height }
}

export function framesFor(seconds: number): number {
  return Math.max(Math.round(seconds * FPS), (HOLD_SECONDS + 1) * FPS)
}

// ---------------------------------------------------------------------------------------
// Labels
// ---------------------------------------------------------------------------------------

/** A label fades in over this long once its object comes into view. */
const LABEL_FADE_SECONDS = 0.5
/** An object has to be at least this many pixels tall (and on screen) to count as "in view". */
const SEEN_PX = 6

export type LabelBox = { item: Placed; cx: number; top: number; width: number; height: number; opacity: number }

/** Roughly how wide a label is. Bold sans-serif runs a little over half its size per letter. */
function labelSize(item: Placed, fontSize: number) {
  const name = item.thing.name.length * fontSize * 0.6
  // "8,849 m" or "139,820 km" - the size line under the name
  const size = (item.thing.metres >= 1e4 ? 10 : 8) * fontSize * 0.72 * 0.6
  return { width: Math.max(name, size) + fontSize * 0.9, height: fontSize * 2.05 }
}

/** The first frame each object is in view - where its label starts to fade in. */
export function firstSeen(row: Row, ends: { start: Camera; end: Camera }, totalFrames: number): number[] {
  return row.items.map((item) => {
    for (let f = 0; f < totalFrames; f++) {
      const b = onScreen(item, cameraAt(ends, progressAt(f, totalFrames)))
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
export function labelsAt(row: Row, cam: Camera, frame: number, seen: number[], fontSize: number): LabelBox[] {
  const tooSmall = fontSize * 1.1
  const bigEnough = fontSize * 1.9
  const boxes: LabelBox[] = row.items.map((item, i) => {
    const b = onScreen(item, cam)
    const { width, height } = labelSize(item, fontSize)
    // Kept on screen at the sides and the top, so a label is never half cut off.
    const cx = Math.min(WIDTH - width / 2 - 16, Math.max(width / 2 + 16, b.left + b.width / 2))
    const top = Math.max(40, b.top - 16 - height)
    const fadeIn = seen[i] === 0 ? 1 : clamp01((frame - seen[i]) / (LABEL_FADE_SECONDS * FPS))
    const onIt = b.left < WIDTH && b.left + b.width > 0 ? 1 : 0
    return { item, cx, top, width, height, opacity: fadeIn * onIt * smooth(tooSmall, bigEnough, b.height) }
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
