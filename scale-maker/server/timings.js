// How long a render takes, so the page can say so BEFORE the button is pressed. Two kinds -
// flat shapes, and videos with 3D planets (WebGL is far slower per frame) - each as
// "packaging the scene" plus "seconds per frame". Starts from numbers measured on
// 2026-09-26 and then follows this machine's own renders.
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const FILE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'timings.json')

// Measured 2026-09-26 on the user's machine: five 3D planets, 240 frames drawn in 18.6 s after
// 11.6 s of packaging. Flat: a 12 s video in ~19 s all told.
const MEASURED = {
  flat: { prep: 8, perFrame: 0.03, samples: 0 },
  threeD: { prep: 12, perFrame: 0.078, samples: 0 },
}

export function loadTimings() {
  try {
    const saved = JSON.parse(readFileSync(FILE, 'utf8'))
    return { flat: { ...MEASURED.flat, ...saved.flat }, threeD: { ...MEASURED.threeD, ...saved.threeD } }
  } catch {
    return structuredClone(MEASURED)
  }
}

/**
 * One finished render. Blended half-and-half with what was known, so one odd render (the
 * machine busy with something else) moves the estimate but does not take it over.
 * `prep` is left out after a one-time browser download, which is not a normal render.
 */
export function remember(kind, { prep, perFrame }) {
  const all = loadTimings()
  const was = all[kind]
  const blend = (old, now) => (was.samples === 0 ? now : old * 0.5 + now * 0.5)
  all[kind] = {
    prep: prep == null ? was.prep : blend(was.prep, prep),
    perFrame: blend(was.perFrame, perFrame),
    samples: was.samples + 1,
  }
  try {
    writeFileSync(FILE + '.tmp', JSON.stringify(all, null, 2))
    renameSync(FILE + '.tmp', FILE)
  } catch { /* an estimate is not worth failing a render over */ }
}
