/**
 * The `cosmic` shape (2026-10-14, the user: "not as a solid sphere but more movement, vibrating
 * colours, doesn't have to be realistic, just as catching as possible" - after An-Ki's universe
 * Short). Neon line-work drawn by a shader (src/video/cosmicShader.ts), never a texture file:
 *
 *  - burst   a hot core and ~90 flickering spikes, a second set turning slowly the other way
 *  - wire    a wireframe globe turning on a tipped axis, its far side faint through the front
 *  - web     a drifting cosmic web: glowing filaments and brighter knots where they meet
 *  - rings   ripples running outward and two tilted dashed rings spinning round
 *
 * The k-th cosmic object in the row wears the k-th look (like the black holes' palettes), so
 * neighbours never match. Every look shimmers through the colours either side of its own, and
 * pulses on the beat when beat sync is on. The size is the DIAMETER of the main shape; glow and
 * spike tips reach COSMIC_REACH past it and are not counted in the spacing.
 */
export const COSMIC_KINDS = ['burst', 'wire', 'web', 'rings'] as const
export type CosmicKind = (typeof COSMIC_KINDS)[number]

/** How far the drawn square reaches, in radii (glow and spike tips past the shape). */
export const COSMIC_REACH = 1.35
/**
 * ...but never more than this many screen px past the shape (2026-11-03): uncapped, the Fermi bubbles waiting
 * off the right edge at a fireball's zoom reached 35% of a radius of billions of px over the whole frame (teal
 * floods, grey rectangles). At an arrival (~300 px radius) the glow is ~105 px, under the cap - unchanged.
 */
export const COSMIC_GLOW_MAX_PX = 160
/** The drawn square's reach in radii for a shape `rPx` screen px in radius. */
export const cosmicReach = (rPx: number) => Math.min(COSMIC_REACH, 1 + COSMIC_GLOW_MAX_PX / Math.max(rPx, 1e-6))

export type CosmicLook = { kind: CosmicKind; colour: [number, number, number]; seed: number }

function hexToRgb(hex: string | null): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex ?? '')
  if (!m) return [0.6, 0.7, 1]
  const n = parseInt(m[1], 16)
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

function seedOf(name: string): number {
  let h = 2166136261
  for (const c of name) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return ((h >>> 0) % 10000) / 100
}

/** The look of the k-th cosmic object in the row. */
export function cosmicLook(k: number, name: string, colour: string | null): CosmicLook {
  return { kind: COSMIC_KINDS[k % COSMIC_KINDS.length], colour: hexToRgb(colour), seed: seedOf(name) }
}
