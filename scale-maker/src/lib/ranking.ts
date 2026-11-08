/**
 * RANKING video (2026-11-08): "TOP 11 BIGGEST BLACK HOLES", copied cut for cut from Terminator Kiyotaka's
 * "Top 11 Strongest Domains In JJK" (fanh6kLFUXY, measured with video-analyser): a 1080x1080 square, a hard cut on
 * EVERY beat of "VAI SENTAR - NEAR DEATH (slowed)" (87.43 BPM, cuts alternate 20/21 frames), a 16-beat title
 * intro, then every entry gets 5 beats (its name at the first cut, its second line two cuts later), an 8-beat
 * "TOP 3" title before #3, and a 3-frame white flash at frame 0 and at every entry / title start.
 * Here every shot is the same entry's black hole seen from ANOTHER ANGLE (the user: "every hole should be shown
 * from diff angles") - tilt, roll, distance, framing and a move inside the shot.
 *
 * Plain TS: decides everything; src/video/RankingScene.tsx only draws.
 */

export const RANK_FPS = 30
export const RANK_SIZE = 1080

/** The song: the Short's own audio track, so their cut list lines up exactly. */
export const RANK_SONG = { file: 'vai-sentar-near-death-slowed (JJK domains Short audio).wav', seconds: 54.193 }

/** Every cut in the original, in frames (their cut list x 30). Frame 0 is the white flash, part of shot 1. */
export const CUTS = [
  0, 21, 41, 62, 82, 103, 123, 144, 165, 185, 226, 247, 267, 288, 309, 329, 350, 370, 391, 411, 432, 452, 473, 494,
  514, 535, 555, 576, 596, 638, 658, 679, 699, 720, 740, 761, 782, 823, 843, 864, 884, 905, 926, 946, 967, 987, 1008,
  1028, 1049, 1070, 1090, 1111, 1131, 1152, 1172, 1193, 1214, 1234, 1255, 1275, 1296, 1316, 1337, 1358, 1378, 1399,
  1419, 1460, 1481, 1501, 1522, 1543, 1563, 1584, 1604,
]
export const RANK_FRAMES = Math.round(RANK_SONG.seconds * RANK_FPS)

/** Where each block starts (a cut frame): intro title, entries 11..4, the TOP 3 title, entries 3..1. */
const STARTS = { intro: 0, top3: 1152 }
const ENTRY_STARTS = [329, 432, 535, 638, 740, 843, 946, 1049, 1316, 1419, 1522] // #11 ... #1

export type Entry = {
  rank: number
  name: string
  /** The second line (theirs: the domain's name). Ours: the mass - FROM MEMORY, unverified, see the report. */
  line: string
  /** The event horizon's width, 2 x 2GM/c^2 = 5.9067 km per Sun (a non-spinning hole), worked out from the mass - shown after the mass. */
  size: string
  /** The hole's colours, inner -> outer, and the second line's colour. */
  inner: string; mid: string; outer: string; text: string
  jets: number
  spin: 1 | -1
}

/** #11 first. Masses checked 2026-11-08 against Wikipedia's "List of most massive black holes" (each row cites its paper); M87* = the EHT's 6.5.
 * Was wrong from memory: Holmberg 15A (40 -> 21.6, stellar orbits) and APM 08279+5255 (23 OR 10 - disputed, swapped for NGC 6166, 28.4).
 * Shaky and said so in the description: Phoenix A's 100 is a calorimetric estimate (a newer one says ~12.6); NGC 4889 is 21 +- 16; IC 1101 9.77 +17/-6. */
export const ENTRIES: Entry[] = [
  { rank: 11, name: 'M87*', line: '6.5 Billion Suns', size: '38.4 Billion km Wide', inner: '#fff1c8', mid: '#ff9a2e', outer: '#7a2406', text: '#ff9a2e', jets: 1, spin: 1 },
  { rank: 10, name: 'NGC 1600', line: '17 Billion Suns', size: '100 Billion km Wide', inner: '#f2ffff', mid: '#35dcff', outer: '#06407c', text: '#22b8ff', jets: 0.8, spin: -1 },
  { rank: 9, name: 'OJ 287', line: '18.35 Billion Suns', size: '108 Billion km Wide', inner: '#fffaf0', mid: '#ff8ea0', outer: '#7c1c58', text: '#ff5fa8', jets: 1, spin: 1 },
  { rank: 8, name: 'NGC 4889', line: '21 Billion Suns', size: '124 Billion km Wide', inner: '#f0fff0', mid: '#3dffa8', outer: '#04604e', text: '#2dff9a', jets: 0.7, spin: -1 },
  { rank: 7, name: 'Holmberg 15A', line: '21.6 Billion Suns', size: '128 Billion km Wide', inner: '#fff6dc', mid: '#ffd23a', outer: '#9c5a0a', text: '#ffe81a', jets: 0.7, spin: 1 },
  { rank: 6, name: 'NGC 6166', line: '28.4 Billion Suns', size: '168 Billion km Wide', inner: '#fff0ff', mid: '#d08cff', outer: '#45168c', text: '#c77dff', jets: 1, spin: -1 },
  { rank: 5, name: 'H1821+643', line: '30 Billion Suns', size: '177 Billion km Wide', inner: '#fbffe0', mid: '#c6ff3a', outer: '#3c6008', text: '#c6ff3a', jets: 0.8, spin: 1 },
  { rank: 4, name: 'Abell 1201', line: '32.7 Billion Suns', size: '193 Billion km Wide', inner: '#eafffd', mid: '#2ef0e0', outer: '#05505a', text: '#22e6ff', jets: 1, spin: -1 },
  { rank: 3, name: 'TON 618', line: '40.7 Billion Suns', size: '240 Billion km Wide', inner: '#ffffff', mid: '#9fd0ff', outer: '#2a4cb4', text: '#3fa9ff', jets: 1, spin: 1 },
  { rank: 2, name: 'IC 1101', line: '97.7 Billion Suns', size: '577 Billion km Wide', inner: '#fff4d0', mid: '#ff3fc0', outer: '#3c0a78', text: '#ff3fd0', jets: 1, spin: -1 },
  { rank: 1, name: 'Phoenix A', line: '100 Billion Suns', size: '591 Billion km Wide', inner: '#fff3d6', mid: '#ff4a1a', outer: '#5c0604', text: '#ff3b2f', jets: 1, spin: 1 },
]

/** The title blocks: their 3 lines, words coloured like theirs (yellow, red; blue in the TOP 3 one). */
export type Word = { text: string; colour?: string }
export const TITLE: Word[][] = [
  [{ text: 'TOP 11 BIGGEST' }],
  [{ text: 'BLACK HOLES', colour: '#ffe81a' }, { text: 'IN' }],
  [{ text: 'THE' }, { text: 'UNIVERSE', colour: '#ff3b2f' }],
]
export const TITLE_TOP3: Word[][] = [
  [{ text: 'TOP 3 BIGGEST' }],
  [{ text: 'BLACK HOLES', colour: '#22b8ff' }, { text: 'IN' }],
  [{ text: 'THE' }, { text: 'UNIVERSE', colour: '#ff3b2f' }],
]

/** Measured off their frames (1080 px square): title lines 64 px Impact, centres 400/465/530; name 48 px at 510, second line 44 px at 562. */
export const TEXT = { titleSize: 64, titleTop: 400, titlePitch: 65, nameSize: 48, nameY: 510, lineSize: 44, lineY: 562 }

/** The white flash: full white, then 2/3, 1/3, gone (their frames: 234 -> 178 -> 121 -> 65). */
export const FLASH = [1, 0.66, 0.33]

/**
 * A camera angle on a hole. tilt = degrees from face-on (90 = edge-on); roll = the picture turned; r = the black disc's
 * radius in px; dx/dy = its centre from the frame's centre; the move runs over the shot: zoom from z0 to z1, roll by dRoll,
 * slide by (px, py) px.
 */
export type Angle = { tilt: number; roll: number; r: number; dx: number; dy: number; z0: number; z1: number; dRoll: number; px: number; py: number }

const ANGLES: Angle[] = [
  { tilt: 80, roll: -10, r: 95, dx: 0, dy: 0, z0: 1, z1: 1.14, dRoll: 3, px: 0, py: 0 },          // wide, side-on, push in
  { tilt: 72, roll: 22, r: 380, dx: 250, dy: 250, z0: 1, z1: 1.07, dRoll: 5, px: -30, py: 0 },    // close on the photon ring
  { tilt: 14, roll: 0, r: 115, dx: 0, dy: 0, z0: 1.05, z1: 1, dRoll: 28, px: 0, py: 0 },          // from above, turning
  { tilt: 89, roll: -28, r: 165, dx: 0, dy: 20, z0: 1.16, z1: 1, dRoll: -3, px: 0, py: 0 },       // edge-on, diagonal, pull out
  { tilt: 52, roll: 35, r: 200, dx: -160, dy: -50, z0: 1, z1: 1.05, dRoll: 0, px: 70, py: 0 },    // three-quarter, slide
  { tilt: 84, roll: 8, r: 560, dx: -430, dy: 40, z0: 1, z1: 1.08, dRoll: -4, px: 40, py: 0 },     // huge, half off the left edge
  { tilt: 68, roll: 90, r: 130, dx: 0, dy: 0, z0: 1, z1: 1.12, dRoll: 6, px: 0, py: 0 },          // turned on its side: jets left/right
  { tilt: 35, roll: -40, r: 260, dx: 120, dy: -200, z0: 1.1, z1: 1, dRoll: -10, px: 0, py: 30 },  // looking down, off-centre
]

export type Shot = {
  from: number; to: number
  /** Index into ENTRIES. */
  hole: number
  angle: Angle
  /** What is written: the intro / top-3 title, or an entry (with its second line from `lineFrom`). */
  text: { kind: 'title'; words: Word[][] } | { kind: 'entry'; entry: number; lineFrom: number }
  /** A white flash starts here. */
  flash: boolean
}

function rand(seed: number): number {
  let h = Math.imul(seed ^ 0x9e3779b9, 2654435761)
  h = Math.imul(h ^ (h >>> 15), 2246822507)
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296
}

/** The angle for shot k of a block, jittered so no two entries share a framing. */
function angleFor(block: number, k: number): Angle {
  const a = ANGLES[(k + block * 3) % ANGLES.length]
  const j = (n: number) => rand(block * 101 + k * 7 + n) * 2 - 1
  return { ...a, tilt: Math.min(89, Math.max(8, a.tilt + 5 * j(1))), roll: a.roll + 10 * j(2) }
}

// Intro: every hole once (and some twice) in a shuffled order; TOP 3 title: the top three, teased.
const INTRO_ORDER = [3, 8, 0, 10, 5, 2, 9, 6, 1, 7, 4, 8, 0, 10, 2, 9]
const TOP3_ORDER = [8, 9, 10, 8, 9, 10, 9, 10]

export const SHOTS: Shot[] = (() => {
  const shots: Shot[] = []
  const bounds = [...CUTS, RANK_FRAMES]
  const entryAt = (f: number) => {
    let e = -1
    ENTRY_STARTS.forEach((s, i) => { if (f >= s) e = i })
    return f >= STARTS.top3 && f < ENTRY_STARTS[8] ? -2 : e
  }
  let intro = 0, top3 = 0
  const kIn = new Map<number, number>()
  for (let i = 0; i < CUTS.length; i++) {
    const from = bounds[i], to = bounds[i + 1]
    const e = entryAt(from)
    const flash = from === 0 || from === STARTS.top3 || ENTRY_STARTS.includes(from)
    if (e === -1) {
      shots.push({ from, to, hole: INTRO_ORDER[intro % INTRO_ORDER.length], angle: angleFor(40, intro), text: { kind: 'title', words: TITLE }, flash })
      intro++
    } else if (e === -2) {
      shots.push({ from, to, hole: TOP3_ORDER[top3 % TOP3_ORDER.length], angle: angleFor(50, top3 + 3), text: { kind: 'title', words: TITLE_TOP3 }, flash })
      top3++
    } else {
      const k = kIn.get(e) ?? 0
      kIn.set(e, k + 1)
      // The second line comes in at the entry's third cut (two beats in), as theirs does.
      const lineFrom = CUTS[CUTS.indexOf(ENTRY_STARTS[e]) + 2]
      shots.push({ from, to, hole: e, angle: angleFor(e, k), text: { kind: 'entry', entry: e, lineFrom }, flash })
    }
  }
  return shots
})()

export const shotAt = (frame: number): Shot => SHOTS.find((s) => frame >= s.from && frame < s.to) ?? SHOTS[SHOTS.length - 1]

/** The camera on the hole at this frame: its centre (px), black-disc radius (px), tilt and roll (degrees). */
export function viewAt(frame: number) {
  const s = shotAt(frame)
  const a = s.angle
  const u = (frame - s.from) / Math.max(1, s.to - s.from)
  const e = 1 - Math.pow(1 - u, 2) // eases out, like a camera settling
  const z = a.z0 + (a.z1 - a.z0) * e
  return {
    shot: s,
    cx: RANK_SIZE / 2 + (a.dx + a.px * e) * z,
    cy: RANK_SIZE / 2 + (a.dy + a.py * e) * z,
    r: a.r * z,
    tilt: a.tilt,
    roll: a.roll + a.dRoll * e,
    zoom: z,
  }
}

export const flashAt = (frame: number): number => {
  const s = shotAt(frame)
  return s.flash ? FLASH[frame - s.from] ?? 0 : 0
}
