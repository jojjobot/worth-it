/**
 * Microscopic objects (`Name | size | micro | <kind> | <colour>`, 2026-10-02). A flat circle reads
 * as a glowing star or a planet; a cell, a virus or an atom needs its own look, and no photograph
 * exists to wrap round them - so each kind is DRAWN by a shader (src/video/microShader.ts) on one
 * camera-facing square, like the black hole. This file decides everything the shader is told:
 * the kind, its colours, its seed, how its box sits in the row, how far its square reaches.
 *
 * The kinds: cell (soft disc, membrane rim, a dimple for red blood cells), bacterium (a capsule
 * with flagella), virus (icosahedron with spike proteins), helix (DNA), atom (a probability
 * cloud round a bright nucleus - no balls on orbits), mineral (a tumbling faceted chunk).
 *
 * Plain TS, no imports from the page, so node runs it (verify:micro).
 */

export type MicroKind = 'cell' | 'bacterium' | 'virus' | 'helix' | 'atom' | 'mineral' | 'comet'
export const MICRO_KINDS: MicroKind[] = ['cell', 'bacterium', 'virus', 'helix', 'atom', 'mineral', 'comet']

/** The words a line may use for each kind. */
const KIND_WORDS: Record<string, MicroKind> = {
  cell: 'cell', bloodcell: 'cell', 'blood cell': 'cell',
  bacterium: 'bacterium', bacteria: 'bacterium', bacillus: 'bacterium', rod: 'bacterium',
  virus: 'virus', virion: 'virus',
  helix: 'helix', dna: 'helix', 'double helix': 'helix',
  atom: 'atom',
  mineral: 'mineral', crystal: 'mineral', grain: 'mineral', rock: 'mineral',
  comet: 'comet',
}

export function readMicroKind(raw: string): MicroKind | null {
  return KIND_WORDS[raw.trim().toLowerCase().replace(/\s+/g, ' ')] ?? null
}

/** No kind on the line: guessed from the name (a note says so), else a cell. */
export function guessMicroKind(name: string): MicroKind {
  const n = name.toLowerCase()
  if (/virus|virion|phage|covid|influenza|hiv|corona/.test(n)) return 'virus'
  if (/\bdna\b|\brna\b|helix|gene|chromosome/.test(n)) return 'helix'
  if (/atom|hydrogen|helium|carbon|oxygen|proton|nucleus/.test(n)) return 'atom'
  if (/bacteri|bacillus|e\.? ?coli|salmonella|microbe/.test(n)) return 'bacterium'
  if (/sand|salt|crystal|mineral|grain|dust|quartz|sugar|rock/.test(n)) return 'mineral'
  return 'cell'
}

/** The colour each kind takes when the line names none. */
export const MICRO_COLOURS: Record<MicroKind, string> = {
  cell: '#c0392b', bacterium: '#7fb069', virus: '#9b59b6', helix: '#3498db', atom: '#ecf0f1', mineral: '#d9c7a0', comet: '#8a8278',
}

/**
 * The box each kind stands in, as width / height (the size typed is the BIGGER side). A
 * bacterium lies along the row (2:1, plus room to tumble), DNA stands up, the rest are round.
 */
export const MICRO_ASPECT: Record<MicroKind, number> = {
  cell: 1, bacterium: 1.8, virus: 1, helix: 0.36, atom: 1, mineral: 1, comet: 1,
}

/**
 * How far the drawn square reaches from the centre, as a multiple of HALF the box's bigger side:
 * room for the faint glow (and a bacterium's flagella, which trail off its back end). The glow
 * is not counted when spacing the row - like a star's, it may reach into the gap.
 */
export const MICRO_SQUARE: Record<MicroKind, number> = {
  cell: 1.3, bacterium: 1.95, virus: 1.3, helix: 1.15, atom: 1.25, mineral: 1.3, comet: 2.4,
}

export type MicroLook = {
  kind: MicroKind
  /** Base colour, [r, g, b] 0-1 sRGB; every shade, facet and rim is derived from it in the shader. */
  colour: [number, number, number]
  /** 0-1, from the name: its own tumble, facets, spikes and noise, the same in every render. */
  seed: number
  /** A red blood cell: biconcave, so a darker dimple in the middle. */
  dimple: boolean
  /** A human egg cell (egg / ovum / oocyte in the name): a clear shell, grainy inside, a nucleus. */
  egg?: boolean
  /** A comet only: the nucleus's shape, its vents and its gas colours. */
  comet?: CometLook
}

type Vec3 = [number, number, number]
type Lobe = [number, number, number, number]
/** Two lobes (x, y, z, radius, the long way along x) and how thick a neck joins them (0 = none). */
export type CometLook = { a: Lobe; b: Lobe; neck: number; gas: Vec3; dust: Vec3; roll: number; spin: number; ventAt: Vec3[]; ventDir: Vec3[] }

/**
 * The nuclei (2026-11-04, the user: make the textures more engaging - plain balls read as marbles). Hartley 2 and 67P
 * are their real shapes, found by NAME; everyone else takes a lumpy potato in turn, the last ones nearly round.
 */
const BONE: [Lobe, Lobe, number] = [[-0.62, 0, 0, 0.36], [0.62, 0.03, 0, 0.38], 0.17]
const DUCK: [Lobe, Lobe, number] = [[-0.42, -0.04, 0, 0.56], [0.54, 0.14, 0.06, 0.4], 0]
const POTATOES: [Lobe, Lobe, number][] = [
  [[-0.25, 0, 0, 0.7], [0.42, 0.1, -0.1, 0.52], 0],
  [[-0.35, 0.12, 0.1, 0.55], [0.3, -0.12, 0, 0.62], 0],
  [[-0.18, 0, 0, 0.78], [0.5, 0.18, 0.1, 0.42], 0],
  [[-0.1, -0.05, 0, 0.82], [0.35, 0.25, -0.2, 0.5], 0],
  [[0, 0, 0, 0.92], [0.1, 0.2, 0.2, 0.7], 0],
]
/** The gas each comet in the row glows with, in turn, so neighbours never match. */
export const COMET_GAS = ['#36f5c8', '#4aa8ff', '#ffc94d', '#7dffa0', '#a88bff', '#3fe0ff', '#ff9d5c', '#d6f4ff']
/** A spin of 8-11 s a turn, about the LONG axis - so the width on screen stays the size typed. */
const COMET_SPIN = { least: 0.57, most: 0.79 }
/** Share of the box the lobes fill; the lumps on them (up to 0.08) take it to the edge. */
const COMET_FILL = 0.92

export function cometLook(k: number, name: string, seed: number): CometLook {
  const n = name.toLowerCase()
  const [a0, b0, neck] = /hartley/.test(n) ? BONE : /67p|churyumov/.test(n) ? DUCK : POTATOES[k % POTATOES.length]
  const lo = Math.min(a0[0] - a0[3], b0[0] - b0[3]), hi = Math.max(a0[0] + a0[3], b0[0] + b0[3])
  const scale = (2 * COMET_FILL) / (hi - lo), mid = (lo + hi) / 2
  const fit = (l: Lobe): Lobe => [(l[0] - mid) * scale, l[1] * scale, l[2] * scale, l[3] * scale]
  const a = fit(a0), b = fit(b0)
  let s = Math.floor(seed * 2 ** 31) || 1
  const rnd = () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) ^ Math.imul(s ^ (s >>> 13), 3266489917)), ((s >>> 0) % 100000) / 100000)
  const ventAt: Vec3[] = [], ventDir: Vec3[] = []
  for (let i = 0; i < 4; i++) {
    const z = 2 * rnd() - 1, t = 2 * Math.PI * rnd(), r = Math.sqrt(1 - z * z)
    const d: Vec3 = [r * Math.cos(t), r * Math.sin(t), z]
    const l = i % 2 ? a : b
    ventDir.push(d)
    ventAt.push([l[0] + d[0] * l[3], l[1] + d[1] * l[3], l[2] + d[2] * l[3]])
  }
  const gas = hex(COMET_GAS[k % COMET_GAS.length])
  const warm = hex('#ffd9a0')
  return {
    a, b, neck: neck * scale, gas,
    dust: gas.map((v, i) => v + (warm[i] - v) * 0.7) as Vec3,
    roll: (rnd() - 0.5) * 28,
    spin: (k % 2 ? -1 : 1) * (COMET_SPIN.least + (COMET_SPIN.most - COMET_SPIN.least) * rnd()),
    ventAt, ventDir,
  }
}

function hashOf(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return (h >>> 0) / 4294967296
}

const hex = (c: string): [number, number, number] => {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c)
  return m ? [parseInt(m[1], 16) / 255, parseInt(m[2], 16) / 255, parseInt(m[3], 16) / 255] : [0.8, 0.8, 0.8]
}

export function microLook(kind: MicroKind, name: string, colour: string | null, k = 0): MicroLook {
  const seed = hashOf(kind + ':' + name)
  return {
    kind,
    colour: hex(colour ?? MICRO_COLOURS[kind]),
    seed,
    dimple: kind === 'cell' && /red blood|erythrocyte|\brbc\b/i.test(name),
    egg: kind === 'cell' && /egg|ovum|oocyte/i.test(name),
    ...(kind === 'comet' ? { comet: cometLook(k, name, seed) } : {}),
  }
}

/**
 * The mineral's facets: the planes whose inside is the chunk, each [nx, ny, nz, distance], unit
 * normals. Six caps along the axes keep it closed; the rest are random cuts from the seed, so
 * every grain is its own shape. Made here (not in the shader) so a test can check it is closed.
 */
export const MINERAL_PLANES = 18
export function mineralPlanes(seed: number): [number, number, number, number][] {
  let s = Math.floor(seed * 2 ** 31) || 1
  const rnd = () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) ^ Math.imul(s ^ (s >>> 13), 3266489917)), ((s >>> 0) % 100000) / 100000)
  const out: [number, number, number, number][] = []
  const axes: [number, number, number][] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]
  for (const a of axes) out.push([a[0], a[1], a[2], 0.68 + 0.16 * rnd()])
  while (out.length < MINERAL_PLANES) {
    // A uniform direction on the sphere.
    const z = 2 * rnd() - 1
    const t = 2 * Math.PI * rnd()
    const r = Math.sqrt(1 - z * z)
    out.push([r * Math.cos(t), r * Math.sin(t), z, 0.56 + 0.2 * rnd()])
  }
  // Random cuts leave chunks of any size; scaled so the farthest corner (after the shader's
  // stretch) sits at MINERAL_REACH, every grain fills its box the same and none is trimmed.
  const k = MINERAL_REACH / mineralReach(out)
  return out.map(([x, y, z, w]) => [x, y, z, w * k])
}

/** The shader squashes the chunk by this (x, y, z) - must match STRETCH in microShader.ts. */
export const MINERAL_STRETCH = [1, 0.8, 0.9] as const
/** How far out the farthest corner reaches, in body units (the ray-march stops at 1). */
export const MINERAL_REACH = 0.96

/** The farthest point of the cut chunk from its centre, stretched: sampled in 2000 directions. */
export function mineralReach(planes: [number, number, number, number][]): number {
  let most = 0
  const n = 2000
  for (let i = 0; i < n; i++) {
    const z = 1 - (2 * (i + 0.5)) / n
    const r = Math.sqrt(1 - z * z)
    const t = i * 2.399963
    const d = [r * Math.cos(t), r * Math.sin(t), z]
    // Out along d until the first plane stops it.
    let reach = Infinity
    for (const [x, y, zz, w] of planes) {
      const along = x * d[0] + y * d[1] + zz * d[2]
      if (along > 1e-9) reach = Math.min(reach, w / along)
    }
    most = Math.max(most, Math.hypot(d[0] * reach * MINERAL_STRETCH[0], d[1] * reach * MINERAL_STRETCH[1], d[2] * reach * MINERAL_STRETCH[2]))
  }
  return most
}

// ---------------------------------------------------------------------------------------
// The optional microscope grid and scale bar
// ---------------------------------------------------------------------------------------

/** Grid spacing on screen (px), how strong its lines are at most, the bar's target length (px). */
export const MICRO_GRID = { spacing: 120, alpha: 0.08, barPx: 220 }

/**
 * The scale bar for `pxPerMetre` on screen: the longest round length (1, 2 or 5 x a power of
 * ten) that fits in MICRO_GRID.barPx, and how many px that is.
 */
export function scaleBar(pxPerMetre: number): { metres: number; px: number } {
  const target = MICRO_GRID.barPx / pxPerMetre
  const p = Math.pow(10, Math.floor(Math.log10(target)))
  const step = [5, 2, 1].find((k) => k * p <= target * (1 + 1e-9)) ?? 1
  // Snapped to the decimal grid, or 2e-7 x 1e... carries float dust into the label.
  const metres = Number((step * p).toPrecision(6))
  return { metres, px: metres * pxPerMetre }
}
