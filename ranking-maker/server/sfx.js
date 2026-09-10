// The little sound on every cut.
//
// There are no sound files shipped with the app - ffmpeg MAKES each one from scratch the
// first time it is asked for, and the result is kept in data/sfx. The page then plays that
// very same file in the preview, which is the only way the preview can honestly claim to
// sound like the export.
import { spawn } from 'node:child_process'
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
}

export const SFX_NAMES = Object.keys(RECIPES)

export const isSfxName = (name) => Object.hasOwn(RECIPES, String(name))

export function sfxPath(name) {
  return path.join(SFX_DIR, `${path.basename(String(name))}.wav`)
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
