/**
 * Storms (`Name | size | storm | <kind> | <colour> [| bands]`, 2026-10-04). A flat circle is a
 * dead thing for a spinning vortex, so each kind is DRAWN by a shader (src/video/stormShader.ts)
 * on one camera-facing rectangle, like the micro shapes and the black hole. This file decides
 * everything the shader is told - kind, colour, seed, the banded strip - and how the storm's
 * box sits in the row.
 *
 * The kinds: hurricane (spiral bands winding into a clear eye, the inner ones turning faster),
 * oval (the Great Red Spot / Great Dark Spot: turbulent bands flowing round the long axis, a
 * lighter rim, optionally a strip of the planet's own cloud bands behind it), hexagon (Saturn's:
 * straight edges, a jet stream round the edge, a vortex in the middle, turning as one) and
 * funnel (a tornado: a curved tapering column, debris swirling at its foot).
 *
 * Plain TS, no imports from the page, so node runs it (verify:storm).
 */

export type StormKind = 'hurricane' | 'oval' | 'hexagon' | 'funnel'
export const STORM_KINDS: StormKind[] = ['hurricane', 'oval', 'hexagon', 'funnel']

/** The words a line may use for each kind. */
const KIND_WORDS: Record<string, StormKind> = {
  hurricane: 'hurricane', cyclone: 'hurricane', typhoon: 'hurricane', spiral: 'hurricane',
  oval: 'oval', spot: 'oval', vortex: 'oval',
  hexagon: 'hexagon', hex: 'hexagon',
  funnel: 'funnel', tornado: 'funnel', twister: 'funnel', waterspout: 'funnel',
}

export function readStormKind(raw: string): StormKind | null {
  return KIND_WORDS[raw.trim().toLowerCase().replace(/\s+/g, ' ')] ?? null
}

/** The flag that puts the planet's cloud bands behind an oval. */
export const isBandsFlag = (raw: string) => /^(?:bands|banded|with bands)$/i.test(raw.trim())

/** No kind on the line: guessed from the name (a note says so), else a hurricane. */
export function guessStormKind(name: string): StormKind {
  const n = name.toLowerCase()
  if (/tornado|twister|funnel|waterspout|dust devil/.test(n)) return 'funnel'
  if (/hexagon/.test(n)) return 'hexagon'
  if (/\bspot\b|\boval\b|\banticyclone\b/.test(n)) return 'oval'
  return 'hurricane'
}

/** The colour each kind takes when the line names none. */
export const STORM_COLOURS: Record<StormKind, string> = {
  hurricane: '#9aa9ba', oval: '#c1502e', hexagon: '#d9c08a', funnel: '#6b7a8c',
}

/**
 * The box each kind stands in, as width / height. The size typed is the WIDTH for every kind -
 * a hurricane's and an oval's width is their biggest side anyway, and a tornado's size is how
 * wide it is (agreed 2026-10-04), so its column stands FUNNEL_TALL times that.
 *
 * Seen from above, the Great Red Spot is about 16,000 x 10,000 km (0.65); the hexagon is
 * measured corner to corner and turns, so it gets the round box it turns in.
 */
export const FUNNEL_TALL = 2.5
export const STORM_ASPECT: Record<StormKind, number> = {
  hurricane: 1, oval: 1 / 0.65, hexagon: 1, funnel: 1 / FUNNEL_TALL,
}

/**
 * How far the drawn rectangle reaches past the box, as a multiple of each half-side: a
 * hurricane's wispy outer edge, an oval's banded strip above and below it. Not counted when
 * spacing the row - like a star's glow, a wisp may reach into the gap.
 */
export const STORM_REACH: Record<StormKind, { x: number; y: number }> = {
  hurricane: { x: 1.12, y: 1.12 }, oval: { x: 1.06, y: 1.08 }, hexagon: { x: 1.06, y: 1.06 }, funnel: { x: 1.1, y: 1.04 },
}
/**
 * An oval with `bands`: the strip reaches this many of the oval's half-heights up and down. Its
 * WIDTH stays the oval's own, so it never reaches a neighbour; nothing stands above or below.
 */
export const BANDS_TALL = 1.9

export type StormLook = {
  kind: StormKind
  /** Base colour, [r, g, b] 0-1 sRGB; every shade is derived from it in the shader. */
  colour: [number, number, number]
  /** 0-1, from the name: its own arms, turbulence and timing, the same in every render. */
  seed: number
  /** Oval only: the planet's cloud bands behind it. */
  bands: boolean
  /**
   * Funnel only: seen FROM ABOVE - standing on the @zoomfrom body's surface, where a side-on
   * funnel lay on the ground like a sticker (the user, 2026-10-04: "more like the second one",
   * the hurricane). A tight, fast vortex with a dark core and a ring of dust; round, as wide as
   * the number.
   */
  topDown: boolean
}

function hashOf(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return (h >>> 0) / 4294967296
}

const hex = (c: string): [number, number, number] => {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c)
  return m ? [parseInt(m[1], 16) / 255, parseInt(m[2], 16) / 255, parseInt(m[3], 16) / 255] : [0.6, 0.65, 0.7]
}

export function stormLook(kind: StormKind, name: string, colour: string | null, bands: boolean, onSurface = false): StormLook {
  return { kind, colour: hex(colour ?? STORM_COLOURS[kind]), seed: hashOf(kind + ':' + name), bands: kind === 'oval' && bands, topDown: kind === 'funnel' && onSurface }
}

/** The box a storm stands in, width / height: a funnel seen from above is round. */
export const aspectOf = (look: StormLook) => (look.topDown ? 1 : STORM_ASPECT[look.kind])

/** The drawn rectangle's half-sides in px, from the box's half-sides on screen. */
export function stormRect(look: StormLook, halfW: number, halfH: number, capped = false): { x: number; y: number } {
  const reach = STORM_REACH[look.topDown ? 'hurricane' : look.kind]
  const r = { x: halfW * reach.x, y: halfH * (look.bands ? BANDS_TALL * 1.04 : reach.y) }
  if (!capped) return r
  // Drawn on screen, the margin past the storm's box is capped in px (2026-11-03): a 12,000 km storm waiting
  // off the right edge at a fireball's zoom reached 6% of millions of px across the whole frame (an orange flood).
  return { x: Math.min(r.x, halfW + STORM_MARGIN_MAX_PX), y: look.bands ? r.y : Math.min(r.y, halfH + STORM_MARGIN_MAX_PX) }
}
/** See stormRect: at an arrival (~300 px) the margin is ~20-40 px, far under this. */
export const STORM_MARGIN_MAX_PX = 200
