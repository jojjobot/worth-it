// The banner / title check on its own (it also runs inside today.mjs on every load). WARNS only - never edits a file.
//   node scripts/title-check.mjs videos/77-how-far-to-scale/today.txt [more today.txt ...] [--title "My Title"]
//   node scripts/title-check.mjs --last 5        the five newest numbered folders in videos/
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { readToday } from '../src/lib/today.ts'
import { reportTitle } from '../src/lib/titleCheck.ts'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const take = (name) => { const i = args.indexOf(name); if (i < 0) return null; const v = args[i + 1]; args.splice(i, 2); return v }
const title = take('--title')
const last = take('--last')
let files = args.map((f) => path.resolve(f))
if (last) {
  const dirs = readdirSync(path.join(ROOT, 'videos')).filter((d) => /^\d+-/.test(d)).sort((x, y) => parseInt(x) - parseInt(y))
  files = dirs.slice(-Number(last)).map((d) => path.join(ROOT, 'videos', d, 'today.txt')).filter(existsSync)
}
if (!files.length && !title) { console.log('Give one or more today.txt files, --last 5, or --title "..."'); process.exit(1) }

for (const f of files) {
  const read = readToday(readFileSync(f, 'utf8'))
  console.log(`\n${path.relative(ROOT, f)}`)
  if (!read.today) { console.log('  (today.txt does not read - fix it first)'); continue }
  reportTitle(read.today.banner, 'BANNER', read.today.objects)
  if (read.today.title) reportTitle(read.today.title, 'TITLE', read.today.objects)
}
if (title) { console.log(''); reportTitle(title, 'Title', files.length === 1 ? readToday(readFileSync(files[0], 'utf8')).today?.objects : null) }
