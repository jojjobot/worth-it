// Presets: a named file in scale-maker/presets holding the settings every video shares, in words
// a person can edit in a text editor. This file is the ONLY place a preset is read or written -
// the engine just keeps the files. Plain TS with no enums, so node can run it (verify:presets).
import type { Settings } from './api'

/** What a preset may say, in the order it is written and summed up. */
export type Preset = {
  direction?: 'ascending' | 'descending'
  /** Seconds on each object. */
  hold?: number
  /** Seconds ADDED to the first object's hold. */
  firstObjectExtra?: number
  /** Seconds on the last object, or "same" for the same as the rest. */
  lastObjectHold?: number | 'same'
  background?: 'plain' | 'stars' | 'milkyway' | 'nebula' | 'ember' | 'cobalt' | 'aurora' | 'pillars' | 'crimson' | 'snow' | 'halloween'
  backgroundColour?: string
  opening?: 'static' | 'flyin' | 'flyleft'
  /** Fixed in this app - kept in the file so a preset says everything, checked on loading. */
  lightDirection?: 'upper-left'
  style?: 'punch' | 'natural'
  resolution?: '1080x1920'
  fps?: 30
  /** Per video: the white title bar, and the hook question under it. Empty = fill in each time. */
  premiseBanner?: string
  hookLine?: string
  /** Everything else the app had on when the preset was saved, as the app names it. */
  more?: Partial<Settings>
}

export type SummaryLine = { label: string; value: string; note?: string; fill?: boolean }
export type Loaded = { patch: Partial<Settings>; summary: SummaryLine[]; untouched: string[] }
export type Problem = { key: string; message: string }

/** The fixed things: the app cannot do anything else, so a preset asking for something else is refused. */
export const FIXED = { lightDirection: 'upper-left', resolution: '1080x1920', fps: 30 } as const

const KEYS = ['direction', 'hold', 'firstObjectExtra', 'lastObjectHold', 'background', 'backgroundColour', 'opening',
  'lightDirection', 'style', 'resolution', 'fps', 'premiseBanner', 'hookLine', 'more'] as const

/** Never in a preset: the video's own list, its sounds and beats, and the user's saved camera styles. */
const NOT_SAVED = ['paste', 'voice', 'music', 'whoosh', 'beats', 'beatsFor', 'cameraLooks', 'attribution', 'duration'] as const

/** "2", 2, "2.0 s", "2,5 s" (German comma) -> seconds; anything else -> NaN. */
export function seconds(v: unknown): number {
  if (typeof v === 'number') return v
  if (typeof v !== 'string') return NaN
  const m = v.trim().match(/^(\d+(?:[.,]\d+)?)\s*(?:s|sec|secs|seconds?)?$/i)
  return m ? Number(m[1].replace(',', '.')) : NaN
}

const inRange = (v: number, lo: number, hi: number) => Number.isFinite(v) && v >= lo && v <= hi
const said = (v: unknown) => JSON.stringify(v)

/**
 * Reads a preset into settings. All or nothing, like the paste box: one bad value and nothing is
 * set, and every problem says which key and what it may be instead.
 */
export function readPreset(raw: unknown, current: Settings): { loaded: Loaded | null; problems: Problem[] } {
  const problems: Problem[] = []
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { loaded: null, problems: [{ key: '', message: 'The file is not a preset - it should start with { and end with }.' }] }
  const p = raw as Record<string, unknown>
  const bad = (key: string, message: string) => problems.push({ key, message })
  for (const k of Object.keys(p)) {
    // Keys starting with _ are notes for whoever edits the file.
    if (!k.startsWith('_') && !(KEYS as readonly string[]).includes(k)) bad(k, `"${k}" is not a setting a preset can hold. It can hold: ${KEYS.join(', ')}.`)
  }

  const patch: Partial<Settings> = {}
  const hook = { ...current.hook }
  const summary: SummaryLine[] = []

  // Everything else first, so a named setting above it always wins.
  if (p.more !== undefined) {
    if (!p.more || typeof p.more !== 'object' || Array.isArray(p.more)) bad('more', '"more" must be a { ... } block.')
    else {
      const more = p.more as Record<string, unknown>
      for (const [k, v] of Object.entries(more)) {
        if ((NOT_SAVED as readonly string[]).includes(k)) continue
        if (!(k in current)) { bad(`more.${k}`, `"${k}" in "more" is not a setting this app has.`); continue }
        if (k === 'hook') Object.assign(hook, v)
        else (patch as Record<string, unknown>)[k] = v
      }
      summary.push({ label: 'Everything else', value: `${Object.keys(more).length} more settings from when it was saved` })
    }
  }

  if (p.direction !== undefined) {
    if (p.direction === 'ascending' || p.direction === 'descending') {
      patch.direction = p.direction
      summary.push({ label: 'Direction', value: p.direction === 'descending' ? 'Descending - biggest first' : 'Ascending - smallest first' })
    } else bad('direction', `direction is ${said(p.direction)} - it must be "ascending" or "descending".`)
  }
  if (p.hold !== undefined) {
    const s = seconds(p.hold)
    if (inRange(s, 0.5, 6)) {
      // The same time whichever camera style is on, so switching style cannot undo the preset.
      patch.holdSeconds = s
      patch.slideHold = s
      summary.push({ label: 'Time on each object', value: `${s} s` })
    } else bad('hold', `hold is ${said(p.hold)} - it must be 0.5 to 6 seconds.`)
  }
  if (p.firstObjectExtra !== undefined) {
    const s = seconds(p.firstObjectExtra)
    if (inRange(s, 0, 4)) {
      patch.firstHoldExtra = s
      summary.push({ label: 'First object', value: `+${s} s extra` })
    } else bad('firstObjectExtra', `firstObjectExtra is ${said(p.firstObjectExtra)} - it must be 0 to 4 seconds.`)
  }
  if (p.lastObjectHold !== undefined) {
    if (p.lastObjectHold === 'same' || p.lastObjectHold === null) {
      patch.lastHold = null
      summary.push({ label: 'Last object', value: 'the same time as the others' })
    } else {
      const s = seconds(p.lastObjectHold)
      if (inRange(s, 0.5, 10)) {
        patch.lastHold = s
        summary.push({ label: 'Last object', value: `${s} s` })
      } else bad('lastObjectHold', `lastObjectHold is ${said(p.lastObjectHold)} - it must be 0.5 to 10 seconds, or "same".`)
    }
  }
  if (p.background !== undefined) {
    if (p.background === 'plain' || p.background === 'stars' || p.background === 'milkyway' || p.background === 'nebula' || p.background === 'ember' || p.background === 'cobalt' || p.background === 'aurora' || p.background === 'pillars' || p.background === 'crimson' || p.background === 'snow' || p.background === 'halloween') {
      patch.backdrop = p.background
      summary.push({ label: 'Background', value: { plain: 'Plain colour', stars: 'Stars', milkyway: 'Milky Way', nebula: 'Violet nebula', ember: 'Ember nebula', cobalt: 'Cobalt nebula', aurora: 'Aurora nebula', pillars: 'Gold & teal nebula', crimson: 'Crimson nebula', snow: 'Snowfall', halloween: 'Halloween night' }[p.background] })
    } else bad('background', `background is ${said(p.background)} - it must be "plain", "stars", "milkyway", "nebula", "ember", "cobalt", "aurora", "pillars", "crimson", "snow" or "halloween".`)
  }
  if (p.backgroundColour !== undefined) {
    if (typeof p.backgroundColour === 'string' && /^#[0-9a-f]{6}$/i.test(p.backgroundColour)) {
      patch.background = p.backgroundColour.toLowerCase()
      summary.push({ label: 'Background colour', value: p.backgroundColour.toLowerCase() })
    } else bad('backgroundColour', `backgroundColour is ${said(p.backgroundColour)} - it must be a colour like "#000000".`)
  }
  if (p.opening !== undefined) {
    if (p.opening === 'static' || p.opening === 'flyin' || p.opening === 'flyleft') {
      hook.opening = p.opening
      summary.push({ label: 'Opening', value: p.opening === 'static' ? 'Static - the first object is already there at frame 0' : p.opening === 'flyleft' ? 'Fly in from the left' : 'Fly in' })
    } else bad('opening', `opening is ${said(p.opening)} - it must be "static", "flyin" or "flyleft".`)
  }
  if (p.style !== undefined) {
    if (p.style === 'punch' || p.style === 'natural') {
      patch.style = p.style
      summary.push({ label: 'Style', value: p.style === 'punch' ? 'Punch' : 'Natural' })
    } else bad('style', `style is ${said(p.style)} - it must be "punch" or "natural".`)
  }
  for (const key of ['lightDirection', 'resolution', 'fps'] as const) {
    if (p[key] === undefined) continue
    if (p[key] === FIXED[key]) summary.push({ label: { lightDirection: 'Light', resolution: 'Size', fps: 'Frames a second' }[key], value: String(FIXED[key]), note: 'fixed in this app - matches' })
    else bad(key, `${key} is ${said(p[key])} - this app always makes ${key === 'lightDirection' ? 'its light come from the upper left' : key === 'resolution' ? '1080x1920 videos' : '30 frames a second'}, so it must say ${said(FIXED[key])}.`)
  }
  for (const [key, field, max, label] of [['premiseBanner', 'titleText', 60, 'Premise banner'], ['hookLine', 'question', 120, 'Hook line']] as const) {
    if (p[key] === undefined) continue
    const v = p[key]
    if (typeof v !== 'string' || v.length > max) { bad(key, `${key} must be words in quotes, up to ${max} characters.`); continue }
    hook[field] = v
    if (key === 'premiseBanner') hook.titleBox = true
    else hook.hookText = true
    summary.push(v.trim()
      ? { label, value: v }
      : { label, value: 'empty - type this video\'s', fill: true, note: key === 'hookLine' ? 'left empty, the bar asks "How small is <first> really?"' : 'left empty, no banner is shown' })
  }

  if (problems.length) return { loaded: null, problems }
  if (JSON.stringify(hook) !== JSON.stringify(current.hook)) patch.hook = hook
  const set = new Set(Object.keys(patch))
  const untouched = UNTOUCHED.filter(([k]) => !set.has(k)).map(([, label]) => label)
  return { loaded: { patch, summary, untouched }, problems }
}

/** The settings a person would miss if a preset did not set them - named in the summary as "left as they were". */
const UNTOUCHED: [keyof Settings, string][] = [
  ['moveStyle', 'camera style (travel / slide)'], ['travelSpeed', 'travel speed'], ['arriveFill', 'object size on arrival'],
  ['finalShotDown', 'last wide shot'], ['drift', 'drift'], ['effects', 'movement effects'], ['punch', "Punch's sliders"],
  ['layout', 'layout'], ['centreLine', 'centre line'], ['fontSize', 'text size'], ['glow', 'glow'], ['backdropBrightness', 'background brightness'],
]

/** The current settings as a preset: the named ones in words, everything else under "more". */
export function presetOf(s: Settings): Preset & { _about: string } {
  const more: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(s)) if (!(NOT_SAVED as readonly string[]).includes(k)) more[k] = v
  // The per-video words are kept empty in "more" too, or they would come back from there.
  more.hook = { ...s.hook, titleText: '', question: '' }
  return {
    _about: 'Scale Maker preset. Edit it in any text editor. Times are in seconds. premiseBanner and hookLine are per video - leave them "" and type them in the app. "more" is everything else the app had on when this was saved; delete it to leave those alone.',
    direction: s.direction,
    hold: s.moveStyle === 'slide' ? s.slideHold : s.holdSeconds,
    firstObjectExtra: s.firstHoldExtra,
    lastObjectHold: s.lastHold ?? 'same',
    background: s.backdrop,
    backgroundColour: s.background,
    opening: s.hook.opening,
    lightDirection: FIXED.lightDirection,
    style: s.style,
    resolution: FIXED.resolution,
    fps: FIXED.fps,
    premiseBanner: '',
    hookLine: '',
    more: more as Partial<Settings>,
  }
}

/** A preset name -> its file name: "Rankly default" -> "rankly-default". */
export const presetFile = (name: string) => name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
