// Turns your clips into one finished 1080x1920 MP4.
//
// The overlays (title, rank badge, caption, the list down the side) arrive from the page as
// ready-made see-through PNGs, drawn by the very same code that draws the preview. So this
// file never has to think about fonts or text at all - it just lays a picture over each clip.
//
// The one overlay that is not on screen for a whole clip is the opening ring or arrow, and
// it arrives as its OWN see-through picture: this file lays it over the first clip with a
// timer on it, so it can go again without the rest of the writing going with it.
//
// When that mark SPRINGS in, one picture cannot say it, so the page sends a run of pictures
// instead - one per frame - and they come in here as an image sequence at the video's own
// frame rate. Either way the page drew them, so the preview and the MP4 cannot disagree.
//
// The one thing it DOES draw itself is the break between clips, because that happens under
// the overlay rather than in it. Everything about how long a break is lives in
// src/lib/playback.ts, which the preview reads too, so the two can never drift apart.
import { spawn } from 'node:child_process'
import { writeFileSync, existsSync, mkdirSync, rmSync } from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'

import { findFfmpeg } from './ffmpeg.js'
import { MEDIA_DIR, MUSIC_DIR, OUTPUT_DIR, TMP_DIR, ensureFolders } from './paths.js'
import { ensureSfx, isCutSfxName, isOpenerSfxName } from './sfx.js'
import { readyMemes } from './memes.js'
import { ensureLines } from './voice.js'
import { coverGraph } from './subtitles.js'

const WIDTH = 1080
const HEIGHT = 1920
const FPS = 30
const MIN_CLIP = 0.5

// A push-in is done by zooming into a picture that was scaled up first. Without that
// head-room the zoom lands on whole source pixels and the picture judders as it creeps.
const PRESCALE = 1.5
const MAX_GAP = 3
const MAX_OPENER = 3
const MAX_ENDING = 3
const MAX_PUSH = 0.4
/** A fade-to-black break lands better if the next clip comes up out of it rather than snapping in. */
const FADE_IN_MAX = 0.35
/** How far a zoom-IN break creeps. The same number as GAP_ZOOM in src/lib/playback.ts,
 *  which is what the preview moves by - change one and you must change the other. */
const GAP_ZOOM = 0.22
/** The whip a zoom-OUT break is, copied from ZOOM_OUT in src/lib/playback.ts. */
const ZOOM_OUT = { push: 0.8, from: 0.5, settle: 0.3, blur: 8 }
/** How many steps the smear is ramped in. Commands cost nothing; this is only smoothness. */
const BLUR_STEPS = 8

/**
 * The music and the clips are pulled down around every spoken line. These four numbers say
 * by how much and how abruptly, and src/lib/voice.ts holds the same four so the preview
 * ducks in exactly the same places - change one and you must change the other.
 *
 * DUCK_RAMP is what stops it clicking: the gain slides down over it rather than stepping.
 */
const DUCK_RAMP = 0.12   // seconds to slide down, and back up again
const DUCK_PRE = 0.12    // start going down this long BEFORE the first syllable
const DUCK_POST = 0.2    // ...and stay down this long after the last one
const DUCK_JOIN = 0.25   // two lines closer than this duck once, not twice

/** A short clip must not spend half its life settling out of the break before it. */
function settleSeconds(clipLength) {
  return Math.min(ZOOM_OUT.settle, Math.max(0, clipLength) / 2)
}

/** "Top 5 Craziest Pool Moments" -> "top-5-craziest-pool-moments" */
function slug(text) {
  const cleaned = String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
  return cleaned || 'ranking-video'
}

function stamp() {
  const d = new Date()
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`
}

const clamp = (value, low, high) => Math.max(low, Math.min(high, Number(value) || 0))

/** Read the break settings the page sent, refusing anything daft. */
function readGap(gap) {
  const kind = ['black', 'freeze', 'fade', 'zoomin', 'zoomout'].includes(gap?.kind) ? gap.kind : 'none'
  const seconds = kind === 'none' ? 0 : clamp(gap?.seconds, 0.05, MAX_GAP)
  return { kind, seconds }
}

/** How long the opening mark stays up. Mirrors openerSeconds() in src/lib/playback.ts, and
 *  is clamped to the first clip as well - a mark still up after the cut points at nothing. */
function readOpenerSeconds(seconds, firstClipLength) {
  return Math.max(0, Math.min(Number(seconds) || 0, MAX_OPENER, firstClipLength))
}

/** The sound as the opening mark arrives, if it was asked for one. */
function readOpenerSound(opener) {
  return {
    sound: isOpenerSfxName(opener?.sound) ? opener.sound : 'none',
    volume: clamp(opener?.soundVolume ?? 0.6, 0, 2),
  }
}

const MAX_INTRO = 12

/**
 * The cold open, as the page asked for it. Everything is clamped here rather than trusted,
 * the way every other setting that reaches ffmpeg is.
 *
 * The mosaic sum is the one in src/lib/overlay.ts (`mosaicSize`) written out again - the
 * preview scrambles the picture with a canvas and this scrambles it with ffmpeg, so the
 * two have to agree about what the slider means. Change one and you must change the other.
 */
function readIntro(intro) {
  const seconds = Math.max(0, Math.min(MAX_INTRO, Number(intro?.seconds) || 0))
  if (!intro || seconds <= 0) return { seconds: 0 }
  const block = Math.max(4, Math.min(240, Math.round(Number(intro.pixels) || 0)))
  // Which moment is behind it. The page picks it (it has the clips and the trims); all the
  // engine does is check the name is one of its own files and the times are numbers.
  //
  // `end` is how far into that file the picture may run, and it is sent BECAUSE the file
  // need not be one of the clips at all: an OPENING CLIP of its own is in no countdown, so
  // there is no clip here to look its trim up in.
  const fromFile = String(intro.from?.file ?? '')
  const at = Math.max(0, Number(intro.from?.at) || 0)
  const asked = Number(intro.from?.end)
  const from = fromFile
    ? { file: path.basename(fromFile), at, end: Number.isFinite(asked) && asked > at ? asked : null }
    : null
  return {
    seconds,
    from,
    background: ['clip', 'freeze', 'black'].includes(intro.background) ? intro.background : 'clip',
    // Scrambling is the normal thing and stays the default, so an older page asking for an
    // intro without saying gets exactly what it used to.
    scramble: intro.scramble !== false,
    small: {
      w: Math.max(2, Math.round(WIDTH / block)),
      h: Math.max(2, Math.round(HEIGHT / block)),
    },
    sound: isOpenerSfxName(intro.sound) ? intro.sound : 'none',
    soundVolume: Math.max(0, Math.min(1.5, Number(intro.soundVolume) ?? 0.6)),
  }
}

function readEnding(ending) {
  const mode = ['hold', 'loop'].includes(ending?.mode) ? ending.mode : 'off'
  const seconds = mode === 'off' ? 0 : clamp(ending?.seconds, 0.1, MAX_ENDING)
  return { mode, seconds }
}

/**
 * The spoken lines the page worked out and has already heard in the preview. Every timing
 * here was decided by the page (src/lib/voice.ts) precisely so that the two cannot drift -
 * this end only says the words and puts them where it was told.
 */
function readVoice(voice) {
  const lines = (Array.isArray(voice?.lines) ? voice.lines : []).slice(0, 24).map((line) => ({
    text: String(line?.text ?? ''),
    /** Set when the line is a recording the user brought in - then there are no words to say. */
    sound: line?.sound ? String(line.sound) : null,
    preset: line?.preset,
    speed: clamp(line?.speed ?? 1, 0.6, 1.8),
    at: Math.max(0, Number(line?.at) || 0),
    volume: clamp(line?.volume ?? 1, 0, 2),
  })).filter((line) => line.sound || line.text.trim())

  return { lines, duck: clamp(voice?.duck ?? 0, 0, 1) }
}

/**
 * The windows the music and clips have to get out of the way for, merged so that two lines
 * in quick succession do not bob the music back up between them. Mirrors duckWindows() in
 * src/lib/voice.ts.
 */
function duckWindows(spoken) {
  const merged = []
  for (const line of [...spoken].sort((a, b) => a.at - b.at)) {
    const from = Math.max(0, line.at - DUCK_PRE)
    const to = line.at + line.seconds + DUCK_POST
    const last = merged[merged.length - 1]
    if (last && from <= last.to + DUCK_JOIN) last.to = Math.max(last.to, to)
    else merged.push({ from, to })
  }
  return merged
}

/**
 * The gain curve as one ffmpeg expression: 1 normally, 1-duck inside a window, sliding
 * between the two over DUCK_RAMP so nothing clicks.
 *
 * Every comma is escaped, because a bare one inside a filter's arguments is read as the end
 * of that filter - quoting alone does not save you here.
 */
function duckExpression(windows, duck) {
  if (!windows.length || duck <= 0) return null
  const c = String.raw`\,`
  const ramp = DUCK_RAMP.toFixed(3)
  // 0 outside the window, 1 inside it, on a slope at each edge.
  const shapes = windows.map(({ from, to }) =>
    `min(1${c}max(0${c}min((t-${from.toFixed(3)})/${ramp}${c}(${to.toFixed(3)}-t)/${ramp})))`)
  const deepest = shapes.reduce((sum, shape) => (sum ? `max(${sum}${c}${shape})` : shape), '')
  return `volume=eval=frame:volume='1-${duck.toFixed(3)}*${deepest}'`
}

function readSound(sound) {
  return {
    musicVolume: clamp(sound?.musicVolume ?? 0.25, 0, 2),
    clipVolume: clamp(sound?.clipVolume ?? 1, 0, 2),
    fadeOut: clamp(sound?.fadeOut ?? 1.2, 0, 10),
    sfx: isCutSfxName(sound?.sfx) ? sound.sfx : 'none',
    sfxVolume: clamp(sound?.sfxVolume ?? 0.5, 0, 2),
  }
}

/**
 * The picture side of a zoom break, added on after the break's frames exist: 'zoomin' creeps
 * into the held frame so the next clip cuts in off a push, 'zoomout' lets the held frame
 * shrink away into black.
 *
 * zoompan can only ever zoom IN, so shrinking is done by first padding the picture out onto a
 * bigger black canvas - sitting at that canvas' own zoom shows the picture exactly as it was,
 * and easing back to 1 reveals the black around it.
 *
 * This runs BEFORE the overlay is laid on, so the title and the side list never move.
 */
function zoomBreak(kind, clipSeconds, gapSeconds) {
  const clipFrames = Math.max(1, Math.round(clipSeconds * FPS))
  const gapFrames = Math.max(1, Math.round(gapSeconds * FPS))
  // How far into the break we are, 0 to 1 - clamped, so a frame either way cannot overshoot.
  const progress = `min(1,max(0,(on-${clipFrames})/${gapFrames}))`
  const move = `:d=1:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=${WIDTH}x${HEIGHT}:fps=${FPS}`

  if (kind === 'zoomin') {
    // Creeping IN means asking for detail that is not there yet, so scale up first.
    const preW = Math.round(WIDTH * PRESCALE / 2) * 2
    const preH = Math.round(HEIGHT * PRESCALE / 2) * 2
    return [
      `scale=${preW}:${preH}:force_original_aspect_ratio=increase`,
      `crop=${preW}:${preH}`,
      `zoompan=z='1+${GAP_ZOOM.toFixed(4)}*${progress}'${move}`,
    ]
  }

  // The whip. No scaling up first, ON PURPOSE: magnifying the frame itself is what makes the
  // picture go soft as it rushes outward, which is the look. It never zooms below 1, so the
  // picture always fills the frame - a zoom-out break must never show black down the sides.
  return [
    // Squared, so the break opens on the very frame it cut from and is travelling at its
    // fastest by the time the next clip lands - which is what hides the join.
    `zoompan=z='1+${ZOOM_OUT.push.toFixed(4)}*pow(${progress},2)'${move}`,
  ]
}

/**
 * The movement a clip is still carrying from a zoom-out break before it: it opens wide and
 * swooshes back out to normal. No scaling up first here either - the softness at the top of
 * the move is wanted, and once it has settled the zoom is 1, so the rest of the clip passes
 * through untouched.
 */
function zoomSettle(clipSeconds) {
  const frames = Math.max(1, Math.round(settleSeconds(clipSeconds) * FPS))
  const left = `(1-min(1,on/${frames}))`
  return [
    `zoompan=z='1+${ZOOM_OUT.from.toFixed(4)}*pow(${left},2)':d=1:` +
    `x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=${WIDTH}x${HEIGHT}:fps=${FPS}`,
  ]
}

/**
 * The smear, ramped with the speed of the move. gblur cannot take an expression, so the
 * level is stepped by `sendcmd` as the frames go past - which is why this pair has to sit at
 * the very END of a clip's chain, where the break's own frames exist to carry the clock.
 */
function zoomBlur(index, clipSeconds, gapSeconds, settleFirst) {
  const marks = []
  if (settleFirst) {
    const settle = settleSeconds(clipSeconds)
    for (let k = 0; k <= BLUR_STEPS; k++) {
      const q = k / BLUR_STEPS
      marks.push([q * settle, ZOOM_OUT.blur * (1 - q)])
    }
  }
  if (gapSeconds > 0) {
    for (let k = 0; k <= BLUR_STEPS; k++) {
      const p = k / BLUR_STEPS
      marks.push([clipSeconds + p * gapSeconds, ZOOM_OUT.blur * p])
    }
  }
  if (!marks.length) return []
  const name = `gblur@z${index}`
  const list = marks.map(([at, sigma]) => `${at.toFixed(3)} ${name} sigma ${sigma.toFixed(2)}`)
  return [`sendcmd=c='${list.join('; ')}'`, `${name}=sigma=0`]
}

/** The push this clip gets, once 'default' and 'alternate' have been worked out. */
function motionFor(clip, index, motion) {
  const own = clip?.motion
  if (own && own !== 'default') return ['none', 'in', 'out'].includes(own) ? own : 'none'
  const amount = clamp(motion?.amount, 0, MAX_PUSH)
  if (amount <= 0) return 'none'
  if (motion?.mode === 'alternate') return index % 2 === 0 ? 'in' : 'out'
  return ['in', 'out'].includes(motion?.mode) ? motion.mode : 'none'
}

/** Check the request before ffmpeg gets anywhere near it. */
export function validate(clips, music) {
  if (!Array.isArray(clips) || clips.length < 2) throw new Error('TOO_FEW_CLIPS')
  if (clips.length > 10) throw new Error('TOO_MANY_CLIPS')
  for (const clip of clips) {
    const file = path.join(MEDIA_DIR, path.basename(String(clip.file || '')))
    if (!existsSync(file)) throw new Error('CLIP_MISSING')
    const length = Number(clip.trimEnd) - Number(clip.trimStart)
    if (!Number.isFinite(length) || length < MIN_CLIP) throw new Error('EMPTY_TRIM')
  }
  if (music?.file && !existsSync(path.join(MUSIC_DIR, path.basename(String(music.file))))) {
    throw new Error('MUSIC_MISSING')
  }
}

/**
 * Build the whole ffmpeg command.
 *
 * Inputs go in a fixed order so the numbers stay predictable: every clip, then every
 * overlay picture, then the extras - a patch of silence for each soundless clip, the
 * music, one copy of the cut sound per cut, and the first clip again if the video is
 * meant to loop back to its own opening.
 */
function buildCommand(plan, outFile) {
  const {
    clips, overlayFiles, openerFile, openerPattern, openerSeconds, openerSound, openerSfxFile,
    intro, introWritingFile, introPattern, introSfxFile,
    gap, ending, sound, musicFile, sfxFile, voice, spokenLines, memeHits,
  } = plan
  const args = ['-hide_banner', '-loglevel', 'error', '-y']

  clips.forEach((clip) => {
    args.push('-i', path.join(MEDIA_DIR, path.basename(clip.file)))
  })
  overlayFiles.forEach((file) => {
    args.push('-i', file)
  })

  let nextInput = clips.length * 2

  // The opening mark, if there is one. It goes in here so every input counted after it
  // still lines up.
  //
  // One still picture if the mark just sits there; a run of pictures, one per frame, if it
  // springs in. A sequence must be told its frame rate BEFORE the -i - left to itself
  // ffmpeg reads images at 25 a second, and the spring would land late and slow.
  let openerInput = null
  if (openerSeconds > 0 && (openerPattern || openerFile)) {
    if (openerPattern) args.push('-framerate', String(FPS), '-i', openerPattern)
    else args.push('-i', openerFile)
    openerInput = nextInput++
  }

  // The cold open's inputs: what is behind it, the title that sits over it, the run of
  // pictures carrying the words and the mark, and the silence it plays under. Nothing of
  // the clip is heard here - the voice has the whole intro to itself.
  const head = intro.seconds > 0 ? intro.seconds : 0
  let introSource = null
  let introWriting = null
  let introFrames = null
  let introSilence = null
  if (head > 0) {
    if (intro.background === 'black') {
      args.push('-f', 'lavfi', '-t', head.toFixed(3),
        '-i', `color=c=black:s=${WIDTH}x${HEIGHT}:r=${FPS}`)
    } else {
      // The chosen moment's clip, or the first one when nothing was chosen.
      const behind = intro.from?.file ?? clips[0].file
      args.push('-i', path.join(MEDIA_DIR, path.basename(behind)))
    }
    introSource = nextInput++

    args.push('-i', introWritingFile)
    introWriting = nextInput++

    if (introPattern) {
      // Same rule as the mark: a run of pictures must be told its frame rate BEFORE the
      // -i, or ffmpeg reads them at 25 a second and the words fall behind the voice.
      args.push('-framerate', String(FPS), '-i', introPattern)
      introFrames = nextInput++
    }

    args.push('-f', 'lavfi', '-t', head.toFixed(3),
      '-i', 'anullsrc=channel_layout=stereo:sample_rate=48000')
    introSilence = nextInput++
  }

  // The length of every clip once its break and any ending have been padded on, because
  // that is what the sound for that segment has to match exactly.
  const lengths = clips.map((c) => Number(c.trimEnd) - Number(c.trimStart))
  const gapAfter = clips.map((_, i) => (i < clips.length - 1 ? gap.seconds : 0))
  const holdAfter = clips.map((_, i) =>
    (i === clips.length - 1 && ending.mode === 'hold' ? ending.seconds : 0))
  const segmentLength = lengths.map((len, i) => len + gapAfter[i] + holdAfter[i])
  const loopBack = ending.mode === 'loop' ? ending.seconds : 0

  // One silent input per soundless clip, exactly as long as that whole segment.
  const silenceInputFor = new Map()
  clips.forEach((clip, i) => {
    if (!clip.hasAudio) {
      args.push('-f', 'lavfi', '-t', segmentLength[i].toFixed(3),
        '-i', 'anullsrc=channel_layout=stereo:sample_rate=48000')
      silenceInputFor.set(i, nextInput++)
    }
  })

  // The music runs the whole way through, so it is looped at the input and cut to length
  // in the filter - a short track under a long video is normal, not a mistake.
  let musicInput = null
  if (musicFile) {
    args.push('-stream_loop', '-1', '-i', musicFile)
    musicInput = nextInput++
  }

  // One cut sound per join. They are tiny, so a copy each keeps the graph flat and readable.
  const sfxInputs = []
  if (sfxFile && clips.length > 1) {
    for (let i = 1; i < clips.length; i++) {
      args.push('-i', sfxFile)
      sfxInputs.push(nextInput++)
    }
  }

  // One input per spoken line. They are already made and sitting in data/voice - the page
  // had to have them to play the preview and to find out how long each one runs.
  const voiceInputs = []
  spokenLines.forEach((line) => {
    args.push('-i', line.file)
    voiceInputs.push(nextInput++)
  })

  // One input per meme stinger. They are files on the disk, fetched once and kept, so this
  // costs nothing at render time and nothing reaches the internet.
  const memeInputs = []
  memeHits.forEach((hit) => {
    args.push('-i', hit.file)
    memeInputs.push(nextInput++)
  })

  // The mark's own sound. One input, right at the top of the video.
  let openerSfxInput = null
  if (openerSfxFile && openerSeconds > 0) {
    args.push('-i', openerSfxFile)
    openerSfxInput = nextInput++
  }

  // The same sound when the mark is living in the cold open instead.
  let introSfxInput = null
  if (introSfxFile && head > 0) {
    args.push('-i', introSfxFile)
    introSfxInput = nextInput++
  }

  // The opening of the first clip again, so the replay has nothing visible to give it away.
  let loopInput = null
  let loopSilence = null
  if (loopBack > 0) {
    args.push('-i', path.join(MEDIA_DIR, path.basename(clips[0].file)))
    loopInput = nextInput++
    args.push('-f', 'lavfi', '-t', loopBack.toFixed(3),
      '-i', 'anullsrc=channel_layout=stereo:sample_rate=48000')
    loopSilence = nextInput++
  }

  const steps = []
  const joinInputs = []

  // --- the cold open ----------------------------------------------------------------
  // One segment in front of everything, built from the same first clip, scrambled. Then
  // the video starts from its own first frame, so the opening is seen twice: once
  // pixelated with the voice over it, once for real.
  if (head > 0) {
    const first = clips[0]
    const picture = []
    if (intro.background === 'black') {
      picture.push(`fps=${FPS}`, `scale=${WIDTH}:${HEIGHT}`, 'setsar=1')
    } else {
      // Where in that file to start, and how much of it is left after that point - the two
      // numbers the whole cold open is cut from.
      //
      // The page sends the end when it knows it, which it always does for a clip brought in
      // for the opening alone - that one is in no countdown, so there is nothing here to
      // look it up in. Falling back to the matching clip keeps an older page working.
      const behind = intro.from
        ? clips.find((c) => path.basename(String(c.file)) === intro.from.file) ?? first
        : first
      const from = intro.from ? intro.from.at : Number(behind.trimStart)
      const until = intro.from?.end ?? Number(behind.trimEnd)
      const clipLength = Math.max(0, until - from)
      if (intro.background === 'freeze') {
        // One frame, then held. A cold open on a frozen picture gives away nothing at all
        // about the clip, which is sometimes exactly what is wanted.
        picture.push(
          `trim=start=${from.toFixed(3)}:duration=${(1 / FPS).toFixed(3)}`,
          'setpts=PTS-STARTPTS',
          `fps=${FPS}`,
          `scale=${WIDTH}:${HEIGHT}:force_original_aspect_ratio=increase`,
          `crop=${WIDTH}:${HEIGHT}`,
          'setsar=1',
          `tpad=stop_mode=clone:stop_duration=${head.toFixed(3)}`,
        )
      } else {
        const shown = Math.min(head, clipLength)
        picture.push(
          `trim=start=${from.toFixed(3)}:end=${(from + shown).toFixed(3)}`,
          'setpts=PTS-STARTPTS',
          `fps=${FPS}`,
          `scale=${WIDTH}:${HEIGHT}:force_original_aspect_ratio=increase`,
          `crop=${WIDTH}:${HEIGHT}`,
          'setsar=1',
        )
        // A clip shorter than the intro simply holds on its last frame rather than
        // running out and leaving the voice talking over nothing.
        if (shown < head - 0.01) {
          picture.push(`tpad=stop_mode=clone:stop_duration=${(head - shown).toFixed(3)}`)
        }
      }
    }

    // The scramble: squashed down to a few blocks and blown straight back up with the
    // smoothing off, which is all a mosaic is. src/lib/overlay.ts does the identical sum
    // on a canvas for the preview.
    //
    // The way DOWN averages (`area`) and only the way back up is `neighbor`. Squashing with
    // neighbor as well samples one pixel per block instead of averaging what is in it, which
    // leaves fine detail - a crowd, a caption, a checkerboard - as legible as it started, and
    // is not what a browser canvas does either. Averaging is what makes a block a block.
    //
    // Unless the scramble is off, that is - which is what a clip brought in for the opening
    // alone wants. That footage is seen here and nowhere else, so there is nothing to give
    // away by showing it, and scrambling it would only waste it. src/lib/overlay.ts has the
    // same pair of ways to draw it, for the preview.
    if (intro.scramble) {
      picture.push(
        `scale=${intro.small.w}:${intro.small.h}:flags=area`,
        `scale=${WIDTH}:${HEIGHT}:flags=neighbor`,
      )
    }
    picture.push(
      'setsar=1',
      `trim=0:${head.toFixed(3)}`,
      'setpts=PTS-STARTPTS',
      'format=yuv420p',
    )
    steps.push(`[${introSource}:v]${picture.join(',')}[introBase]`)

    // The title over it, then the words and the mark on top of that - the same order the
    // page draws them in.
    steps.push(
      `[introBase][${introWriting}:v]overlay=0:0:eof_action=repeat,format=yuv420p[introTitled]`,
    )
    if (introFrames != null) {
      steps.push(
        `[introTitled][${introFrames}:v]overlay=0:0:eof_action=pass,format=yuv420p[vIntro]`,
      )
    } else {
      steps.push('[introTitled]null[vIntro]')
    }

    steps.push(
      `[${introSilence}:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,` +
      `apad,atrim=0:${head.toFixed(3)},asetpts=PTS-STARTPTS[aIntro]`,
    )
    joinInputs.push('[vIntro][aIntro]')
  }

  clips.forEach((clip, i) => {
    const start = Number(clip.trimStart).toFixed(3)
    const end = Number(clip.trimEnd).toFixed(3)
    const length = lengths[i]
    const overlayIndex = clips.length + i
    const push = motionFor(clip, i, plan.motion)
    const amount = clamp(plan.motion?.amount, 0, MAX_PUSH)

    const picture = [
      `trim=start=${start}:end=${end}`,
      'setpts=PTS-STARTPTS',
      `fps=${FPS}`,
    ]

    // Burned-in subtitles are hidden BEFORE anything else moves the picture, on the frame
    // exactly as it will be seen - which is the frame the band was dragged over. Any push
    // then carries the patch along with the writing underneath it.
    let source = `${i}:v`
    const hiding = coverGraph(clip.subs, `fit${i}`, `clean${i}`, `s${i}`)
    if (hiding) {
      picture.push(
        `scale=${WIDTH}:${HEIGHT}:force_original_aspect_ratio=increase`,
        `crop=${WIDTH}:${HEIGHT}`,
        'setsar=1',
      )
      steps.push(`[${source}]${picture.join(',')}[fit${i}]`)
      steps.push(...hiding)
      picture.length = 0
      source = `clean${i}`
    }

    if (push === 'none') {
      // Already framed if the writing was patched out - doing it twice costs a resample.
      if (!hiding) {
        picture.push(
          `scale=${WIDTH}:${HEIGHT}:force_original_aspect_ratio=increase`,
          `crop=${WIDTH}:${HEIGHT}`,
        )
      }
    } else {
      // Scale up first, then creep across the bigger picture and hand back a normal frame.
      const preW = Math.round(WIDTH * PRESCALE)
      const preH = Math.round(HEIGHT * PRESCALE)
      const frames = Math.max(1, Math.round(length * FPS) - 1)
      const z = push === 'in'
        ? `1+${amount.toFixed(4)}*on/${frames}`
        : `1+${amount.toFixed(4)}-${amount.toFixed(4)}*on/${frames}`
      picture.push(
        `scale=${preW}:${preH}:force_original_aspect_ratio=increase`,
        `crop=${preW}:${preH}`,
        `zoompan=z='${z}':d=1:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=${WIDTH}x${HEIGHT}:fps=${FPS}`,
      )
    }
    picture.push('setsar=1')

    // Still coming out of the zoom-out break before this clip.
    if (i > 0 && gap.kind === 'zoomout') {
      picture.push(...zoomSettle(length))
    }

    // Coming up out of the last fade-to-black.
    if (i > 0 && gap.kind === 'fade') {
      picture.push(`fade=t=in:st=0:d=${Math.min(gap.seconds, FADE_IN_MAX).toFixed(3)}`)
    }

    // The break after this clip: either black frames added on, or the last frame held.
    if (gapAfter[i] > 0) {
      picture.push(gap.kind === 'black'
        ? `tpad=stop_mode=add:stop_duration=${gapAfter[i].toFixed(3)}:color=black`
        : `tpad=stop_mode=clone:stop_duration=${gapAfter[i].toFixed(3)}`)
      if (gap.kind === 'fade') {
        picture.push(`fade=t=out:st=${length.toFixed(3)}:d=${gapAfter[i].toFixed(3)}`)
      }
      // A zoom break moves the held frame itself. It is a second pass over the finished
      // picture, so it stacks with whatever push the clip already had.
      if (gap.kind === 'zoomin' || gap.kind === 'zoomout') {
        picture.push(...zoomBreak(gap.kind, length, gapAfter[i]))
      }
    }

    // Holding on the very last moment, so the payoff has time to land.
    if (holdAfter[i] > 0) {
      picture.push(`tpad=stop_mode=clone:stop_duration=${holdAfter[i].toFixed(3)}`)
    }

    if (gap.kind === 'zoomout') {
      picture.push(...zoomBlur(i, length, gapAfter[i], i > 0))
    }
    picture.push('format=yuv420p')

    steps.push(`[${source}]${picture.join(',')}[base${i}]`)

    // The opening mark goes on the first clip only, UNDER the writing - it marks the
    // picture, and a title is not something to put an arrow through. `enable` is what
    // takes it away again while the clip carries on.
    let over = `base${i}`
    if (i === 0 && openerInput != null) {
      // A still has to be told to REPEAT, or it would be over after a single frame. A run of
      // pictures has to be told the opposite - when it runs out, let the clip carry on by
      // itself - or its last frame would stick there for the rest of the clip.
      const atEnd = openerPattern ? 'pass' : 'repeat'
      steps.push(
        `[base0][${openerInput}:v]overlay=0:0:` +
        `enable='lt(t,${openerSeconds.toFixed(3)})':eof_action=${atEnd},format=yuv420p[marked0]`,
      )
      over = 'marked0'
    }

    // The overlay is one still picture, so it simply repeats over the break and the hold.
    steps.push(`[${over}][${overlayIndex}:v]overlay=0:0:eof_action=repeat,format=yuv420p[v${i}]`)

    // Sound: cut, level it, then pad or trim so it is exactly as long as the picture.
    const total = segmentLength[i].toFixed(3)
    if (clip.hasAudio) {
      steps.push(
        `[${i}:a]atrim=start=${start}:end=${end},asetpts=PTS-STARTPTS,` +
        'aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,' +
        'loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000,' +
        `apad,atrim=0:${total},asetpts=PTS-STARTPTS[a${i}]`,
      )
    } else {
      steps.push(
        `[${silenceInputFor.get(i)}:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,` +
        `apad,atrim=0:${total},asetpts=PTS-STARTPTS[a${i}]`,
      )
    }

    joinInputs.push(`[v${i}][a${i}]`)
  })

  // The opening again on the end, silent, wearing the overlay it had the first time round.
  if (loopBack > 0) {
    const first = clips[0]
    const from = Number(first.trimStart).toFixed(3)
    const to = (Number(first.trimStart) + loopBack).toFixed(3)
    // The loop-back is the first clip again, so whatever was hidden on it the first time
    // has to be hidden here too - or the writing would flash back at the very end.
    const hidingLoop = coverGraph(first.subs, 'fitLoop', 'cleanLoop', 'sL')
    steps.push(
      `[${loopInput}:v]trim=start=${from}:end=${to},setpts=PTS-STARTPTS,fps=${FPS},` +
      `scale=${WIDTH}:${HEIGHT}:force_original_aspect_ratio=increase,` +
      `crop=${WIDTH}:${HEIGHT},setsar=1[fitLoop]`,
    )
    if (hidingLoop) steps.push(...hidingLoop)
    steps.push(`[${hidingLoop ? 'cleanLoop' : 'fitLoop'}]format=yuv420p[baseLoop]`)
    steps.push(`[baseLoop][${clips.length}:v]overlay=0:0:eof_action=repeat,format=yuv420p[vLoop]`)
    steps.push(
      `[${loopSilence}:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,` +
      `apad,atrim=0:${loopBack.toFixed(3)},asetpts=PTS-STARTPTS[aLoop]`,
    )
    joinInputs.push('[vLoop][aLoop]')
  }

  const segments = clips.length + (loopBack > 0 ? 1 : 0) + (head > 0 ? 1 : 0)
  steps.push(`${joinInputs.join('')}concat=n=${segments}:v=1:a=1[vout][aclips]`)

  // --- the mix ----------------------------------------------------------------
  // Everything is laid over the clip sound rather than replacing it, and amix is told
  // not to normalise, or adding a quiet stinger would duck the whole video under it.
  const totalSeconds =
    head + segmentLength.reduce((sum, len) => sum + len, 0) + loopBack

  // Everything the voice has to be heard over gets pulled down around each line. Doing it
  // by a written-out gain curve rather than a sidechain is what lets the preview duck in
  // exactly the same places, to exactly the same depth.
  const ducking = duckExpression(duckWindows(spokenLines), voice.duck)

  const mixInputs = []
  steps.push(
    `[aclips]volume=${sound.clipVolume.toFixed(3)}${ducking ? `,${ducking}` : ''}[aclipsv]`,
  )
  mixInputs.push('[aclipsv]')

  if (musicInput != null) {
    const fade = Math.min(sound.fadeOut, totalSeconds)
    const musicChain = [
      'aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo',
      `atrim=0:${totalSeconds.toFixed(3)}`,
      'asetpts=PTS-STARTPTS',
      `volume=${sound.musicVolume.toFixed(3)}`,
    ]
    if (ducking) musicChain.push(ducking)
    if (fade > 0.05) {
      musicChain.push(`afade=t=out:st=${(totalSeconds - fade).toFixed(3)}:d=${fade.toFixed(3)}`)
    }
    steps.push(`[${musicInput}:a]${musicChain.join(',')}[amusic]`)
    mixInputs.push('[amusic]')
  }

  // A stinger fires the moment the new picture appears, which is after any break, not
  // before it - that is the beat a viewer actually reads as the cut.
  sfxInputs.forEach((input, n) => {
    const clipIndex = n + 1
    let at = head
    for (let i = 0; i < clipIndex; i++) at += segmentLength[i]
    steps.push(
      `[${input}:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,` +
      `volume=${sound.sfxVolume.toFixed(3)},adelay=${Math.round(at * 1000)}:all=1[sfx${n}]`,
    )
    mixInputs.push(`[sfx${n}]`)
  })

  // The lines themselves, each held back to the moment the page put it at. They are NOT
  // ducked, obviously - they are what everything else is getting out of the way for.
  voiceInputs.forEach((input, n) => {
    const line = spokenLines[n]
    const delay = Math.round(line.at * 1000)
    steps.push(
      `[${input}:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,` +
      `volume=${line.volume.toFixed(3)}` +
      `${delay > 0 ? `,adelay=${delay}:all=1` : ''}[say${n}]`,
    )
    mixInputs.push(`[say${n}]`)
  })

  // The stingers, each held back to the beat the page put it on. They are NOT ducked and
  // they do not duck anything: a meme sound is meant to land ON TOP of the music and the
  // clip, which is the whole reason it reads as an edit rather than as part of the footage.
  memeInputs.forEach((input, n) => {
    const hit = memeHits[n]
    const delay = Math.round(hit.at * 1000)
    steps.push(
      `[${input}:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,` +
      `volume=${hit.volume.toFixed(3)}` +
      `${delay > 0 ? `,adelay=${delay}:all=1` : ''}[meme${n}]`,
    )
    mixInputs.push(`[meme${n}]`)
  })

  // The mark lands at the very start of the intro, which is the very start of the video.
  if (introSfxInput != null) {
    steps.push(
      `[${introSfxInput}:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,` +
      `volume=${intro.soundVolume.toFixed(3)}[aintrosfx]`,
    )
    mixInputs.push('[aintrosfx]')
  }

  // The mark lands at the very start of the video, so this one needs no delay at all.
  if (openerSfxInput != null) {
    steps.push(
      `[${openerSfxInput}:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,` +
      `volume=${openerSound.volume.toFixed(3)}[aopener]`,
    )
    mixInputs.push('[aopener]')
  }

  if (mixInputs.length > 1) {
    steps.push(
      `${mixInputs.join('')}amix=inputs=${mixInputs.length}:duration=first:dropout_transition=0:normalize=0,` +
      `alimiter=limit=0.95,atrim=0:${totalSeconds.toFixed(3)},asetpts=PTS-STARTPTS[aout]`,
    )
  } else {
    steps.push('[aclipsv]anull[aout]')
  }

  args.push(
    '-filter_complex', steps.join(';'),
    '-map', '[vout]',
    '-map', '[aout]',
    '-c:v', 'libx264',
    '-preset', 'medium',
    '-crf', '20',
    '-profile:v', 'high',
    '-level', '4.1',
    '-pix_fmt', 'yuv420p',
    '-r', String(FPS),
    '-c:a', 'aac',
    '-b:a', '192k',
    '-ar', '48000',
    '-movflags', '+faststart',
    '-progress', 'pipe:1',
    '-nostats',
    outFile,
  )

  return { args, totalSeconds }
}

/**
 * Start a render. Calls onProgress with 0-100 as it goes.
 * Returns { promise, cancel }.
 */
export function startRender(request, onProgress) {
  const { clips, overlays, opener, title, music, style } = request
  ensureFolders()
  validate(clips, music)

  const { ffmpegPath } = findFfmpeg()
  if (!ffmpegPath) throw new Error('NO_FFMPEG')

  const gap = readGap(style?.gap)
  const intro = readIntro(request.intro)
  // The cold open can be told to show a file that is not one of the clips at all - a clip
  // brought in for the opening alone. If that file has gone, the opening quietly falls back
  // to the first clip instead of losing the user a whole render over three seconds.
  if (intro.from && !existsSync(path.join(MEDIA_DIR, intro.from.file))) intro.from = null
  const ending = readEnding(style?.ending)
  const sound = readSound(style?.sound)
  const voice = readVoice(request.voice)

  const workDir = path.join(TMP_DIR, randomUUID())
  mkdirSync(workDir, { recursive: true })

  // Save the see-through overlay pictures the page drew for us.
  const overlayFiles = clips.map((_, i) => {
    const data = String(overlays[i] || '').replace(/^data:image\/png;base64,/, '')
    const file = path.join(workDir, `overlay-${i}.png`)
    writeFileSync(file, Buffer.from(data, 'base64'))
    return file
  })

  // The opening ring or arrow, drawn on its own by the page: ONE still picture if it simply
  // sits there, or a run of them - one per frame of the video - if it springs in.
  const savePng = (data, file) => {
    const raw = String(data).replace(/^data:image\/png;base64,/, '')
    writeFileSync(file, Buffer.from(raw, 'base64'))
    return file
  }

  const firstLength = Number(clips[0]?.trimEnd) - Number(clips[0]?.trimStart)
  const sent = Array.isArray(opener?.frames) ? opener.frames : null
  const openerSeconds = (sent?.length || opener?.image)
    ? readOpenerSeconds(opener.seconds, firstLength)
    : 0
  const openerSound = readOpenerSound(opener)

  let openerFile = null
  let openerPattern = null
  if (openerSeconds > 0 && sent?.length) {
    // The mark can be cut short here by a first clip shorter than the page thought, so only
    // as many pictures are kept as there is video to put them on.
    const wanted = Math.max(1, Math.round(openerSeconds * FPS))
    sent.slice(0, wanted).forEach((frame, n) => {
      savePng(frame, path.join(workDir, `opener-${String(n).padStart(4, '0')}.png`))
    })
    openerPattern = path.join(workDir, 'opener-%04d.png')
  } else if (openerSeconds > 0) {
    openerFile = savePng(opener.image, path.join(workDir, 'opener.png'))
  }

  // The cold open's two layers, drawn by the page exactly as the overlays were: one still
  // picture for the title, and a run of them for the words being said and the mark
  // arriving. A run is optional - an intro with no hook written and no mark has nothing
  // on it that moves.
  let introWritingFile = null
  let introPattern = null
  if (intro.seconds > 0 && request.intro?.writing) {
    introWritingFile = savePng(request.intro.writing, path.join(workDir, 'intro-writing.png'))
    const moving = Array.isArray(request.intro.frames) ? request.intro.frames : []
    if (moving.length) {
      const wanted = Math.max(1, Math.round(intro.seconds * FPS))
      moving.slice(0, wanted).forEach((frame, n) => {
        savePng(frame, path.join(workDir, `intro-${String(n).padStart(4, '0')}.png`))
      })
      introPattern = path.join(workDir, 'intro-%04d.png')
    }
  } else {
    // Nothing drawn for it means there is no intro to make, whatever was asked for.
    intro.seconds = 0
  }

  const outFile = path.join(OUTPUT_DIR, `${slug(title)}-${stamp()}.mp4`)
  const musicFile = music?.file ? path.join(MUSIC_DIR, path.basename(String(music.file))) : null

  let child = null
  let cancelled = false

  const promise = (async () => {
    // The cut sound is made by ffmpeg the first time it is ever asked for, so this is
    // the one step that can happen before the render proper starts.
    const sfxFile = sound.sfx === 'none' ? null : await ensureSfx(sound.sfx)
    const openerSfxFile = openerSeconds > 0 && openerSound.sound !== 'none'
      ? await ensureSfx(openerSound.sound)
      : null
    const introSfxFile = intro.seconds > 0 && intro.sound !== 'none'
      ? await ensureSfx(intro.sound)
      : null

    // The spoken lines. Almost always already on disk - the page had to make them to play
    // the preview - so this normally costs nothing. A line that will not speak is dropped
    // rather than thrown: a whole video is not worth losing over one line of wording.
    const spokenLines = voice.lines.length ? await ensureLines(voice.lines) : []
    // The meme stingers. Same bargain as the lines: one whose sound is not on the computer
    // is dropped rather than thrown, because a whole video is not worth losing over a boom.
    const memeHits = await readyMemes(request.memes)
    if (cancelled) throw new Error('CANCELLED')

    const { args, totalSeconds } = buildCommand(
      {
        clips, overlayFiles, openerFile, openerPattern, openerSeconds,
        openerSound, openerSfxFile,
        intro, introWritingFile, introPattern, introSfxFile,
        gap, ending, sound, musicFile, sfxFile, motion: style?.motion,
        voice, spokenLines, memeHits,
      },
      outFile,
    )

    child = spawn(ffmpegPath, args, { windowsHide: true })
    const errorLines = []

    child.stdout.on('data', (chunk) => {
      for (const line of String(chunk).split('\n')) {
        const match = /^out_time_us=(\d+)/.exec(line.trim())
        if (match) {
          const doneSeconds = Number(match[1]) / 1_000_000
          const pct = Math.max(0, Math.min(99, Math.round((doneSeconds / totalSeconds) * 100)))
          onProgress(pct)
        }
      }
    })
    child.stderr.on('data', (chunk) => {
      errorLines.push(String(chunk))
      if (errorLines.length > 40) errorLines.shift()
    })

    return new Promise((resolve, reject) => {
      child.on('error', () => reject(new Error('NO_FFMPEG')))
      child.on('close', (code, signal) => {
        if (signal || cancelled) return reject(new Error('CANCELLED'))
        if (code === 0 && existsSync(outFile)) {
          onProgress(100)
          resolve(outFile)
        } else {
          console.error('[render] ffmpeg said:\n' + errorLines.join(''))
          reject(new Error('RENDER_FAILED'))
        }
      })
    })
  })().finally(() => {
    try { rmSync(workDir, { recursive: true, force: true }) } catch { /* tidy-up only */ }
  })

  return {
    promise,
    cancel: () => {
      cancelled = true
      if (child) child.kill()
    },
  }
}
