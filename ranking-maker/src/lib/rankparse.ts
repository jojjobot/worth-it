/**
 * Reading a whole ranking out of one block of pasted text.
 *
 * The bargain here is the same one `playback.ts` and `voice.ts` make: this file decides
 * what the words ARE, nothing else does. The page shows what comes back and the project
 * stores it - but no component picks apart a line of text on its own, or a paste would
 * mean one thing on screen and another once it was saved.
 *
 * It is deliberately forgiving about how a list is written, because a list is usually
 * written somewhere else and pasted in: a hash or no hash, a full stop or a bracket, an
 * em dash, an en dash or a plain hyphen. It is NOT forgiving about being wrong quietly.
 * Anything it cannot read comes back as a problem naming the LINE NUMBER and quoting the
 * line, and the page refuses to build cards while a problem stands - because a list that
 * silently loses its number four is worse than one that will not load.
 */

/** One entry read out of the paste. `line` is where its header was, for the error list. */
export type ParsedEntry = {
  rank: number
  title: string
  fact: string
  line: number
  /**
   * Where this entry came in the paste, counted from 0 and set BEFORE any sorting. It is
   * what "leave them in the order I pasted them" means later on, and it survives the
   * titles being tweaked by hand afterwards.
   */
  order: number
}

/** Something that cannot be read. Always carries the line, so the user can go and look. */
export type PasteProblem = {
  /** 1-based, counted on the text exactly as pasted. 0 means "the paste as a whole". */
  line: number
  /** The line itself, quoted back so there is no doubt which one is meant. */
  text: string
  message: string
}

/** Read fine, but worth saying out loud. Never stops the cards being built. */
export type PasteWarning = { message: string }

export type PasteResult = {
  entries: ParsedEntry[]
  problems: PasteProblem[]
  warnings: PasteWarning[]
}

/** A video holds ten clips, so a list longer than that cannot be made. */
export const MAX_ENTRIES = 10

/** The longest a title may be. Longer is cut, with a warning - the side list has to fit it. */
export const TITLE_LIMIT = 60

/**
 * Past this a name gets CUT SHORT in the list down the side.
 *
 * Measured, not guessed: a real five-entry video was rendered on the proven look and the
 * finished frame read back. "ASTEROID IMPACT" and "GAMMA RAY BURST" (15) sat there whole;
 * "A PANDEMIC WE CAN'T STOP" (24) came out as "A PANDEMIC WE CAN'T ST...". The list gives
 * up its row spacing and its name size before it cuts anything, so this is where that runs
 * out. It is the point at which to WARN, never to refuse - the fact underneath is untouched
 * either way, and a wider list or a smaller one moves the line.
 */
export const TITLE_COMFORT = 22

/** The longest a fact may be - the same limit the caption box has always had. */
export const FACT_LIMIT = 200

/**
 * The punctuation allowed between a number and its title: "#5 - X", "5. X", "5) X",
 * "5: X", "5 | X", and every dash a word processor might have turned a hyphen into.
 */
const SEPARATOR = /[.)\]:|\-‐‑‒–—―]/

/** Is this the start of an entry, and if so, what number and what title? */
function readHeader(line: string): { rank: number; title: string; sure: boolean } | null {
  let rest = line.trim()
  if (!rest) return null

  let hash = false
  while (rest.startsWith('#')) {
    hash = true
    rest = rest.slice(1).trimStart()
  }

  // One to three digits and then something that is NOT a digit: "2026 was a bad year" is a
  // sentence, not entry number two hundred and two.
  const digits = /^(\d{1,3})(?!\d)/.exec(rest)
  if (!digits) return null
  const rank = Number(digits[1])
  rest = rest.slice(digits[1].length)

  // Eat the punctuation and spaces between the number and the title, whatever order they
  // came in. Remember whether there was any: it is how a real header is told from a fact
  // that happens to open with a number.
  let i = 0
  let punctuation = false
  let space = false
  while (i < rest.length && (/\s/.test(rest[i]) || SEPARATOR.test(rest[i]))) {
    if (SEPARATOR.test(rest[i])) punctuation = true
    else space = true
    i += 1
  }
  const title = rest.slice(i).trim()

  // A bare number with a space and some words after it is TAKEN as a header, because that
  // is how plenty of people write a list. `sure` says how confident that was, so the error
  // message can be the helpful one rather than the pedantic one.
  if (!hash && !punctuation && !space) return null
  return { rank, title, sure: hash || punctuation }
}

/** Collapse the runs of spaces a paste picks up, without touching the words. */
function tidy(text: string): string {
  return text.replace(/\s+/g, ' ').trim()
}

function quote(text: string): string {
  const shown = text.trim()
  return shown.length > 60 ? `${shown.slice(0, 57)}...` : shown
}

/**
 * Read a pasted list.
 *
 * `sortByRank` puts the highest number first - a countdown - which is what a ranking
 * nearly always wants. Off leaves them in the order they were pasted.
 */
export function parseRankings(
  text: string,
  options: { sortByRank?: boolean } = {},
): PasteResult {
  const problems: PasteProblem[] = []
  const warnings: PasteWarning[] = []
  const entries: ParsedEntry[] = []

  const lines = String(text ?? '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/\s+$/, ''))

  // Nothing pasted at all is not a mistake - it is an empty box.
  if (!lines.some((line) => line.trim())) return { entries, problems, warnings }

  // Blocks: runs of lines with something on them, separated by however many blank lines.
  const blocks: { line: number; lines: string[] }[] = []
  let open: { line: number; lines: string[] } | null = null
  lines.forEach((line, index) => {
    if (line.trim()) {
      if (!open) {
        open = { line: index + 1, lines: [] }
        blocks.push(open)
      }
      open.lines.push(line)
    } else {
      open = null
    }
  })

  // Where each number was first used, so a clash can name both lines.
  const seen = new Map<number, number>()

  for (const block of blocks) {
    const header = readHeader(block.lines[0])

    if (!header) {
      problems.push({
        line: block.line,
        text: block.lines[0],
        message: `This line does not start with a number: "${quote(block.lines[0])}". Every entry starts with something like  #3 - YOUR TITLE  and its fact goes on the line underneath.`,
      })
      continue
    }

    if (header.rank < 1) {
      problems.push({
        line: block.line,
        text: block.lines[0],
        message: `This entry is numbered #${header.rank}. Numbers in a ranking start at 1.`,
      })
      continue
    }

    if (!header.title) {
      problems.push({
        line: block.line,
        text: block.lines[0],
        message: `This line has the number #${header.rank} but no title after it. Put the title on the same line: #${header.rank} - YOUR TITLE.`,
      })
      continue
    }

    const clash = seen.get(header.rank)
    if (clash !== undefined) {
      problems.push({
        line: block.line,
        text: block.lines[0],
        message: `Two entries are both numbered #${header.rank} - this one and the one on line ${clash}. Give each entry its own number.`,
      })
      continue
    }
    seen.set(header.rank, block.line)

    let title = tidy(header.title)
    if (title.length > TITLE_LIMIT) {
      warnings.push({
        message: `The title for #${header.rank} was longer than ${TITLE_LIMIT} letters, so it was cut short. A name that long cannot be read on a phone anyway.`,
      })
      title = title.slice(0, TITLE_LIMIT).trim()
    } else if (title.length > TITLE_COMFORT) {
      warnings.push({
        message: `The title for #${header.rank} is ${title.length} letters, and the list down the side only has room for about ${TITLE_COMFORT} - so it will be cut short THERE, with a "..." on the end. The fact underneath is not affected.`,
      })
    }

    let fact = tidy(block.lines.slice(1).join(' '))
    if (fact.length > FACT_LIMIT) {
      warnings.push({
        message: `The fact for #${header.rank} was longer than ${FACT_LIMIT} letters, so it was cut short.`,
      })
      fact = fact.slice(0, FACT_LIMIT).trim()
    }

    entries.push({ rank: header.rank, title, fact, line: block.line, order: entries.length })
  }

  if (!entries.length && !problems.length) {
    problems.push({
      line: 0,
      text: '',
      message: 'That does not look like a ranking yet. Each entry needs a line like  #3 - YOUR TITLE  with its fact on the line underneath, and a blank line between entries.',
    })
  }

  if (entries.length > MAX_ENTRIES) {
    problems.push({
      line: entries[MAX_ENTRIES].line,
      text: '',
      message: `That is ${entries.length} entries, and one video holds ${MAX_ENTRIES}. Take ${entries.length - MAX_ENTRIES} out and paste it again.`,
    })
  }

  if (options.sortByRank !== false) {
    entries.sort((a, b) => b.rank - a.rank)
  }

  return { entries, problems, warnings }
}
