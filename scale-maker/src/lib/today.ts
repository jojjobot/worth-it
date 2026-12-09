// today.txt: the one file edited each day, read by `npm run today` (scripts/today.mjs).
//
//   BANNER: TELESCOPE APERTURE SIZE COMPARISON
//   HOOK: THE MOST FAMOUS ONE IS THE SMALLEST
//   PRESET: rankly-default
//
//   OBJECTS:
//   Hubble primary mirror | 2.4 m | circle | #c8ccd4
//
// The header is read here; the object lines go to parse.ts UNCHANGED - the same reader as the
// paste box. Nothing here ever corrects a line: every check either passes or names the line and
// what is wrong with it. Plain TS with no enums, so node runs it directly.
import { formatLike, readSize, type ParseResult, type Thing } from './parse.ts'
import { missingBodies, missingPhotos, missingRings, missingTextures, starsWithoutSurface, type Shapes, type Textures } from './layout.ts'

/** How many objects a daily video may hold (the user's rule, 2026-10-10: 8 to 12). */
export const TODAY_COUNT = { min: 8, max: 30 } // max 12 until 2026-11-21 (the user then asked for "a bunch more objects")
/** Each object must be at least this many times the one before it, or the runner asks first. */
export const STEP_MIN = 1.35
/** The same limits the preset reader puts on the banner and the hook line. */
export const TEXT_MAX = { banner: 60, hook: 120 }

const KEYS = ['BANNER', 'HOOK', 'PRESET'] as const
/** Only for distance videos (a @from line): the small print at the bottom, seconds per object - or the second each line connects, and the length. */
const OPTIONAL = ['FOOTER', 'STEP', 'CONNECT', 'END', 'SPLIT', 'ORBIT', 'PAIRS', 'PAIRTIMES', 'PAIRHOLD', 'TITLE', 'INFOBOX', 'DROP', 'SWITCHES', 'SCALE', 'INTRO'] as const
type Key = (typeof KEYS)[number] | (typeof OPTIONAL)[number]

/** A problem, pointing at a line of today.txt (0 = the file as a whole). */
export type TodayProblem = { line: number; text: string; message: string }

export type Today = {
  banner: string
  hook: string
  preset: string
  /** The lines after OBJECTS:, exactly as written - this becomes the paste box. */
  objects: string
  /** today.txt's line number of the first line after OBJECTS: (paste line n = file line objectsAt + n - 1). */
  objectsAt: number
  /** Distance videos only: FOOTER: and STEP: (seconds per object), when given. */
  footer?: string
  step?: number
  /** CONNECT: the second each object's line connects (one per object), and END: the length - to land on a soundtrack's sounds. */
  connect?: number[]
  end?: number
  /** SPLIT: a size video in two halves (settings.split) - 0 = the same list in both, else how many objects go on top. */
  split?: number
  /** ORBIT: yes - a distance video's things go round the hub, each with its orbit drawn. Left out = no. */
  orbit?: boolean
  /** SCALE: yes - a distance video's lines at their TRUE lengths (objects still drawn big enough to see). */
  scale?: boolean
  /** INTRO: milkyway - a distance video opens on the Milky Way and zooms down into the hub (Earth). */
  intro?: boolean
  /** PAIRS: ASTEROID, MOON, ... - every two lines one short video, a cut between (settings.pairs); each word makes SMALLEST x: / LARGEST x:. */
  pairs?: string[]
  /** PAIRTIMES: each pair's start + the end, in seconds - to land the cuts on a song's hits. */
  pairTimes?: number[]
  /** PAIRHOLD: seconds the small one is held before the move (default 1). */
  pairHold?: number
  /** TITLE: a title card BEFORE the video - a big banner zooms in with these words, then the video starts (settings.intro). */
  title?: string
  /** INFOBOX: yes - a split video in An-Ki's info-box look (settings.split.info): objects left of centre, a box of facts beside them. */
  infoBox?: boolean
  /** DROP: 17.0 (or several: 17.0 49.0) - the song's drop(s), in video seconds: a light beam sweeps the screen and the picture is shot forward (settings.dropHit, DropHit.tsx). Left out = off. */
  drop?: number[]
  /** DROP: 17.0 every - the beam also on every switch (slide) after the drop. */
  dropEvery?: boolean
  /** DROP: 17.0 every slide:1.4 - slides from the drop on take 1.4 s. */
  dropSlide?: number
  /** DROP: 9.57 every pulse:0.598 glow:#b05cff - from the drop on, the picture kicks every 0.598 s with a glow of that colour at the edges. */
  dropPulse?: number
  dropGlow?: string
  /** SWITCHES: 6 11.5 20.68 ... - more seconds a switch (the next slide, or the last pull-back) starts on; needs DROP. */
  switches?: number[]
}

/** Splits today.txt into its header and its object lines. Every problem names its line. */
export function readToday(text: string): { today: Today | null; problems: TodayProblem[] } {
  const lines = text.replace(/^﻿/, '').replace(/\r\n?/g, '\n').split('\n')
  const problems: TodayProblem[] = []
  const found: Partial<Record<Key, { value: string; line: number }>> = {}
  let objectsAt = 0

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i]
    const line = i + 1
    if (!raw.trim()) continue
    if (/^\s*objects\s*:\s*$/i.test(raw)) {
      objectsAt = line + 1
      break
    }
    const m = /^\s*([A-Za-z]+)\s*:(.*)$/.exec(raw)
    const key = m?.[1].toUpperCase() as Key | undefined
    if (!m || !key || !([...KEYS, ...OPTIONAL] as readonly string[]).includes(key)) {
      problems.push({ line, text: raw.trim(), message: `Above OBJECTS: only these lines can go: ${KEYS.map((k) => `${k}: ...`).join(', ')} (and SPLIT:, PAIRS:, TITLE:, INFOBOX:, DROP:, SWITCHES:, and for a distance video FOOTER:, STEP:, CONNECT:, END:, ORBIT:, SCALE:, INTRO:). If this is an object, it goes under OBJECTS:.` })
      continue
    }
    if (found[key]) {
      problems.push({ line, text: raw.trim(), message: `${key} is already on line ${found[key]!.line}. Keep one.` })
      continue
    }
    found[key] = { value: m[2].trim(), line }
  }

  if (!objectsAt) problems.push({ line: 0, text: '', message: 'There is no OBJECTS: line. Put OBJECTS: on its own line, and the objects under it.' })
  for (const key of KEYS) {
    const f = found[key]
    if (!f) problems.push({ line: 0, text: '', message: `There is no ${key}: line. Add one above OBJECTS:.` })
    else if (!f.value) problems.push({ line: f.line, text: `${key}:`, message: `${key} is empty. Write it after the colon.` })
  }
  const b = found.BANNER, h = found.HOOK
  if (b && b.value.length > TEXT_MAX.banner) problems.push({ line: b.line, text: b.value, message: `The banner is ${b.value.length} characters; the most is ${TEXT_MAX.banner}. Make it shorter.` })
  if (h && h.value.length > TEXT_MAX.hook) problems.push({ line: h.line, text: h.value, message: `The hook is ${h.value.length} characters; the most is ${TEXT_MAX.hook}. Make it shorter.` })

  const st = found.STEP
  const step = st ? Number(st.value.replace(/\s*s(ec(onds?)?)?$/i, '').replace(',', '.')) : undefined
  if (st && !(step! >= 1 && step! <= 10)) problems.push({ line: st.line, text: st.value, message: 'STEP is the seconds per object, from 1 to 10 - like STEP: 3.2' })
  const co = found.CONNECT
  const connect = co ? co.value.split(/[\s,;]+/).filter(Boolean).map((x) => Number(x.replace(/s$/i, ''))) : undefined
  if (co && (!connect!.length || connect!.some((x) => !(x >= 0 && x < 300)))) problems.push({ line: co.line, text: co.value, message: 'CONNECT is the second each line connects, one per object, like CONNECT: 2.22 5.07 10.03' })
  const en = found.END
  const end = en ? Number(en.value.replace(/\s*s$/i, '').replace(',', '.')) : undefined
  if (en && !(end! >= 5 && end! <= 180)) problems.push({ line: en.line, text: en.value, message: 'END is the video length in seconds, like END: 35.69' })
  // SPLIT: same (both halves the whole list, the bottom one the other way) / SPLIT: 6 (6 on top, the rest underneath).
  const sp = found.SPLIT
  const split = !sp ? undefined : /^(same|mirror|reversed?)$/i.test(sp.value) ? 0 : /^\d+$/.test(sp.value) ? Number(sp.value) : NaN
  if (sp && !(split === 0 || (split! >= 2 && split! <= 10))) problems.push({ line: sp.line, text: sp.value, message: 'SPLIT is "same" (the same list in both halves, the bottom one going the other way) or how many objects go in the TOP half (2-10), like SPLIT: 6' })

  const pa = found.PAIRS
  const pairs = pa ? pa.value.split(',').map((x) => x.trim()).filter(Boolean) : undefined
  if (pa && !pairs!.length) problems.push({ line: pa.line, text: pa.value, message: 'PAIRS names each pair, like PAIRS: PLANET, STAR, BLACK HOLE' })
  const pt = found.PAIRTIMES
  const pairTimes = pt ? pt.value.split(/[\s,;]+/).filter(Boolean).map(Number) : undefined
  if (pt && (!pairs || pairTimes!.length !== pairs.length + 1 || pairTimes!.some((x, i) => !Number.isFinite(x) || (i > 0 && x <= pairTimes![i - 1])))) problems.push({ line: pt.line, text: pt.value, message: 'PAIRTIMES is when each pair starts plus the end, rising, one more number than PAIRS has words, like PAIRTIMES: 0 6.04 11.56' })

  const ph = found.PAIRHOLD
  const pairHold = ph ? Number(ph.value) : undefined
  if (ph && (!pairs || !(pairHold! >= 0.5 && pairHold! <= 3))) problems.push({ line: ph.line, text: ph.value, message: 'PAIRHOLD is how many seconds the small one is held, 0.5 to 3, and needs PAIRS, like PAIRHOLD: 1.4' })

  const ob = found.ORBIT
  const orbit = !ob ? undefined : /^(yes|on|true)$/i.test(ob.value) ? true : /^(no|off|false)$/i.test(ob.value) ? false : null
  const sc = found.SCALE, scale = !sc ? undefined : /^(yes|on|true)$/i.test(sc.value) ? true : /^(no|off|false)$/i.test(sc.value) ? false : null
  if (sc && scale === null) problems.push({ line: sc.line, text: sc.value, message: 'SCALE is yes or no - like SCALE: yes (a distance video: every line at its true length)' })
  const it = found.INTRO, intro = !it ? undefined : /^(milkyway|milky way|yes|on)$/i.test(it.value) ? true : /^(no|off|none)$/i.test(it.value) ? false : null
  if (it && intro === null) problems.push({ line: it.line, text: it.value, message: 'INTRO is milkyway or no - like INTRO: milkyway (a distance video opens on the Milky Way and zooms into the hub)' })
  if (ob && orbit === null) problems.push({ line: ob.line, text: ob.value, message: 'ORBIT is yes or no - like ORBIT: yes (a distance video: everything goes round the @from thing, with its orbit drawn)' })

  const dr = found.DROP
  const dropEvery = !!dr && /\bevery\b/i.test(dr.value)
  const slideM = dr ? /\bslide\s*:\s*(\d+(?:[.,]\d+)?)/i.exec(dr.value) : null
  const dropSlide = slideM ? Number(slideM[1].replace(',', '.')) : undefined
  if (dr && dropSlide !== undefined && !(dropSlide >= 0.3 && dropSlide <= 5)) problems.push({ line: dr.line, text: dr.value, message: 'slide: is how many seconds each slide after the drop takes, 0.3 to 5 - like DROP: 17.0 every slide:1.4' })
  const pulseM = dr ? /\bpulse\s*:\s*(\d+(?:[.,]\d+)?)/i.exec(dr.value) : null
  const dropPulse = pulseM ? Number(pulseM[1].replace(',', '.')) : undefined
  if (dr && dropPulse !== undefined && !(dropPulse >= 0.2 && dropPulse <= 5)) problems.push({ line: dr.line, text: dr.value, message: 'pulse: is the seconds between two beats, 0.2 to 5 - like DROP: 9.57 every pulse:0.598' })
  const dropGlow = dr ? /\bglow\s*:\s*(#[0-9a-f]{6})\b/i.exec(dr.value)?.[1] : undefined
  const sw = found.SWITCHES
  const switches = sw ? sw.value.split(/[\s,;]+/).filter(Boolean).map(Number) : undefined
  if (sw && (!dr || !switches!.length || switches!.some((x) => !(x >= 0 && x < 600)))) problems.push({ line: sw.line, text: sw.value, message: 'SWITCHES is the seconds a switch starts on, like SWITCHES: 6 11.5 20.68 - and it needs a DROP: line' })
  const drop = dr ? dr.value.replace(/\bevery\b/i, '').replace(/\bglow\s*:\s*#[0-9a-f]{6}\b/i, '').replace(/\b(?:slide|pulse)\s*:\s*\d+(?:[.,]\d+)?/gi, '').split(/[\s,;]+/).filter(Boolean).map((x) => Number(x.replace(/s$/i, ''))) : undefined
  if (dr && (!drop!.length || drop!.some((x) => !(x >= 0 && x < 600)))) problems.push({ line: dr.line, text: dr.value, message: 'DROP is the second (or seconds) the song drops, like DROP: 17.0 - add "every" for the beam on every switch after it: DROP: 17.0 every' })

  if (problems.length || !objectsAt) return { today: null, problems }
  return {
    today: {
      banner: b!.value, hook: h!.value, preset: found.PRESET!.value, objects: lines.slice(objectsAt - 1).join('\n'), objectsAt,
      ...(found.FOOTER?.value ? { footer: found.FOOTER.value } : {}), ...(step ? { step } : {}), ...(connect ? { connect } : {}), ...(end ? { end } : {}), ...(split != null ? { split } : {}), ...(orbit ? { orbit } : {}), ...(scale ? { scale } : {}), ...(intro ? { intro } : {}), ...(pairs ? { pairs } : {}), ...(pairTimes ? { pairTimes } : {}), ...(pairHold ? { pairHold } : {}), ...(found.TITLE?.value ? { title: found.TITLE.value } : {}), ...(found.INFOBOX && /^(yes|on|true)$/i.test(found.INFOBOX.value) ? { infoBox: true } : {}), ...(drop ? { drop, ...(dropEvery ? { dropEvery } : {}), ...(dropSlide ? { dropSlide } : {}), ...(dropPulse ? { dropPulse } : {}), ...(dropGlow ? { dropGlow } : {}), ...(switches ? { switches } : {}) } : {}),
    },
    problems,
  }
}

/** The note field is cut off first, exactly as parse.ts does (NOTE_FIELD there). */
const NOTE_FIELD = /\s*[|\t,]\s*note\s*:(.*)$/i
/** A number with letters (or ' ") straight after it: "2.4 m", "12742km", "6'". */
const WITH_UNIT = /^\s*(?:~|≈|about|around|roughly|approx\.?|approximately|ca\.?|c\.|circa)?\s*[0-9][0-9 ,.'’]*?\s*(?:[a-zµμ]|'|")/i
const BARE_NUMBER = /^\s*(?:~|≈|about|around|roughly|approx\.?|approximately|ca\.?|c\.|circa)?\s*[0-9][0-9 ,.'’]*\s*$/i

/** True when the line's size is written with a unit. Pipe and tab lines: the second field; comma lines: no field is a bare number. */
export function sizeHasUnit(line: string): boolean {
  const body = line.trim().replace(/^@\s*zoom\s*-?\s*from\b\s*/i, '').replace(NOTE_FIELD, '')
  for (const sep of ['|', '\t']) {
    if (body.includes(sep)) return WITH_UNIT.test(body.split(sep)[1] ?? '')
  }
  return !body.split(',').slice(1).some((f) => BARE_NUMBER.test(f)) && body.split(',').slice(1).some((f) => WITH_UNIT.test(f))
}

/**
 * Every check before anything is changed or drawn. `result` is parse.ts's reading of today.objects;
 * `textures` / `photos` are what is on disk. Problems point at today.txt's own line numbers.
 */
export function checkToday(today: Today, result: ParseResult, textures: Textures, photos: Shapes): TodayProblem[] {
  const problems: TodayProblem[] = []
  const fileLine = (pasteLine: number) => (pasteLine > 0 ? today.objectsAt + pasteLine - 1 : 0)
  for (const p of result.problems) problems.push({ line: fileLine(p.line), text: p.text, message: p.message })
  // A note is the parser interpreting or guessing something. The runner does not guess: the line must say it.
  // SPLIT: N - the halves are separate lists, so the same name in BOTH is not "drawn twice" in one list.
  const typedLines = [...result.things].sort((x, y) => x.order - y.order).map((t) => t.line)
  const halfOf = (line: number) => typedLines.indexOf(line) < today.split! ? 0 : 1
  const otherHalf = (n: { line: number; message: string }) => {
    const twin = /is also on line ([0-9]+)/.exec(n.message)
    return !!today.split && !!twin && halfOf(n.line) !== halfOf(Number(twin[1]))
  }
  for (const n of result.notes.filter((x) => !otherHalf(x))) problems.push({ line: fileLine(n.line), text: n.text, message: `The app would have to interpret this line: ${n.message} Write the line so it says exactly what is meant.` })

  const pasteLines = today.objects.split('\n')
  pasteLines.forEach((text, i) => {
    if (!text.trim()) return
    if (!sizeHasUnit(text)) problems.push({ line: fileLine(i + 1), text: text.trim(), message: 'The size has no unit. Write it with one, like 2.4 m or 12742 km.' })
  })

  const all: Thing[] = result.zoomFrom ? [...result.things, result.zoomFrom] : result.things
  const missing = (things: Thing[], why: (t: Thing) => string) => things.forEach((t) => problems.push({ line: fileLine(t.line), text: pasteLines[t.line - 1]?.trim() ?? t.name, message: why(t) }))
  missing(missingTextures(all, textures), (t) => `The texture is not in assets/textures: ${t.texture ? `"${t.texture}"` : `nothing named after "${t.name}" (no texture is named on the line)`}.`)
  missing(missingRings(all, textures), (t) => `The rings picture "${t.rings?.file}" is not in assets/textures.`)
  missing(missingBodies(all, textures), (t) => `The body "${t.ringSystem?.body?.file}" is not in assets/textures.`)
  missing(starsWithoutSurface(all, textures), () => 'Stars are drawn with sun.jpg, which is not in assets/textures.')
  missing(missingPhotos(all, photos), (t) => `There is no picture for it in assets/objects (looked for ${t.slug}.png and ${t.slug}.svg).`)

  // Counted only when every line read: a broken line already says what is wrong with it.
  const n = result.things.length
  const most = today.split ? 24 : TODAY_COUNT.max
  if (!result.problems.length && (n < TODAY_COUNT.min || n > most)) {
    problems.push({ line: 0, text: '', message: `There are ${n} objects. A daily video has ${TODAY_COUNT.min} to ${most}.` })
  }
  return problems.sort((a, b) => a.line - b.line)
}

/**
 * Objects whose size the caption would show ROUNDED (the caption drops decimals from 100 up, so
 * "304.8 m" is shown as "305 m"). Read back through the same reader: a figure shown exactly reads
 * back to exactly the metres typed.
 */
export function roundedOnScreen(things: Thing[]): { thing: Thing; shown: string }[] {
  return things
    .map((thing) => ({ thing, shown: formatLike(thing.metres, thing.metres, thing.unit) }))
    .filter(({ thing, shown }) => {
      const back = readSize(shown)
      return !back.ok || Math.abs(back.metres / thing.metres - 1) > 1e-9
    })
}

export type SmallStep = { from: Thing; to: Thing; ratio: number }

/** Sorted smallest first, every neighbour pair under STEP_MIN apart. */
export function smallSteps(things: Thing[]): SmallStep[] {
  const sorted = [...things].sort((a, b) => a.metres - b.metres)
  const out: SmallStep[] = []
  for (let i = 1; i < sorted.length; i++) {
    const ratio = sorted[i].metres / sorted[i - 1].metres
    if (ratio < STEP_MIN) out.push({ from: sorted[i - 1], to: sorted[i], ratio })
  }
  return out
}
