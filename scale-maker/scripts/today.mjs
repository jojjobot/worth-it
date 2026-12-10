// npm run today - makes today's video from scale-maker/today.txt, and nothing else:
//   1. read today.txt                      5. put BANNER and HOOK into the Hook panel
//   2. check every line (stop on any)      6. render
//   3. check the size steps (ask)          7. report: the MP4's real length, and each object at its hold
//   4. load the preset, print what it set
// today.txt is only ever READ. No name, number or note in it is changed, nothing is fetched from
// the web. The engine must be running (Start Scale Maker). --accept-steps answers "yes" to step 3
// for a run that cannot be asked (no terminal).
import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { createInterface } from 'node:readline/promises'
import { fileURLToPath } from 'node:url'
import { MAX_THINGS, parseThings, formatMetres, SPLIT_MAX_THINGS } from '../src/lib/parse.ts'
import { checkToday, readToday, roundedOnScreen, smallSteps, STEP_MIN } from '../src/lib/today.ts'
import { readPreset, presetFile } from '../src/lib/presets.ts'
import { barTopOf, boxHeight, hookBoxTop, hookOf, hookTextAt, HOOK_TEXT, questionFor, titleBoxAt, titleBoxHeight, titleFor } from '../src/lib/hook.ts'
import { camerasAt, captionAt, captionTop, framesFor, FPS, HEIGHT, openingStage, onScreen, placeRow, planTour, punchAt, stageOf, WIDTH } from '../src/lib/layout.ts'
import { craterLookIn, craterQuery } from '../src/lib/crater.ts'
import { icyLook, icyQuery } from '../src/lib/icy.ts'
import { lookOf, pairsOf, splitOf, tourOf } from '../src/lib/scene.ts'
import { sfxOf, sfxPlan } from '../src/lib/sfx.ts'
import { findFfmpeg } from '../server/ffmpeg.js'
import { isDistancePaste } from '../src/lib/distance.ts'
import { reportTitle } from '../src/lib/titleCheck.ts'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
// --file videos/x/today.txt reads that list instead; --slot x loads it into the window at ?slot=x, not the main one.
const flag = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : null)
const FILE = flag('--file') ? path.resolve(flag('--file')) : path.join(ROOT, 'today.txt')
const SLOT = flag('--slot')
const ENGINE = 'http://127.0.0.1:5193'
const acceptSteps = process.argv.includes('--accept-steps')
const acceptRounding = process.argv.includes('--accept-rounding')
// --first renders only the first second (planned as the full video) and saves frame 0 as a PNG - to look
// at the opening frame before spending a whole render.
const firstOnly = process.argv.includes('--first')
// --setup does steps 1-5 (checks, preset, banner, hook, objects into the app) and prints the plan - NO render:
// the user previews and exports in the page (2026-10-24, the user: never make output yourself).
const setupOnly = process.argv.includes('--setup')
// --stills 0,90,500 = after --setup, draw just those FRAMES as PNGs into data/stills/ (no video) - to look at a change.
const stillsArg = process.argv[process.argv.indexOf('--stills') + 1]
const stillFrames = process.argv.includes('--stills') && stillsArg ? stillsArg.split(',').map(Number) : null

const say = (s = '') => console.log(s)
const stop = (s) => { say(s); process.exit(1) }
const heading = (s) => say(`\n== ${s} ==`)

// ---------- 1. read ----------
heading('1. today.txt')
if (!existsSync(FILE)) stop(`There is no today.txt. Make it here: ${FILE}`)
const text = readFileSync(FILE, 'utf8')
const read = readToday(text)
const showProblems = (problems) => {
  for (const p of problems) {
    say(p.line ? `  today.txt line ${p.line}: ${p.text}` : '  today.txt:')
    say(`    -> ${p.message}`)
  }
}
if (!read.today) {
  say('Stopped - today.txt is not written right:')
  showProblems(read.problems)
  process.exit(1)
}
const today = read.today
say(`Read ${FILE}`)
say(`  BANNER: ${today.banner}`)
say(`  HOOK:   ${today.hook}`)
say(`  PRESET: ${today.preset}`)

// The title check (CLAUDE.md "HOW TO WRITE THE TITLE"): a verdict on every load, two stronger lines when WEAK. Warns only.
heading('Title check (a warning only - nothing is changed)')
reportTitle(today.banner, 'BANNER', today.objects, say)
if (today.title) reportTitle(today.title, 'TITLE', today.objects, say)
if (flag('--title')) reportTitle(flag('--title'), 'Proposed title', today.objects, say)

// A distance video (a @from line) has its own checks, scene and report.
if (isDistancePaste(today.objects)) {
  const { runDistance } = await import('./today-distance.mjs')
  await runDistance(today, { firstOnly, setupOnly, stillFrames, say, stop, heading, showProblems, slot: SLOT })
  process.exit(0)
}

// ---------- 2. check ----------
heading('2. Checks')
/** What is on disk, in the shapes layout.ts's lookups take (the URLs do not matter here). */
function onDisk() {
  const textures = {}
  const tdir = path.join(ROOT, 'assets', 'textures')
  for (const f of existsSync(tdir) ? readdirSync(tdir) : []) if (/\.(jpe?g|png|webp)$/i.test(f)) textures[f.toLowerCase()] = { url: f, average: null }
  const photos = {}
  const odir = path.join(ROOT, 'assets', 'objects')
  for (const f of existsSync(odir) ? readdirSync(odir) : []) if (/\.(png|svg)$/i.test(f)) photos[path.basename(f, path.extname(f)).toLowerCase()] = { url: f, aspect: 1 }
  return { textures, photos }
}
const result = parseThings(today.objects, today.split ? SPLIT_MAX_THINGS : MAX_THINGS)
const disk = onDisk()
const problems = checkToday(today, result, disk.textures, disk.photos)
if (problems.length) {
  say(`Stopped - ${problems.length === 1 ? '1 thing' : `${problems.length} things`} to fix in today.txt. Nothing was changed or made.`)
  showProblems(problems)
  process.exit(1)
}
say(`All ${result.things.length} object lines read, every shape known, every texture on disk, every size has a unit, banner and hook filled in.`)

// ---------- 3. steps ----------
heading(`3. Size steps (each at least ${STEP_MIN}x the one before)`)
// SPLIT: N - two separate lists (the first N lines on top, the rest below): each half's steps are its own.
const typedOrder = [...result.things].sort((a, b) => a.order - b.order)
const chunks = today.pairs ? typedOrder.flatMap((_, i) => (i % 2 ? [] : [typedOrder.slice(i, i + 2)])) : null
const stepLists = chunks ?? (today.split ? [typedOrder.slice(0, today.split), typedOrder.slice(today.split)] : [result.things])
const small = stepLists.flatMap((l) => smallSteps(l))
for (const [n, list] of stepLists.entries()) {
  if (stepLists.length > 1) say(n === 0 ? '  TOP half:' : '  BOTTOM half:')
  const sorted = [...list].sort((a, b) => a.metres - b.metres)
  for (let i = 1; i < sorted.length; i++) say(`  ${sorted[i - 1].name} -> ${sorted[i].name}: ${(sorted[i].metres / sorted[i - 1].metres).toFixed(2)}x`)
}
if (small.length) {
  say(`\n${small.length === 1 ? 'One step is' : `${small.length} steps are`} under ${STEP_MIN}x:`)
  for (const s of small) say(`  ${s.from.name} (${formatMetres(s.from.metres, s.from.unit)}) -> ${s.to.name} (${formatMetres(s.to.metres, s.to.unit)}): only ${s.ratio.toFixed(2)}x`)
  await goOn(acceptSteps, '--accept-steps')
} else say('Every step is big enough.')

// The caption drops decimals from 100 up: a figure typed as 304.8 would be SHOWN as 305.
const rounded = roundedOnScreen(result.things)
if (rounded.length) {
  say(`\n${rounded.length === 1 ? 'One size' : `${rounded.length} sizes`} would be shown ROUNDED in the caption, not as typed:`)
  for (const r of rounded) say(`  ${r.thing.name}: typed ${today.objects.split('\n')[r.thing.line - 1].split('|')[1]?.trim() ?? formatMetres(r.thing.metres, r.thing.unit)}, shown as ${r.shown}`)
  await goOn(acceptRounding, '--accept-rounding')
}

/** Asks in a terminal; without one, stops and names the flag that answers yes. */
async function goOn(given, flag) {
  if (given) return say(`Going on: ${flag} was given.`)
  if (!process.stdin.isTTY) stop(`Stopped to ask: continue anyway? Run it again with ${flag} to go on, or change today.txt.`)
  const rl = createInterface({ input: process.stdin, output: process.stdout })
  const answer = (await rl.question('Continue anyway? (y/n) ')).trim().toLowerCase()
  rl.close()
  if (answer !== 'y' && answer !== 'yes') stop('Stopped. Nothing was changed or made.')
}

// ---------- the engine ----------
async function engine(route, init) {
  let res
  try { res = await fetch(ENGINE + route, init) } catch { stop('\nThe app is not running. Double-click Start Scale Maker in the games folder, then run this again. Nothing was changed.') }
  const body = await res.json().catch(() => null)
  if (!res.ok || body === null) stop(`\nThe engine said no (${route}): ${body?.error ?? res.status}`)
  return body
}
const settingsRoute = SLOT ? `/api/settings?slot=${encodeURIComponent(SLOT)}` : '/api/settings'
const current = await engine(settingsRoute)

// ---------- 4. preset ----------
heading(`4. Preset "${today.preset}"`)
const presetPath = path.join(ROOT, 'presets', presetFile(today.preset) + '.json')
if (!existsSync(presetPath)) {
  const there = existsSync(path.join(ROOT, 'presets')) ? readdirSync(path.join(ROOT, 'presets')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)) : []
  stop(`There is no preset called "${today.preset}" (looked for ${presetPath}). Presets there: ${there.join(', ') || 'none'}.`)
}
let raw
try { raw = JSON.parse(readFileSync(presetPath, 'utf8')) } catch (e) { stop(`${presetPath} is not written as JSON any more: ${String(e.message).split('\n')[0]}`) }
const preset = readPreset(raw, current)
if (!preset.loaded) {
  say('Stopped - the preset has problems. Nothing was changed.')
  for (const p of preset.problems) say(`  ${p.key || 'file'}: ${p.message}`)
  process.exit(1)
}
for (const l of preset.loaded.summary) {
  // The banner and hook lines are per video and are set from today.txt in step 5.
  if (l.fill) continue
  say(`  ${l.label}: ${l.value}${l.note ? ` (${l.note})` : ''}`)
}
if (raw.more) say(`  ...and these from "more": ${Object.keys(raw.more).join(', ')}`)
if (preset.loaded.untouched.length) say(`  Left as they were (the preset does not set them): ${preset.loaded.untouched.join(', ')}`)

// ---------- 5. banner + hook ----------
heading('5. Hook panel')
const hookIn = { ...(preset.loaded.patch.hook ?? current.hook), titleBox: true, titleText: today.banner, hookText: preset.loaded.patch.hook?.hookText !== false, question: today.hook } // a preset with ONE bar (hookText false) keeps it off
const wanted = { ...current, bigCard: false, ...preset.loaded.patch, hook: hookIn, paste: today.objects, dropHit: today.drop ? { on: true, at: today.drop, every: !!today.dropEvery, ...(today.dropSlide ? { slide: today.dropSlide } : {}), ...(today.dropPulse ? { pulse: today.dropPulse } : {}), ...(today.dropGlow ? { glow: today.dropGlow } : {}), ...(today.switches ? { switches: today.switches } : {}) } : { at: [], ...(current.dropHit ?? {}), on: false }, split: today.split != null ? { on: true, first: today.split, info: !!today.infoBox } : { on: false, first: current.split?.first ?? 0, info: !!today.infoBox }, intro: today.title ? { ...(current.intro ?? {}), seconds: current.intro?.seconds ?? 1.8, on: true, text: today.title } : { seconds: 1.8, text: '', ...(current.intro ?? {}), on: false }, pairs: today.pairs ? { seconds: current.pairs?.seconds ?? 5.5, on: true, titles: today.pairs, times: today.pairTimes ?? [], ...(today.pairHold ? { hold: today.pairHold } : {}) } : { seconds: 5.5, titles: [], times: [], ...(current.pairs ?? {}), on: false } }
const saved = await engine(settingsRoute, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(wanted) })
// The engine keeps only values it accepts: check every one came back as sent.
const refused = Object.keys(preset.loaded.patch).concat(['hook', 'paste', 'split', 'pairs', 'intro']).filter((k) => JSON.stringify(saved[k]) !== JSON.stringify(wanted[k]))
if (refused.length) stop(`The engine did not keep: ${refused.join(', ')}. Stopped before rendering.`)
say(`  Title banner: ${saved.hook.titleText}`)
say(`  Hook line:    ${saved.hook.question}`)
say('  The objects are in the paste box too. If the page is open, reload it before touching anything,')
say('  or it saves its old state back over this.')

// ---------- 6. render ----------
heading('6. Rendering')
const hook = hookOf(saved.hook)
const tourOpts = tourOf(saved, hook)
const look = lookOf(saved)
const fontSize = saved.fontSize
const [texList, silList, objList] = await Promise.all([engine('/api/textures'), engine('/api/silhouettes'), engine('/api/objects')])
const textures = Object.fromEntries(Object.entries(texList.files).map(([f, t]) => [f.toLowerCase(), { url: `${ENGINE}/api/textures/file/${encodeURIComponent(f)}`, average: t.average }]))
const shapes = Object.fromEntries(Object.entries(silList.found).map(([s, p]) => [s, { url: `${ENGINE}/api/silhouettes/file/${encodeURIComponent(p.file)}`, aspect: p.aspect }]))
const photos = Object.fromEntries(Object.entries(objList.found).map(([s, p]) => [s, { url: `${ENGINE}/api/objects/file/${encodeURIComponent(p.file)}`, aspect: p.aspect }]))
const { things, zoomFrom } = result
// Planned exactly as the page plans it (App.tsx), so the length is the page's length.
// Split screen: the top half takes the one scene's place, the bottom half is planned beside it.
const halves = splitOf(saved, hook, things)
const pairs = halves ? null : pairsOf(saved, hook, things)
const topThings = pairs ? pairs.parts[0].things : halves ? halves.top : things
const topOpts = pairs ? pairs.parts[0].tour : halves ? halves.topTour : tourOpts
const row = placeRow(topThings, shapes, photos, textures, { opts: topOpts, fontSize }, zoomFrom)
const firstPlan = planTour(row, topOpts, fontSize)
const bottomRow = halves ? placeRow(halves.bottom, shapes, photos, textures, { opts: halves.bottomTour, fontSize }, null) : null
const bottomPlan = bottomRow ? planTour(bottomRow, halves.bottomTour, fontSize) : null
// The title card (TITLE:, settings.intro) goes on the FRONT: its frames are added, the video itself is planned without them.
const introFrames = saved.intro?.on && saved.intro.text.trim() ? Math.round(saved.intro.seconds * FPS) : 0
const durationInFrames = framesFor(pairs ? pairs.total : Math.max(firstPlan.total, bottomPlan?.total ?? 0, saved.voice?.seconds ?? 0)) + introFrames
const pairsPart = { ...(pairs ? { parts: pairs.parts } : {}), ...(introFrames ? { intro: { text: saved.intro.text, frames: introFrames } } : {}) }
const whooshAtAll = punchAt(firstPlan) != null ? punchAt(firstPlan) + introFrames / FPS : null
// Sound effects (src/lib/sfx.ts): the same plan the page makes, only for an ordinary one-row video (as the page).
const sfxSet = sfxOf(saved.sfx)
const sfx = sfxSet.on && !halves && !pairs && !saved.secondPart?.on && !introFrames ? sfxPlan(row, firstPlan, sfxSet, durationInFrames / FPS) : null
if (setupOnly) {
  say(`  Not rendering (--setup): open the page, preview it there and export it yourself.`)
  say(`  Planned length ${(durationInFrames / FPS).toFixed(2)} s. Each object arrives (its hold starts) at:`)
  if (introFrames) say(`  TITLE CARD first: "${saved.intro.text}", ${(introFrames / FPS).toFixed(2)} s - every time below is AFTER it (add ${(introFrames / FPS).toFixed(2)} s for the whole video's clock).`)
  if (halves) say(`  SPLIT SCREEN - top half's hook line (BANNER) "${hook.titleText}", bottom half's (HOOK) "${hook.question}". TOP half:`)
  if (pairs) for (const q of pairs.parts) say(`    from ${q.at.toFixed(2)} s: ${q.things.map((t) => t.name).join(' + ')}`)
  else for (const h of firstPlan.legs.filter((l) => l.kind === 'hold')) say(`    ${h.index + 1}. ${row.items[h.index].thing.name} - ${h.start.toFixed(2)} s`)
  if (halves) {
    say('  BOTTOM half:')
    for (const h of bottomPlan.legs.filter((l) => l.kind === 'hold')) say(`    ${h.index + 1}. ${bottomRow.items[h.index].thing.name} - ${h.start.toFixed(2)} s`)
  }
  if (stillFrames) {
    say(`  Drawing frames ${stillFrames.join(', ')} as pictures (no video)...`)
    const scene = { things: topThings, zoomFrom, shapes: {}, photos: {}, textures: {}, threeD: true, tour: topOpts, look, fx: saved.effects, hook, still: false, ...pairsPart,
      ...(halves ? { split: { things: halves.bottom, tour: halves.bottomTour, topHook: hook.titleText, bottomHook: hook.question, info: !!saved.split?.info } } : {}) }
    const got = await engine('/api/stills', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ scene, durationInFrames, frames: stillFrames }) })
    for (const f of got.files) say(`    ${f}`)
  }
  // Let open connections close first: exiting straight away trips a libuv assertion on Windows.
  await new Promise((ok) => setTimeout(ok, 100))
  process.exit(0)
}
// Crater and icy pictures are made by the engine the first time they are asked for - as the page does.
const made = things.filter((t) => t.shape === 'crater').map((t) => `/api/craters/draw?${craterQuery(craterLookIn(t, things))}`)
  .concat(things.filter((t) => t.shape === 'icy').map((t) => `/api/icy/draw?${icyQuery(icyLook(t.icy ?? 'cratered', t.name, t.colour, t.metres, t.axes ?? null))}`))
if (made.length) {
  say(`Making ${made.length} crater/icy picture(s) first...`)
  await Promise.all(made.map((u) => fetch(ENGINE + u).then((r) => r.arrayBuffer())))
}
const scene = { things: topThings, zoomFrom, shapes: {}, photos: {}, textures: {}, threeD: true, tour: topOpts, look, fx: saved.effects, hook, still: false, ...pairsPart,
  ...(halves ? { split: { things: halves.bottom, tour: halves.bottomTour, topHook: hook.titleText, bottomHook: hook.question, info: !!saved.split?.info } } : {}) }
const started = Date.now()
const body = firstOnly
  ? { scene: { ...scene, planSeconds: durationInFrames / FPS }, durationInFrames: FPS, firstOnly: true, whooshAt: whooshAtAll, sfx }
  : { scene, durationInFrames, whooshAt: whooshAtAll, sfx }
const { id } = await engine(SLOT ? `/api/render?slot=${encodeURIComponent(SLOT)}` : '/api/render', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
let st
let lastShown = ''
do {
  await new Promise((ok) => setTimeout(ok, 1500))
  st = await engine(`/api/render/${id}`)
  const line = `  ${st.phase} ${Math.round(st.progress * 100)}%`
  if (line !== lastShown) { say(line); lastShown = line }
} while (!st.done)
if (st.error) stop(`The render failed: ${st.error}`)
const file = path.join(st.folder, st.file)
say(`Made ${file} in ${Math.round((Date.now() - started) / 1000)} s of processing.`)
if (firstOnly) {
  const ff = findFfmpeg()
  const png = file.replace(/\.mp4$/i, '') + ' frame0.png'
  const r = spawnSync(ff.ffmpegPath, ['-v', 'error', '-y', '-i', file, '-frames:v', '1', png])
  say(r.status === 0 ? `Frame 0: ${png}` : `Could not pull frame 0: ${r.stderr}`)
  say(`The full video would be ${(durationInFrames / FPS).toFixed(2)} s. Only the first second was made.`)
  process.exit(0)
}

// ---------- 7. report ----------
heading('7. Report')
const ff = findFfmpeg()
if (!ff.ok) stop('ffprobe is not installed, so the video\'s length cannot be read.')
const probe = spawnSync(ff.ffprobePath, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', file], { encoding: 'utf8' })
const fileSeconds = Number(probe.stdout.trim())
if (!Number.isFinite(fileSeconds)) stop(`ffprobe could not read the length of ${file}: ${probe.stderr}`)
say(`Video length (the MP4 file itself, read by ffprobe): ${fileSeconds.toFixed(2)} s`)
say(`Objects: ${things.length}${zoomFrom ? ` (+ ${zoomFrom.name} as the @zoomfrom opening, not counted)` : ''}`)

// The tour exactly as the scene plans it while drawing (ScaleScene: planTour with the video's length).
const tour = planTour(row, tourOpts, fontSize, durationInFrames / FPS)
const stage = stageOf(tourOpts)
const question = questionFor(hook, things)
const title = titleFor(hook)
const bg = /^#([0-9a-f]{6})$/i.exec(look.background)?.[1] ?? '000000'
const bgRgb = [0, 2, 4].map((i) => parseInt(bg.slice(i, i + 2), 16))
const checkDir = path.join(st.folder, st.file.replace(/\.mp4$/i, '') + '-check')
mkdirSync(checkDir, { recursive: true })

/** One frame of the finished MP4 as raw RGB. */
function frameAt(seconds) {
  const r = spawnSync(ff.ffmpegPath, ['-v', 'error', '-ss', seconds.toFixed(3), '-i', file, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: WIDTH * HEIGHT * 3 + 1024 })
  return r.status === 0 && r.stdout.length === WIDTH * HEIGHT * 3 ? r.stdout : null
}
/** Share of the box's on-screen pixels that are not the plain background. */
function litShare(px, box) {
  const x0 = Math.max(0, Math.floor(box.left)), x1 = Math.min(WIDTH, Math.ceil(box.left + box.width))
  const y0 = Math.max(0, Math.floor(box.top)), y1 = Math.min(HEIGHT, Math.ceil(box.top + box.height))
  let lit = 0, all = 0
  for (let y = y0; y < y1; y += 2) for (let x = x0; x < x1; x += 2) {
    const o = (y * WIDTH + x) * 3
    all++
    if (Math.max(Math.abs(px[o] - bgRgb[0]), Math.abs(px[o + 1] - bgRgb[1]), Math.abs(px[o + 2] - bgRgb[2])) > 24) lit++
  }
  return all ? lit / all : 0
}
/** How far down the white bars reach at t (0 = none on screen). */
function barsBottomAt(t) {
  let bottom = 0
  const tb = titleBoxAt(hook, t, !!tour.still)
  if (tb) bottom = Math.max(bottom, barTopOf(hook) - tb.y + titleBoxHeight(title))
  const q = hookTextAt(hook, t, question, !!tour.still)
  if (q) bottom = Math.max(bottom, hookBoxTop(hook) - q.y + boxHeight(question, HOOK_TEXT.fontSize, HOOK_TEXT.padX, HOOK_TEXT.padY))
  return bottom
}
// The note's text: 36 px at label size 46, 1000 px wide, bold-ish sans ~0.55 of its size a letter.
const noteLines = (s) => Math.ceil((s.length * 36 * (fontSize / 46) * 0.55) / (WIDTH - 80))

const holds = tour.legs.filter((l) => l.kind === 'hold')
const flagged = []
say('\nEach object at its own hold (sampled at the middle of the hold; the frame is pulled from the MP4):')
for (const h of holds) {
  const item = row.items[h.index]
  const t0 = item.thing
  const mid = (h.start + h.end) / 2
  const cam = camerasAt(row, tour, mid)[h.index]
  const box = onScreen(item, cam, openingStage(row, tour, mid) ?? stage)
  const issues = []
  const size = Math.max(box.width, box.height)
  const clipped = box.left < -1 || box.top < -1 || box.left + box.width > WIDTH + 1 || box.top + box.height > HEIGHT + 1
  if (clipped) issues.push(`CLIPPED - its box runs ${[box.left < -1 && 'off the left', box.left + box.width > WIDTH + 1 && 'off the right', box.top < -1 && 'off the top', box.top + box.height > HEIGHT + 1 && 'off the bottom'].filter(Boolean).join(', ')}`)
  if (size < 20) issues.push(`only ${size.toFixed(1)} px across`)
  // The caption: name, size and note, at full strength at the middle of the hold.
  const cap = captionAt(tour, mid)
  const captioned = cap && cap.index === h.index && cap.opacity > 0.99
  if (!captioned) issues.push(`its caption is not fully up mid-hold (${cap ? `showing #${cap.index + 1} at ${Math.round(cap.opacity * 100)}%` : 'none'})`)
  if (!hook.sizeNumber) issues.push('the size number is switched off in the Hook panel')
  const round = rounded.find((r) => r.thing === t0)
  if (round) issues.push(`its size is shown rounded, as ${round.shown} - not as typed`)
  if (t0.caption && noteLines(t0.caption) > 2) issues.push('its note is probably longer than the two lines the caption shows - the end would be cut off')
  // The white bars over the object, frame by frame through the hold.
  let covered = 0
  for (let f = Math.ceil(h.start * FPS); f < h.end * FPS; f++) if (barsBottomAt(f / FPS) > box.top + 2) covered++
  if (covered) issues.push(`the white hook bars overlap its top for ${(covered / FPS).toFixed(1)} s of its ${(h.end - h.start).toFixed(1)} s hold`)
  // The real frame: is something drawn where the object should be?
  const px = frameAt(mid)
  let lit = null
  if (px) {
    lit = litShare(px, box)
    if (lit < 0.3) issues.push(`only ${Math.round(lit * 100)}% of its box is drawn in the real frame - it may be invisible`)
    const name = `${String(h.index + 1).padStart(2, '0')}-${t0.slug}.png`
    spawnSync(ff.ffmpegPath, ['-v', 'error', '-y', '-ss', mid.toFixed(3), '-i', file, '-frames:v', '1', '-vf', 'scale=540:960', path.join(checkDir, name)])
  } else issues.push('the frame could not be read from the MP4')
  const what = `${t0.name} | ${formatMetres(t0.metres, t0.unit)}${t0.caption ? ` | note: ${t0.caption}` : ''}`
  const where = `${Math.round(box.width)}x${Math.round(box.height)} px at ${Math.round(box.left)},${Math.round(box.top)}, hold ${h.start.toFixed(1)}-${h.end.toFixed(1)} s, ${lit === null ? '?' : Math.round(lit * 100)}% of its box drawn`
  say(`  ${issues.length ? 'CHECK' : 'OK   '} ${h.index + 1}. ${what}`)
  say(`        ${where}${captioned ? `; caption up: name, size${t0.caption ? ', note' : ' (no note on its line)'}` : ''}`)
  for (const i of issues) say(`        ! ${i}`)
  if (issues.length) flagged.push(t0.name)
}
say(flagged.length ? `\n${flagged.length} object(s) to look at: ${flagged.join(', ')}.` : '\nEvery object was on screen, whole, with its caption, at its own hold.')
say(`Frames for checking by eye: ${checkDir}`)
say(`Caption sits at ${Math.round(captionTop(fontSize))} px down; bars hang from ${barTopOf(hook)} px.`)
