// Stage 3: a frame every 0.5 s in one picture (contact-sheet.png), plus the same
// tiles in pages small enough to read (contact-pages/).
import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs'
import path from 'node:path'
import { mustRun } from '../tools.mjs'
import { colourFilter } from './metadata.mjs'

export const SHEET = {
  every: 0.5, // seconds between tiles
  maxTiles: 120, // more than this and the interval widens (in quarter seconds)
  pageCols: 6,
  pageRows: 4,
  cutColour: '0xFF2D55', // a hard cut happened since the tile before
  dissolveColour: '0xFFB000', // a dissolve or fade happened since the tile before
}

const FONT = 'C:/Windows/Fonts/arialbd.ttf'

/** The interval actually used, widened in 0.25 s steps until it fits in maxTiles. */
export function sheetInterval(duration) {
  let every = SHEET.every
  while (Math.ceil(duration / every) > SHEET.maxTiles) every += 0.25
  return every
}

/** Tile width for the shape of the video: tall videos get narrower tiles. */
function tileWidth(w, h) {
  return w < h ? 240 : w === h ? 300 : 400
}

/** A filter-graph expression that is 1 on the tile showing a cut, 0 elsewhere. */
function onTiles(times, every) {
  if (!times.length) return null
  // The tile for slot k is the first frame at or after k*every, so a cut at c
  // first shows on slot ceil(c/every).
  const slots = [...new Set(times.map((c) => Math.ceil((c - 0.001) / every)))]
  return slots.map((k) => `between(t\\,${(k * every - 0.001).toFixed(3)}\\,${(k * every + every / 2).toFixed(3)})`).join('+')
}

export async function contactStage({ tools, input, out, analysis }) {
  const meta = analysis.stages.metadataStage?.meta
  if (!meta) throw new Error('Needs stage 1 (metadata) first.')
  const duration = meta.duration
  const every = sheetInterval(duration)
  const count = Math.ceil(duration / every)
  const tw = tileWidth(meta.video.width, meta.video.height)
  const th = Math.round((tw * meta.video.height) / meta.video.width / 2) * 2
  const font = existsSync(FONT) ? `fontfile='${FONT.replace(':', '\\:')}':` : ''
  const size = Math.round(tw / 9)

  const cutList = analysis.stages.cutsStage?.cuts || []
  const hardOn = onTiles(cutList.filter((c) => c.kind === 'cut').map((c) => c.t), every)
  const softOn = onTiles(cutList.filter((c) => c.kind !== 'cut').map((c) => c.from ?? c.t), every)

  // First frame at or after every multiple of the interval; its label is that
  // frame's OWN time, so a label never claims a moment the picture is not from.
  const pick = `select='isnan(prev_t)+gt(floor((t+0.0005)/${every})\\,floor((prev_t+0.0005)/${every}))'`
  const label =
    `drawtext=${font}text='%{eif\\:floor(t*100)/100\\:d}.%{eif\\:mod(floor(t*100)\\,100)\\:d\\:2}s':` +
    `x=8:y=8:fontsize=${size}:fontcolor=white:box=1:boxcolor=black@0.7:boxborderw=6`
  const borders = [
    hardOn && `drawbox=t=${Math.round(tw / 30)}:c=${SHEET.cutColour}:enable='${hardOn}'`,
    softOn && `drawbox=t=${Math.round(tw / 30)}:c=${SHEET.dissolveColour}:enable='${softOn}'`,
  ].filter(Boolean)
  const tiles = [pick, colourFilter(meta.video.colour, `${tw}:${th}`), ...borders, label].join(',')

  const cols = Math.max(4, Math.min(12, Math.round(Math.sqrt((count * th) / tw * 0.9))))
  const rows = Math.ceil(count / cols)
  await mustRun(
    tools.ffmpeg,
    ['-v', 'error', '-i', input, '-map', '0:v:0', '-vf', `${tiles},tile=${cols}x${rows}:padding=6:margin=6:color=0x0d0d14`, '-frames:v', '1', '-fps_mode', 'passthrough', '-y', path.join(out, 'contact-sheet.png')],
    'Making the contact sheet',
  )

  const pagesDir = path.join(out, 'contact-pages')
  rmSync(pagesDir, { recursive: true, force: true })
  mkdirSync(pagesDir)
  const perPage = SHEET.pageCols * SHEET.pageRows
  await mustRun(
    tools.ffmpeg,
    ['-v', 'error', '-i', input, '-map', '0:v:0', '-vf', `${tiles},tile=${SHEET.pageCols}x${SHEET.pageRows}:padding=6:margin=6:color=0x0d0d14`, '-fps_mode', 'passthrough', path.join(pagesDir, 'page-%02d.png')],
    'Making the contact sheet pages',
  )
  const pages = readdirSync(pagesDir).sort().map((file, i) => ({
    file: `contact-pages/${file}`,
    from: i * perPage * every,
    to: Math.min(duration, ((i + 1) * perPage - 1) * every),
  }))

  const widened = every !== SHEET.every
  return {
    every,
    tiles: count,
    grid: `${cols} x ${rows}`,
    widened,
    pages,
    summary: [
      `${count} tiles, one every ${every} s${widened ? ` (widened from ${SHEET.every} s: the video is over ${SHEET.maxTiles * SHEET.every} s)` : ''}, ${cols} x ${rows} grid`,
      `${pages.length} readable page${pages.length === 1 ? '' : 's'} of up to ${perPage} tiles in contact-pages/`,
    ],
  }
}
