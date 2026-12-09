// npm run log - the results log, results.csv: one row per published video. Bookkeeping only.
//
//   npm run log -- --new --topic "black holes" --demand 586725
//       a row for the LAST render: date = today, slug = the newest MP4 in output/ (its name less the
//       date and time), title = the first TITLE line of output/<BANNER> - title and description.txt,
//       objects = the object lines in today.txt, duration_s = the MP4's real length (ffprobe).
//   npm run log -- --slug black-holes-ton-618 --views-48h 50000 --viewed-pct 52 --avg-view-s 27 --likes 800
//       fills in the columns given on the row with that slug, and nothing else.
//   npm run log -- --report
//       the table, sorted by views (7 days, else 48 hours), and three lines under it. No advice.
//
// Every figure in the file is either typed on the command line or read from a file on disk. Nothing is
// fetched. A blank never replaces a filled cell. Rows not being changed are written back byte for byte.
import { existsSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync, copyFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { homedir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { readToday } from '../src/lib/today.ts'
import { findFfmpeg } from '../server/ffmpeg.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
// RESULTS_CSV / RESULTS_OUTPUT / RESULTS_TODAY are for testing on copies; normally all three are unset.
const CSV = process.env.RESULTS_CSV || path.join(ROOT, 'results.csv')
const OUTPUT = process.env.RESULTS_OUTPUT || path.join(homedir(), 'Videos', 'Scale Maker')
const TODAY = process.env.RESULTS_TODAY || path.join(ROOT, 'today.txt')

const COLUMNS = ['date', 'slug', 'topic', 'demand_monthly', 'title', 'objects', 'duration_s', 'views_48h', 'views_7d', 'viewed_pct', 'avg_view_s', 'likes', 'notes']
const NUMERIC = new Set(['demand_monthly', 'objects', 'duration_s', 'views_48h', 'views_7d', 'viewed_pct', 'avg_view_s', 'likes'])
/** Command-line flag -> column. Each column can be given by its own name with - for _ too. */
const FLAGS = { '--demand': 'demand_monthly' }
for (const c of COLUMNS) FLAGS['--' + c.replace(/_/g, '-')] = c

const say = (s = '') => console.log(s)
const stop = (s) => { say(s); process.exit(1) }

// ---------- arguments ----------
const args = process.argv.slice(2)
const mode = { new: false, report: false }
const given = {}
let slugArg = null
for (let i = 0; i < args.length; i++) {
  const a = args[i]
  if (a === '--new') { mode.new = true; continue }
  if (a === '--report') { mode.report = true; continue }
  const [flag, inline] = a.includes('=') ? [a.slice(0, a.indexOf('=')), a.slice(a.indexOf('=') + 1)] : [a, undefined]
  const value = inline ?? args[++i]
  if (flag === '--slug' && !mode.new) { slugArg = value; continue }
  const col = FLAGS[flag]
  if (!col) stop(`Unknown option: ${a}\nOptions: --new, --report, --slug, ${Object.keys(FLAGS).join(', ')}`)
  if (value === undefined) stop(`${flag} needs a value after it.`)
  if (value.trim() === '') stop(`${flag} was given an empty value. A blank never replaces a cell, so leave the option out instead.`)
  if (NUMERIC.has(col) && !/^\d+(\.\d+)?$/.test(value.trim())) stop(`${flag} must be a plain number like 50000 or 52.5 (no commas, no %, no k). Got: ${value}`)
  given[col] = value.trim()
}
if ([mode.new, mode.report, slugArg !== null].filter(Boolean).length !== 1) {
  stop('Use exactly one of:\n  npm run log -- --new --topic "..." --demand 123\n  npm run log -- --slug <slug> --views-48h 123 ...\n  npm run log -- --report')
}

// ---------- the file ----------
// A small CSV reader that remembers each record's raw text, so untouched rows are written back exactly.
function readRecords(text) {
  const records = []
  let i = 0
  while (i < text.length) {
    const start = i
    const cells = []
    let cell = ''
    let quoted = false
    for (;;) {
      if (i >= text.length) { cells.push(cell); break }
      const ch = text[i]
      if (quoted) {
        if (ch === '"' && text[i + 1] === '"') { cell += '"'; i += 2; continue }
        if (ch === '"') { quoted = false; i++; continue }
        cell += ch; i++; continue
      }
      if (ch === '"') { quoted = true; i++; continue }
      if (ch === ',') { cells.push(cell); cell = ''; i++; continue }
      if (ch === '\r' || ch === '\n') { cells.push(cell); break }
      cell += ch; i++
    }
    const end = i
    if (text[i] === '\r') i++
    if (text[i] === '\n') i++
    records.push({ raw: text.slice(start, end), cells })
  }
  return records
}
const quote = (v) => (/[",\r\n]/.test(v) || v !== v.trim() ? `"${v.replace(/"/g, '""')}"` : v)

function load() {
  if (!existsSync(CSV)) {
    writeFileSync(CSV, COLUMNS.join(',') + '\n', 'utf8')
    say(`Made ${CSV}`)
  }
  let text = readFileSync(CSV, 'utf8')
  const bom = text.startsWith('﻿')
  if (bom) text = text.slice(1)
  const eol = text.includes('\r\n') ? '\r\n' : '\n'
  const endsWithEol = /\r?\n$/.test(text)
  const records = readRecords(text).filter((r, i) => i === 0 || r.raw.trim() !== '' || r.cells.length > 1)
  if (!records.length) stop(`${CSV} is empty - it has no header line. Put this line at the top:\n${COLUMNS.join(',')}`)
  const header = records[0].cells.map((c) => c.trim())
  const missing = COLUMNS.filter((c) => !header.includes(c))
  if (missing.length) {
    stop(`results.csv is missing ${missing.length === 1 ? 'a column' : 'columns'}: ${missing.join(', ')}\n` +
      `Its header is:   ${records[0].raw}\nIt should be:    ${COLUMNS.join(',')}\n` +
      `(If Excel saved it, it may have used ; instead of , between columns.) Nothing was changed.`)
  }
  const rows = records.slice(1).map((r, n) => {
    const row = { raw: r.raw, cells: r.cells, line: n + 2, get: (c) => (r.cells[header.indexOf(c)] ?? '').trim() }
    return row
  })
  return { header, rows, bom, eol, endsWithEol, headerRaw: records[0].raw }
}

function save(file, changed) {
  const lines = [file.headerRaw, ...file.rows.map((r) => (changed.has(r) ? r.cells.map(quote).join(',') : r.raw))]
  const text = (file.bom ? '﻿' : '') + lines.join(file.eol) + file.eol
  copyFileSync(CSV, CSV + '.bak')
  const tmp = CSV + '.tmp'
  writeFileSync(tmp, text, 'utf8')
  renameSync(tmp, CSV)
}

function setCell(file, row, col, value) {
  const at = file.header.indexOf(col)
  while (row.cells.length < file.header.length) row.cells.push('')
  row.cells[at] = value
}

// ---------- --slug: fill in results ----------
if (slugArg !== null) {
  const slug = slugArg.trim()
  if (!slug) stop('--slug needs a slug after it.')
  if (!Object.keys(given).length) stop('Nothing to fill in. Add at least one column, e.g. --views-48h 50000')
  if ('slug' in given) stop('The slug itself cannot be changed with --slug. Edit it in results.csv by hand.')
  const file = load()
  const hits = file.rows.filter((r) => r.get('slug') === slug)
  if (!hits.length) stop(`No row in results.csv has the slug "${slug}". Nothing was changed.\nSlugs in the file: ${file.rows.map((r) => r.get('slug')).filter(Boolean).join(', ') || '(none)'}`)
  if (hits.length > 1) stop(`${hits.length} rows have the slug "${slug}", so it is not clear which to change. Nothing was changed.\n` + hits.map((r) => `  line ${r.line}: ${r.raw}`).join('\n'))
  const row = hits[0]
  for (const [col, value] of Object.entries(given)) {
    const before = row.get(col)
    setCell(file, row, col, value)
    say(`  ${col}: ${before === '' ? '(empty)' : before} -> ${value}`)
  }
  save(file, new Set([row]))
  say(`Updated the row for ${slug} (line ${row.line}). Other rows untouched.`)
  process.exit(0)
}

// ---------- --new: a row for the last render ----------
if (mode.new) {
  if (!given.topic) stop('--new needs --topic "..." (and --demand <number> if you have it).')

  const mp4s = existsSync(OUTPUT) ? readdirSync(OUTPUT).filter((f) => /\.mp4$/i.test(f)).map((f) => ({ f, t: statSync(path.join(OUTPUT, f)).mtimeMs })) : []
  if (!mp4s.length) stop(`There is no MP4 in ${OUTPUT}, so there is no last render to log.`)
  mp4s.sort((a, b) => b.t - a.t)
  const video = mp4s[0].f
  const slug = video.replace(/\.mp4$/i, '').replace(/\s+\d{4}-\d{2}-\d{2}\s+\d{1,2}\.\d{2}(\.\d{2})?$/, '').trim()

  const ff = findFfmpeg()
  if (!ff.ok) stop('ffprobe is not installed, so the video\'s real length cannot be read. Nothing was written.')
  const probe = spawnSync(ff.ffprobePath, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', path.join(OUTPUT, video)], { encoding: 'utf8' })
  const seconds = Number(probe.stdout.trim())
  if (!probe.stdout.trim() || !Number.isFinite(seconds)) stop(`ffprobe could not read the length of ${video}: ${probe.stderr}\nNothing was written.`)

  if (!existsSync(TODAY)) stop(`There is no today.txt (${TODAY}). Nothing was written.`)
  const { today, problems } = readToday(readFileSync(TODAY, 'utf8'))
  if (!today) stop('today.txt could not be read:\n' + problems.map((p) => `  line ${p.line}: ${p.message}`).join('\n') + '\nNothing was written.')
  // Object lines = the non-blank lines under OBJECTS:, less an @zoomfrom line (an opening, not an object).
  const objects = today.objects.split('\n').filter((l) => l.trim() && !/^\s*@\s*zoom\s*-?\s*from\b/i.test(l)).length

  let title = given.title ?? ''
  let titleFrom = given.title ? 'the --title option' : ''
  if (!title) {
    const notes = path.join(OUTPUT, `${today.banner} - title and description.txt`)
    if (existsSync(notes)) {
      const lines = readFileSync(notes, 'utf8').replace(/\r\n?/g, '\n').split('\n')
      const at = lines.findIndex((l) => /^\s*TITLE\b/i.test(l))
      const first = at < 0 ? undefined : lines.slice(at + 1).find((l) => l.trim() && !/^\s*[=-]{3,}\s*$/.test(l))
      if (first) {
        title = first.replace(/\s{2,}(<-.*|\(\d+ characters\))\s*$/i, '').trim()
        titleFrom = path.basename(notes)
      }
    }
    if (!title) titleFrom = `nothing (no title line in "output/${today.banner} - title and description.txt") - left blank`
  }

  const file = load()
  const already = file.rows.filter((r) => r.get('slug') === slug)
  if (already.length) stop(`results.csv already has a row for "${slug}" (line ${already.map((r) => r.line).join(', ')}). Nothing was written.\nTo fill it in, use: npm run log -- --slug ${slug} ...`)

  const d = new Date()
  const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const values = { ...given, date, slug, title, objects: String(objects), duration_s: seconds.toFixed(2) }
  const row = { raw: '', cells: file.header.map((c) => values[c] ?? ''), line: file.rows.length + 2 }
  file.rows.push(row)
  save(file, new Set([row]))

  say(`Added line ${row.line} to results.csv:`)
  say(`  date            ${date} (today)`)
  say(`  slug            ${slug}   <- ${video} (the newest MP4 in output/, ${new Date(mp4s[0].t).toLocaleString()})`)
  say(`  topic           ${given.topic}`)
  say(`  demand_monthly  ${given.demand_monthly ?? '(empty - no --demand given)'}`)
  say(`  title           ${title || '(empty)'}   <- ${titleFrom}`)
  say(`  objects         ${objects}   <- object lines in today.txt`)
  say(`  duration_s      ${seconds.toFixed(2)}   <- ffprobe on the MP4`)
  process.exit(0)
}

// ---------- --report ----------
const file = load()
const num = (s) => (s === '' || !Number.isFinite(Number(s)) ? null : Number(s))
const rows = file.rows.map((r) => {
  const v7 = num(r.get('views_7d')), v48 = num(r.get('views_48h'))
  const views = v7 ?? v48
  const demand = num(r.get('demand_monthly'))
  return {
    topic: r.get('topic') || r.get('slug'),
    demand,
    views,
    viewsText: views === null ? '' : `${views}${v7 === null ? ' (48h)' : ''}`,
    pct: num(r.get('viewed_pct')),
    avg: num(r.get('avg_view_s')),
    likes: num(r.get('likes')),
    per1k: views !== null && demand ? (views / (demand / 1000)).toFixed(1) : '',
  }
})
rows.sort((a, b) => (b.views ?? -Infinity) - (a.views ?? -Infinity))

const table = [['topic', 'demand_monthly', 'views', 'viewed_pct', 'avg_view_s', 'likes', 'views_per_1k_demand'],
  ...rows.map((r) => [r.topic, r.demand ?? '', r.viewsText, r.pct ?? '', r.avg ?? '', r.likes ?? '', r.per1k].map(String))]
const widths = table[0].map((_, c) => Math.max(...table.map((row) => row[c].length)))
table.forEach((row, i) => {
  say(row.map((cell, c) => (c === 0 ? cell.padEnd(widths[c]) : cell.padStart(widths[c]))).join('  '))
  if (i === 0) say(widths.map((w) => '-'.repeat(w)).join('  '))
})
if (rows.length === 0) say('(no rows yet)')
say()

const withViews = rows.filter((r) => r.views !== null).map((r) => r.views).sort((a, b) => a - b)
const median = !withViews.length ? null
  : withViews.length % 2 ? withViews[(withViews.length - 1) / 2]
  : (withViews[withViews.length / 2 - 1] + withViews[withViews.length / 2]) / 2
say(`Median views: ${median === null ? 'no rows with views yet' : `${median} (${withViews.length} rows)`}`)

/** Ranks with ties given their average rank. */
function ranks(xs) {
  const order = xs.map((x, i) => [x, i]).sort((a, b) => a[0] - b[0])
  const r = new Array(xs.length)
  for (let i = 0; i < order.length;) {
    let j = i
    while (j + 1 < order.length && order[j + 1][0] === order[i][0]) j++
    for (let k = i; k <= j; k++) r[order[k][1]] = (i + j) / 2 + 1
    i = j + 1
  }
  return r
}
function spearman(pairs) {
  const a = ranks(pairs.map((p) => p[0])), b = ranks(pairs.map((p) => p[1]))
  const mean = (xs) => xs.reduce((s, x) => s + x, 0) / xs.length
  const ma = mean(a), mb = mean(b)
  let cov = 0, va = 0, vb = 0
  for (let i = 0; i < a.length; i++) { cov += (a[i] - ma) * (b[i] - mb); va += (a[i] - ma) ** 2; vb += (b[i] - mb) ** 2 }
  return va && vb ? cov / Math.sqrt(va * vb) : null
}
const MIN_ROWS = 8
function correlation(label, key) {
  const pairs = rows.filter((r) => r[key] !== null && r.views !== null).map((r) => [r[key], r.views])
  if (pairs.length < MIN_ROWS) return say(`Spearman ${label} vs views: not enough rows yet (${pairs.length} of ${MIN_ROWS})`)
  const rho = spearman(pairs)
  say(`Spearman ${label} vs views: ${rho === null ? 'undefined (every value is the same)' : rho.toFixed(2)} (${pairs.length} rows)`)
}
correlation('demand_monthly', 'demand')
correlation('viewed_pct', 'pct')
