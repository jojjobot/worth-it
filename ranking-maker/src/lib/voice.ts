// What gets said, and when.
//
// The same discipline as playback.ts: the PAGE works the whole plan out here, plays it in
// the preview, and then hands that very plan to the engine to render. The engine never
// works out its own timings, so a line cannot land in one place on screen and somewhere
// else in the MP4 - the way the overlay pictures are drawn once and used twice.
import type { Clip, OwnVoice, Style, VoicePreset } from './types'
import { hookAt, type Timeline } from './playback'

/** One thing the voice says, and the moment it starts. */
export type VoiceLine = {
  /** Stable while the words and the voice are unchanged, so the preview knows what it has played. */
  key: string
  text: string
  /** Seconds into the finished video. */
  at: number
  preset: VoicePreset
  speed: number
  volume: number
  /** Which part of the video it belongs to, for the list on screen. */
  part: 'hook' | 'clip' | 'outro'
  /** The clip it sits on, or -1 for the line at the end. */
  index: number
  /**
   * Set when this line is a recording brought in rather than one the app says. Then the words
   * are only a label on screen, and this is what actually gets played and rendered.
   */
  sound?: string
}

/** A line once the engine has said it and we know how long it really runs. */
export type SpokenLine = VoiceLine & { seconds: number }

/** How long the app leaves between one line finishing and the next starting. */
const BREATH = 0.15
/** The outro aims to start this long before the end, so it finishes on the last frame. */
const OUTRO_ROOM = 2.4

const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n))

const NUMBER_WORDS = [
  'zero', 'one', 'two', 'three', 'four', 'five',
  'six', 'seven', 'eight', 'nine', 'ten',
]

/**
 * "5" -> "five". Speech engines read a bare digit inconsistently - some say "five", some
 * say "number five" twice over once the word is already there - so the word is written out.
 */
export function numberWord(n: number): string {
  return NUMBER_WORDS[n] ?? String(n)
}

/** Text with nothing to say in it should never reach the engine. */
const said = (text: string) => text.replace(/\s+/g, ' ').trim()

/**
 * What the voice says over one clip: its number, its description, or both.
 * Comes back empty when neither was asked for, and that clip is simply silent.
 */
export function clipLine(
  caption: string,
  rank: number,
  { sayNumbers, readCaptions }: { sayNumbers: boolean; readCaptions: boolean },
): string {
  const parts: string[] = []
  if (sayNumbers) parts.push(`Number ${numberWord(rank)}.`)
  if (readCaptions && said(caption)) parts.push(said(caption))
  return said(parts.join(' '))
}

/**
 * Every line this video should speak, in order, at the moment it nominally starts.
 *
 * The hook OWNS the first clip. A hook and a "number five" fighting over the same second
 * is the one arrangement that reliably sounds like a mistake, so where a hook is written
 * the first clip does not get a line of its own.
 */
export function buildVoicePlan(opts: {
  clips: Clip[]
  timeline: Timeline
  style: Style
  hook: string
  outro: string
  rankOf: (index: number) => number
}): VoiceLine[] {
  const { clips, timeline, style, rankOf } = opts
  const voice = style.voice
  if (!voice?.on || !clips.length) return []

  const speed = clamp(Number(voice.speed) || 1, 0.6, 1.8)
  const volume = clamp(Number(voice.volume) ?? 1, 0, 2)
  const common = { preset: voice.preset, speed, volume }

  const lines: VoiceLine[] = []
  const hook = said(opts.hook)
  const outro = said(opts.outro)

  // With a cold open in front, the hook is spoken THERE - a beat in, so it does not start
  // on the same frame as the picture - and the first clip gets its own number back, because
  // the two are no longer fighting over the same second.
  const over = timeline.intro > 0
  if (hook) {
    lines.push({
      key: `hook|${hook}|${voice.preset}|${speed}`,
      text: hook,
      at: hookAt(timeline.intro),
      part: 'hook',
      index: 0,
      ...common,
    })
  }

  clips.forEach((clip, i) => {
    if (i === 0 && hook && !over) return
    const text = clipLine(clip.caption ?? '', rankOf(i), voice)
    if (!text) return
    lines.push({
      key: `clip|${i}|${text}|${voice.preset}|${speed}`,
      text,
      at: timeline.starts[i] ?? 0,
      part: 'clip',
      index: i,
      ...common,
    })
  })

  if (outro) {
    // As late as it can go and still finish inside the video. Its real length is not known
    // until the engine has said it, so this is only where it WANTS to be - spaceOut moves
    // it for real once the length is known.
    lines.push({
      key: `outro|${outro}|${voice.preset}|${speed}`,
      text: outro,
      at: Math.max(0, timeline.total - OUTRO_ROOM),
      part: 'outro',
      index: -1,
      ...common,
    })
  }

  return lines.sort((a, b) => a.at - b.at)
}

/**
 * The same plan, but for a video whose voice was recorded somewhere else.
 *
 * It deliberately produces the very same shape as buildVoicePlan, and is handed to the very
 * same spaceOut and duckWindows below, because the arranging is not what changes when the
 * voice comes from a file - only where the sound came from. The hook still owns the opening,
 * the numbers still land with their clips, the closing line is still pulled back to finish on
 * the last frame, and the music still gets out of the way.
 *
 * Two differences, both in this app's favour: a recording's length is already KNOWN, so the
 * timings are exact with nothing spoken and no waiting at all; and a clip's recording is
 * found by the clip's own id, so re-ordering the countdown carries each voice with its clip.
 */
export function buildOwnPlan(opts: {
  clips: Clip[]
  timeline: Timeline
  style: Style
  own: OwnVoice
  rankOf: (index: number) => number
}): { lines: VoiceLine[]; lengths: Map<string, number> } {
  const { clips, timeline, style, own, rankOf } = opts
  const voice = style.voice
  const lines: VoiceLine[] = []
  const lengths = new Map<string, number>()

  const add = (
    line: Omit<VoiceLine, 'preset' | 'speed' | 'volume'> & { seconds: number },
  ) => {
    const { seconds, ...rest } = line
    lines.push({ ...rest, preset: voice.preset, speed: 1, volume: voice.volume })
    lengths.set(line.key, seconds)
  }

  if (own.hook) {
    add({
      key: `own|hook|${own.hook.sound}`,
      text: own.hook.name,
      at: hookAt(timeline.intro),
      part: 'hook',
      index: 0,
      sound: own.hook.sound,
      seconds: own.hook.seconds,
    })
  }

  clips.forEach((clip, index) => {
    const line = own.clips[clip.id]
    // The hook owns the first clip here for the same reason it does when the app speaks:
    // two voices over the same second is the one arrangement that always sounds like a
    // fault. With a cold open the hook has a place of its own, so the clip gets its line back.
    if (!line || (own.hook && index === 0 && timeline.intro <= 0)) return
    add({
      key: `own|clip|${clip.id}|${line.sound}`,
      text: line.name,
      at: timeline.starts[index] ?? 0,
      part: 'clip',
      index,
      sound: line.sound,
      seconds: line.seconds,
    })
  })

  if (own.outro) {
    add({
      key: `own|outro|${own.outro.sound}`,
      text: own.outro.name,
      at: Math.max(0, timeline.total - own.outro.seconds - 0.1),
      part: 'outro',
      index: -1,
      sound: own.outro.sound,
      seconds: own.outro.seconds,
    })
  }

  // rankOf is not needed to place a recording - it is only what the NUMBERS would have been -
  // but taking it keeps this function's shape the same as the one above it.
  void rankOf

  return { lines: lines.sort((a, b) => a.at - b.at), lengths }
}

/**
 * Push lines apart so that no two are ever speaking at once.
 *
 * Nothing else can do this job: a line's length is not known until the engine has actually
 * said it, because it depends on the voice, the speed and the words. So the plan is built
 * with where each line WANTS to start, the engine is asked how long each one runs, and then
 * this settles the real times. Both the preview and the export use what comes out.
 *
 * A line that would run past the end of the video is pulled back so it finishes on the last
 * frame - a call to action cut off halfway is worse than one that starts a little early.
 */
export function spaceOut(lines: VoiceLine[], lengths: Map<string, number>, total: number): SpokenLine[] {
  // A line that says nothing and points at no file cannot be placed at all.
  const known = lines
    .map((line) => ({ ...line, seconds: lengths.get(line.key) ?? 0 }))
    .filter((line) => line.seconds > 0)
    .sort((a, b) => a.at - b.at)

  const out: SpokenLine[] = []
  let free = 0

  for (const line of known) {
    let at = Math.max(line.at, free)
    // The last line is allowed to start earlier than it asked in order to fit; the ones
    // before it are not, or a number would be read over the wrong clip.
    if (line.part === 'outro') at = Math.min(at, Math.max(free, total - line.seconds))
    if (at >= total) continue
    out.push({ ...line, at })
    free = at + line.seconds + BREATH
  }

  return out
}

/** When the music and the clips should be pulled down, so the voice is not fighting them. */
export type DuckWindow = { from: number; to: number }

/**
 * One window per line, with a little either side: the music has to be on its way down
 * BEFORE the first syllable, or the start of the line is the part that gets lost.
 */
export function duckWindows(lines: SpokenLine[]): DuckWindow[] {
  const windows = lines
    .map((line) => ({ from: Math.max(0, line.at - 0.12), to: line.at + line.seconds + 0.2 }))
    .sort((a, b) => a.from - b.from)

  // Two lines close together should be one long duck, not a dip back up between them that
  // sounds like a fault.
  const merged: DuckWindow[] = []
  for (const window of windows) {
    const last = merged[merged.length - 1]
    if (last && window.from <= last.to + 0.25) last.to = Math.max(last.to, window.to)
    else merged.push({ ...window })
  }
  return merged
}

/** How loud the music and clips are at a moment, given the ducking. 1 = untouched. */
export function duckAt(windows: DuckWindow[], time: number, duck: number): number {
  const inside = windows.some((w) => time >= w.from && time <= w.to)
  return inside ? 1 - clamp(duck, 0, 1) : 1
}

// --- the spoken line, written up ----------------------------------------------------------
//
// The intro puts the hook on screen as it is said. Nothing measures a speech engine word by
// word, and nothing here pretends to: the line is cut into lumps and each lump is given the
// share of the line its LETTERS are worth, plus a fixed bit per word for the breath between
// them. Over a line of a few seconds that lands close enough to read as being in time, and
// it costs nothing - no second pass, no alignment engine, no extra file.

/** One lump of a spoken line, on screen for about as long as it is being said. */
export type SaidChunk = { text: string; from: number; to: number }

/** A word is worth its letters plus this much, for the space around it. */
const WORD_WEIGHT = 1.6

/**
 * The line, cut into lumps of `wordsAtATime`, each with the moment it appears and the
 * moment it goes - measured from the START OF THE LINE, not of the video.
 */
export function sayingChunks(text: string, seconds: number, wordsAtATime: number): SaidChunk[] {
  const words = said(text).split(' ').filter(Boolean)
  if (!words.length || !(seconds > 0)) return []
  const per = Math.max(1, Math.round(wordsAtATime) || 1)

  const groups: string[][] = []
  for (let i = 0; i < words.length; i += per) groups.push(words.slice(i, i + per))

  const weigh = (group: string[]) =>
    group.reduce((sum, word) => sum + word.length + WORD_WEIGHT, 0)
  const total = groups.reduce((sum, group) => sum + weigh(group), 0) || 1

  const chunks: SaidChunk[] = []
  let at = 0
  for (const group of groups) {
    const length = (weigh(group) / total) * seconds
    chunks.push({ text: group.join(' '), from: at, to: at + length })
    at += length
  }
  // Rounding must never leave the last lump ending early - it is the one the eye is on
  // when the picture cuts.
  if (chunks.length) chunks[chunks.length - 1].to = seconds
  return chunks
}

/** Which lump is on screen at `at` seconds into the line, if any. */
export function chunkAt(chunks: SaidChunk[], at: number): SaidChunk | null {
  for (const chunk of chunks) if (at >= chunk.from && at < chunk.to) return chunk
  return null
}

// --- lines that are known to work ---------------------------------------------------------
//
// A hook has about three seconds and eight to fifteen words to stop a thumb, and the two
// shapes that keep winning are the BOLD CLAIM ("these are the five craziest ever recorded")
// and the CURIOSITY GAP ("number one is not what you think"). Every line below is one or
// the other, written to be spoken rather than read, and short enough to land before the
// first clip has finished.

export type WrittenLine = { text: string; note: string }

export const HOOK_LINES: WrittenLine[] = [
  { text: 'Number one is not what you think it is.', note: 'A gap to close. The most reliable opening there is.' },
  { text: 'Wait until you see number two. Seriously.', note: 'Names a specific one, so there is something to wait for.' },
  { text: 'These are the five craziest ones ever caught on camera.', note: 'A bold claim. Say what the list IS, immediately.' },
  { text: 'Bet you cannot guess what number one is.', note: 'A challenge. People stay to prove you wrong.' },
  { text: 'Only one of these is real. Keep watching.', note: 'Stakes. Turns watching into a game.' },
  { text: 'Number three should not have been possible.', note: 'Disbelief, aimed at a specific number.' },
  { text: 'You have never seen anything like number one.', note: 'The promise version. Works when the last clip really delivers.' },
  { text: 'Most people scroll before number two. Do not.', note: 'Talks straight to the thumb that is already moving.' },
]

export const OUTRO_LINES: WrittenLine[] = [
  { text: 'Follow for part two.', note: 'The plain one, and still the one that works.' },
  { text: 'Comment which one you would try.', note: 'Asks for the comment, which is the reply the algorithm counts hardest.' },
  { text: 'Watch it again. You missed something.', note: 'Buys a second view, which is what a loop ending is for.' },
  { text: 'Part two is already up.', note: 'Only use it when it really is.' },
  { text: 'Follow so you do not miss number six.', note: 'A reason to follow rather than an instruction to.' },
]
