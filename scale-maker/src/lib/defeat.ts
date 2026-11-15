/**
 * DEFEAT video (2026-11-15): "What Can DEFEAT A BLACK HOLE?", copied off ANIME_FLOW's "WHO CAN DEFEAT SUKUNA?"
 * (SQcvc1lb83A, measured with video-analyser 2026-11-15): 1080x1300 (their 1440x1734, ~4:5), 23.73 s.
 *  - 0-8.57 s: SEVEN candidates, 2 beats each (98.01 BPM = 0.61215 s a beat, measured off their saturation: colour
 *    0.00-0.62, grey 0.65-1.22, next at 1.25 ...): one beat in colour, then the SAME picture frozen in grey with a
 *    dark band across the middle and a red stamp (theirs: GTA's "WASTED"; ours "SWALLOWED"). A white question bar
 *    at the top the whole time.
 *  - 8.57-9.18 s: the threat rushes in, brightening to white (theirs: a pink shot whitening to a flash at 9.2).
 *  - 9.18-15.9 s: the THREAT, purple grade, no bar: a line written word by word (small, glowing), then a key phrase
 *    big and glowing; their cuts at 11.35, 13.00, 14.40; the song stops 12.55-13.00.
 *  - 15.9 s: the drop, the ANSWER in rapid cuts (their list), with flashes.
 *
 * The song is an EDIT of MONTAGEM GLORIA (slowed) made with ffmpeg (theirs is an edit too):
 *   song 9.922 (drop 1, beat 16) for 12.55 s, 0.45 s silence, song 46.198 for 10.75 s (the break, so the drop at
 *   49.10 lands at 15.90). The candidates sit on its beats from 0.
 *
 * Plain TS: decides everything; src/video/DefeatScene.tsx only draws.
 */

export const DEFEAT_FPS = 30
export const DEFEAT_W = 1080
export const DEFEAT_H = 1300
export const DEFEAT_SONG = { file: 'what-can-defeat-a-black-hole (MONTAGEM GLORIA edit).wav', seconds: 23.73 }
export const DEFEAT_FRAMES = Math.round(DEFEAT_SONG.seconds * DEFEAT_FPS)

const BEAT = 0.61215
const f = (s: number) => Math.round(s * DEFEAT_FPS)

export const TITLE = { before: 'What Can ', key: 'DEFEAT', after: ' A BLACK HOLE?' }
export const STAMP = 'SWALLOWED'

/** A candidate: a textured planet, or a star (temperature + its character k), or the neutron star. */
export type Candidate =
  | { kind: 'planet'; name: string; texture: string; ring?: string; tilt: number }
  | { kind: 'star'; name: string; kelvin: number; k: number; glow: string; colour?: string }
  | { kind: 'neutron'; name: string }

export const CANDIDATES: Candidate[] = [
  { kind: 'planet', name: 'EARTH', texture: 'earth.jpg', tilt: 23 },
  { kind: 'planet', name: 'SATURN', texture: 'saturn.jpg', ring: 'saturn-ring.png', tilt: 27 },
  { kind: 'planet', name: 'JUPITER', texture: 'jupiter.jpg', tilt: 3 },
  { kind: 'star', name: 'THE SUN', kelvin: 5778, k: 1, glow: '#ffb347' },
  { kind: 'star', name: 'BETELGEUSE', kelvin: 3500, k: 0, glow: '#ff5a2a' },
  { kind: 'star', name: 'RIGEL', kelvin: 12100, k: 2, glow: '#6aa8ff', colour: '#4f8dff' },
  { kind: 'neutron', name: 'A NEUTRON STAR' },
]

/** What the threat says, in the middle part: a small line written word by word, then a big phrase. */
export type Words = { from: number; small: string[]; big: string; bigFrom: number; bigColours: [string, string] }

/**
 * A shot. `what`: a candidate (`cand`, frozen grey from `stampFrom`), the threat hole rushing in (`rush`), the threat
 * hole (`threat`) or the answer hole (`answer`). angle = which of ANGLES; grade = a CSS filter on the picture.
 */
export type Shot = {
  from: number; to: number
  what: 'cand' | 'rush' | 'threat' | 'answer'
  cand?: number
  stampFrom?: number
  angle: number
  grade?: string
  words?: Words
  flash?: boolean
}

/** Camera angles on a hole (the ranking video's numbers): tilt from face-on, roll, black-disc radius px, centre offset, a move over the shot. */
export type Angle = { tilt: number; roll: number; r: number; dx: number; dy: number; z0: number; z1: number; dRoll: number; px: number; py: number }
export const ANGLES: Angle[] = [
  { tilt: 80, roll: -10, r: 120, dx: 0, dy: 40, z0: 1, z1: 1.14, dRoll: 3, px: 0, py: 0 },        // 0 wide, side-on, push in
  { tilt: 72, roll: 22, r: 420, dx: 260, dy: 260, z0: 1, z1: 1.07, dRoll: 5, px: -30, py: 0 },    // 1 close on the photon ring
  { tilt: 14, roll: 0, r: 140, dx: 0, dy: 0, z0: 1.05, z1: 1, dRoll: 28, px: 0, py: 0 },          // 2 from above, turning
  { tilt: 89, roll: -28, r: 190, dx: 0, dy: 20, z0: 1.16, z1: 1, dRoll: -3, px: 0, py: 0 },       // 3 edge-on, diagonal, pull out
  { tilt: 52, roll: 35, r: 230, dx: -160, dy: -50, z0: 1, z1: 1.05, dRoll: 0, px: 70, py: 0 },    // 4 three-quarter, slide
  { tilt: 84, roll: 8, r: 600, dx: -430, dy: 40, z0: 1, z1: 1.08, dRoll: -4, px: 40, py: 0 },     // 5 huge, half off the left edge
  { tilt: 68, roll: 90, r: 150, dx: 0, dy: 0, z0: 1, z1: 1.12, dRoll: 6, px: 0, py: 0 },          // 6 on its side: jets left/right
  { tilt: 35, roll: -40, r: 290, dx: 120, dy: -220, z0: 1.1, z1: 1, dRoll: -10, px: 0, py: 30 },  // 7 looking down, off-centre
  { tilt: 86, roll: 4, r: 70, dx: 0, dy: 0, z0: 0.35, z1: 5, dRoll: 0, px: 0, py: 0 },            // 8 the rush: tiny to huge
]

export const THREAT_LOOK = { inner: '#fff0ff', mid: '#ff4fd8', outer: '#4a0f7a' }
/** TON 618's look in the ranking video. */
export const ANSWER_LOOK = { inner: '#ffffff', mid: '#9fd0ff', outer: '#2a4cb4' }
export const ANSWER = { name: 'TON 618', line: '40 BILLION SUNS' }

const CAND_END = 14 * BEAT // 8.57
const RUSH_END = 9.18
const DROP = 15.9

const QUOTE1: Words = { from: f(9.5), small: ['Anything', 'That', 'Crosses', 'Its', 'Edge'], big: 'IS GONE FOREVER', bigFrom: f(11.0), bigColours: ['#ffffff', '#ff7be6'] }
const QUOTE2: Words = { from: f(13.1), small: ['Not', 'Even', 'Light'], big: 'CAN ESCAPE IT', bigFrom: f(15.0), bigColours: ['#ffd6ff', '#c45bff'] }
const QUOTE3: Words = { from: f(DROP), small: ['Only', 'One', 'Thing', 'Can'], big: 'A BIGGER ONE', bigFrom: f(17.08), bigColours: ['#ffffff', '#4fe3ff'] }

/** Their answer cuts (cuts.txt), from the drop on. */
const ANSWER_CUTS = [DROP, 16.48, 17.08, 17.38, 17.70, 18.30, 18.92, 19.58, 19.85, 20.13, 20.43, 20.75, 21.38, 22.32, 22.58, 22.90, 23.20]
const ANSWER_GRADES = ['', 'hue-rotate(50deg) saturate(1.3)', 'saturate(1.4)', 'hue-rotate(-35deg) saturate(1.2)', 'contrast(1.2) saturate(1.5)']
/** Their flashes not counted as cuts: 16.73, 22.03 - and a flash on the drop. */
export const FLASHES = [f(DROP), f(16.73), f(22.03)]

export const SHOTS: Shot[] = (() => {
  const s: Shot[] = []
  CANDIDATES.forEach((_, i) => {
    const from = f(i * 2 * BEAT)
    s.push({ from, to: f((i + 1) * 2 * BEAT), what: 'cand', cand: i, stampFrom: f((i * 2 + 1) * BEAT), angle: 0 })
  })
  s.push({ from: f(CAND_END), to: f(RUSH_END), what: 'rush', angle: 8 })
  s.push({ from: f(RUSH_END), to: f(11.35), what: 'threat', angle: 0, words: QUOTE1 })
  s.push({ from: f(11.35), to: f(13.0), what: 'threat', angle: 1, words: QUOTE1 })
  s.push({ from: f(13.0), to: f(14.4), what: 'threat', angle: 3, words: QUOTE2 })
  s.push({ from: f(14.4), to: f(DROP), what: 'threat', angle: 5, words: QUOTE2 })
  const ends = [...ANSWER_CUTS.slice(1), DEFEAT_SONG.seconds]
  ANSWER_CUTS.forEach((t, k) => {
    s.push({ from: f(t), to: k === ANSWER_CUTS.length - 1 ? DEFEAT_FRAMES : f(ends[k]), what: 'answer', angle: [2, 6, 4, 1, 7, 3, 0, 5][k % 8], grade: ANSWER_GRADES[k % ANSWER_GRADES.length], words: t < 18.3 ? QUOTE3 : undefined })
  })
  return s
})()

export const shotAt = (frame: number): Shot => SHOTS.find((x) => frame >= x.from && frame < x.to) ?? SHOTS[SHOTS.length - 1]

/** The question bar shows while the candidates are on (theirs leaves at the white flash, 9.2 s). */
export const barOn = (frame: number) => frame < f(RUSH_END)
/** From here on the answer's name card shows (after "A BIGGER ONE"). */
export const NAME_FROM = f(18.3)

/** The white flash: 1, 0.66, 0.33 (as in the ranking video). The rush ends in white. */
export function flashAt(frame: number): number {
  for (const at of FLASHES) { const k = frame - at; if (k >= 0 && k < 3) return [1, 0.66, 0.33][k] }
  const rush = SHOTS.find((x) => x.what === 'rush')!
  if (frame >= rush.from && frame < rush.to) return Math.pow((frame - rush.from) / (rush.to - rush.from), 3)
  return 0
}

/** The camera on the hole at this frame: centre px, black-disc radius px, tilt and roll (degrees). */
export function viewAt(frame: number) {
  const s = shotAt(frame)
  const a = ANGLES[s.angle]
  const u = (frame - s.from) / Math.max(1, s.to - s.from)
  const e = s.what === 'rush' ? u * u : 1 - Math.pow(1 - u, 2)
  const z = s.what === 'rush' ? a.z0 * Math.pow(a.z1 / a.z0, e) : a.z0 + (a.z1 - a.z0) * e
  return {
    shot: s,
    cx: DEFEAT_W / 2 + (a.dx + a.px * e) * z,
    cy: DEFEAT_H / 2 + (a.dy + a.py * e) * z,
    r: a.r * z,
    tilt: a.tilt,
    roll: a.roll + a.dRoll * e,
  }
}

/**
 * A candidate shot: how far into it (seconds, for the turning and the push-in) and whether it is frozen. Frozen,
 * time almost stops (10%) - theirs keep a creep of motion under the stamp.
 */
export function candidateAt(frame: number) {
  const s = shotAt(frame)
  const stamped = frame >= (s.stampFrom ?? Infinity)
  const live = stamped ? (s.stampFrom! - s.from) + 0.1 * (frame - s.stampFrom!) : frame - s.from
  return { shot: s, stamped, seconds: live / DEFEAT_FPS, sinceStamp: stamped ? frame - s.stampFrom! : -1 }
}
