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

export type Placed = {
  thing: Thing
  /** World position of the left edge, and size, in metres. */
  x: number
  w: number
  h: number
  picture: Shape | null
}

export type Row = { items: Placed[]; width: number; tallest: number }

/**
 * The number typed in is the object's BIGGEST measurement. A picture wider than it is tall
 * (a whale, a bus) takes it as its length and lies flat; everything else stands up to it.
 */
export function placeRow(things: Thing[], shapes: Shapes): Row {
  const sized = things.map((thing) => {
    const picture = shapes[thing.slug] ?? null
    const aspect = picture?.aspect ?? RECT_ASPECT
    const w = aspect > 1 ? thing.metres : thing.metres * aspect
    const h = aspect > 1 ? thing.metres / aspect : thing.metres
    return { thing, w, h, picture }
  })
  const items: Placed[] = []
  let x = 0
  sized.forEach((s, i) => {
    if (i > 0) x += GAP * ((sized[i - 1].w + s.w) / 2)
    items.push({ ...s, x })
    x += s.w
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
