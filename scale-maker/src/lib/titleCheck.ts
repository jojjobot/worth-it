/**
 * The banner / title check (2026-11-24, the user's rules in CLAUDE.md "HOW TO WRITE THE TITLE", measured on the channel's
 * own 100 videos). It WARNS and never blocks or edits: the verdict is printed on every today.txt load, and a WEAK one comes
 * with two stronger lines the user may take or leave. Plain TS, no enums, so node runs it directly.
 */
import { readSize, isMass } from './parse.ts'

export type Verdict = 'WEAK' | 'STRONG' | 'NEUTRAL'
export type TitleCheck = { text: string; verdict: Verdict; why: string }

export const WEAK_MESSAGE = 'Weak shape: a plain range is a label, not a claim. Suggest a hybrid (familiar class + a claim that could be wrong), a versus, or a claim.'

/** Words that make a title a claim (it could be wrong, so viewers argue). The second row added 2026-11-24 (FIX 6). */
const CLAIM = ["isn't", "aren't", "doesn't", "don't", 'only', 'actually', 'smaller than', 'bigger than', 'wider than', 'came from',
  "shouldn't", 'is not', 'fits inside', 'smallest here', 'biggest here',
  'invisible', 'hidden', "can't see", 'nobody has seen']
/** "Top 5 Biggest ..." - the listicle shape (median 49,389, best for subscribers). */
const TOP_N = /(^|\s)top \d+(\s|$)/
/**
 * Exotic or unfamiliar KINDS of object (the user's rule, 2026-11-24): a range with one of these at either end is STRONG -
 * "A Magnetar to a Void" did 160,976 while "Haumea to J1407b" did 29,019. The user's five first; the rest are the same
 * sort of word (a list can only spot kinds of thing, not whether a name like J1407b is familiar - catalogue names do NOT count).
 */
export const EXOTIC = ['magnetar', 'void', 'quasar', 'hypergiant', 'proplyd',
  'pulsar', 'blazar', 'neutron star', 'white dwarf', 'brown dwarf', 'wolf-rayet', 'nebula', 'supercluster', 'quasi-star', 'wormhole', 'kilonova', 'hypernova',
  'universe', 'observable universe', 'atom', 'quark', 'planck length']
// Emptied 2026-11-26 (the user): on QUALIFIED views catalogue titles ("Everything at X, to Scale") are mid-pack and
// convert subscribers best - the old ban was ranked on raw views.
const WEAK_PHRASES: string[] = []

const tidy = (s: string) => s.replace(/[’‘`´]/g, "'").replace(/\s+/g, ' ').trim()

export function checkTitle(raw: string): TitleCheck {
  const text = tidy(raw)
  const low = ` ${text.toLowerCase()} `
  const weakPhrase = WEAK_PHRASES.find((p) => low.includes(p))
  if (weakPhrase) return { text, verdict: 'WEAK', why: `contains "${weakPhrase}"` }
  if (/\svs\.?\s/.test(low)) return { text, verdict: 'STRONG', why: 'a versus framing' }
  const claim = CLAIM.find((w) => new RegExp(`(^|[^a-z'])${w.replace(/'/g, "'")}($|[^a-z'])`).test(low))
  if (claim) return { text, verdict: 'STRONG', why: `reads as a claim ("${claim}")` }
  if (TOP_N.test(low)) return { text, verdict: 'STRONG', why: 'a "Top N" listicle' }
  // A plain range: "Earth to KELT-9", "From the Universe to an Atom", "Planet Size Comparison: Haumea to J1407b".
  const tail = text.includes(':') ? text.slice(text.lastIndexOf(':') + 1).trim() : text
  // "..., to Scale" is a catalogue title, not a range ("Jupiter to Scale" is not Jupiter-to-something).
  const range = /,?\s+to\s+scale\s*$/i.test(tail) ? null : /^(?:from\s+)?(\S.*?)\s+to\s+(\S.*)$/i.exec(tail)
  if (range) {
    const ends = [range[1], range[2]].map((e) => ` ${e.toLowerCase()} `)
    const odd = EXOTIC.find((w) => ends.some((e) => new RegExp(`[^a-z]${w}s?[^a-z]`).test(e)))
    if (odd) return { text, verdict: 'STRONG', why: `a range with an exotic end ("${odd}")` }
    return { text, verdict: 'WEAK', why: 'only a range ("<Something> to <Something>") between familiar objects' }
  }
  return { text, verdict: 'NEUTRAL', why: 'neither a versus nor a claim' }
}

type Obj = { name: string; metres: number; mass: boolean }

/** Names and sizes as typed, read loosely (only to word suggestions - the real reading is parse.ts). */
function objectsOf(objectsText: string): { list: Obj[]; distance: boolean } {
  const list: Obj[] = []
  let distance = false
  for (const line of objectsText.split(/\r?\n/)) {
    const l = line.replace(/\|\s*note:.*$/i, '').trim()
    if (!l || l.startsWith('#')) continue
    if (l.startsWith('@')) { if (/^@from\b/i.test(l)) distance = true; continue }
    const f = l.split('|').map((x) => x.trim())
    if (f.length < 2) continue
    const s = readSize(f[1])
    if (s.ok) list.push({ name: f[0], metres: s.metres, mass: isMass(s.unit) })
  }
  return { list: list.sort((a, b) => a.metres - b.metres), distance }
}

function times(r: number): string {
  if (r < 10) return `${Number(r.toFixed(1))}x`
  if (r < 1000) return `${Math.round(r)}x`
  const words: [number, string][] = [[1e12, 'Trillion'], [1e9, 'Billion'], [1e6, 'Million'], [1e3, 'Thousand']]
  const [n, w] = words.find(([v]) => r >= v)!
  return `${Number((r / n).toPrecision(2))} ${w} Times`
}

/**
 * Two stronger lines built only from the list's own names and numbers: a versus, and a claim whose ratio is worked out
 * from the sizes as typed (so it is as true as the list). Under 60 characters each, or a shorter fallback.
 */
export function suggestTitles(objectsText: string): { title: string; note: string }[] {
  const { list, distance } = objectsOf(objectsText)
  if (list.length < 2) return []
  const a = list[0], b = list[list.length - 1]
  // Title Case keeps a leading "The" small in the middle of a line ("Pluto vs the Sun").
  const mid = (n: string) => n.replace(/^The /, 'the ')
  const out: { title: string; note: string }[] = []
  const vs = `${a.name} vs ${mid(b.name)}`
  out.push({ title: vs.length <= 60 ? vs : `Smallest vs Largest: ${b.name}`, note: distance ? 'nearest vs farthest in the list' : 'smallest vs largest in the list' })
  const word = distance ? 'Farther Than' : a.mass || b.mass ? 'Heavier Than' : 'Bigger Than'
  const claim = `${b.name} Is ${times(b.metres / a.metres)} ${word} ${mid(a.name)}`
  const fallback = distance ? `${a.name} Is Only the First Step to ${mid(b.name)}` : `${a.name} Is Only a Dot Next to ${mid(b.name)}`
  out.push(claim.length <= 60
    ? { title: claim, note: `ratio worked out from your own numbers (${(b.metres / a.metres).toPrecision(3)}) - check it before using` }
    : { title: fallback, note: 'the ratio line ran over 60 characters' })
  return out
}

/** Prints the verdict for a banner / title and, when WEAK, two stronger lines (the user decides - never written into a file). */
export function reportTitle(text: string, label: string, objects: string | null | undefined, say: (s: string) => void = console.log) {
  const c = checkTitle(text)
  say(`  ${label}: "${c.text}" -> ${c.verdict} (${c.why})`)
  if (c.verdict !== 'WEAK') return
  say(`    ${WEAK_MESSAGE}`)
  for (const s of objects ? suggestTitles(objects) : []) say(`    try: "${s.title}"  (${s.note})`)
}
