// `npm run today` for a DISTANCE video (today.txt's objects have a @from line; src/lib/distance.ts).
// Same rules as the size runner: today.txt is only read, every check names its line, nothing is guessed
// (a parser note stops it), 8-12 objects. The preset is not used - a distance video has its own look.
// Optional above OBJECTS: FOOTER: (small print at the bottom) and STEP: (seconds per object).
import { existsSync, mkdirSync, readdirSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { connectProblem, DISTANCE, INTRO_SECONDS, parseDistance, startOf, timingOf, totalSeconds } from '../src/lib/distance.ts'
import { framesFor, FPS, missingTextures, starsWithoutSurface } from '../src/lib/layout.ts'
import { TODAY_COUNT } from '../src/lib/today.ts'
import { lookOf } from '../src/lib/scene.ts'
import { hookOf } from '../src/lib/hook.ts'
import { findFfmpeg } from '../server/ffmpeg.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const ENGINE = 'http://127.0.0.1:5193'

export async function runDistance(today, { firstOnly, setupOnly, stillFrames, say, stop, heading, showProblems, slot = null }) {
  // --slot x: that window's own settings (?slot=x), like the size runner - it used to write the MAIN window's (2026-11-24).
  const q = slot ? `?slot=${encodeURIComponent(slot)}` : ''
  heading('2. Checks (a distance video: there is a @from line)')
  const read = parseDistance(today.objects)
  const fileLine = (n) => (n > 0 ? today.objectsAt + n - 1 : 0)
  const problems = read.problems.map((p) => ({ ...p, line: fileLine(p.line) }))
  const textures = {}
  const tdir = path.join(ROOT, 'assets', 'textures')
  for (const f of existsSync(tdir) ? readdirSync(tdir) : []) if (/\.(jpe?g|png|webp)$/i.test(f)) textures[f.toLowerCase()] = { url: f, average: null }
  const all = [read.hub, ...read.items].filter(Boolean)
  const things = all.map((f) => f.thing)
  for (const t of missingTextures(things, textures)) problems.push({ line: fileLine(t.line), text: t.name, message: `The texture is not in assets/textures: ${t.texture ? `"${t.texture}"` : `nothing named after "${t.name}"`}.` })
  for (const t of starsWithoutSurface(things, textures)) problems.push({ line: fileLine(t.line), text: t.name, message: 'Stars are drawn with sun.jpg, which is not in assets/textures.' })
  const n = read.items.length
  if (!read.problems.length && (n < TODAY_COUNT.min || n > TODAY_COUNT.max)) problems.push({ line: 0, text: '', message: `There are ${n} objects (not counting the @from one). A daily video has ${TODAY_COUNT.min} to ${TODAY_COUNT.max}.` })
  if (today.connect && !read.problems.length) {
    const bad = connectProblem(today.connect, n, today.end ?? null, today.intro ? INTRO_SECONDS : 0)
    if (bad) problems.push({ line: 0, text: 'CONNECT: ' + today.connect.join(' '), message: bad })
  }
  if (problems.length) {
    say(`Stopped - ${problems.length === 1 ? '1 thing' : `${problems.length} things`} to fix in today.txt. Nothing was changed or made.`)
    showProblems(problems.sort((a, b) => a.line - b.line))
    process.exit(1)
  }
  say(`From ${read.hub.thing.name}, ${n} objects, nearest first:`)
  for (const f of read.items) say(`  ${f.thing.name}: ${f.label}  (drawn as ${f.galaxy ? `galaxy, ${f.galaxy}` : f.spacecraft ? 'spacecraft' : f.thing.shape})`)
  say(today.scale ? 'SCALE: yes - every line at its TRUE length from the surface of ' + read.hub.thing.name + '; the objects themselves are drawn big enough to see (not to scale).' : 'The lines are NOT to scale (each a little longer than the one before) - only the numbers are.')
  if (today.intro) say(`INTRO: milkyway - ${INTRO_SECONDS} s from the whole Milky Way down into ${read.hub.thing.name} before the first object.`)

  const engine = async (route, init) => {
    let res
    try { res = await fetch(ENGINE + route, init) } catch { stop('\nThe app is not running. Double-click Start Scale Maker in the games folder, then run this again. Nothing was changed.') }
    const body = await res.json().catch(() => null)
    if (!res.ok || body === null) stop(`\nThe engine said no (${route}): ${body?.error ?? res.status}`)
    return body
  }

  heading('3. Title, footer, timing')
  const current = await engine('/api/settings' + q)
  const wanted = { ...current, hook: { ...current.hook, titleBox: true, titleText: today.banner, hookText: true, question: today.hook }, paste: today.objects, distanceFooter: today.footer ?? '', distanceStep: today.step ?? DISTANCE.step, distanceAt: today.connect ?? [], distanceEnd: today.end ?? null, distanceOrbit: !!today.orbit, distanceScale: !!today.scale, distanceIntro: !!today.intro }
  const saved = await engine('/api/settings' + q, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(wanted) })
  if (saved.distanceFooter !== wanted.distanceFooter || saved.distanceStep !== wanted.distanceStep || JSON.stringify(saved.distanceAt) !== JSON.stringify(wanted.distanceAt) || saved.distanceEnd !== wanted.distanceEnd || saved.distanceOrbit !== wanted.distanceOrbit || saved.distanceScale !== wanted.distanceScale || saved.distanceIntro !== wanted.distanceIntro) stop('The engine did not keep the footer / step - restart Scale Maker (it needs the newest engine) and run this again.')
  const timing = timingOf({ step: saved.distanceStep, at: saved.distanceAt, end: saved.distanceEnd, orbit: saved.distanceOrbit, scale: saved.distanceScale, intro: saved.distanceIntro ? INTRO_SECONDS : 0 })
  const seconds = totalSeconds(n, timing)
  say(`  Title:  ${today.banner}`)
  say(`  Line 2: ${today.hook}`)
  say(`  Footer: ${today.footer ?? '(none)'}`)
  say(timing.at ? `  Lines connect at ${timing.at.join(', ')} s (CONNECT:); ${seconds.toFixed(2)} s in all (END:)` : `  ${timing.step} s per object${today.step ? '' : ' (STEP: not given, the default)'}; ${seconds.toFixed(2)} s in all`)
  say(`  Music: ${saved.music ? `${saved.music.name} - it WILL be in the video` : 'none - the video is silent'}`)
  say(`  Orbits: ${timing.orbit ? 'yes - everything goes round ' + read.hub.thing.name + ', each orbit drawn' : 'no (ORBIT: yes to switch them on)'}`)
  if (today.preset) say(`  PRESET: ${today.preset} is not used - a distance video has its own look.`)

  if (setupOnly) {
    say('Each object: starts flying in / line drawn (connects) / distance shown:')
    read.items.forEach((f, i) => { const s = startOf(i, timing); say(`  ${i + 1}. ${f.thing.name}: ${s.toFixed(2)} s / ${(s + DISTANCE.lineTo).toFixed(2)} s / ${(s + DISTANCE.labelTo).toFixed(2)} s`) })
    say(`Fades to black from ${(seconds - timing.fadeOut).toFixed(2)} s.`)
    say('  Not rendering (--setup): open the page, preview it there and export it yourself.')
    if (stillFrames) {
      say(`  Drawing frames ${stillFrames.join(', ')} as pictures (no video)...`)
      const scene = { things, shapes: {}, photos: {}, textures: {}, threeD: true, look: lookOf(saved), hook: hookOf(saved.hook), still: false, distance: { read, timing, ...(today.footer ? { footer: today.footer } : {}) } }
      const got = await engine('/api/stills', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ scene, durationInFrames: framesFor(seconds), frames: stillFrames }) })
      for (const f of got.files) say(`    ${f}`)
    }
    await new Promise((ok) => setTimeout(ok, 100))
    return
  }

  heading('4. Rendering')
  const scene = {
    things, shapes: {}, photos: {}, textures: {}, threeD: true, look: lookOf(saved), hook: hookOf(saved.hook), still: false,
    distance: { read, timing, ...(today.footer ? { footer: today.footer } : {}) },
  }
  const durationInFrames = framesFor(seconds)
  const body = firstOnly ? { scene, durationInFrames: FPS, firstOnly: true } : { scene, durationInFrames }
  const started = Date.now()
  const { id } = await engine('/api/render' + q, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  let st, lastShown = ''
  do {
    await new Promise((ok) => setTimeout(ok, 1500))
    st = await engine(`/api/render/${id}`)
    const line = `  ${st.phase} ${Math.round(st.progress * 100)}%`
    if (line !== lastShown) { say(line); lastShown = line }
  } while (!st.done)
  if (st.error) stop(`The render failed: ${st.error}`)
  const file = path.join(st.folder, st.file)
  say(`Made ${file} in ${Math.round((Date.now() - started) / 1000)} s of processing.`)
  const ff = findFfmpeg()
  if (firstOnly) {
    const png = file.replace(/\.mp4$/i, '') + ' frame0.png'
    const r = spawnSync(ff.ffmpegPath, ['-v', 'error', '-y', '-i', file, '-frames:v', '1', png])
    say(r.status === 0 ? `Frame 0: ${png}` : `Could not pull frame 0: ${r.stderr}`)
    say(`The full video would be ${seconds.toFixed(2)} s. Only the first second was made.`)
    return
  }

  heading('5. Report')
  const probe = spawnSync(ff.ffprobePath, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', file], { encoding: 'utf8' })
  say(`Video length (ffprobe): ${Number(probe.stdout.trim()).toFixed(2)} s`)
  const checkDir = path.join(st.folder, st.file.replace(/\.mp4$/i, '') + '-check')
  mkdirSync(checkDir, { recursive: true })
  say('Each object: starts flying in / line drawn / distance shown (a frame from the MP4 just after, in the -check folder):')
  read.items.forEach((f, i) => {
    const s = startOf(i, timing)
    const shot = s + DISTANCE.labelTo + 0.2
    spawnSync(ff.ffmpegPath, ['-v', 'error', '-y', '-ss', shot.toFixed(3), '-i', file, '-frames:v', '1', '-vf', 'scale=540:960', path.join(checkDir, `${String(i + 1).padStart(2, '0')}-${f.thing.slug}.png`)])
    say(`  ${i + 1}. ${f.thing.name}: ${s.toFixed(2)} s / ${(s + DISTANCE.lineTo).toFixed(2)} s / ${(s + DISTANCE.labelTo).toFixed(2)} s`)
  })
  say(`Fades to black from ${(seconds - timing.fadeOut).toFixed(2)} s.`)
  say(`Frames for checking by eye: ${checkDir}`)
}
