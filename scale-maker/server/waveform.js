// The outline of a sound file, for drawing its waveform under the beat markers: the loudest
// point in each of `buckets` equal slices, 0-1. ffmpeg decodes it to mono at a low rate (the
// outline needs no more) and the peaks are remembered per file, size and modified time.
import { spawnSync } from 'node:child_process'
import { statSync } from 'node:fs'
import { findFfmpeg } from './ffmpeg.js'
import { Problem } from './errors.js'

const RATE = 4000
const cache = new Map()

export function waveform(file, buckets = 1200) {
  const st = statSync(file)
  const key = `${file}|${st.size}|${st.mtimeMs}|${buckets}`
  if (cache.has(key)) return cache.get(key)
  const ff = findFfmpeg()
  if (!ff.ok) throw new Problem('NO_FFMPEG')
  const r = spawnSync(ff.ffmpegPath, ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(RATE), '-f', 's16le', '-'], {
    maxBuffer: 1 << 28, windowsHide: true,
  })
  if (r.status !== 0) throw new Problem('BAD_SOUND')
  const samples = new Int16Array(r.stdout.buffer, r.stdout.byteOffset, Math.floor(r.stdout.length / 2))
  const per = Math.max(1, Math.floor(samples.length / buckets))
  const peaks = []
  let loudest = 1
  for (let b = 0; b * per < samples.length && peaks.length < buckets; b++) {
    let m = 0
    for (let i = b * per, end = Math.min(samples.length, (b + 1) * per); i < end; i++) m = Math.max(m, Math.abs(samples[i]))
    peaks.push(m)
    loudest = Math.max(loudest, m)
  }
  // Scaled to the file's own loudest point, so a quiet track still draws a readable outline.
  const out = { seconds: samples.length / RATE, peaks: peaks.map((p) => Math.round((p / loudest) * 1000) / 1000) }
  cache.set(key, out)
  return out
}
