// The little sounds: one on every cut, and one as the opening mark springs in.
//
// There are no sound files shipped with the app - ffmpeg MAKES each one from scratch the
// first time it is asked for, and the result is kept in data/sfx. The page then plays that
// very same file in the preview, which is the only way the preview can honestly claim to
// sound like the export.
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, statSync } from 'node:fs'
import path from 'node:path'

import { findFfmpeg } from './ffmpeg.js'
import { SFX_DIR, ensureFolders } from './paths.js'

/**
 * Each one is a source to generate and a chain to shape it with.
 * Kept short and punchy - a stinger that outlasts the cut is worse than none at all.
 */
const RECIPES = {
  whoosh: {
    source: 'anoisesrc=d=0.45:c=brown:a=0.9:r=48000',
    shape: 'bandpass=f=1100:width_type=o:w=2.4,afade=t=in:st=0:d=0.16:curve=exp,afade=t=out:st=0.16:d=0.29,volume=3',
  },
  ding: {
    source: 'sine=f=1568:d=0.6:r=48000',
    shape: 'afade=t=out:st=0.02:d=0.58:curve=exp,volume=0.55',
  },
  pop: {
    source: 'sine=f=660:d=0.16:r=48000',
    shape: 'afade=t=out:st=0.01:d=0.15:curve=exp,volume=0.8',
  },
  thud: {
    source: 'sine=f=72:d=0.5:r=48000',
    shape: 'afade=t=out:st=0.02:d=0.48:curve=exp,volume=2',
  },

  // --- and the ones for the opening mark ---------------------------------------
  // A different job from a cut stinger: this one has to read as something ARRIVING, so
  // each of these GOES somewhere over its half-second rather than just hitting once.

  // Noise swept upwards - the bandpass is walked up by asendcmd, because a biquad cannot
  // take an expression any more than gblur can. Semicolons only inside the quotes: a comma
  // in there would be read as the end of the filter.
  'swoosh-up': {
    source: 'anoisesrc=d=0.5:c=pink:a=0.85:r=48000',
    shape:
      "asendcmd=c='0 bandpass@s frequency 380; 0.08 bandpass@s frequency 700; "
      + "0.16 bandpass@s frequency 1200; 0.24 bandpass@s frequency 1900; "
      + "0.32 bandpass@s frequency 2800; 0.4 bandpass@s frequency 3600',"
      + 'bandpass@s=f=380:width_type=o:w=2,'
      + 'afade=t=in:st=0:d=0.28:curve=exp,afade=t=out:st=0.34:d=0.16,volume=4',
  },
  // A blip that bends UP as it lands, which is what makes it sound like a thing arriving
  // rather than a thing being hit.
  'pop-in': {
    source: "aevalsrc='0.85*sin(2*PI*(420+520*t/0.2)*t)':d=0.2:s=48000",
    shape: 'afade=t=out:st=0.05:d=0.15:curve=exp,volume=0.95',
  },
  // A high bell with a shimmer on it. Quiet on purpose - it is a glint, not an alarm.
  sparkle: {
    source: 'sine=f=2093:d=0.55:r=48000',
    shape: 'tremolo=f=22:d=0.7,afade=t=out:st=0.02:d=0.5:curve=exp,volume=4.5',
  },
}

/** The ones offered for a cut. */
export const SFX_NAMES = ['whoosh', 'ding', 'pop', 'thud']
/** The ones offered for the opening mark. */
export const OPENER_SFX_NAMES = ['swoosh-up', 'pop-in', 'sparkle']

/** Anything this app can make - which is what the page is allowed to ask for by name. */
export const isSfxName = (name) => Object.hasOwn(RECIPES, String(name))
export const isCutSfxName = (name) => SFX_NAMES.includes(String(name))
export const isOpenerSfxName = (name) => OPENER_SFX_NAMES.includes(String(name))

/**
 * Where a sound is kept - named after the RECIPE as well as the sound, so that changing how
 * one is made cannot leave the old one cached on somebody's computer for ever. The name the
 * page asks for never changes; only the file behind it does.
 */
export function sfxPath(name) {
  const key = String(name)
  if (!isSfxName(key)) throw new Error('UNKNOWN_SOUND')
  const { source, shape } = RECIPES[key]
  const tag = createHash('sha1').update(`${source}|${shape}`).digest('hex').slice(0, 8)
  return path.join(SFX_DIR, `${path.basename(key)}-${tag}.wav`)
}

/**
 * Make sure the sound exists on disk, and hand back where it is.
 * Already there and not empty? Then there is nothing to do.
 */
export async function ensureSfx(name) {
  if (!isSfxName(name)) throw new Error('UNKNOWN_SOUND')
  ensureFolders()

  const file = sfxPath(name)
  if (existsSync(file) && statSync(file).size > 1000) return file

  const { ffmpegPath } = findFfmpeg()
  if (!ffmpegPath) throw new Error('NO_FFMPEG')

  const { source, shape } = RECIPES[name]
  const args = [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'lavfi', '-i', source,
    '-af', shape,
    '-ac', '2', '-ar', '48000', '-c:a', 'pcm_s16le',
    file,
  ]

  await new Promise((resolve, reject) => {
    const child = spawn(ffmpegPath, args, { windowsHide: true })
    child.on('error', () => reject(new Error('NO_FFMPEG')))
    child.on('close', (code) => (code === 0 ? resolve() : reject(new Error('SOUND_FAILED'))))
  })

  if (!existsSync(file)) throw new Error('SOUND_FAILED')
  return file
}
