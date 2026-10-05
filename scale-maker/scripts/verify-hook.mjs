// npm run verify:hook - the hook's seven switches: when each piece shows, that each one
// switched off leaves nothing behind and moves nothing else, and (with ffmpeg) that the
// whoosh really lands in the sound at the punch-in and nowhere else.
import { spawnSync } from 'node:child_process'
import { mkdirSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { parseThings } from '../src/lib/parse.ts'
import { DEFAULT_TOUR, FPS, placeRow, planTour, punchAt } from '../src/lib/layout.ts'
import { barTopOf, barsBottom, BAR_TOP, counterAt, hookBoxTop, DEFAULT_HOOK, HOOK_TEXT, hookOf, hookTextAt, TITLE_BOX, titleBoxAt, titleBoxHeight, peekTextAt, questionFor, TEASE, teaseAt, teaseStart } from '../src/lib/hook.ts'

let failed = 0
const check = (what, ok, got) => {
  if (ok) console.log('  ok   ' + what)
  else { failed++; console.log('  FAIL ' + what + (got === undefined ? '' : '\n       got: ' + JSON.stringify(got))) }
}

const PLANETS = 'Mercury | 4,879 km | circle\nVenus | 12,104 km | circle\nEarth | 12,742 km | circle\nMars | 6,779 km | circle\nJupiter | 139,820 km | circle\nSaturn | 116,460 km | circle\nUranus | 50,724 km | circle\nNeptune | 49,244 km | circle'
const things = parseThings(PLANETS).things
const row = placeRow(things, {})
const ALL = { ...DEFAULT_HOOK, peek: true, punch: true, tease: true }
const tourFor = (h) => planTour(row, { ...DEFAULT_TOUR, instantStart: h.instantStart, peek: h.peek, punch: h.punch }, 46)

console.log('the defaults')
check('Instant start, hook text, counter and size number ON; peek, punch-in and tease OFF',
  DEFAULT_HOOK.instantStart && DEFAULT_HOOK.hookText && DEFAULT_HOOK.counter && DEFAULT_HOOK.sizeNumber && !DEFAULT_HOOK.peek && !DEFAULT_HOOK.punch && !DEFAULT_HOOK.tease)
check('an older save with no hook gets the defaults', JSON.stringify(hookOf(undefined)) === JSON.stringify(DEFAULT_HOOK))
check('a save missing one switch gets that switch\'s default', hookOf({ peek: true }).counter === true && hookOf({ peek: true }).peek === true)

console.log('\nhook text')
check(`an empty question becomes "${questionFor(DEFAULT_HOOK, things)}"`, questionFor(DEFAULT_HOOK, things) === 'How small is Mercury really?')
check('a typed question is used as it is', questionFor({ ...DEFAULT_HOOK, question: ' Is Earth tiny? ' }, things) === 'Is Earth tiny?')
{
  const q = 'How small is Mercury really?'
  const ys = Array.from({ length: Math.round(HOOK_TEXT.drop * 30) }, (_, f) => hookTextAt(DEFAULT_HOOK, f / 30, q).y)
  check('frame 1: it starts above the picture and falls in', ys[0] >= hookBoxTop(DEFAULT_HOOK) && ys[ys.length - 1] < ys[0] / 4, ys.map(Math.round))
  check('it lands with a little bounce and then sits still at the top', ys.some((y) => y < -1) && hookTextAt(DEFAULT_HOOK, HOOK_TEXT.drop + 0.1, q).y === 0 && hookBoxTop(DEFAULT_HOOK) === barTopOf(DEFAULT_HOOK) && barTopOf(DEFAULT_HOOK) === 190)
  const up = [0.25, 0.5, 0.75].map((k) => hookTextAt(DEFAULT_HOOK, HOOK_TEXT.seconds - HOOK_TEXT.rise * (1 - k), q).y)
  check(`lifts back out over the last ${HOOK_TEXT.rise} s, speeding up, gone at ${HOOK_TEXT.seconds} s`, up[0] < up[1] - up[0] && up[1] - up[0] < up[2] - up[1] && hookTextAt(DEFAULT_HOOK, HOOK_TEXT.seconds, q) === null, up)
  check('smaller writing than the title box', HOOK_TEXT.fontSize < TITLE_BOX.fontSize)
}
check('switched off: nothing', hookTextAt({ ...DEFAULT_HOOK, hookText: false }, 0) === null)

console.log('\nsneak peek')
const tAll = tourFor(ALL)
check('its line shows with the peek and is gone once the first object comes in', peekTextAt(ALL, tAll, 0)?.opacity === 1 && peekTextAt(ALL, tAll, 0.75) === null)
check('switched off: no line and no peek in the camera path', peekTextAt(DEFAULT_HOOK, tourFor(DEFAULT_HOOK), 0) === null && tourFor(DEFAULT_HOOK).legs[0].kind === 'entrance')

console.log('\nprogress counter')
const tDef = tourFor(DEFAULT_HOOK)
check('"1 / 8" on frame 1', (() => { const c = counterAt(DEFAULT_HOOK, tDef, 0); return c.n === 1 && c.of === 8 })())
check('hidden during the sneak peek (it would give the ending away)', counterAt(ALL, tAll, 0.1) === null && counterAt(ALL, tAll, 0.75)?.n === 1)
const holds = tDef.legs.filter((l) => l.kind === 'hold')
check('it goes up exactly when each object arrives, not when the travel starts',
  holds.every((h, i) => counterAt(DEFAULT_HOOK, tDef, h.start + 0.001).n === i + 1 && (i === 0 || counterAt(DEFAULT_HOOK, tDef, h.start - 0.001).n === i)))
check('it pops when it changes, and not for the first', counterAt(DEFAULT_HOOK, tDef, holds[1].start + 0.01).pop > 0.9 && counterAt(DEFAULT_HOOK, tDef, holds[0].start + 0.01).pop === 0)
check('switched off: nothing', counterAt({ ...DEFAULT_HOOK, counter: false }, tDef, 5) === null)

console.log('\ntease')
const len = tDef.total
const st = teaseStart(ALL, len)
check(`around the halfway point of a ${len.toFixed(1)} s video (${st.toFixed(1)}-${(st + TEASE.seconds).toFixed(1)} s)`, Math.abs(st + TEASE.seconds / 2 - len / 2) < 1e-9)
check('fades in and out', teaseAt(ALL, st + 0.05, len).opacity < 0.5 && teaseAt(ALL, st + 0.75, len).opacity === 1 && teaseAt(ALL, st + TEASE.seconds, len) === null)
check('in a very short video it waits for the hook text to go', teaseStart(ALL, 3) >= HOOK_TEXT.seconds)
check('switched off: nothing', teaseAt(DEFAULT_HOOK, st + 0.75, len) === null)

console.log('\nswitching one off never moves another')
const base = tourFor(DEFAULT_HOOK)
const withText = tourFor({ ...DEFAULT_HOOK, hookText: false, counter: false, sizeNumber: false, tease: false })
check('the writing switches (text, counter, size, tease) leave the camera path untouched', JSON.stringify(base.legs) === JSON.stringify(withText.legs))
const noPunch = tourFor({ ...DEFAULT_HOOK, punch: false }), punch = tourFor({ ...DEFAULT_HOOK, punch: true })
check('the punch-in changes no timing, only the zoom', JSON.stringify(noPunch.legs) === JSON.stringify(punch.legs))
const pk = tourFor({ ...DEFAULT_HOOK, peek: true })
check('the sneak peek only moves everything later by the peek (plus the entrance frames Instant start had skipped)',
  Math.abs(pk.total - base.total - (0.7 + 2 / FPS)) < 1e-9, pk.total - base.total)

// --- the whoosh in the sound, measured ---------------------------------------------------
console.log('\nthe whoosh (measured with ffmpeg)')
const { findFfmpeg } = await import('../server/ffmpeg.js')
const ff = findFfmpeg()
if (!ff.ok) {
  console.log('  SKIPPED - ffmpeg is not installed, so the sound could not be measured')
} else {
  const { mux } = await import('../server/render.js')
  const { AUDIO } = await import('../server/audio.js')
  const work = path.join(os.tmpdir(), 'scale-maker-verify-hook')
  mkdirSync(work, { recursive: true })
  mkdirSync(AUDIO, { recursive: true })
  const run = (args) => spawnSync(ff.ffmpegPath, ['-y', '-v', 'error', ...args], { encoding: 'utf8', windowsHide: true })
  const silent = path.join(work, 'picture.mp4')
  run(['-f', 'lavfi', '-i', 'color=c=black:s=108x192:r=30:d=3', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', silent])
  // A 0.3 s noise burst stands in for a whoosh; it lives in data/audio only for this check.
  const whooshFile = 'whoosh-verifyhook.wav'
  run(['-f', 'lavfi', '-i', 'anoisesrc=d=0.3:c=pink:a=0.5', '-ar', '48000', path.join(AUDIO, whooshFile)])
  const out = path.join(work, 'final.mp4')
  const AT = 1.5
  await mux({ silent, out, seconds: 3, sound: { voice: null, music: null, whoosh: { file: whooshFile, at: AT } }, musicDb: -18 })
  const level = (from, to) => {
    // Not run(): its -v error would hide volumedetect's own report.
    const r = spawnSync(ff.ffmpegPath, ['-hide_banner', '-ss', String(from), '-to', String(to), '-i', out, '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8', windowsHide: true })
    const m = /mean_volume: (-?[\d.]+|-inf) dB/.exec(r.stderr)
    return m ? (m[1] === '-inf' ? -120 : Number(m[1])) : NaN
  }
  const before = level(0.2, AT - 0.1), on = level(AT, AT + 0.3), after = level(AT + 0.5, 2.9)
  check(`silent before the punch-in (${before} dB), loud on it (${on} dB), silent after (${after} dB)`, before < -80 && on > -30 && after < -80, { before, on, after })
  await mux({ silent, out, seconds: 3, sound: { voice: null, music: null, whoosh: null }, musicDb: -18 })
  check('no whoosh set: the video still gets its (silent) sound track', level(0, 2.9) < -80)
  rmSync(path.join(AUDIO, whooshFile), { force: true })
  rmSync(work, { recursive: true, force: true })
}

console.log('\nthe title box')
{
  const box = { ...DEFAULT_HOOK, titleText: 'Biggest black holes' }
  const { drop, stay, rise } = TITLE_BOX
  check('no words, no box (the default)', titleBoxAt(DEFAULT_HOOK, 1) === null)
  check('switched off: no box', titleBoxAt({ ...box, titleBox: false }, 1) === null)
  check('frame 1: wholly above the picture', titleBoxAt(box, 0).y >= barTopOf(box) + titleBoxHeight('Biggest black holes'))
  const ys = Array.from({ length: Math.round(drop * 30) }, (_, f) => titleBoxAt(box, f / 30).y)
  check('falls in, going a little past its place and settling back (the bounce)', ys.some((y) => y < -1) && Math.abs(titleBoxAt(box, drop).y) < 1e-9, ys.map(Math.round))
  check(`still for ${stay} s`, titleBoxAt(box, drop + 0.01).y === 0 && titleBoxAt(box, drop + stay - 0.01).y === 0)
  const up = [0.25, 0.5, 0.75].map((k) => titleBoxAt(box, drop + stay + k * rise).y)
  check('leaves upwards, speeding up', up[0] < up[1] - up[0] && up[1] - up[0] < up[2] - up[1], up)
  check('gone once it is out', titleBoxAt(box, drop + stay + rise) === null)
  check('the hook question hangs under it', hookBoxTop(box) >= barTopOf(box) + titleBoxHeight('Biggest black holes'))
}

console.log('\nhow far down the bars hang (the slider)')
{
  const at = (barTop, extra = {}) => hookOf({ ...extra, barTop })
  const q = 'THE LAST WILL SHOCK YOU'
  check('an older save with no barTop: 190, under YouTube\'s top bar', barTopOf(hookOf({})) === 190)
  check('the question box hangs where the slider says', hookBoxTop(at(400)) === 400 && hookBoxTop(at(0)) === 0)
  const titled = { titleBox: true, titleText: 'Biggest black holes' }
  check('the title box moves with it, the question still right under it', hookBoxTop(at(400, titled)) === 400 + titleBoxHeight('Biggest black holes'))
  check('kept inside 0-700 whatever the save says', barTopOf(at(-50)) === BAR_TOP.min && barTopOf(at(5000)) === BAR_TOP.max && barTopOf(at(NaN)) === 190)
  check('lower down, it still starts wholly above the picture', hookTextAt(at(600), 0, q).y >= 600 + 40)
  check('the counter follows the bars down', barsBottom(at(400), q) > 400 && barsBottom(at(0), q) < barsBottom(at(400), q))
}

console.log(failed ? `\n${failed} check(s) FAILED` : '\nAll hook checks passed.')
process.exit(failed ? 1 : 0)
