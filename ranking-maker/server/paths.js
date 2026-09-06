// Every folder the app uses, worked out from where this file lives.
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { mkdirSync } from 'node:fs'

const here = path.dirname(fileURLToPath(import.meta.url))

export const ROOT = path.resolve(here, '..')
export const MEDIA_DIR = path.join(ROOT, 'media')     // your imported clips
export const THUMB_DIR = path.join(MEDIA_DIR, 'thumbs')
export const DATA_DIR = path.join(ROOT, 'data')       // saved settings
export const OUTPUT_DIR = path.join(ROOT, 'output')   // finished videos
export const TMP_DIR = path.join(DATA_DIR, 'tmp')     // overlay images while rendering

export function ensureFolders() {
  for (const dir of [MEDIA_DIR, THUMB_DIR, DATA_DIR, OUTPUT_DIR, TMP_DIR]) {
    mkdirSync(dir, { recursive: true })
  }
}
