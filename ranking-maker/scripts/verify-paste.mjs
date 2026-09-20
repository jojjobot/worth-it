// Proves the paste box reads a ranking the way somebody would have written it.
//
// The reading lives in the browser file src/lib/rankparse.ts, so this script bundles that
// one file with esbuild and calls it directly - no browser, no server, no clips. What is
// being checked is the behaviour a user would notice: that every way of writing "#3 - X"
// comes out the same, that a list pasted in any order can be counted down, that nothing is
// silently dropped, and that when it cannot be read it says WHICH LINE and why.
//
// Run it after touching src/lib/rankparse.ts.
import { build } from 'esbuild'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.join(here, '..')

let failures = 0
function check(name, ok, detail = '') {
  if (ok) {
    console.log(`  ok    ${name}${detail ? ` - ${detail}` : ''}`)
  } else {
    failures += 1
    console.log(`  FAIL  ${name}${detail ? ` - ${detail}` : ''}`)
  }
}

const out = mkdtempSync(path.join(tmpdir(), 'paste-'))
try {
  await build({
    entryPoints: [path.join(root, 'src/lib/rankparse.ts')],
    bundle: true,
    format: 'esm',
    platform: 'neutral',
    outfile: path.join(out, 'rankparse.mjs'),
    logLevel: 'silent',
  })
  const { parseRankings, MAX_ENTRIES, TITLE_LIMIT, TITLE_COMFORT, FACT_LIMIT } =
    await import(pathToFileURL(path.join(out, 'rankparse.mjs')).href)

  // The list from the brief, word for word, with the em dashes it was written with.
  const REAL = `#5 — SUPERVOLCANO
Yellowstone erupts and the sun disappears for years.

#4 — GAMMA RAY BURST
One second of radiation. The ozone layer is gone.

#3 — SOLAR FLARE
Every grid on Earth fried. No power for months.

#2 — ASTEROID IMPACT
One rock. Same ending as the dinosaurs.

#1 — A PANDEMIC WE CAN'T STOP
The only one on this list that has already started before.`

  console.log('\na real list, pasted exactly as it was written')
  {
    const r = parseRankings(REAL)
    check('no problems', r.problems.length === 0, r.problems.map((p) => p.message).join(' | '))
    check('five entries', r.entries.length === 5, `got ${r.entries.length}`)
    check('counted down, 5 first', r.entries.map((e) => e.rank).join(',') === '5,4,3,2,1')
    check('the hash, the number and the dash are all gone',
      r.entries[0].title === 'SUPERVOLCANO', `got "${r.entries[0].title}"`)
    check('the fact is the line underneath',
      r.entries[0].fact === 'Yellowstone erupts and the sun disappears for years.')
    check('an apostrophe survives',
      r.entries[4].title === "A PANDEMIC WE CAN'T STOP", `got "${r.entries[4].title}"`)
    check('a full stop inside a fact is left alone',
      r.entries[3].fact === 'One rock. Same ending as the dinosaurs.')
  }

  console.log('\nevery way of writing the header line')
  {
    const ways = [
      ['#5 — TITLE', 'em dash'],
      ['#5 – TITLE', 'en dash'],
      ['#5 - TITLE', 'plain hyphen'],
      ['#5-TITLE', 'no spaces at all'],
      ['#5     —     TITLE', 'lots of spaces'],
      ['#5 TITLE', 'no separator'],
      ['#5TITLE', 'no space, no separator'],
      ['5. TITLE', 'a full stop'],
      ['5) TITLE', 'a bracket'],
      ['5: TITLE', 'a colon'],
      ['5 — TITLE', 'no hash'],
      ['5 TITLE', 'nothing but a space'],
      ['# 5 - TITLE', 'a space after the hash'],
      ['  #5 - TITLE  ', 'indented and trailing spaces'],
    ]
    for (const [line, why] of ways) {
      const r = parseRankings(`${line}\nthe fact`)
      const ok = r.problems.length === 0 && r.entries.length === 1
        && r.entries[0].rank === 5 && r.entries[0].title === 'TITLE'
        && r.entries[0].fact === 'the fact'
      check(why, ok, ok ? '' : JSON.stringify(r.entries[0] ?? r.problems[0]?.message))
    }
  }

  console.log('\nthe untidy things a real paste carries')
  {
    const messy = '#3 - THREE\r\nits fact\r\n\r\n\r\n\r\n#2 - TWO   \r\n   its fact   \r\n\r\n'
    const r = parseRankings(messy)
    check('CRLF line endings', r.problems.length === 0 && r.entries.length === 2)
    check('extra blank lines between entries', r.entries.map((e) => e.rank).join(',') === '3,2')
    check('trailing spaces are trimmed', r.entries[1].fact === 'its fact', `got "${r.entries[1].fact}"`)

    const multi = parseRankings('#1 - ONE\nfirst line of the fact\nsecond line of it\nand a third')
    check('several lines under a header become one fact',
      multi.entries[0].fact === 'first line of the fact second line of it and a third',
      `got "${multi.entries[0].fact}"`)

    const bare = parseRankings('#2 - NO FACT HERE\n\n#1 - NOR HERE')
    check('an entry with no fact is fine', bare.problems.length === 0 && bare.entries.length === 2)
    check('...and its fact is simply empty', bare.entries[0].fact === '')

    const empty = parseRankings('   \n\n  \n')
    check('an empty box is not an error', empty.problems.length === 0 && empty.entries.length === 0)
  }

  console.log('\npasted in any order, counted down or left alone')
  {
    const jumbled = '#2 - TWO\nb\n\n#5 - FIVE\ne\n\n#1 - ONE\na\n\n#4 - FOUR\nd\n\n#3 - THREE\nc'
    const sorted = parseRankings(jumbled)
    check('sorted 5 first by default', sorted.entries.map((e) => e.rank).join(',') === '5,4,3,2,1')
    const kept = parseRankings(jumbled, { sortByRank: false })
    check('left in the order pasted when asked', kept.entries.map((e) => e.rank).join(',') === '2,5,1,4,3')
    check('the words follow their numbers, not their places',
      sorted.entries.find((e) => e.rank === 3).title === 'THREE'
      && sorted.entries.find((e) => e.rank === 3).fact === 'c')
    check('paste order is remembered even once sorted',
      sorted.entries.find((e) => e.rank === 2).order === 0
      && sorted.entries.find((e) => e.rank === 5).order === 1,
      'so "the order I pasted them" still means something later')
  }

  console.log('\nwhen it cannot be read, it says which line')
  {
    const junk = `#5 - FIVE
its fact

this line has no number at all
and a fact under it

#3 - THREE
its fact`
    const r = parseRankings(junk)
    check('a block with no number is a problem', r.problems.length === 1)
    check('and it names the right line', r.problems[0]?.line === 4, `said line ${r.problems[0]?.line}`)
    check('and quotes the line back',
      r.problems[0]?.message.includes('this line has no number at all'))
    check('and says what a header should look like', r.problems[0]?.message.includes('#3'))

    const noTitle = parseRankings('#4 —\nits fact')
    check('a number with no title is a problem', noTitle.problems.length === 1)
    check('...naming the line', noTitle.problems[0]?.line === 1)
    check('...and saying what is missing', /no title/i.test(noTitle.problems[0]?.message ?? ''))

    const twice = '#3 - THREE\na\n\n#2 - TWO\nb\n\n#3 - AGAIN\nc'
    const dup = parseRankings(twice)
    check('the same number twice is a problem', dup.problems.length === 1)
    check('...and both lines are named',
      dup.problems[0]?.message.includes('#3') && dup.problems[0]?.message.includes('line 1'),
      dup.problems[0]?.message)

    const zero = parseRankings('#0 - NOTHING\nits fact')
    check('number zero is refused', zero.problems.length === 1 && /start at 1/.test(zero.problems[0].message))

    const prose = parseRankings('just a paragraph of writing\nwith another line under it')
    check('prose that is not a list at all is refused', prose.problems.length === 1)

    const long = Array.from({ length: MAX_ENTRIES + 2 }, (_, i) => `#${i + 1} - E${i + 1}\nfact`).join('\n\n')
    const tooMany = parseRankings(long)
    check(`more than ${MAX_ENTRIES} entries is refused`,
      tooMany.problems.some((p) => p.message.includes(String(MAX_ENTRIES))))
  }

  console.log('\na number in a fact is not a new entry')
  {
    const years = '#1 - THE BIG ONE\n2026 was the worst year for it\n1999 was bad too'
    const r = parseRankings(years)
    check('a four-digit year under a header stays part of the fact',
      r.problems.length === 0 && r.entries.length === 1
      && r.entries[0].fact === '2026 was the worst year for it 1999 was bad too',
      `got "${r.entries[0]?.fact}"`)
  }

  console.log('\ntoo long is cut, and said out loud')
  {
    const title = 'A'.repeat(TITLE_LIMIT + 20)
    const r = parseRankings(`#1 - ${title}\nfact`)
    check('an over-long title is cut to the limit', r.entries[0].title.length === TITLE_LIMIT)
    check('...and warned about', r.warnings.length === 1)
    check('...but is not a problem', r.problems.length === 0)

    const fact = 'b'.repeat(FACT_LIMIT + 50)
    const f = parseRankings(`#1 - SHORT\n${fact}`)
    check('an over-long fact is cut to the limit', f.entries[0].fact.length === FACT_LIMIT)
    check('...and warned about', f.warnings.length === 1)

    const wordy = parseRankings(`#1 - ${'A'.repeat(TITLE_COMFORT + 4)}\nfact`)
    check('a title the side list will cut short is a warning, not a cut here',
      wordy.entries[0].title.length === TITLE_COMFORT + 4
      && wordy.warnings.length === 1 && wordy.problems.length === 0)
    check('...and it says where it gets cut',
      /list down the side/.test(wordy.warnings[0].message), wordy.warnings[0].message)

    // The one this was calibrated against: 24 letters, cut on a rendered frame at about 22.
    const real = parseRankings("#1 - A PANDEMIC WE CAN'T STOP\na fact")
    check('the real long title from the brief is warned about',
      real.warnings.length === 1 && real.problems.length === 0)
    const fine = parseRankings('#2 - ASTEROID IMPACT\na fact')
    check('...and one that really does fit is not', fine.warnings.length === 0)
  }
} finally {
  rmSync(out, { recursive: true, force: true })
}

console.log(failures ? `\n${failures} check(s) failed.` : '\nAll checks passed.')
process.exit(failures ? 1 : 0)
