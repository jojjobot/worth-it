// Stage 1: what the file is (metadata.txt) and what a viewer sees first (frame-0000.png).
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { mustRun } from '../tools.mjs'

/** "30000/1001" -> 29.97. 0/0 and junk -> null. */
function rate(text) {
  const [a, b] = String(text || '').split('/').map(Number)
  if (!a || !b) return null
  return a / b
}

function gcd(a, b) {
  return b ? gcd(b, a % b) : a
}

const NAMED_RATIOS = [
  ['9:16', 9 / 16],
  ['3:4', 3 / 4],
  ['4:5', 4 / 5],
  ['1:1', 1],
  ['4:3', 4 / 3],
  ['16:9', 16 / 9],
  ['21:9', 21 / 9],
]

/** The exact ratio, plus the common one it is (or is nearest to). */
export function describeAspect(w, h) {
  const g = gcd(w, h)
  const exact = `${w / g}:${h / g}`
  const r = w / h
  const [name, value] = NAMED_RATIOS.reduce((best, cur) => (Math.abs(cur[1] - r) < Math.abs(best[1] - r) ? cur : best))
  const off = Math.abs(value - r) / value
  return { exact, nearest: name, isExactly: off < 0.005, ratio: r }
}

/** Rotation the player applies, from the display matrix (new files) or the old rotate tag. */
function rotationOf(stream) {
  const side = (stream.side_data_list || []).find((s) => s.rotation !== undefined)
  const deg = side ? Number(side.rotation) : Number(stream.tags?.rotate || 0)
  return (((Math.round(deg) % 360) + 360) % 360)
}

/** YUV -> RGB done carefully, at the stored size. Every stage that saves a frame uses this. */
export function colourFilter({ decodedAs, range }, size = '') {
  return `scale=${size ? size + ':' : ''}in_color_matrix=${decodedAs}:in_range=${range}:flags=accurate_rnd+full_chroma_int+bitexact`
}

function pngSize(file) {
  const b = readFileSync(file)
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }
}

function seconds(n) {
  return n == null ? 'unknown' : `${n.toFixed(2)} s`
}

export async function metadataStage({ tools, input, out }) {
  const probe = JSON.parse(
    (
      await mustRun(
        tools.ffprobe,
        ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', '-count_packets', input],
        'Reading the video file',
      )
    ).stdout,
  )
  const v = probe.streams.find((s) => s.codec_type === 'video' && !s.disposition?.attached_pic)
  if (!v) throw new Error('This file has no picture in it (no video stream found).')
  const a = probe.streams.find((s) => s.codec_type === 'audio') || null

  // The first frame as DECODED, which is the one shown (B-frames and edit lists
  // mean the first packet in the file is not always the first picture).
  const first = JSON.parse(
    (
      await mustRun(
        tools.ffprobe,
        ['-v', 'error', '-select_streams', 'v:0', '-read_intervals', '%+#1', '-show_frames', '-print_format', 'json', input],
        'Reading the first frame',
      )
    ).stdout,
  ).frames?.[0] || {}

  const rotation = rotationOf(v)
  const [sarW, sarH] = String(v.sample_aspect_ratio || '1:1').split(':').map(Number)
  const sar = sarW && sarH ? sarW / sarH : 1
  const turned = rotation === 90 || rotation === 270
  const storedW = turned ? v.height : v.width
  const storedH = turned ? v.width : v.height
  // What the viewer sees: rotated, and stretched by non-square pixels if any.
  const shownW = Math.round(turned ? v.width : v.width * sar)
  const shownH = Math.round(turned ? v.height * sar : v.height)
  const displayW = turned ? shownH : shownW
  const displayH = turned ? shownW : shownH

  const rFps = rate(v.r_frame_rate)
  const avgFps = rate(v.avg_frame_rate)
  const duration = Number(probe.format.duration) || Number(v.duration) || null
  const frames = Number(v.nb_read_packets) || Number(v.nb_frames) || null
  const variable = rFps && avgFps ? Math.abs(rFps - avgFps) / rFps > 0.01 : false

  // Colour: an untagged file is decoded as BT.601 by default, which shifts HD
  // colours slightly. Phones tag theirs; for an untagged HD file, BT.709 is right.
  const tagged = v.color_space && v.color_space !== 'unknown'
  const matrix = tagged ? 'auto' : v.height >= 720 || v.width >= 720 ? 'bt709' : 'bt601'
  const range = v.color_range === 'pc' ? 'full' : 'limited'
  const hdr = ['smpte2084', 'arib-std-b67'].includes(v.color_transfer)

  const framePng = path.join(out, 'frame-0000.png')
  await mustRun(
    tools.ffmpeg,
    [
      '-v', 'error', '-i', input, '-map', '0:v:0', '-frames:v', '1',
      // Same size, no filtering: only the colour conversion done carefully.
      '-vf', colourFilter({ decodedAs: matrix, range: range === 'full' ? 'pc' : 'tv' }),
      '-y', framePng,
    ],
    'Saving the first frame',
  )
  const png = pngSize(framePng)

  const aspect = describeAspect(displayW, displayH)
  const meta = {
    file: path.basename(input),
    sizeBytes: Number(probe.format.size) || null,
    container: probe.format.format_long_name,
    duration,
    video: {
      codec: v.codec_name,
      profile: v.profile || null,
      width: displayW,
      height: displayH,
      storedWidth: storedW,
      storedHeight: storedH,
      rotation,
      sampleAspect: v.sample_aspect_ratio || '1:1',
      aspect,
      fps: avgFps || rFps,
      fpsNominal: rFps,
      variableFrameRate: variable,
      frames,
      bitrate: Number(v.bit_rate) || null,
      pixelFormat: v.pix_fmt,
      colour: { space: v.color_space || null, range: range === 'full' ? 'pc' : 'tv', transfer: v.color_transfer || null, hdr, decodedAs: matrix },
    },
    audio: a
      ? {
          codec: a.codec_name,
          sampleRate: Number(a.sample_rate),
          channels: a.channels,
          layout: a.channel_layout || null,
          bitrate: Number(a.bit_rate) || null,
          duration: Number(a.duration) || null,
          startTime: Number(a.start_time) || 0,
        }
      : null,
    firstFrame: {
      file: 'frame-0000.png',
      time: Number(first.pts_time ?? first.best_effort_timestamp_time) || 0,
      type: first.pict_type || null,
      width: png.width,
      height: png.height,
    },
  }

  const fpsText = meta.video.fps ? `${meta.video.fps.toFixed(3).replace(/\.?0+$/, '')} fps` : 'unknown'
  const lines = [
    `File:          ${meta.file}`,
    `Size:          ${meta.sizeBytes ? (meta.sizeBytes / 1048576).toFixed(1) + ' MB' : 'unknown'}  (${meta.container})`,
    `Duration:      ${seconds(duration)}`,
    `Resolution:    ${displayW} x ${displayH}` +
      (rotation ? `  (stored ${storedW} x ${storedH}, turned ${rotation} degrees by the player)` : '') +
      (sar !== 1 ? `  (non-square pixels ${v.sample_aspect_ratio})` : ''),
    `Aspect ratio:  ${aspect.isExactly ? aspect.nearest : `${aspect.exact}, close to ${aspect.nearest}`} (${aspect.ratio.toFixed(4)})`,
    `Frame rate:    ${fpsText}${variable ? `  VARIABLE (nominal ${rFps?.toFixed(3)})` : ''}`,
    `Frames:        ${frames ?? 'unknown'}`,
    `Video:         ${v.codec_name}${v.profile ? ' ' + v.profile : ''}, ${v.pix_fmt}` +
      (meta.video.bitrate ? `, ${Math.round(meta.video.bitrate / 1000)} kbit/s` : ''),
    `Colour:        ${v.color_space || 'untagged'} / ${v.color_range || 'untagged'} range` + (hdr ? '  HDR - frame PNGs will look washed out' : ''),
    `Audio:         ${a ? `${a.codec_name}, ${a.sample_rate} Hz, ${a.channels} ch` + (meta.audio.bitrate ? `, ${Math.round(meta.audio.bitrate / 1000)} kbit/s` : '') : 'NONE - this video is silent'}`,
    `First frame:   frame-0000.png, ${png.width} x ${png.height}, shown at ${meta.firstFrame.time.toFixed(3)} s` +
      (meta.firstFrame.type ? ` (${meta.firstFrame.type}-frame)` : ''),
  ]
  if (png.width !== displayW || png.height !== displayH) {
    lines.push(`NOTE: frame-0000.png is ${png.width} x ${png.height}, the player shows ${displayW} x ${displayH} (non-square pixels are kept as stored).`)
  }
  writeFileSync(path.join(out, 'metadata.txt'), lines.join('\n') + '\n')
  return { meta, summary: lines }
}
