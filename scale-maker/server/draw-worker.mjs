// Draws the picture of one video with Remotion. Run by render.js as its own process,
// never imported: see the note on `linkedRoot()` there for why.
//
//   node --preserve-symlinks --preserve-symlinks-main <link>/server/draw-worker.mjs <job.json>
//
// It reports on stdout, one JSON object per line: { phase, progress } while it works, then
// { ok: true } or { failed: "CODE" }.
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { bundle } from '@remotion/bundler'
import { ensureBrowser, renderMedia, selectComposition } from '@remotion/renderer'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const say = (o) => process.stdout.write(JSON.stringify(o) + '\n')
const job = JSON.parse(readFileSync(process.argv[2], 'utf8'))
// WebGL in the headless browser needs ANGLE. Only asked for when there is 3D in the video,
// so a video of flat shapes is drawn exactly as it always was.
const threeD = [...(job.inputProps?.things ?? []), ...(job.inputProps?.part2?.things ?? []), ...(job.inputProps?.split?.things ?? []), ...(job.inputProps?.parts ?? []).flatMap((q) => q.things)].some((t) => t.shape === 'sphere3d' || t.shape === 'star3d' || t.shape === 'blackhole' || t.shape === 'storm' || t.shape === 'ring' || t.shape === 'cosmic' || t.shape === 'micro')
  || job.inputProps?.zoomFrom?.shape === 'sphere3d'
const chromiumOptions = threeD ? { gl: 'angle' } : {}

let stage = 'BROWSER_DOWNLOAD'
try {
  // 1. The drawing browser. Downloaded ONCE (about 100 MB), the first time a video is made.
  say({ phase: 'Checking the video drawer', progress: 0 })
  await ensureBrowser({
    onBrowserDownload: () => {
      say({ phase: 'One-time download of the video drawer (about 100 MB)', progress: 0 })
      return {
        version: null,
        // Some versions count 0-1 and some 0-100.
        onProgress: ({ percent }) => say({ progress: 0.05 * Math.min(1, percent > 1 ? percent / 100 : percent) }),
      }
    },
  })

  // 2. Package the scene. symlinks: false keeps webpack on the link's own path.
  stage = 'DRAW_FAILED'
  say({ phase: 'Preparing the scene', progress: 0.05 })
  const serveUrl = await bundle({
    entryPoint: path.join(ROOT, 'src', 'video', 'index.ts'),
    rootDir: ROOT,
    webpackOverride: (c) => ({ ...c, resolve: { ...c.resolve, symlinks: false } }),
  })
  const composition = await selectComposition({ serveUrl, id: 'ScaleVideo', inputProps: job.inputProps, chromiumOptions })

  // 3. Every frame, silent: the sound is ffmpeg's job, afterwards.
  say({ phase: 'Drawing the frames', progress: 0.08 })
  let last = 0
  await renderMedia({
    composition,
    serveUrl,
    inputProps: job.inputProps,
    chromiumOptions,
    timeoutInMilliseconds: 120000,
    codec: 'h264',
    pixelFormat: 'yuv420p',
    crf: 18,
    muted: true,
    outputLocation: job.output,
    overwrite: true,
    onProgress: ({ progress }) => {
      // Once a percent is plenty - the page asks less often than that anyway.
      if (progress - last >= 0.01 || progress === 1) {
        last = progress
        say({ progress: 0.08 + 0.84 * progress })
      }
    },
  })
  say({ ok: true })
  process.exit(0)
} catch (e) {
  console.error(e)
  say({ failed: stage })
  process.exit(1)
}
