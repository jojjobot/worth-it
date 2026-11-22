// npm run fetch-textures [-- --force]
//
// Downloads the Solar System Scope textures from Wikimedia Commons into assets/textures,
// under the short names the app looks for, and writes ATTRIBUTION.txt beside them. Then MAKES
// the moons, dwarf planets and asteroids that set lacks (Pluto, Triton, Europa, Io, Callisto, Ganymede,
// Titan, Vesta, Ceres, Bennu...) from real spacecraft maps - see moon-textures.mjs; that part needs ffmpeg.
// Uses the Wikimedia API (one category listing, one request for the download links),
// never a scraped page. Anything already there is skipped unless --force is given.
//
// For testing: --into <folder> saves somewhere else, WIKIMEDIA_API points at another API.
import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { GENERIC_RING, makeGenericRing } from './generic-ring.mjs'
import { ORBIT_LINE, makeOrbitLine } from './orbit-line.mjs'
import { MOONS, makeMoon, widthFor } from './moon-textures.mjs'
import { BALLS, makeBall } from './ball-textures.mjs'
import { findFfmpeg } from '../server/ffmpeg.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const API = process.env.WIKIMEDIA_API || 'https://commons.wikimedia.org/w/api.php'
const CATEGORY = 'Category:Solar_System_Scope'
// Wikimedia asks every program to say who it is; a request without this may be refused.
const AGENT = 'ScaleMaker/1.0 (local texture fetcher; https://github.com/jojjobot/worth-it)'
const CREDIT = 'Planet textures by Solar System Scope (solarsystemscope.com), CC BY 4.0'

/**
 * Saved as -> the file on Commons. Everything at 2k except the Milky Way: a background
 * fills the whole frame, and on a 1080x1920 video only a narrow strip of it shows, so the
 * 2k one came out blown up ~1.9x. The 8k one is 1.9 MB (measured 2026-09-29).
 */
const WANTED = [
  ['mercury.jpg', 'Solarsystemscope texture 2k mercury.jpg'],
  // The cloud tops - the Venus people recognise. The bare surface is kept alongside.
  ['venus.jpg', 'Solarsystemscope texture 2k venus atmosphere.jpg'],
  ['venus-surface.jpg', 'Solarsystemscope texture 2k venus surface.jpg'],
  ['earth.jpg', 'Solarsystemscope texture 2k earth daymap.jpg'],
  // For the @zoomfrom dive into Earth's face (2026-10-04): the 8k day map holds detail 4x further
  // down, the clouds are a layer of their own over it, the night map's city lights the dark side.
  ['earth-8k.jpg', 'Solarsystemscope texture 8k earth daymap.jpg'],
  ['earth-clouds.jpg', 'Solarsystemscope texture 2k earth clouds.jpg'],
  ['earth-night.jpg', 'Solarsystemscope texture 2k earth nightmap.jpg'],
  ['mars.jpg', 'Solarsystemscope texture 2k mars.jpg'],
  ['jupiter.jpg', 'Solarsystemscope texture 2k jupiter.jpg'],
  ['saturn.jpg', 'Solarsystemscope texture 2k saturn.jpg'],
  ['saturn-ring.png', 'Solarsystemscope texture 2k saturn ring alpha.png'],
  ['uranus.jpg', 'Solarsystemscope texture 2k uranus.jpg'],
  ['neptune.jpg', 'Solarsystemscope texture 2k neptune.jpg'],
  ['sun.jpg', 'Solarsystemscope texture 2k sun.jpg'],
  ['moon.jpg', 'Solarsystemscope texture 2k moon.jpg'],
  // The two backgrounds the Look step offers.
  ['stars.jpg', 'Solarsystemscope texture 2k stars.jpg'],
  ['milkyway.jpg', 'Solarsystemscope texture 8k stars milky way.jpg'],
]

const args = process.argv.slice(2)
const force = args.includes('--force')
const intoAt = args.indexOf('--into')
const OUT = intoAt >= 0 && args[intoAt + 1] ? path.resolve(args[intoAt + 1]) : path.join(ROOT, 'assets', 'textures')

/** A plain-English reason, never a stack trace. */
class Plain extends Error {}

async function ask(params) {
  const url = API + '?' + new URLSearchParams({ format: 'json', formatversion: '2', ...params })
  let res
  try {
    res = await fetch(url, { headers: { 'User-Agent': AGENT } })
  } catch {
    throw new Plain('Could not reach Wikimedia Commons. Check the internet connection and try again.')
  }
  if (!res.ok) throw new Plain(`Wikimedia Commons answered with an error (${res.status}). Try again in a few minutes.`)
  try {
    return await res.json()
  } catch {
    throw new Plain('Wikimedia Commons sent back something that was not a proper answer. Try again in a few minutes.')
  }
}

/** Every file title in the category ("File:..."), following the listing across pages. */
async function listCategory() {
  const titles = new Set()
  let more = {}
  do {
    const r = await ask({ action: 'query', list: 'categorymembers', cmtitle: CATEGORY, cmtype: 'file', cmlimit: '500', ...more })
    for (const m of r.query?.categorymembers ?? []) titles.add(m.title)
    more = r.continue ?? null
  } while (more)
  return titles
}

/** title -> { url, size } for each title, in one request (the API takes up to 50). */
async function linksFor(titles) {
  const r = await ask({ action: 'query', prop: 'imageinfo', iiprop: 'url|size', titles: titles.join('|') })
  const out = new Map()
  for (const p of r.query?.pages ?? []) {
    const info = p.imageinfo?.[0]
    if (info?.url) out.set(p.title, { url: info.url, size: info.size, page: info.descriptionurl })
  }
  return out
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms))
/**
 * Wikimedia's file server answers 429 ("too many") after about a dozen quick downloads
 * (seen 2026-09-29: the 13th and 14th in a row). So a short gap between files, and on a 429
 * a wait - as long as it asks for, else 5, 10, 20 s - and another go.
 */
const GAP_MS = 400
const RETRY_WAITS = [5, 10, 20]

/** Into a side file first, checked against the size Commons gave, then moved into place. */
async function download(link, dest) {
  let res
  for (let attempt = 0; ; attempt++) {
    try {
      res = await fetch(link.url, { headers: { 'User-Agent': AGENT } })
    } catch {
      throw new Plain('the download could not start - the connection dropped')
    }
    if (res.status !== 429 || attempt >= RETRY_WAITS.length) break
    const asked = Number(res.headers.get('retry-after'))
    const seconds = Number.isFinite(asked) && asked > 0 && asked <= 120 ? asked : RETRY_WAITS[attempt]
    process.stdout.write(`Wikimedia says slow down, waiting ${seconds}s ... `)
    await wait(seconds * 1000)
  }
  if (res.status === 429) throw new Plain('Wikimedia kept saying it is too busy - run the same command again in a minute and it carries on where it stopped')
  if (!res.ok) throw new Plain(`Wikimedia would not hand the file over (${res.status})`)
  let body
  try {
    body = Buffer.from(await res.arrayBuffer())
  } catch {
    throw new Plain('the download broke off part way')
  }
  if (link.size && body.length !== link.size) {
    throw new Plain(`the download came out the wrong size (${body.length} bytes, expected ${link.size})`)
  }
  const tmp = dest + '.part'
  writeFileSync(tmp, body)
  renameSync(tmp, dest)
  return body.length
}

const mb = (n) => (n < 1e6 ? Math.round(n / 1e3) + ' KB' : (n / 1e6).toFixed(1) + ' MB')

async function main() {
  mkdirSync(OUT, { recursive: true })
  const done = []
  const skipped = []
  const failed = []
  const made = []

  // Made here, not downloaded - so it is there even with no connection at all.
  if (!force && existsSync(path.join(OUT, GENERIC_RING.file))) skipped.push(GENERIC_RING.file)
  else {
    const png = makeGenericRing()
    writeFileSync(path.join(OUT, GENERIC_RING.file + '.part'), png)
    renameSync(path.join(OUT, GENERIC_RING.file + '.part'), path.join(OUT, GENERIC_RING.file))
    made.push(`${GENERIC_RING.file} (${mb(png.length)})`)
  }

  if (!force && existsSync(path.join(OUT, ORBIT_LINE.file))) skipped.push(ORBIT_LINE.file)
  else {
    const png = makeOrbitLine()
    writeFileSync(path.join(OUT, ORBIT_LINE.file), png)
    made.push(`${ORBIT_LINE.file} (${mb(png.length)})`)
  }

  const todo = WANTED.filter(([name]) => {
    if (!force && existsSync(path.join(OUT, name))) { skipped.push(name); return false }
    return true
  })

  if (todo.length) {
    console.log(`Asking Wikimedia Commons for ${todo.length} texture${todo.length === 1 ? '' : 's'}...`)
    const listed = await listCategory()
    const present = todo.filter(([name, file]) => {
      if (listed.has('File:' + file)) return true
      failed.push(`${name}: Wikimedia no longer has "${file}" in the Solar System Scope category. It may have been renamed or moved.`)
      return false
    })
    const links = present.length ? await linksFor(present.map(([, file]) => 'File:' + file)) : new Map()
    for (const [name, file] of present) {
      const link = links.get('File:' + file)
      if (!link) {
        failed.push(`${name}: Wikimedia lists "${file}" but gave no download link for it.`)
        continue
      }
      if (done.length || failed.length) await wait(GAP_MS)
      process.stdout.write(`  ${name} ... `)
      try {
        const bytes = await download(link, path.join(OUT, name))
        console.log(mb(bytes))
        done.push(`${name} (${mb(bytes)})`)
      } catch (e) {
        console.log('failed')
        rmSync(path.join(OUT, name + '.part'), { force: true })
        failed.push(`${name}: "${file}" - ${e instanceof Plain ? e.message : 'something went wrong saving it'}.`)
      }
    }
  }

  // The moons: a map downloaded (a 2048-wide copy, not the original), then made into a globe texture.
  const moonsTodo = MOONS.filter((m) => {
    if (!force && existsSync(path.join(OUT, m.save))) { skipped.push(m.save); return false }
    return true
  })
  if (moonsTodo.length) {
    const ff = findFfmpeg()
    if (!ff.ok) {
      for (const m of moonsTodo) failed.push(`${m.save}: needs ffmpeg to be made, and ffmpeg is not installed.`)
    } else {
      console.log(`Making ${moonsTodo.length} moon texture${moonsTodo.length === 1 ? '' : 's'} from spacecraft maps...`)
      for (const m of moonsTodo) {
        const src = path.join(OUT, `.map-${m.save}`)
        process.stdout.write(`  ${m.save} ... `)
        try {
          const r = await ask({ action: 'query', prop: 'imageinfo', iiprop: 'url', iiurlwidth: String(widthFor(m)), titles: 'File:' + m.file })
          const url = r.query?.pages?.[0]?.imageinfo?.[0]?.thumburl
          if (!url) throw new Plain(`Wikimedia no longer has "${m.file}"`)
          if (done.length || failed.length || made.length) await wait(GAP_MS)
          await download({ url }, src)
          const notes = makeMoon(m, src, path.join(OUT, m.save), ff.ffmpegPath)
          console.log(notes.length ? notes.join(', ') : 'done')
          made.push(m.save)
        } catch (e) {
          console.log('failed')
          failed.push(`${m.save}: ${e instanceof Plain ? e.message : 'it could not be made (' + (e?.message ?? e) + ')'}.`)
        } finally {
          rmSync(src, { force: true })
          rmSync(src + '.part', { force: true })
        }
      }
    }
  }

  // Everyday balls (basketball, the FAST dish): made here from nothing, offline, no credit needed.
  const ballsTodo = BALLS.filter((b) => {
    if (!force && existsSync(path.join(OUT, b.file))) { skipped.push(b.file); return false }
    return true
  })
  if (ballsTodo.length) {
    const ff = findFfmpeg()
    for (const b of ballsTodo) {
      if (!ff.ok) { failed.push(`${b.file}: needs ffmpeg to be made, and ffmpeg is not installed.`); continue }
      try { makeBall(b, path.join(OUT, b.file), ff.ffmpegPath); made.push(b.file) } catch (e) { failed.push(`${b.file}: it could not be made (${e?.message ?? e}).`) }
    }
  }

  // Always written, so the credit is there even when every file was skipped.
  writeFileSync(path.join(OUT, 'ATTRIBUTION.txt'), [
    'Paste this into the video description:',
    '',
    CREDIT,
    '',
    'License: https://creativecommons.org/licenses/by/4.0/',
    'Source:  https://commons.wikimedia.org/wiki/' + CATEGORY,
    '',
    'Files:',
    ...WANTED.map(([name, file]) => `  ${name.padEnd(18)} ${file}`),
    '',
    `${GENERIC_RING.file} is made by this app, not taken from anywhere - it needs no credit.`,
    `${BALLS.map((b) => b.file).join(' and ')} are made by this app too - no credit needed.`,
    '',
    'The moons and asteroids are made by this app from real spacecraft maps on Wikimedia Commons.',
    'Most are public domain. Ganymede asks for credit to Björn Jónsson; Eros, Ryugu and Apophis',
    '(which borrows Eros) are CC BY-SA 3.0 maps by Askaniy Anpilogov. If you use them:',
    '',
    'Moon and asteroid maps: NASA, JPL, USGS, LPI, JHUAPL/SwRI, JAXA; Ganymede map by Björn Jónsson;',
    'Eros and Ryugu maps by Askaniy Anpilogov (CC BY-SA 3.0)',
    '',
    ...MOONS.map((m) => `  ${m.save.padEnd(18)} ${m.file} - ${m.credit}`),
    '',
  ].join('\r\n'))

  console.log('')
  console.log(`Downloaded (${done.length})${done.length ? ': ' + done.join(', ') : ''}`)
  if (made.length) console.log(`Made here (${made.length}): ${made.join(', ')}`)
  console.log(`Skipped, already there (${skipped.length})${skipped.length ? ': ' + skipped.join(', ') + ' - add --force to download them again' : ''}`)
  console.log(`Failed (${failed.length})`)
  for (const f of failed) console.log('  ' + f)
  console.log('')
  console.log(`Saved in ${OUT}, with ATTRIBUTION.txt for the video description.`)
  if (failed.length) process.exitCode = 1
}

main().catch((e) => {
  console.error('')
  console.error(e instanceof Plain ? e.message : 'The textures could not be fetched: ' + (e?.message ?? e))
  console.error('No textures were downloaded.')
  process.exitCode = 1
})
