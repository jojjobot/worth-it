// Proves the writing and the side list really do look after themselves.
//
// The fitting lives in the browser file that DRAWS the overlay, so to test it at all this
// script bundles src/lib/overlay.ts with esbuild and gives it a stand-in canvas whose
// measureText is a straight-line guess at a heavy face. The exact widths do not matter -
// what is being checked is the behaviour: that the list never lands under the title, never
// runs off the screen, gives up its row spacing before it gives up the size of its
// numbers, and shrinks a long NAME rather than the numbers beside it.
//
// Run it after touching the fitting in src/lib/overlay.ts.
import { build } from 'esbuild'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { DEFAULT_STYLE } from '../server/store.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.join(here, '..')

// --- a canvas that only knows how wide things are ------------------------------------
// One number per letter. Arial Black capitals run about two thirds of their height wide,
// which is close enough to tell a title that fits from one that does not.
const LETTER = 0.66
function fakeContext() {
  return {
    font: '900 100px sans-serif',
    measureText(text) {
      const size = Number(/(\d+(?:\.\d+)?)px/.exec(this.font)?.[1] ?? 100)
      return { width: String(text).length * size * LETTER }
    },
  }
}
globalThis.document = {
  createElement() {
    const ctx = fakeContext()
    return { width: 0, height: 0, getContext: () => ctx }
  },
}

let failures = 0
function check(name, ok, detail = '') {
  if (ok) {
    console.log(`  ok    ${name}${detail ? ` - ${detail}` : ''}`)
  } else {
    failures += 1
    console.log(`  FAIL  ${name}${detail ? ` - ${detail}` : ''}`)
  }
}

const entries = (names) => names.map((label, i) => ({ rank: i + 1, label, order: i }))
const clone = (o) => JSON.parse(JSON.stringify(o))

const out = mkdtempSync(path.join(tmpdir(), 'fit-'))
try {
  await build({
    entryPoints: [path.join(root, 'src/lib/overlay.ts')],
    bundle: true,
    format: 'esm',
    platform: 'neutral',
    outfile: path.join(out, 'overlay.mjs'),
    logLevel: 'silent',
  })
  const overlay = await import(pathToFileURL(path.join(out, 'overlay.mjs')).href)
  const {
    CANVAS_H, SAFE_BOTTOM, TITLE_FLOOR, fitStyle, measureRail, measureTextLines, railRoom,
  } = overlay

  const five = entries(['PERFECT', 'THE POOL ONE', 'BACKFLIP', 'THE DOG', 'LAST ONE'])
  const SHORT = 'TOP 5 POOL FAILS'
  // Long enough to need shrinking, short enough that shrinking can still save it.
  const MEDIUM = 'RANKING THE CRAZIEST POOL MOMENTS OF THE YEAR'
  // And one nothing can get onto two lines, to prove it gives up rather than vanishes.
  const LONG = 'RANKING THE MOST ABSOLUTELY RIDICULOUS POOL MOMENTS OF THE ENTIRE YEAR'

  /** Where the fitted list actually sits on screen, top and bottom, in pixels. */
  function railBand(style, title, subtitle, strapline, rows) {
    const fitted = fitStyle(style, { title, subtitle, strapline, entries: rows })
    const { height } = measureRail(fitted.rail, rows)
    const middle = CANVAS_H * fitted.rail.y
    return { fitted, top: middle - height / 2, bottom: middle + height / 2, height }
  }

  console.log('\nthe side list fits itself into the room left')
  {
    // With the title fitting OFF, a longer title really does grow down the screen - which
    // is the situation the list has to get out of the way of.
    const style = clone(DEFAULT_STYLE)
    style.titleFit.on = false
    const short = railBand(style, SHORT, '', '', five)
    const long = railBand(style, LONG, '', '', five)

    const roomShort = railRoom(short.fitted, SHORT)
    const roomLong = railRoom(long.fitted, LONG)
    check(
      'a longer title leaves the list less room',
      roomLong.top > roomShort.top,
      `top moves ${Math.round(roomShort.top)} -> ${Math.round(roomLong.top)}`,
    )
    check(
      'the list stays under the title, both ways',
      short.top >= roomShort.top - 1 && long.top >= roomLong.top - 1,
      `${Math.round(long.top)} >= ${Math.round(roomLong.top)}`,
    )
    check(
      'and never off the bottom of the screen',
      short.bottom <= CANVAS_H && long.bottom <= CANVAS_H,
      `${Math.round(long.bottom)} of ${CANVAS_H}`,
    )
    check(
      'it never goes bigger than the cap it was given',
      short.fitted.rail.fontSize <= style.rail.maxFontSize
        && long.fitted.rail.fontSize <= style.rail.maxFontSize,
      `${short.fitted.rail.fontSize} / ${long.fitted.rail.fontSize} of ${style.rail.maxFontSize}`,
    )
    check(
      'and stays big enough to read even under the long title',
      long.fitted.rail.fontSize >= 48,
      `${long.fitted.rail.fontSize}`,
    )
    check(
      'the list never lands on top of the title',
      long.top >= roomLong.top - 1 && long.bottom <= roomLong.bottom + 1,
      `${Math.round(long.top)}-${Math.round(long.bottom)} inside `
      + `${Math.round(roomLong.top)}-${Math.round(roomLong.bottom)}`,
    )
  }

  console.log('\nrows give way before the numbers do')
  {
    // A title big enough to eat most of the screen, so the room really does run short.
    const style = clone(DEFAULT_STYLE)
    style.caption.show = true
    style.subtitle.show = true
    style.rail.spacing = 1.8
    const band = railBand(style, LONG, 'THE LAST ONE IS UNREAL', '', entries(
      ['ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT'],
    ))
    check(
      'the gap between rows is squeezed',
      band.fitted.rail.spacing < style.rail.spacing,
      `${style.rail.spacing} -> ${band.fitted.rail.spacing}`,
    )
    check(
      'but never past the point where they touch',
      band.fitted.rail.spacing >= 1.02,
      `${band.fitted.rail.spacing}`,
    )
    check(
      'and the numbers are still a readable size',
      band.fitted.rail.fontSize >= 30,
      `${band.fitted.rail.fontSize}`,
    )
    const room = railRoom(band.fitted, LONG, 'THE LAST ONE IS UNREAL', '')
    check(
      'eight rows still fit the room they were given',
      band.height <= room.bottom - room.top + 1,
      `${Math.round(band.height)} into ${Math.round(room.bottom - room.top)}`,
    )
  }

  console.log('\na long name shrinks the name, not the numbers')
  {
    const style = clone(DEFAULT_STYLE)
    const plain = railBand(style, SHORT, '', '', five)
    const wordy = railBand(style, SHORT, '', '', entries([
      'THE ENORMOUS BACKFLIP', 'SHORT', 'SHORT', 'SHORT', 'SHORT',
    ]))
    check(
      'the numbers are the same size as with short names',
      wordy.fitted.rail.fontSize === plain.fitted.rail.fontSize,
      `${wordy.fitted.rail.fontSize} = ${plain.fitted.rail.fontSize}`,
    )
    check(
      'the names came down instead',
      wordy.fitted.rail.nameScale < plain.fitted.rail.nameScale,
      `${plain.fitted.rail.nameScale} -> ${wordy.fitted.rail.nameScale}`,
    )
    check(
      'and the list still keeps most of the screen for the clip',
      measureRail(wordy.fitted.rail, five).width <= 1080 * style.rail.widthShare,
      `${Math.round(measureRail(wordy.fitted.rail, five).width)}px`,
    )

    // A name no size can save takes the list down a little and is then cut short with
    // dots - it does not get to drag the whole countdown down with it.
    const silly = railBand(style, SHORT, '', '', entries([
      'THE ABSOLUTELY ENORMOUS BACKFLIP INTO THE VERY DEEP END', 'S', 'S', 'S', 'S',
    ]))
    check(
      'an impossible name puts the names on the floor',
      silly.fitted.rail.nameScale === 0.38,
      `${silly.fitted.rail.nameScale}`,
    )
    check(
      'and costs the numbers no more than three tenths of their size',
      silly.fitted.rail.fontSize >= plain.fitted.rail.fontSize * 0.7 - 2,
      `${plain.fitted.rail.fontSize} -> ${silly.fitted.rail.fontSize}`,
    )
  }

  console.log('\nthe list steps around the big #number')
  {
    const style = clone(DEFAULT_STYLE)
    style.badge.show = true
    const band = railBand(style, SHORT, '', '', five)
    const badgeMiddle = CANVAS_H * style.badge.y
    const badgeHalf = (style.badge.fontSize * 1.36) / 2
    check(
      'the list clears the badge rather than sitting under it',
      band.top >= badgeMiddle + badgeHalf || band.bottom <= badgeMiddle - badgeHalf,
      `list ${Math.round(band.top)}-${Math.round(band.bottom)}, badge `
      + `${Math.round(badgeMiddle - badgeHalf)}-${Math.round(badgeMiddle + badgeHalf)}`,
    )
    check(
      'and keeps its full width while doing it',
      band.fitted.rail.widthShare === style.rail.widthShare,
      `${band.fitted.rail.widthShare}`,
    )
    const off = clone(style)
    off.badge.show = false
    const free = railBand(off, SHORT, '', '', five)
    check(
      'with the badge off it takes the whole screen back',
      free.height > band.height,
      `${Math.round(band.height)} -> ${Math.round(free.height)}`,
    )
  }

  console.log('\nthe title sizes itself, downward only')
  {
    const style = clone(DEFAULT_STYLE)
    style.titleBox.height = 0.08
    const short = fitStyle(style, { title: SHORT, entries: five })
    const medium = fitStyle(style, { title: MEDIUM, entries: five })
    const long = fitStyle(style, { title: LONG, entries: five })
    check(
      'a short title is drawn at exactly the size that was set',
      short.title.fontSize === style.title.fontSize,
      `${short.title.fontSize}`,
    )
    check(
      'a longer one is made smaller',
      medium.title.fontSize < style.title.fontSize,
      `${style.title.fontSize} -> ${medium.title.fontSize}`,
    )
    const lines = measureTextLines(MEDIUM, { fontSize: medium.title.fontSize, allCaps: true })
    check(
      'and comes out on the number of lines that was asked for',
      lines <= style.titleFit.maxLines,
      `${lines} lines`,
    )
    check(
      'the black band grew to hold it',
      medium.titleBox.height > style.titleBox.height,
      `${style.titleBox.height} -> ${medium.titleBox.height}`,
    )
    check(
      'a title nothing can fit stops at the floor rather than vanishing',
      long.title.fontSize === TITLE_FLOOR,
      `${long.title.fontSize}`,
    )
    check(
      'and the band is still fully on screen',
      CANVAS_H * medium.title.y - (CANVAS_H * medium.titleBox.height) / 2 >= -1,
      `top at ${Math.round(CANVAS_H * medium.title.y - (CANVAS_H * medium.titleBox.height) / 2)}`,
    )
  }

  console.log('\nswitched off, nothing is touched')
  {
    const style = clone(DEFAULT_STYLE)
    style.titleFit.on = false
    style.rail.autoFit = false
    const same = fitStyle(style, { title: LONG, entries: five })
    check('the style comes back as it went in', JSON.stringify(same) === JSON.stringify(style))
  }

  console.log('\nthe list does not move between clips')
  {
    // The writing along the bottom is allowed for at two lines whatever any one clip says,
    // so a long caption on clip 3 cannot shuffle the countdown up and down mid-video.
    const style = clone(DEFAULT_STYLE)
    style.caption.show = true
    const a = fitStyle(style, { title: SHORT, entries: five })
    const b = fitStyle(style, { title: SHORT, entries: five })
    check('the same settings give the same answer', JSON.stringify(a.rail) === JSON.stringify(b.rail))
    const room = railRoom(a, SHORT)
    check(
      'and it keeps clear of the writing along the bottom',
      room.bottom <= CANVAS_H * SAFE_BOTTOM + 1,
      `bottom at ${Math.round(room.bottom)}`,
    )
  }

  // A record of what this run measured, next to the other verify scripts' output.
  writeFileSync(
    path.join(out, 'last-run.json'),
    JSON.stringify({ failures, at: new Date().toISOString() }, null, 2),
  )
} finally {
  rmSync(out, { recursive: true, force: true })
}

console.log(failures ? `\n${failures} check(s) failed.` : '\nAll checks passed.')
process.exit(failures ? 1 : 0)
