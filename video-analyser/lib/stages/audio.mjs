// Stage 5: everything about the sound in words and numbers (audio.txt), plus
// speech.txt when the optional speech model is there.
import { writeFileSync } from 'node:fs'
import path from 'node:path'
import { audioOf, cutAlignment, ALIGN_MS, BEAT_STRENGTH, ONSET, SILENCE_DB } from '../audio.mjs'
import { transcribe, MODEL_HELP } from '../speech.mjs'
import { t2, mean } from '../stats.mjs'

/** Plain words for what the alignment numbers mean. */
function verdict(al) {
  if (al.cuts < 3) return `Too few hard cuts (${al.cuts}) to tell whether the edit follows the sound.`
  const share = al.landed / al.cuts
  if (al.pByChance < 0.01 && share >= 0.5) return 'LOCKED TO THE SOUND: far more cuts land on strong hits than chance would put there.'
  if (al.pByChance < 0.05) return 'PARTLY on the sound: more cuts land on strong hits than chance would, but not most of them.'
  return 'NOT cut to the sound: cuts land on strong hits no more often than they would by chance.'
}

function beatFit(cuts, beat) {
  if (!beat || !cuts.length) return null
  const off = cuts.map((c) => {
    const k = Math.round((c.t - beat.firstBeat) / beat.period)
    return (c.t - (beat.firstBeat + k * beat.period)) / beat.period // -0.5..0.5 of a beat
  })
  return { mean: mean(off.map(Math.abs)), within: off.filter((o) => Math.abs(o) <= 0.1).length, offsets: off }
}

export async function audioStage({ tools, input, out, analysis }) {
  const meta = analysis.stages.metadataStage.meta
  const L = []
  if (!meta.audio) {
    writeFileSync(path.join(out, 'audio.txt'), `AUDIO in ${meta.file}\n\nThis video has NO sound track at all.\n`)
    return { hasAudio: false, summary: ['No sound track.'] }
  }
  const a = await audioOf({ tools, input, analysis })
  const duration = meta.duration
  const strong = a.onsets.filter((o) => o.strong)
  const beat = a.tempo && a.tempo.strength >= BEAT_STRENGTH ? a.tempo : null
  const hard = (analysis.stages.cutsStage?.cuts || []).filter((c) => c.kind === 'cut')
  const al = cutAlignment(hard, strong, duration)
  const fit = beatFit(hard, beat)
  const speech = await transcribe({ tools, input, out, start: a.start })

  L.push(`AUDIO in ${meta.file}`)
  L.push(`${meta.audio.codec}, ${meta.audio.sampleRate} Hz, ${meta.audio.channels} channel(s). Sound runs ${t2(a.start)} -> ${t2(a.start + a.duration)} s; the picture runs 0.00 -> ${t2(duration)} s.`)
  L.push('All times are seconds from the start of the video.')
  L.push('')
  L.push('START')
  if (!a.first) L.push('  The sound track is silent from start to end.')
  else {
    L.push(`  First sound above silence (${SILENCE_DB} dBFS): ${t2(a.first.t)} s` + (a.first.t < 0.05 ? '  - it starts right away' : `  - ${t2(a.first.t)} s of silence first`))
    L.push(a.first.fadeIn ? `  FADE-IN: takes ${t2(a.first.rise)} s to reach full level.` : `  No fade-in: at full level within ${t2(a.first.rise)} s.`)
    L.push(`  First sound hit: ${a.onsets[0] ? t2(a.onsets[0].t) + ' s' : 'none'}.   First STRONG hit: ${strong[0] ? t2(strong[0].t) + ' s' : 'none'}.`)
  }
  L.push('')
  L.push('LOUDNESS (ffmpeg ebur128)')
  L.push(`  Integrated: ${a.loud.integrated} LUFS   (YouTube/TikTok play at about -14; much quieter = turned up, louder = turned down)`)
  L.push(`  Range: ${a.loud.range} LU (small = squashed flat, big = quiet and loud parts)   True peak: ${a.loud.truePeak} dBFS`)
  L.push('')
  L.push('SOUND HITS (onsets)')
  L.push(`  ${a.onsets.length} hits, ${(a.onsets.length / duration).toFixed(1)} a second. ${strong.length} STRONG (the sound jumps ${ONSET.strongDb} dB or more within ~50 ms).`)
  L.push(`  Strong hits: ${strong.map((o) => t2(o.t)).join(', ') || 'none'}`)
  L.push('')
  L.push('TEMPO')
  if (beat) {
    L.push(`  About ${beat.bpm.toFixed(0)} BPM (one beat every ${t2(beat.period)} s), first beat near ${t2(beat.firstBeat)} s.`)
    L.push(`  ESTIMATED by the built-in beat tracker (repeat strength ${beat.strength.toFixed(1)}; ${BEAT_STRENGTH}+ is needed to report one).`)
    L.push('  Beat trackers often land on half or double the real tempo - treat x2 and /2 as equally likely.')
  } else {
    L.push(`  No steady beat found (best repeat strength ${a.tempo ? a.tempo.strength.toFixed(1) : '-'}, needs ${BEAT_STRENGTH}).`)
    L.push('  Usual reasons: speech or ambient sound with no drums, or music too quiet under a voice.')
  }
  L.push('')
  L.push('DO THE CUTS FOLLOW THE SOUND?')
  L.push(`  Hard cuts only (dissolves have no exact moment). A cut "lands" on a strong hit within ${ALIGN_MS} ms.`)
  if (!hard.length) L.push('  No hard cuts to check.')
  else {
    L.push(`  ${al.landed} of ${al.cuts} hard cuts land on a strong hit. By pure chance about ${(al.chance * 100).toFixed(0)}% would (that share of the`)
    L.push(
      `  video is within ${ALIGN_MS} ms of a strong hit).` +
        (al.landed > al.cuts * al.chance ? ` Chance of doing this well by luck: ${al.pByChance < 0.001 ? 'under 0.1%' : (al.pByChance * 100).toFixed(1) + '%'}.` : ''),
    )
    L.push(`  ${verdict(al)}`)
    if (fit) L.push(`  Against the beat grid: ${fit.within} of ${hard.length} cuts within a tenth of a beat; average distance ${(fit.mean * 100).toFixed(0)}% of a beat (25% = random).`)
    L.push('  Each cut, and how far the nearest strong hit is (minus = the hit comes BEFORE the cut):')
    for (const o of al.offsets) L.push(`    ${t2(o.t).padStart(7)} s   ${o.nearestHit == null ? 'no strong hit at all' : `${o.nearestHit >= 0 ? '+' : ''}${Math.round(o.nearestHit * 1000)} ms`}`)
  }
  L.push('')
  L.push('SPEECH')
  if (speech.available) {
    const talk = speech.segments.reduce((s, x) => s + (x.end - x.start), 0)
    const words = speech.segments.reduce((s, x) => s + x.text.split(/\s+/).filter(Boolean).length, 0)
    L.push(`  Someone talks for about ${t2(talk)} s of ${t2(duration)} s (${((talk / duration) * 100).toFixed(0)}%), ${words} words, ${talk ? (words / talk).toFixed(1) : '-'} words a second.`)
    L.push(`  First words at ${speech.segments[0] ? t2(speech.segments[0].start) + ' s' : '-'}. Full transcript with times: speech.txt`)
    L.push(`  (speech model: ${speech.model}; times come from the model and are good to about a quarter second)`)
    writeFileSync(
      path.join(out, 'speech.txt'),
      `SPEECH in ${meta.file} (whisper, ${speech.model})\n\n` + speech.segments.map((s) => `${t2(s.start).padStart(7)} -> ${t2(s.end).padStart(7)}   ${s.text}`).join('\n') + '\n',
    )
  } else {
    L.push(`  NOT MEASURED - ${speech.reason}.`)
    L.push('  ' + MODEL_HELP.replace(/\n/g, '\n  '))
    L.push('  Until then: word-by-word captions on the contact sheet are a good sign of a voice-over.')
  }
  L.push('')
  L.push('SILENT STRETCHES (half a second or more)')
  if (!a.silences.length) L.push('  None.')
  for (const s of a.silences) L.push(`  ${t2(s.from)} -> ${t2(s.to)} s  (${t2(s.to - s.from)} s)`)
  L.push('')
  L.push('ENDING')
  if (a.last) {
    const k = a.last
    L.push(
      k.kind === 'fade'
        ? `  FADE-OUT over ${t2(k.fade.length)} s, starting ${t2(k.fade.from)} s.`
        : k.kind === 'hard cut'
          ? `  HARD CUT: the sound is still loud (${k.tailLevel.toFixed(0)} dBFS) in its last 50 ms - it stops mid-sound.`
          : k.kind === 'quick drop'
            ? `  Quick drop: quiet (${k.tailLevel.toFixed(0)} dBFS) but not silent at the very end, no slow fade.`
            : `  Ends in silence: last sound at ${t2(k.lastSound)} s, then ${t2(k.silentTail)} s of nothing.`,
    )
    const gap = a.start + a.duration - duration
    if (Math.abs(gap) > 0.1) L.push(`  The sound ${gap > 0 ? 'outlasts' : 'stops before'} the picture by ${t2(Math.abs(gap))} s.`)
  }
  L.push('')
  L.push('LOUDNESS EVERY 0.25 s')
  L.push('  time    momentary (LUFS, 400 ms)   level (dBFS RMS, this 0.25 s)')
  for (let i = 0; i < a.level250.length; i++) {
    const t = a.start + i * 0.25
    const m = a.loud.curve.reduce((b, c) => (Math.abs(c.t - (t + 0.25)) < Math.abs(b.t - (t + 0.25)) ? c : b), a.loud.curve[0] || { M: NaN })
    const bar = '#'.repeat(Math.max(0, Math.round((a.level250[i] + 60) / 2)))
    L.push(`  ${t2(t).padStart(6)}   ${Number.isFinite(m.M) && m.M > -70 ? m.M.toFixed(1).padStart(6) : '  -inf'}                    ${a.level250[i] > -100 ? a.level250[i].toFixed(1).padStart(6) : '  -inf'}  ${bar}`)
  }
  L.push('')
  L.push('ALL SOUND HITS  (time, strength 0-1+, loudness jump in dB, * = strong)')
  for (const o of a.onsets) L.push(`  ${t2(o.t).padStart(7)}   ${o.strength.toFixed(2)}   ${o.rise.toFixed(1).padStart(5)} dB ${o.strong ? '*' : ''}`)
  writeFileSync(path.join(out, 'audio.txt'), L.join('\n') + '\n')

  return {
    hasAudio: true,
    first: a.first,
    last: a.last,
    loudness: { integrated: a.loud.integrated, range: a.loud.range, truePeak: a.loud.truePeak },
    hits: a.onsets.length,
    strongHits: strong.map((o) => o.t),
    firstHit: a.onsets[0]?.t ?? null,
    firstStrongHit: strong[0]?.t ?? null,
    tempo: beat ? { bpm: beat.bpm, firstBeat: beat.firstBeat, strength: beat.strength } : null,
    alignment: { ...al, verdict: hard.length ? verdict(al) : null, beat: fit && { within: fit.within, mean: fit.mean } },
    silences: a.silences,
    speech: speech.available ? { segments: speech.segments, model: speech.model } : { missing: speech.reason },
    summary: [
      `starts ${a.first ? (a.first.fadeIn ? 'with a fade-in' : `at ${t2(a.first.t)} s, no fade`) : 'silent'}; ends ${a.last?.kind ?? '-'}; ${a.loud.integrated} LUFS`,
      `${a.onsets.length} hits (${strong.length} strong); tempo ${beat ? `~${beat.bpm.toFixed(0)} BPM` : 'none found'}; ${hard.length ? `${al.landed}/${al.cuts} cuts on a strong hit (chance ${(al.chance * 100).toFixed(0)}%)` : 'no hard cuts'}`,
      speech.available ? `speech: ${speech.segments.length} lines -> speech.txt` : 'speech: not measured (no speech model - see audio.txt)',
    ],
  }
}
