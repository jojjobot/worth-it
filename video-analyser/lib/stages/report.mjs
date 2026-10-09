// Stage 7: everything above in plain language (report.md). Reads what the other
// stages measured - it never measures anything itself, except the first frame's colours.
import { writeFileSync } from 'node:fs'
import path from 'node:path'
import { runBytes } from '../tools.mjs'
import { OCR_HELP } from './text.mjs'
import { MODEL_HELP } from '../speech.mjs'
import { HOOK_SECONDS } from './waveform.mjs'
import { t2, clock, mean } from '../stats.mjs'

const HOOK = 3 // "the first seconds" a viewer decides in

/** Brightness, colourfulness and the main colours of the first frame. */
async function firstFrameLook(tools, out) {
  const w = 36, h = 64
  const px = await runBytes(tools.ffmpeg, ['-v', 'error', '-i', path.join(out, 'frame-0000.png'), '-vf', `scale=${w}:${h}:flags=area`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], 'Reading the first frame')
  let luma = 0, sat = 0, dark = 0, light = 0
  const bins = new Map()
  const n = px.length / 3
  for (let i = 0; i < px.length; i += 3) {
    const [r, g, b] = [px[i], px[i + 1], px[i + 2]]
    const y = 0.2126 * r + 0.7152 * g + 0.0722 * b
    luma += y
    sat += Math.max(r, g, b) - Math.min(r, g, b)
    if (y < 25) dark++
    if (y > 230) light++
    const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5)
    const bin = bins.get(key) || { n: 0, r: 0, g: 0, b: 0 }
    bin.n++; bin.r += r; bin.g += g; bin.b += b
    bins.set(key, bin)
  }
  const hex = (v) => Math.round(v).toString(16).padStart(2, '0')
  const colours = [...bins.values()].sort((a, b) => b.n - a.n).slice(0, 5)
    .map((c) => ({ hex: `#${hex(c.r / c.n)}${hex(c.g / c.n)}${hex(c.b / c.n)}`, share: c.n / n }))
  return { brightness: luma / n / 255, colourful: sat / n / 255, darkShare: dark / n, lightShare: light / n, colours }
}

function word(v, steps) {
  return steps.find(([limit]) => v < limit)?.[1] ?? steps.at(-1)[1]
}

function missingSection(analysis) {
  const out = []
  const text = analysis.stages.textStage
  const audio = analysis.stages.audioStage
  if (text && !text.available) out.push(`- **text.txt** (on-screen text with times): tesseract is not installed. Install it once in PowerShell: \`${OCR_HELP}\``)
  if (audio?.speech?.missing) out.push(`- **speech.txt** (what is said, with times): ${MODEL_HELP.split('\n')[0].replace(/:$/, '.')} In the video-analyser folder: \`${MODEL_HELP.split('\n')[1].trim()}\``)
  if (audio && !audio.tempo) out.push('- **Tempo**: no steady beat was found, so none is reported. Not a missing program - the beat tracker is built in.')
  for (const [name, s] of Object.entries(analysis.stages)) if (!s.ok) out.push(`- Stage **${name}** FAILED: ${s.error}`)
  return out
}

export async function reportStage({ tools, out, analysis }) {
  const S = analysis.stages
  const meta = S.metadataStage.meta
  const cuts = S.cutsStage
  const sheet = S.contactStage
  const audio = S.audioStage
  const text = S.textStage
  const wave = S.waveformStage
  const d = meta.duration
  const look = await firstFrameLook(tools, out)
  const R = []

  R.push(`# ${meta.file}`)
  R.push('')
  R.push(`Analysed ${analysis.analysedAt.slice(0, 16).replace('T', ' ')}. Every number here was MEASURED from the file; where something is a guess it says so.`)
  R.push('')
  R.push('## At a glance')
  R.push('')
  R.push('| | |')
  R.push('|---|---|')
  R.push(`| Length | ${clock(d)} |`)
  R.push(`| Picture | ${meta.video.width} x ${meta.video.height}, ${meta.video.aspect.isExactly ? meta.video.aspect.nearest : `${meta.video.aspect.exact} (close to ${meta.video.aspect.nearest})`}, ${meta.video.fps ? meta.video.fps.toFixed(2).replace(/\.?0+$/, '') : '?'} fps${meta.video.variableFrameRate ? ' (variable)' : ''} |`)
  if (cuts) {
    R.push(`| Shots | ${cuts.cuts.length + 1} (${cuts.hardCuts} hard cuts, ${cuts.dissolves} dissolves/fades) - a new shot every ${t2(d / (cuts.cuts.length + 1))} s on average |`)
    R.push(`| **Longest stretch with no cut** | **${t2(cuts.longestNoCut.length)} s** (${t2(cuts.longestNoCut.start)} -> ${t2(cuts.longestNoCut.end)}) |`)
  }
  if (audio?.hasAudio) {
    R.push(`| Sound | ${audio.loudness.integrated} LUFS, ${audio.tempo ? `~${audio.tempo.bpm.toFixed(0)} BPM (estimated)` : 'no steady beat'}, ${audio.speech?.segments ? `speech ${audio.speech.segments.length} lines` : 'speech not measured'} |`)
    if (audio.alignment?.verdict) R.push(`| Cuts on the sound? | ${audio.alignment.verdict.split(':')[0]} (${audio.alignment.landed}/${audio.alignment.cuts}, chance ${(audio.alignment.chance * 100).toFixed(0)}%) |`)
  } else R.push('| Sound | none - silent video |')
  R.push('')

  R.push('## The first frame')
  R.push('')
  R.push('![first frame](frame-0000.png)')
  R.push('')
  R.push('This is what a viewer sees when they decide whether to swipe. Look at the picture itself; measured:')
  R.push('')
  R.push(`- **Brightness** ${(look.brightness * 100).toFixed(0)}% (${word(look.brightness, [[0.15, 'very dark'], [0.3, 'dark'], [0.55, 'medium'], [0.75, 'bright'], [2, 'very bright']])}); ${(look.darkShare * 100).toFixed(0)}% of it near-black, ${(look.lightShare * 100).toFixed(0)}% near-white.`)
  R.push(`- **Colour** ${word(look.colourful, [[0.08, 'almost black-and-white'], [0.2, 'muted'], [0.35, 'colourful'], [2, 'very saturated']])} (${(look.colourful * 100).toFixed(0)}%). Main colours: ${look.colours.map((c) => `${c.hex} ${(c.share * 100).toFixed(0)}%`).join(', ')}.`)
  if (meta.firstFrame.time > 0.001) R.push(`- It is shown at ${meta.firstFrame.time.toFixed(3)} s, not 0 - the file starts a little late.`)
  if (text?.available) R.push(`- **Text on it:** ${text.onFirstFrame ? `"${text.onFirstFrame}"` : 'none found'}`)
  else R.push('- **Text on it:** not read (no tesseract) - read it off the picture above.')
  const black = cuts?.blackStretches?.find((b) => b.start < 0.05)
  if (black) R.push(`- **It opens on BLACK** until ${t2(black.end)} s.`)
  R.push('')

  R.push(`## The first ${HOOK} seconds`)
  R.push('')
  const motion0 = cuts?.motion?.slice(0, 2).map((m) => m.motion) || []
  const early = cuts?.cuts.filter((c) => c.t < HOOK) || []
  R.push(`- **Cuts:** ${early.length ? early.map((c) => `${t2(c.t)} s (${c.kind})`).join(', ') : `none - the first shot holds until ${cuts?.firstCut != null ? t2(cuts.firstCut) + ' s' : 'the end'}`}.`)
  if (motion0.length) R.push(`- **Movement in the first second:** ${word(mean(motion0), [[0.002, 'almost still'], [0.01, 'gentle'], [0.03, 'clear movement'], [9, 'a lot of movement']])} (scene change ${mean(motion0).toFixed(3)} a frame).`)
  if (audio?.hasAudio) {
    R.push(`- **Sound starts** at ${audio.first ? t2(audio.first.t) + ' s' : '-'}${audio.first?.fadeIn ? `, fading in over ${t2(audio.first.rise)} s` : ', at full level'}; first strong hit at ${audio.firstStrongHit != null ? t2(audio.firstStrongHit) + ' s' : '-'}.`)
    const words = audio.speech?.segments?.[0]
    if (words) R.push(`- **First words** at ${t2(words.start)} s: "${words.text}"`)
  }
  const earlyText = text?.captions?.filter((c) => c.start < HOOK) || []
  if (earlyText.length) R.push(`- **Text:** ${earlyText.map((c) => `"${c.text}" (${t2(c.start)}-${t2(c.end)})`).join('; ')}`)
  if (wave?.hookFile) R.push(`- Zoomed sound picture of the opening: \`${wave.hookFile}\` (first ${HOOK_SECONDS} s).`)
  R.push('')

  if (cuts) {
    R.push('## Cuts and pacing')
    R.push('')
    const st = cuts.gapStats
    R.push(`${cuts.cuts.length} cuts${cuts.cuts.length ? `, first at ${t2(cuts.firstCut)} s` : ''}. Full list with the frame at each: \`cuts.txt\`, \`cut-frames/\`.`)
    R.push('')
    if (st.mean != null) R.push(`- Gap between cuts: mean ${t2(st.mean)} s, median ${t2(st.median)} s, shortest ${t2(st.min)} s, longest ${t2(st.max)} s.`)
    R.push(`- **Longest stretch with no cut: ${t2(cuts.longestNoCut.length)} s** (${t2(cuts.longestNoCut.start)} -> ${t2(cuts.longestNoCut.end)}).`)
    if (cuts.stillest && cuts.stillest.length >= 0.5) R.push(`- Longest stretch where the picture barely moves: ${t2(cuts.stillest.length)} s (${t2(cuts.stillest.start)} -> ${t2(cuts.stillest.end)}).`)
    const thirds = [0, 1, 2].map((k) => cuts.cuts.filter((c) => c.t >= (k * d) / 3 && c.t < ((k + 1) * d) / 3).length)
    R.push(`- Cuts by third of the video: start ${thirds[0]}, middle ${thirds[1]}, end ${thirds[2]}${thirds[0] > thirds[2] * 1.5 ? ' - it cuts fastest at the start' : thirds[2] > thirds[0] * 1.5 ? ' - it speeds up towards the end' : ''}.`)
    if (cuts.blackStretches?.length) R.push(`- Black screen: ${cuts.blackStretches.map((b) => `${t2(b.start)}-${t2(b.end)} s`).join(', ')}.`)
    if (cuts.flashes?.length) R.push(`- Flashes NOT counted as cuts (brightness jumps that keep the picture's shapes): ${cuts.flashes.map((f) => `${t2(f.t)} s`).join(', ')}.`)
    if (cuts.possibleDissolves?.length) R.push(`- Possible dissolves NOT counted (check them on the contact sheet): ${cuts.possibleDissolves.map((p) => `${t2(p.t)} s`).join(', ')}.`)
    R.push('')
  }

  if (sheet) {
    R.push('## The whole video at a glance')
    R.push('')
    R.push(`\`contact-sheet.png\`: ${sheet.tiles} frames, one every ${sheet.every} s${sheet.widened ? ` (widened from 0.5 s because the video is long)` : ''}, time in the corner. A **red** border = a hard cut since the tile before, **amber** = a dissolve or fade. The same tiles, bigger and easier to read: ${sheet.pages.map((p) => `\`${p.file}\` (${t2(p.from)}-${t2(p.to)} s)`).join(', ')}.`)
    R.push('')
  }

  if (audio?.hasAudio) {
    R.push('## Sound')
    R.push('')
    R.push(`- Starts ${audio.first ? `at ${t2(audio.first.t)} s ${audio.first.fadeIn ? `with a ${t2(audio.first.rise)} s fade-in` : 'at full level (no fade-in)'}` : 'silent'}; ends with ${audio.last ? { fade: `a ${t2(audio.last.fade?.length)} s fade-out`, 'hard cut': 'a hard cut mid-sound', 'quick drop': 'a quick drop (no slow fade)', silence: `silence (last sound ${t2(audio.last.lastSound)} s)` }[audio.last.kind] : '-'}.`)
    R.push(`- Loudness ${audio.loudness.integrated} LUFS (platforms play at about -14), range ${audio.loudness.range} LU, true peak ${audio.loudness.truePeak} dBFS.`)
    R.push(`- ${audio.hits} sound hits, ${audio.strongHits.length} strong (a jump of 8 dB or more).`)
    R.push(`- Tempo: ${audio.tempo ? `about ${audio.tempo.bpm.toFixed(0)} BPM - ESTIMATED; half or double is equally possible` : 'no steady beat found'}.`)
    if (audio.silences?.length) R.push(`- Silent stretches: ${audio.silences.map((s) => `${t2(s.from)}-${t2(s.to)} s`).join(', ')}.`)
    R.push('- `waveform.png` shows the sound with every cut drawn on it; `audio.txt` has the loudness every 0.25 s and every hit.')
    R.push('')
    R.push('### Do the cuts follow the sound?')
    R.push('')
    const al = audio.alignment
    if (!al?.cuts) R.push('No hard cuts to check.')
    else {
      R.push(`${al.verdict}`)
      R.push('')
      R.push(`${al.landed} of ${al.cuts} hard cuts land within 50 ms of a strong sound hit; at random about ${(al.chance * 100).toFixed(0)}% would.${al.beat ? ` Against the beat grid: ${al.beat.within} of ${al.cuts} within a tenth of a beat (average ${(al.beat.mean * 100).toFixed(0)}% of a beat away; 25% is random).` : ''}`)
    }
    R.push('')
  }

  R.push('## Words')
  R.push('')
  if (text?.available) {
    R.push(text.captions.length ? 'On screen (from `text.txt`):' : 'No readable text on screen.')
    R.push('')
    for (const c of text.captions) R.push(`- ${t2(c.start)}-${t2(Math.min(c.end, d))} s: "${c.text}"`)
  } else R.push('On-screen text was not read (tesseract is not installed) - it is readable on the contact sheet.')
  R.push('')
  if (audio?.speech?.segments) {
    R.push('Spoken (from `speech.txt`):')
    R.push('')
    for (const s of audio.speech.segments) R.push(`- ${t2(s.start)}-${t2(s.end)} s: "${s.text}"`)
  } else if (audio?.hasAudio) R.push('What is said was not transcribed (no speech model).')
  R.push('')

  const missing = missingSection(analysis)
  R.push('## Missing from this analysis')
  R.push('')
  R.push(missing.length ? missing.join('\n') : 'Nothing - every output was made.')
  R.push('')
  R.push('## Files')
  R.push('')
  R.push('`frame-0000.png` first frame - `metadata.txt` - `cuts.txt` + `cut-frames/` - `contact-sheet.png` + `contact-pages/` - `waveform.png`' + (wave?.hookFile ? ` + \`${wave.hookFile}\`` : '') + ' - `audio.txt`' + (audio?.speech?.segments ? ' + `speech.txt`' : '') + ' - `text.txt` - `analysis.json` (every number, for programs)')
  writeFileSync(path.join(out, 'report.md'), R.join('\n') + '\n')
  return { summary: [`report.md written${missing.length ? ` (${missing.length} thing${missing.length === 1 ? '' : 's'} listed as missing)` : ''}`] }
}
