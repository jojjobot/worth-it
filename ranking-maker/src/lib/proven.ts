// The look that ranking videos which actually travel nearly all share, and the maths that
// snaps THIS video onto it in one press.
//
// It is deliberately not a pile of fixed numbers:
//
//   - The parts that are the FORMAT are fixed. White block capitals on a solid black
//     band, one yellow word, the countdown list down the left, nothing saying the same
//     thing twice, a short freeze on each cut, a loop back to the opening. Those
//     do not depend on your clips, so they are simply set.
//   - The parts that depend on THIS video are MEASURED and fitted - how big the title
//     can be before it wraps onto a third line, how tall the black band has to be to
//     hold it, how big the side list can be with your number of clips and your longest
//     name, and where each of those sits so nothing lands on top of anything else.
//
// The measuring is done by overlay.ts, the same file that draws the video, so a size that
// is measured to fit is the size that gets drawn - and the preview is the proof.
import {
  CANVAS_H, LINE_SPACING, fitRailIntoRoom, fitTitleSize, measureTextLines,
  type RailEntry,
} from './overlay'
import type { RailStyle, Style } from './types'

/** Phones put their own buttons and captions over the very top and the bottom fifth. */
const SAFE_TOP = 0.035
const SAFE_BOTTOM = 0.82

/** A title on three lines stops being a title and starts being a paragraph. */
const TITLE_MAX = 96
const TITLE_MIN = 44
const TITLE_LINES = 2

/** Writing about a clip is a sentence, not a headline, so it gets its own size range. */
const CAPTION_MAX = 54
const CAPTION_MIN = 34
const CAPTION_LINES = 2

const RAIL_MAX = 78
const RAIL_SPACING = 1.5
/** The list may take about two thirds of the width and no more - the clip needs the rest. */
const RAIL_MAX_WIDTH = 0.68
/** A name longer than this gets cut short with dots when it is drawn. */
const NAME_COMFORTABLE = 20

const BREATH = 0.03          // the gap left between one part and the next

export type ProvenInput = {
  style: Style
  title: string
  subtitle: string
  strapline: string
  /** Every row of the side list, so its size can be measured against the real names. */
  entries: RailEntry[]
  /** What is written about each clip. Nothing written means nothing to make room for. */
  captions: string[]
  hasMusic: boolean
  /** The spoken hook, so the voice can be switched on without overwriting what is written. */
  voiceHook: string
  /** How long the finished video runs, for the advice at the end. */
  totalSeconds: number
}

export type ProvenResult = {
  style: Style
  /** What it changed, in plain English, so nothing happens behind the user's back. */
  changed: string[]
  /** What it cannot do for you - the wording, the music, the length. */
  notes: string[]
}

/**
 * The biggest size this title fits on two lines at. It starts from the format's own
 * ceiling and comes down - the same shrink-only fitting the title does for itself as you
 * type (`fitTitleSize`), but reaching UP to the ceiling first, because this press is
 * allowed to make a small title bigger and the live fitting is not.
 */
function fitTitle(text: string): { fontSize: number; lines: number } {
  const trimmed = text.trim()
  if (!trimmed) return { fontSize: 88, lines: 1 }
  const fitted = fitTitleSize(trimmed, { fontSize: TITLE_MAX, allCaps: true }, TITLE_LINES)
  // A title this long cannot be made to fit on two lines. It gets the smallest size this
  // format allows and however many lines that takes, and is told about it in the notes.
  if (fitted.lines > TITLE_LINES) {
    return {
      fontSize: TITLE_MIN,
      lines: measureTextLines(trimmed, { fontSize: TITLE_MIN, allCaps: true }) || 1,
    }
  }
  return fitted
}

/**
 * The biggest size the LONGEST thing written about a clip still fits on two lines at. Every
 * clip shares one size, so it is the longest that decides - otherwise the writing would
 * change size from clip to clip.
 */
function fitCaption(captions: string[]): { fontSize: number; lines: number } {
  const written = captions.map((c) => c.trim()).filter(Boolean)
  if (!written.length) return { fontSize: CAPTION_MAX, lines: 0 }
  for (let size = CAPTION_MAX; size > CAPTION_MIN; size -= 2) {
    const lines = Math.max(...written.map((c) => measureTextLines(c, { fontSize: size, allCaps: true })))
    if (lines <= CAPTION_LINES) return { fontSize: size, lines }
  }
  const lines = Math.max(
    ...written.map((c) => measureTextLines(c, { fontSize: CAPTION_MIN, allCaps: true })),
  )
  return { fontSize: CAPTION_MIN, lines: lines || 1 }
}

/**
 * The biggest side list that fits between `top` and `bottom` without eating the picture.
 * The maths is the drawing file's own (`fitRailIntoRoom`) - the very same fitting the
 * list does for itself from now on - so this press cannot leave the video looking one way
 * and the live fitting another. All this adds is the format's ceiling on the numbers.
 */
function fitRail(base: RailStyle, entries: RailEntry[], top: number, bottom: number): RailStyle {
  if (!entries.length) return { ...base, fontSize: 64, y: 0.5 }
  return fitRailIntoRoom({ ...base, maxFontSize: RAIL_MAX }, entries, top, bottom)
}

/** Round off, so the sliders in the settings show a tidy number afterwards. */
const tidy = (n: number) => Number(n.toFixed(3))

export function provenLook(input: ProvenInput): ProvenResult {
  const {
    style: before, title, subtitle, strapline, entries, captions, hasMusic, voiceHook, totalSeconds,
  } = input

  // --- the title, and the black band behind it --------------------------------------
  const { fontSize: titleSize, lines: titleLines } = fitTitle(title)
  const titlePad = titleSize * 0.46
  const boxHeight = titleLines * titleSize * LINE_SPACING + titlePad * 2
  const titleY = (CANVAS_H * SAFE_TOP + boxHeight / 2) / CANVAS_H
  const boxBottom = CANVAS_H * titleY + boxHeight / 2

  const showSubtitle = subtitle.trim().length > 0
  const subtitleSize = 50
  const subtitleY = (boxBottom + CANVAS_H * BREATH + subtitleSize * 0.6) / CANVAS_H
  const subtitleBottom = CANVAS_H * subtitleY + subtitleSize * 0.6

  // --- anything written about the clips, along the bottom ----------------------------
  // The side list names each clip, so writing that only repeats the name is the commonest
  // thing wrong with a homemade one and gets turned off. But writing of your OWN, saying
  // what is happening in a clip, is not a repeat of anything - so it is kept, sized to the
  // longest one, and sat along the bottom where the list is not.
  const { fontSize: captionSize, lines: captionLines } = fitCaption(captions)
  const showCaption = captionLines > 0
  const captionHeight = captionLines * captionSize * LINE_SPACING
  const captionBottom = CANVAS_H * SAFE_BOTTOM
  const captionY = (captionBottom - captionHeight / 2) / CANVAS_H
  const captionTop = captionBottom - captionHeight - CANVAS_H * BREATH

  // --- the countdown list, in whatever room is left ----------------------------------
  const railTop = (showSubtitle ? subtitleBottom : boxBottom) + CANVAS_H * BREATH
  const railBottom = showCaption ? captionTop : CANVAS_H * SAFE_BOTTOM
  const railBase: RailStyle = {
    show: true,
    side: 'left',
    order: 'countup',
    // From here on the list keeps itself fitted: write a longer title tomorrow and it
    // re-sizes into whatever room is left instead of going under the black band.
    autoFit: true,
    maxFontSize: RAIL_MAX,
    nameScale: 0.6,
    widthShare: RAIL_MAX_WIDTH,
    fontSize: before.rail.fontSize,
    color: '#8d97a6',
    activeColor: '#ffd400',
    nameColor: '#ffffff',
    outlineColor: '#000000',
    outlineWidth: 6,
    panelColor: '#000000',
    panelOpacity: 0.45,
    y: before.rail.y,
    spacing: RAIL_SPACING,
    keepRevealed: true,
  }

  const style: Style = {
    // The title looks after itself too: a longer one shrinks rather than pushing the
    // black band over the clip, and the band grows to hold it.
    titleFit: { on: true, maxLines: TITLE_LINES },
    // The cold open is left exactly as it was found. Whether a video opens on a scrambled
    // teaser is a decision about THIS video - some clips give themselves away pixelated
    // and some are all the better for it - and it is not a thing to switch on behind
    // somebody's back the way a colour or a size can be.
    intro: before.intro,
    title: {
      fontSize: titleSize,
      color: '#ffffff',
      highlightColor: '#ffd400',
      outlineColor: '#000000',
      outlineWidth: Math.round(titleSize * 0.13),
      y: tidy(titleY),
      allCaps: true,
    },
    titleBox: {
      show: true,
      color: '#000000',
      opacity: 1,
      width: 1,                              // edge to edge, like a broadcast band
      height: tidy(boxHeight / CANVAS_H),
      radius: 0,
    },
    subtitle: {
      fontSize: subtitleSize,
      color: '#ffffff',
      highlightColor: '#ffd400',
      outlineColor: '#000000',
      outlineWidth: 8,
      y: tidy(subtitleY),
      allCaps: false,
      show: showSubtitle,
    },
    strap: {
      fontSize: 38,
      color: '#ffffff',
      highlightColor: '#ffd400',
      outlineColor: '#000000',
      outlineWidth: 6,
      y: 0.87,                               // clear of the app's own buttons underneath
      allCaps: true,
      show: strapline.trim().length > 0,
    },
    caption: showCaption
      ? { ...before.caption, show: true, fontSize: captionSize, y: tidy(captionY), allCaps: true }
      : { ...before.caption, show: false },
    // Same for the big #number - the list is already saying which one this is.
    badge: { ...before.badge, show: false },
    rail: fitRail(railBase, entries, railTop, railBottom),
    // WHAT it rings and where is left alone - only you know what in your clip is worth
    // marking. HOW it arrives is not a matter of taste: it springs in, and it lands on a
    // sound. That is the whole job of the thing.
    opener: {
      ...before.opener,
      pop: true,
      sound: before.opener.sound === 'none' ? 'swoosh-up' : before.opener.sound,
    },
    // Never quite still, never obviously moving.
    motion: { mode: 'alternate', amount: 0.12 },
    // A short freeze on the cut is the beat the reveal lands on.
    gap: { kind: 'freeze', seconds: 0.2 },
    // Back to the opening, so the second time round cannot be seen to start.
    ending: { mode: 'loop', seconds: 0.6 },
    sound: {
      musicVolume: 0.22,     // under the clips, never over them
      clipVolume: 1,
      fadeOut: 1,
      sfx: 'whoosh',
      sfxVolume: 0.55,
    },
    // A read countdown is the format, not a flourish: the number spoken as each clip lands
    // is what keeps somebody watching for the next one. The WORDS are never touched here -
    // a hook you wrote is yours - so this only turns the voice on and sets how it sounds.
    // Descriptions stay unread: the caption is already on screen, and hearing it read out
    // word for word is the thing that makes a video sound automated.
    voice: {
      ...before.voice,
      on: true,
      preset: before.voice.preset,
      speed: 1,
      volume: 1,
      duck: 0.55,
      sayNumbers: true,
      readCaptions: false,
    },
  }

  // --- say what just happened --------------------------------------------------------
  const changed: string[] = []
  // With no title written yet there is no size worth reporting - the note below says so.
  if (title.trim() && before.title.fontSize !== style.title.fontSize) {
    changed.push(
      titleLines <= TITLE_LINES
        ? `Title set to ${style.title.fontSize}, the biggest it goes while staying on `
          + `${titleLines === 1 ? 'one line' : `${titleLines} lines`}.`
        : `Title set to ${style.title.fontSize}, as small as it goes - it still needs `
          + `${titleLines} lines.`,
    )
  }
  if (before.titleBox.height !== style.titleBox.height || before.titleBox.width !== style.titleBox.width) {
    changed.push('Black band behind the title made edge to edge, and tall enough to hold it.')
  }
  if (showCaption) {
    changed.push(
      `What you wrote about each clip kept on, set to ${captionSize} and sat along the `
      + 'bottom, with the side list moved up into the room above it.',
    )
  } else if (before.caption.show !== false) {
    changed.push(
      'Writing about the clips turned off - nothing is written yet, and the list down the '
      + 'side already names each clip.',
    )
  }
  if (before.badge.show !== false) {
    changed.push('Big #number turned off, for the same reason.')
  }
  // Only worth saying if there is a mark at all - otherwise it is a change to nothing.
  if (before.opener.show && (!before.opener.pop || before.opener.sound !== style.opener.sound)) {
    changed.push(
      'Your opening mark now springs in and lands on a sound, instead of simply being '
      + 'there from the first frame.',
    )
  }
  if (before.rail.fontSize !== style.rail.fontSize || before.rail.y !== style.rail.y) {
    changed.push(
      `Side list sized to ${style.rail.fontSize} and sat in the room between the title `
      + 'and the bottom of the screen.',
    )
  }
  if (!before.rail.show || before.rail.side !== 'left' || !before.rail.keepRevealed) {
    changed.push('Side list switched on down the left, with names staying put once revealed.')
  }
  if (!before.rail.autoFit || !before.titleFit?.on) {
    changed.push(
      'The title and the side list now look after their own size: write a longer title '
      + 'later and the title comes down to fit while the list re-sizes underneath it, '
      + 'instead of you having to shrink everything by hand.',
    )
  }
  if (showSubtitle && !before.subtitle.show) {
    changed.push('Your teaser line switched on, just under the title.')
  }
  if (before.motion.amount !== style.motion.amount || before.motion.mode !== style.motion.mode) {
    changed.push('A slow push added, in on one clip and out on the next.')
  }
  if (before.gap.kind !== style.gap.kind || before.gap.seconds !== style.gap.seconds) {
    changed.push('A fifth of a second of freeze on each cut, for the reveal to land on.')
  }
  if (before.ending.mode !== style.ending.mode) {
    changed.push('Ends by looping back to the opening, so a replay cannot be seen to start.')
  }
  if (before.sound.sfx !== style.sound.sfx || before.sound.musicVolume !== style.sound.musicVolume) {
    changed.push('A whoosh on every cut, and the music set to sit under the clips.')
  }
  if (!before.voice.on) {
    changed.push(
      'The voice switched on to read the countdown out - "number five" as each clip lands, '
      + 'with the music ducking under it. Your own wording is untouched.',
    )
  }
  if (!changed.length) changed.push('Nothing needed changing - this one already looks the part.')

  // --- and what it cannot do for you --------------------------------------------------
  const notes: string[] = []
  if (!title.trim()) {
    notes.push('There is no title yet. It is the first thing anybody reads - write one.')
  } else if (titleLines > TITLE_LINES) {
    notes.push(
      `Your title still needs ${titleLines} lines even at the smallest size. `
      + 'Cut it to about six words and it will come out much bigger.',
    )
  }
  if (!showSubtitle) {
    notes.push(
      'No teaser line. A short "number 1 is unreal" under the title is the one thing this '
      + 'cannot write for you - add one and it switches on by itself.',
    )
  }
  const unnamed = entries.filter((e) => !e.label.trim()).length
  if (unnamed) {
    notes.push(
      `${unnamed} clip${unnamed === 1 ? ' has' : 's have'} no name on the side list yet. `
      + 'The reveal IS the name appearing - fill them in on the Captions step.',
    )
  }
  const longNames = entries.filter((e) => e.label.trim().length > NAME_COMFORTABLE).length
  if (longNames) {
    notes.push(
      `${longNames} name${longNames === 1 ? ' is' : 's are'} too long for the side list and `
      + 'will be cut short with dots. Two or three words each reads best.',
    )
  }
  if (!hasMusic) {
    notes.push('No music yet. Add a bed on the Sound step - silence gets scrolled past.')
  }
  if (!voiceHook.trim()) {
    notes.push(
      'The voice is now counting the list down, but there is no spoken hook over the '
      + 'opening - the one line that decides whether anybody stays. Write it on the Voice '
      + 'step, or pick one of the ready-made ones there.',
    )
  }
  if (totalSeconds > 62) {
    notes.push(
      `It runs ${Math.round(totalSeconds)} seconds. Under a minute travels further - `
      + 'trim the clips or drop one.',
    )
  }
  if (entries.length > 6) {
    notes.push(
      `${entries.length} clips is a lot for one Short. A top five gives each one room to land.`,
    )
  }

  return { style, changed, notes }
}
