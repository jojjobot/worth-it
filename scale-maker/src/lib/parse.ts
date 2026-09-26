/**
 * Reading the paste box: one object per line, a name, a separator, a size in metres.
 *
 * This file decides what the words ARE and nothing else does - the list on screen, the
 * still picture and the render all read what comes back from here, so a paste can never
 * mean one thing in the preview and another in the video.
 *
 * Forgiving about how a line is written (pipe, comma or tab; "30", "30m", "30 metres",
 * "8,849 m", "1,8"; km/cm/feet converted), never forgiving about being wrong QUIETLY:
 * anything it cannot read comes back as a problem carrying the 1-based line number and
 * the line quoted back, and no line is ever skipped without saying so.
 *
 * Plain TypeScript with no enums, so `node` can run it directly (scripts/verify-parse.mjs).
 */

export const MIN_THINGS = 2
export const MAX_THINGS = 12

export type Thing = {
  name: string
  /** Real size in metres, after any unit was converted. */
  metres: number
  /** 1-based line in the paste, for pointing back at it. */
  line: number
  /** Where it came in the paste, before sorting. Breaks ties between equal sizes. */
  order: number
  /** "Blue whale" -> "blue-whale": the silhouette file it will look for. */
  slug: string
}

export type Problem = {
  /** 1-based line number; 0 means the paste as a whole. */
  line: number
  text: string
  message: string
}

/** Read fine, but worth saying out loud (a unit converted, a comma read as a decimal point). */
export type Note = Problem

export type ParseResult = {
  /** Smallest first. Only the lines that read cleanly. */
  things: Thing[]
  problems: Problem[]
  notes: Note[]
}

// Every unit is turned into metres. Anything not on this list is a problem, not a guess:
// stripping "km" off "8.8 km" and calling it 8.8 metres would be wrong by a thousand times.
const UNITS: Record<string, number> = {}
function unit(factor: number, ...names: string[]) {
  for (const n of names) UNITS[n] = factor
}
unit(1, 'm', 'metre', 'metres', 'meter', 'meters', 'mtr', 'mtrs')
unit(1000, 'km', 'kilometre', 'kilometres', 'kilometer', 'kilometers')
unit(0.01, 'cm', 'centimetre', 'centimetres', 'centimeter', 'centimeters')
unit(0.001, 'mm', 'millimetre', 'millimetres', 'millimeter', 'millimeters')
unit(0.3048, 'ft', 'foot', 'feet', "'")
unit(0.0254, 'in', 'inch', 'inches', '"')
unit(1609.344, 'mi', 'mile', 'miles')

const UNIT_SHORT: Record<number, string> = { 1000: 'km', 0.01: 'cm', 0.001: 'mm', 0.3048: 'feet', 0.0254: 'inches', 1609.344: 'miles' }

// Words people write around a size that change nothing about it.
const BEFORE = /^(?:~|≈|about|around|roughly|approx\.?|approximately|ca\.?|c\.|circa)\s*/
const AFTER = /\s*(?:tall|long|high|wide|deep|across|in height|in length|high\.?)\.?$/

type SizeRead = { ok: true; metres: number; note?: string } | { ok: false; message: string }

/** "30", "30m", "30 metres", "8,849 m", "1,8", "8.8 km" -> metres. */
export function readSize(raw: string): SizeRead {
  let s = raw.trim().toLowerCase().replace(/\s+/g, ' ')
  if (!s) return { ok: false, message: 'There is no size after the separator. Put the size in metres there, like 30.' }
  s = s.replace(BEFORE, '').replace(/\.$/, '').replace(AFTER, '').trim()

  const numMatch = /^[0-9][0-9 ,.'’]*/.exec(s)
  if (!numMatch) {
    if (/^-\s*[0-9]/.test(s)) return { ok: false, message: 'A size cannot be below zero.' }
    return { ok: false, message: `"${raw.trim()}" is not a number. Write the size in metres, like 30 or 30 m.` }
  }

  // The number runs until the unit starts. A trailing space or apostrophe belongs to the
  // unit side ("6'" is six feet), so hand those back.
  let numText = numMatch[0].replace(/[ ,.'’]+$/, '')
  let unitText = s.slice(numText.length).trim()

  const number = readNumber(numText)
  if (!number.ok) return number

  let factor = 1
  if (unitText) {
    const u = unitText.replace(/\.$/, '')
    if (!(u in UNITS)) {
      return {
        ok: false,
        message: `I don't know the unit "${unitText}". Write the size in metres, like 30 or 30 m (km, cm and feet also work).`,
      }
    }
    factor = UNITS[u]
  }

  const metres = number.value * factor
  if (!(metres > 0)) return { ok: false, message: 'A size has to be more than 0.' }

  const notes: string[] = []
  if (number.note) notes.push(number.note)
  if (factor !== 1) notes.push(`${numText} ${UNIT_SHORT[factor]} read as ${formatMetres(metres)}`)
  return { ok: true, metres, note: notes.length ? notes.join('; ') : undefined }
}

type NumberRead = { ok: true; value: number; note?: string } | { ok: false; message: string }

function readNumber(text: string): NumberRead {
  // Spaces and apostrophes between digits are thousands separators ("10 994", "1'000").
  let t = text.replace(/(?<=\d)[ '’](?=\d)/g, '')
  if (/[ '’]/.test(t)) return { ok: false, message: `"${text}" is not a number I can read. Write it like 30 or 8849.` }
  let note: string | undefined

  const commas = (t.match(/,/g) ?? []).length
  const dots = (t.match(/\./g) ?? []).length

  if (commas && dots) {
    // Both: whichever comes LAST is the decimal point ("8,849.5" and "8.849,5").
    if (t.lastIndexOf(',') > t.lastIndexOf('.')) t = t.replace(/\./g, '').replace(',', '.')
    else t = t.replace(/,/g, '')
  } else if (commas) {
    if (/^\d{1,3}(,\d{3})+$/.test(t)) t = t.replace(/,/g, '') // 8,849 -> 8849
    else if (commas === 1) {
      note = `${text} read as ${t.replace(',', '.')} (the comma taken as a decimal point)`
      t = t.replace(',', '.')
    } else return { ok: false, message: `"${text}" has commas in places I can't make sense of. Write it like 8849 or 8,849.` }
  } else if (dots > 1) {
    if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '') // 1.000.000
    else return { ok: false, message: `"${text}" has more than one decimal point.` }
  }

  const value = Number(t)
  if (!Number.isFinite(value)) return { ok: false, message: `"${text}" is not a number I can read. Write it like 30 or 8849.` }
  return { ok: true, value, note }
}

/** "Blue whale" -> "blue-whale", "Café Müller" -> "cafe-muller". */
export function slugOf(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/** 1.8 -> "1.8 m", 8849 -> "8,849 m", 0.004 -> "0.004 m". */
export function formatMetres(m: number): string {
  const digits = m >= 100 ? 0 : m >= 10 ? 1 : m >= 1 ? 2 : 4
  const rounded = Number(m.toFixed(digits))
  return `${rounded.toLocaleString('en-US', { maximumFractionDigits: digits })} m`
}

type LineRead = { ok: true; name: string; metres: number; note?: string } | { ok: false; message: string }

function readName(raw: string): { ok: true; name: string } | { ok: false; message: string } {
  // A pasted list often comes with bullets. Numbers are left alone ("Boeing 747").
  const name = raw.replace(/^\s*(?:[-•*·–—]\s+)/, '').replace(/\s+/g, ' ').trim()
  if (!name) return { ok: false, message: 'There is no name before the size. Write it like: Bus | 12' }
  return { ok: true, name }
}

function readLine(line: string): LineRead {
  const text = line.trim() // an indent, even a tab, is not a separator
  const pipes = text.split('|').length - 1
  if (pipes > 1) return { ok: false, message: 'This line has more than one |. Use one, between the name and the size: Bus | 12' }

  const halves = (at: number, width: number): LineRead => {
    const name = readName(text.slice(0, at))
    if (!name.ok) return name
    const size = readSize(text.slice(at + width))
    if (!size.ok) return size
    return { ok: true, name: name.name, metres: size.metres, note: size.note }
  }

  if (pipes === 1) return halves(text.indexOf('|'), 1)
  if (text.includes('\t')) return halves(text.indexOf('\t'), 1) // pasted out of a spreadsheet

  if (text.includes(',')) {
    // A name can hold a comma and so can a size ("8,849"), so try every comma from the
    // left and take the first split whose right-hand side really is a size.
    let firstFail: LineRead | null = null
    for (let i = text.indexOf(','); i !== -1; i = text.indexOf(',', i + 1)) {
      const tried = halves(i, 1)
      if (tried.ok) return tried
      if (!firstFail && /^\s*[-~≈0-9]/.test(text.slice(i + 1))) firstFail = tried
    }
    return firstFail ?? { ok: false, message: 'I couldn\'t find a size after the comma. Write it like: Bus, 12' }
  }

  // No separator at all. If the line ends in a size, say exactly what to write - but
  // do not guess ("Boeing 747 70" could be split in more than one place).
  const tail = /^(.*?\S)\s+([0-9][0-9.,]*\s*[a-z]*\.?)$/i.exec(text.trim())
  if (tail && readSize(tail[2]).ok) {
    return { ok: false, message: `There is no | between the name and the size. Did you mean: ${tail[1]} | ${tail[2]}` }
  }
  return { ok: false, message: 'I couldn\'t find where the name ends and the size begins. Put a | between them, like: Bus | 12' }
}

export function parseThings(paste: string): ParseResult {
  const problems: Problem[] = []
  const notes: Note[] = []
  const read: Thing[] = []

  const lines = paste.replace(/\r\n?/g, '\n').split('\n')
  lines.forEach((text, i) => {
    if (!text.trim()) return // blank lines are just spacing
    const line = i + 1
    const r = readLine(text)
    if (!r.ok) {
      problems.push({ line, text: text.trim(), message: r.message })
      return
    }
    if (r.note) notes.push({ line, text: text.trim(), message: r.note })
    read.push({ name: r.name, metres: r.metres, line, order: read.length, slug: slugOf(r.name) })
  })

  // The same name twice is allowed (two sizes of one thing), but worth pointing out.
  const seen = new Map<string, number>()
  for (const t of read) {
    const key = t.name.toLowerCase()
    const first = seen.get(key)
    if (first !== undefined) {
      notes.push({ line: t.line, text: t.name, message: `"${t.name}" is also on line ${first} - it will be drawn twice.` })
    } else seen.set(key, t.line)
  }

  // Count the lines that were MEANT as objects, broken ones included, so fixing a line
  // never suddenly tips the list over the limit.
  const meant = read.length + problems.length
  if (meant > 0 && meant < MIN_THINGS) {
    problems.push({ line: 0, text: '', message: `A comparison needs at least ${MIN_THINGS} objects. Add another line.` })
  }
  if (meant > MAX_THINGS) {
    problems.push({
      line: 0,
      text: '',
      message: `That is ${meant} objects. The most one video can hold is ${MAX_THINGS} - take ${meant - MAX_THINGS} out.`,
    })
  }

  const things = [...read].sort((a, b) => a.metres - b.metres || a.order - b.order)
  return { things, problems, notes }
}
