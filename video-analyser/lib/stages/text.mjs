// Stage 6: the writing on screen, with when it appears and goes (text.txt).
// OPTIONAL: needs tesseract. Without it, text.txt says so and the run goes on.
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { run, mustRun } from '../tools.mjs'
import { colourFilter } from './metadata.mjs'
import { sheetInterval } from './contact.mjs'
import { t2 } from '../stats.mjs'

export const OCR_HELP = 'winget install UB-Mannheim.TesseractOCR'
const SAME = 0.8 // two readings this alike (0-1) are the same caption read twice
const AT_ONCE = 4

async function tesseract() {
  for (const p of ['tesseract', 'C:/Program Files/Tesseract-OCR/tesseract.exe', 'C:/Program Files (x86)/Tesseract-OCR/tesseract.exe']) {
    if (p !== 'tesseract' && !existsSync(p)) continue
    try {
      const r = await run(p, ['--version'])
      if (r.code === 0) return p
    } catch {
      /* not this one */
    }
  }
  return null
}

/** Keeps lines that look like words: OCR reads texture as "~=-_ ,.". */
function clean(raw) {
  return raw
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter((l) => {
      const letters = (l.match(/[\p{L}\p{N}]/gu) || []).length
      return letters >= 2 && letters / l.length >= 0.6
    })
    .join(' / ')
}

function similarity(a, b) {
  if (a === b) return 1
  if (!a || !b) return 0
  const m = a.length, n = b.length
  let prev = Array.from({ length: n + 1 }, (_, j) => j)
  for (let i = 1; i <= m; i++) {
    const cur = [i]
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    prev = cur
  }
  return 1 - prev[n] / Math.max(m, n)
}

/** Readings in time order -> one entry per caption with start and end. Exported for testing. */
export function collapse(readings, every) {
  const out = []
  for (const r of readings) {
    const last = out.at(-1)
    const key = r.text.toLowerCase()
    if (last && key && similarity(last.key, key) >= SAME && r.t - last.end <= every * 1.5) {
      last.end = r.t + every
      if (r.text.length > last.text.length) last.text = r.text // the longest reading is usually the cleanest
      last.key = key
    } else if (r.text) out.push({ start: r.t, end: r.t + every, text: r.text, key })
  }
  return out.map(({ key, ...rest }) => rest)
}

export async function textStage({ tools, input, out, analysis }) {
  const meta = analysis.stages.metadataStage.meta
  const file = path.join(out, 'text.txt')
  const exe = await tesseract()
  if (!exe) {
    writeFileSync(
      file,
      `ON-SCREEN TEXT in ${meta.file}\n\nNOT MEASURED - tesseract (the text reader) is not installed.\n` +
        `To add it, run this once in PowerShell, then analyse the video again:\n    ${OCR_HELP}\n\n` +
        `Until then the writing can still be READ off contact-sheet.png / contact-pages/ - every tile shows the screen.\n`,
    )
    return { available: false, missing: 'tesseract', summary: [`not measured - tesseract is not installed (${OCR_HELP})`] }
  }

  const every = sheetInterval(meta.duration)
  const dir = path.join(out, '.ocr-frames')
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir)
  try {
    // Same frames as the contact sheet, greyscale, enlarged: tesseract reads letters
    // best at ~30 px tall, and a 576-wide Short's captions are smaller than that.
    const grow = meta.video.width < 1000 ? 2 : 1
    const pick = `select='isnan(prev_t)+gt(floor((t+0.0005)/${every})\\,floor((prev_t+0.0005)/${every}))'`
    await mustRun(
      tools.ffmpeg,
      ['-v', 'error', '-i', input, '-map', '0:v:0', '-vf', `${pick},${colourFilter(meta.video.colour, `iw*${grow}:ih*${grow}`)},format=gray`, '-fps_mode', 'passthrough', path.join(dir, '%05d.png')],
      'Saving frames to read',
    )
    const frames = readdirSync(dir).filter((f) => f.endsWith('.png')).sort()
    const readings = new Array(frames.length)
    let next = 0
    await Promise.all(
      Array.from({ length: AT_ONCE }, async () => {
        while (next < frames.length) {
          const i = next++
          const r = await run(exe, [path.join(dir, frames[i]), 'stdout', '--psm', '11', '-l', 'eng'])
          readings[i] = { t: i * every, text: r.code === 0 ? clean(r.stdout) : '' }
        }
      }),
    )
    const captions = collapse(readings, every)
    const L = [`ON-SCREEN TEXT in ${meta.file}`, `Read by tesseract every ${every} s. A caption on screen for several readings is listed once, start -> end.`, `OCR misreads stylised fonts: treat odd spellings as the nearest real word, and check contact-pages/.`, '']
    if (!captions.length) L.push('No readable text found on screen.')
    for (const c of captions) L.push(`${t2(c.start).padStart(7)} -> ${t2(Math.min(c.end, meta.duration)).padStart(7)}   ${c.text}`)
    writeFileSync(file, L.join('\n') + '\n')
    return {
      available: true,
      captions,
      onFirstFrame: readings[0]?.text || '',
      summary: [`${captions.length} pieces of text found${readings[0]?.text ? `; on the first frame: "${readings[0].text.slice(0, 60)}"` : ''}`],
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}
