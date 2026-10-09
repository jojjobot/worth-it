// npm run analyse -- input/whatever.mp4
// Reads ONLY from input/, writes ONLY to output/<filename>/.
import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { findFfmpeg, FFMPEG_HELP } from './lib/tools.mjs'
import { metadataStage } from './lib/stages/metadata.mjs'
import { cutsStage } from './lib/stages/cuts.mjs'
import { contactStage } from './lib/stages/contact.mjs'
import { waveformStage } from './lib/stages/waveform.mjs'
import { audioStage } from './lib/stages/audio.mjs'
import { textStage } from './lib/stages/text.mjs'
import { reportStage } from './lib/stages/report.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const INPUT = path.join(HERE, 'input')
const OUTPUT = path.join(HERE, 'output')

function stop(message) {
  console.error('\n' + message.trim() + '\n')
  process.exit(1)
}

/** The video named on the command line, refused unless it really lives in input/. */
function pickInput(arg) {
  if (!arg) stop('Name a video in the input folder, like this:\n    npm run analyse -- input/whatever.mp4')
  // "whatever.mp4" alone is taken to mean input/whatever.mp4.
  const candidates = [path.resolve(process.cwd(), arg), path.resolve(HERE, arg), path.join(INPUT, arg)]
  const file = candidates.find((p) => existsSync(p) && statSync(p).isFile())
  if (!file) stop(`Could not find "${arg}". Put the video in the input folder:\n    ${INPUT}`)
  const rel = path.relative(INPUT, file)
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    stop(`"${arg}" is not inside the input folder. Copy it into\n    ${INPUT}\nand run it from there.`)
  }
  return file
}

const STAGES = [
  ['Metadata + first frame', metadataStage],
  ['Cuts', cutsStage],
  ['Contact sheet', contactStage],
  ['Waveform', waveformStage],
  ['Audio', audioStage],
  ['On-screen text', textStage],
  ['Report', reportStage],
]

async function main() {
  const input = pickInput(process.argv[2])
  const tools = findFfmpeg()
  if (!tools) stop(FFMPEG_HELP)

  const name = path.parse(input).name
  const out = path.join(OUTPUT, name)
  mkdirSync(out, { recursive: true })
  console.log(`\nAnalysing  ${path.basename(input)}\nWriting to output/${name}/\n`)

  // Every stage's findings, kept for the report (stage 7) to read.
  const analysis = { analysedAt: new Date().toISOString(), stages: {} }
  for (const [label, stage] of STAGES) {
    const started = Date.now()
    process.stdout.write(`- ${label}... `)
    try {
      const result = await stage({ tools, input, out, analysis })
      analysis.stages[stage.name] = { ok: true, ...result }
      console.log(`done (${((Date.now() - started) / 1000).toFixed(1)} s)`)
      for (const line of result.summary || []) console.log('    ' + line)
    } catch (err) {
      analysis.stages[stage.name] = { ok: false, error: err.message }
      console.log('FAILED\n    ' + err.message.replace(/\n/g, '\n    '))
    }
  }
  writeFileSync(path.join(out, 'analysis.json'), JSON.stringify(analysis, null, 2))
  console.log(`\nFinished. Everything is in:\n    ${out}\n`)
}

main().catch((err) => stop(err.message))
