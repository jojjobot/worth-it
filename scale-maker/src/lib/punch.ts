/**
 * The Style setting (2026-10-04): 'natural' = how it looked before, 'punch' = built to grab the
 * eye at thumbnail size on a phone - saturated, contrasty, a bright rim on every object, a glow
 * round it, the defining features pushed. The NUMBERS never change: sizes, positions, labels are
 * untouched. Only how things are drawn.
 *
 * Most of it is ONE pass over the objects layer in ScaleScene (CSS saturate/contrast + an SVG
 * filter for the rim, the glow and a little sharpening), so it reaches every shape - sphere3d,
 * star3d, micro, storm, black holes, flat shapes, anything added later - the same way. The few
 * things a whole-picture pass cannot know (where a hurricane's eye is, which planet is Mars, how
 * the sun falls on a sphere) are switched in each shape's own drawing, from `punchOf`.
 *
 * Plain TS, no imports from the page, so node runs it (verify:punch).
 */

export type Style = 'punch' | 'natural'

/** The four sliders. saturation/contrast are CSS multipliers; rim and glow 0-100. */
export type PunchLevels = { saturation: number; contrast: number; rim: number; glow: number }

export const DEFAULT_PUNCH: PunchLevels = { saturation: 1.4, contrast: 1.2, rim: 60, glow: 40 }
export const PUNCH_LIMITS = { saturation: [1, 2], contrast: [1, 1.6], rim: [0, 100], glow: [0, 100] } as const

/** Everything the drawing needs, worked out once. Natural = every number neutral. */
export type PunchLook = {
  on: boolean
  saturation: number
  contrast: number
  /** 0-1. */
  rim: number
  glow: number
}

const clamp = (v: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : lo))

export function punchOf(style: Style | undefined, levels: Partial<PunchLevels> | undefined): PunchLook {
  // Older saved scenes have no style: Punch, the default.
  if (style === 'natural') return { on: false, saturation: 1, contrast: 1, rim: 0, glow: 0 }
  const l = { ...DEFAULT_PUNCH, ...levels }
  return {
    on: true,
    saturation: clamp(l.saturation, PUNCH_LIMITS.saturation),
    contrast: clamp(l.contrast, PUNCH_LIMITS.contrast),
    rim: clamp(l.rim, PUNCH_LIMITS.rim) / 100,
    glow: clamp(l.glow, PUNCH_LIMITS.glow) / 100,
  }
}

/**
 * The whole-picture pass, in px at 1080 x 1920. The rim is the object's own edge on the side AWAY
 * from the light (lower right - where the night side would melt into the sky), `width` px wide;
 * the glow is the picture blurred and laid under itself; `sharpen` is an unsharp mask that crisps
 * crater rims, cloud edges and band boundaries.
 */
export const PASS = {
  /**
   * 7 px wide, 2.5 soft read as an OUTLINE on a phone - a drawing (the user, 2026-10-04). Now a
   * wide band, feathered and kept INSIDE the object, fading inwards from the edge: light falling
   * on a curved surface.
   */
  rimWidth: 18,
  rimSoft: 9,
  /** The rim's colour: white, plus this much of the object's own (blurred) colour, brightened. */
  rimOwn: 1.4,
  rimWhite: 0.55,
  glowRadius: 18,
  /** At glow 100 the glow is this strong (alpha multiplier on the blurred picture). 1.6 hardly showed at 40%. */
  glowMost: 2.6,
  sharpen: 0.6,
  sharpenRadius: 2.2,
}

/**
 * The sun on the 3D planets, natural vs punch: a harder light and less fill, so the terminator
 * is a confident line and the lit side is bright. (Planets3D LIGHT is the natural one.)
 */
export const PUNCH_LIGHT = { strength: 3.4, ambient: 0.035 }

/**
 * Planets whose look IS their colour, pushed (a multiply on the texture - every channel <= 1, so
 * it can only take away what is not that colour). Found by the texture's file name.
 */
export const PUNCH_TINTS: { match: RegExp; tint: [number, number, number] }[] = [
  { match: /mars/i, tint: [1, 0.72, 0.6] },
  { match: /uranus/i, tint: [0.72, 1, 1] },
  { match: /neptune/i, tint: [0.62, 0.86, 1] },
]

export function tintFor(textureUrl: string | null, on: boolean): [number, number, number] {
  if (!on || !textureUrl) return [1, 1, 1]
  const file = decodeURIComponent(textureUrl.split('/').pop() ?? '')
  return PUNCH_TINTS.find((t) => t.match.test(file))?.tint ?? [1, 1, 1]
}

/** Saturn's rings in punch: brighter, and the gaps between the bands cleaner (an alpha curve). */
export const PUNCH_RINGS = { emissive: 0.9, gapLow: 0.1, gapHigh: 0.7 }
