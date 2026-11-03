// Draws the IMPACT video (composition "ImpactVideo", src/lib/impact.ts): stills or the whole silent video.
// Run by scripts/impact.mjs through the same junction as draw-worker.mjs (webpack refuses the "!" in this folder).
//
//   node --preserve-symlinks --preserve-symlinks-main <link>/server/impact-worker.mjs <job.json>
//
// job = { inputProps, frames?: [n...], outDir?, output? }. One JSON line per progress step, then { ok } / { failed }.
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { bundle } from '@remotion/bundler'
import { ensureBrowser, renderMedia, renderStill, selectComposition } from '@remotion/renderer'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const job = JSON.parse(readFileSync(process.argv[2], 'utf8'))
const say = (o) => process.stdout.write(JSON.stringify(o) + '\n')
const chromiumOptions = { gl: 'angle' }

try {
  await ensureBrowser()
  say({ phase: 'Preparing the scene' })
  const serveUrl = await bundle({
    entryPoint: path.join(ROOT, 'src', 'video', 'index.ts'),
    rootDir: ROOT,
    webpackOverride: (c) => ({ ...c, resolve: { ...c.resolve, symlinks: false } }),
  })
  const composition = await selectComposition({ serveUrl, id: job.id ?? 'ImpactVideo', inputProps: job.inputProps, chromiumOptions })
  if (job.frames) {
    const files = []
    for (const frame of job.frames) {
      const output = path.join(job.outDir, `frame-${String(frame).padStart(4, '0')}.png`)
      await renderStill({ composition, serveUrl, inputProps: job.inputProps, chromiumOptions, frame, output, overwrite: true })
      files.push(output)
    }
    say({ ok: files })
  } else {
    let last = 0
    await renderMedia({
      composition, serveUrl, inputProps: job.inputProps, chromiumOptions,
      codec: 'h264', pixelFormat: 'yuv420p', crf: 18, muted: true, outputLocation: job.output, overwrite: true,
      onProgress: ({ progress }) => { if (progress - last >= 0.05 || progress === 1) { last = progress; say({ progress }) } },
    })
    say({ ok: [job.output] })
  }
  process.exit(0)
} catch (e) {
  console.error(e)
  say({ failed: String(e?.message ?? e) })
  process.exit(1)
}
