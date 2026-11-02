// OPTIONAL: what is said, and when - ffmpeg's own whisper filter, which only needs a
// model file in video-analyser/models/. Without one, everything else still runs.
import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { run } from './tools.mjs'

export const MODELS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'models')
export const MODEL_HELP =
  'To get speech (where someone talks, and what they say), download one speech model file (~140 MB, nothing is installed):\n' +
  '    curl -L --create-dirs -o models/ggml-base.bin https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.bin\n' +
  '(run it inside the video-analyser folder)'

/** The model to use: the biggest ggml-*.bin in models/, or null. */
export function findModel() {
  if (!existsSync(MODELS)) return null
  const files = readdirSync(MODELS).filter((f) => /^ggml-.*\.bin$/i.test(f))
  if (!files.length) return null
  const order = ['large', 'medium', 'small', 'base', 'tiny']
  files.sort((a, b) => order.findIndex((o) => a.includes(o)) - order.findIndex((o) => b.includes(o)))
  return files[0]
}

function srtTime(s) {
  const m = s.trim().match(/(\d+):(\d+):(\d+)[,.](\d+)/)
  return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4]) / 1000 : null
}

function parseSrt(text) {
  const out = []
  for (const block of text.replace(/\r/g, '').split(/\n\s*\n/)) {
    const lines = block.split('\n').filter(Boolean)
    const at = lines.findIndex((l) => l.includes('-->'))
    if (at < 0) continue
    const [a, b] = lines[at].split('-->')
    const words = lines.slice(at + 1).join(' ').trim()
    if (words) out.push({ start: srtTime(a), end: srtTime(b), text: words })
  }
  return out
}

/** { available, segments } - available:false carries the reason. Never throws. */
export async function transcribe({ tools, input, out, start = 0 }) {
  const model = findModel()
  if (!model) return { available: false, reason: 'no speech model in video-analyser/models/' }
  // use_gpu=false: on this PC (RX 7600) the GPU path ran the first 10 s and then wrote an EMPTY file with
  // no error at all (2026-11-02); on the CPU the base model transcribes fine.
  // ffmpeg runs IN the output folder so the filter gets bare relative names: a full
  // path would need its ":" and "\" escaped inside the filter graph.
  const rel = path.relative(out, path.join(MODELS, model)).split(path.sep).join('/')
  const srt = 'speech-raw.srt'
  const r = await run(
    tools.ffmpeg,
    ['-hide_banner', '-nostats', '-v', 'error', '-i', input, '-map', '0:a:0', '-af', `aresample=16000,aformat=channel_layouts=mono,whisper=model=${rel}:language=auto:queue=20:use_gpu=false:destination=${srt}:format=srt`, '-f', 'null', '-'],
    { cwd: out },
  )
  const file = path.join(out, srt)
  if (r.code !== 0 || !existsSync(file)) {
    return { available: false, reason: `the speech model ${model} did not run: ${r.stderr.trim().split(/\r?\n/).pop() || 'no output'}` }
  }
  const segments = parseSrt(readFileSync(file, 'utf8')).map((s) => ({ ...s, start: s.start + start, end: s.end + start }))
  rmSync(file, { force: true })
  return { available: true, model, segments }
}
