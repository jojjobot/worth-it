// Draws single FRAMES of a video as PNGs - for checking a change by eye without making a video (2026-10-30:
// the user previews and exports videos themselves; a still is how new drawing code is checked). Run by
// render.js `makeStills()` through the same junction as draw-worker.mjs, for the same reason.
//
//   node --preserve-symlinks --preserve-symlinks-main <link>/server/still-worker.mjs <job.json>
//
// job = { inputProps, frames: [n, ...], outDir }. Reports one JSON line: { ok: [files] } or { failed: message }.
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { bundle } from '@remotion/bundler'
import { ensureBrowser, renderStill, selectComposition } from '@remotion/renderer'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const job = JSON.parse(readFileSync(process.argv[2], 'utf8'))
const p = job.inputProps ?? {}
const threeD = [...(p.things ?? []), ...(p.part2?.things ?? []), ...(p.split?.things ?? []), ...(p.parts ?? []).flatMap((q) => q.things)].some((t) => t.shape === 'sphere3d' || t.shape === 'star3d' || t.shape === 'blackhole' || t.shape === 'storm' || t.shape === 'ring' || t.shape === 'cosmic' || t.shape === 'micro')
  || p.zoomFrom?.shape === 'sphere3d'
const chromiumOptions = threeD ? { gl: 'angle' } : {}

try {
  await ensureBrowser()
  const serveUrl = await bundle({
    entryPoint: path.join(ROOT, 'src', 'video', 'index.ts'),
    rootDir: ROOT,
    webpackOverride: (c) => ({ ...c, resolve: { ...c.resolve, symlinks: false } }),
  })
  const composition = await selectComposition({ serveUrl, id: 'ScaleVideo', inputProps: job.inputProps, chromiumOptions })
  const files = []
  for (const frame of job.frames) {
    const output = path.join(job.outDir, `frame-${String(frame).padStart(4, '0')}.png`)
    await renderStill({ composition, serveUrl, inputProps: job.inputProps, chromiumOptions, frame, output, overwrite: true, timeoutInMilliseconds: 120000 })
    files.push(output)
  }
  process.stdout.write(JSON.stringify({ ok: files }) + '\n')
  process.exit(0)
} catch (e) {
  console.error(e)
  process.stdout.write(JSON.stringify({ failed: String(e?.message ?? e) }) + '\n')
  process.exit(1)
}
