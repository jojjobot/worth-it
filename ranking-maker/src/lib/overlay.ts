// The one piece of drawing code in the app.
// The live preview uses it, and the exported video uses it too - which is why what
// you see on screen is exactly what ends up in the MP4.
import type { OpenerStyle, PanelStyle, RailStyle, Style, TextStyle } from './types'

export const CANVAS_W = 1080
export const CANVAS_H = 1920

const SIDE_MARGIN = 70          // keep text away from the very edge
const LINE_SPACING = 1.12

// A heavy face that exists on both Windows and macOS, so a video looks the same anywhere.
const FONT_STACK = '"Arial Black", "Arial Bold", Gadget, "Helvetica Neue", Helvetica, Arial, sans-serif'
const fontFor = (size: number) => `900 ${size}px ${FONT_STACK}`

/**
 * One line of the side list: the number, the name revealed when its clip plays, and
 * WHERE in the video that clip sits. The list is read by play order rather than by
 * number, so a scrambled countdown (4, 2, 5, 3, 1) still lights up the right row.
 */
export type RailEntry = { rank: number; label: string; order: number }

export type OverlayInput = {
  style: Style
  title: string
  /** Word number in the title -> the colour it is painted. Anything not listed is plain. */
  titleColors: Record<string, string>
  /** The curiosity line under the title. */
  subtitle?: string
  /** The small line along the bottom. */
  strapline?: string
  caption: string
  rank: number | null
  /** Every number in the countdown, so the whole list can sit there the whole video. */
  entries?: RailEntry[]
  /** Which clip is on screen, counted from the start of the video. */
  playing?: number | null
  /**
   * How black the picture underneath has gone, 0 to 1 - only ever used by the PREVIEW,
   * to show the break between two clips. The export gets its black from ffmpeg instead,
   * under this overlay rather than in it, so the exported picture never gets it twice.
   */
  dim?: number
}

type Line = { words: { text: string; index: number; width: number }[]; width: number }

/** Break text into lines that fit the video width, remembering each word's position in the sentence. */
function layout(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): Line[] {
  const spaceWidth = ctx.measureText(' ').width
  const lines: Line[] = []
  let current: Line = { words: [], width: 0 }

  text.split(/\s+/).filter(Boolean).forEach((word, index) => {
    const width = ctx.measureText(word).width
    const added = current.words.length ? current.width + spaceWidth + width : width
    if (current.words.length && added > maxWidth) {
      lines.push(current)
      current = { words: [{ text: word, index, width }], width }
    } else {
      current.words.push({ text: word, index, width })
      current.width = added
    }
  })
  if (current.words.length) lines.push(current)
  return lines
}

/**
 * Draw one block of text, centred, with an outline, with chosen words painted their own
 * colour. Pass null for `colors` when every word is the same. Returns the height it took up.
 */
function drawTextBlock(
  ctx: CanvasRenderingContext2D,
  text: string,
  style: TextStyle,
  colors: Record<string, string> | null,
  centreY: number,
): number {
  const shown = style.allCaps ? text.toUpperCase() : text
  if (!shown.trim()) return 0

  ctx.font = fontFor(style.fontSize)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  ctx.miterLimit = 2

  const lines = layout(ctx, shown, CANVAS_W - SIDE_MARGIN * 2)
  const lineHeight = style.fontSize * LINE_SPACING
  const blockHeight = lineHeight * lines.length
  let y = centreY - blockHeight / 2 + lineHeight / 2
  const spaceWidth = ctx.measureText(' ').width

  for (const line of lines) {
    const startX = (CANVAS_W - line.width) / 2

    // Outline first for the whole line, so one word's outline never sits on top of the next word.
    if (style.outlineWidth > 0) {
      ctx.strokeStyle = style.outlineColor
      ctx.lineWidth = style.outlineWidth * 2   // half of a stroke sits outside the letter
      let x = startX
      for (const word of line.words) {
        ctx.strokeText(word.text, x, y)
        x += word.width + spaceWidth
      }
    }

    let x = startX
    for (const word of line.words) {
      ctx.fillStyle = colors?.[String(word.index)] || style.color
      ctx.fillText(word.text, x, y)
      x += word.width + spaceWidth
    }
    y += lineHeight
  }

  return blockHeight
}

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

/** "#000000" plus a see-through amount -> a colour the canvas understands. */
function withAlpha(hex: string, alpha: number): string {
  const a = Math.max(0, Math.min(1, alpha))
  let h = String(hex || '').trim()
  if (h.startsWith('#')) h = h.slice(1)
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2]
  const n = Number.parseInt(h, 16)
  if (h.length !== 6 || !Number.isFinite(n)) return `rgba(0, 0, 0, ${a})`
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`
}

/** The solid block that sits behind the title. */
function drawPanel(ctx: CanvasRenderingContext2D, panel: PanelStyle, centreY: number) {
  if (!panel.show || panel.opacity <= 0 || panel.width <= 0 || panel.height <= 0) return
  const w = CANVAS_W * panel.width
  const h = CANVAS_H * panel.height
  ctx.save()
  ctx.fillStyle = withAlpha(panel.color, panel.opacity)
  roundedRect(ctx, (CANVAS_W - w) / 2, centreY - h / 2, w, h, Math.min(panel.radius, w / 2, h / 2))
  ctx.fill()
  ctx.restore()
}

const RAIL_MARGIN = 52
const RAIL_GAP = 0.42          // space between a number and its name
const RAIL_PAD = 0.34          // breathing room inside the panel
const RAIL_NAME_SCALE = 0.6    // names are a little smaller than the numbers
const RAIL_PLAYED_ALPHA = 0.6  // a name that has already had its moment fades back

// --- what the fitting is allowed to do to the list ----------------------------------
// The list is the thing a ranking video is FOR, so when room runs short these are the
// orders it gives way in: rows come closer together first, then the names get smaller,
// and only when neither is left do the numbers themselves shrink. A tight list of big
// numbers still reads on a phone held at arm's length; a roomy list of small ones does not.
const RAIL_TIGHT = 1.02        // rows are never pushed closer than this
const RAIL_FLOOR = 30          // and the numbers never go below this
const RAIL_NAME_MIN = 0.38     // how small a name may be made to save a whole word from "..."
/** ...and how much of its size the whole list will give up for a name that is still too
 *  long after that. Past this, the name is cut short instead. */
const WIDTH_GIVES = 0.7
const RAIL_WIDTH_SHARE = 0.68  // how much of the width the list may take, if it is not told

/** Shorten a name until it fits, rather than letting it run off the screen. */
function fit(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text
  let cut = text
  while (cut.length > 1 && ctx.measureText(cut + '...').width > maxWidth) cut = cut.slice(0, -1)
  return cut.trimEnd() + '...'
}

/**
 * How much room the side list takes up, worked out from the real text rather than
 * guessed at. Drawing uses it, and so does the fitting in `proven.ts` - which is the
 * point: a size that is measured to fit here is the size that gets drawn.
 */
type RailMetrics = {
  rows: RailEntry[]
  size: number
  nameSize: number
  gap: number
  pad: number
  rowHeight: number
  numberWidth: number
  maxNameWidth: number
  panelW: number
  panelH: number
  /** The widest name as it stands, BEFORE anything is cut short to fit. */
  nameWidth: number
  /** How wide the list would be if no name had to be cut. What the fitting aims at. */
  naturalW: number
}

function railMetrics(
  ctx: CanvasRenderingContext2D,
  style: RailStyle,
  entries: RailEntry[],
): RailMetrics {
  const rows = entries
    .slice()
    .sort((a, b) => (style.order === 'countup' ? a.rank - b.rank : b.rank - a.rank))

  const size = style.fontSize
  const nameSize = Math.max(10, Math.round(size * (style.nameScale ?? RAIL_NAME_SCALE)))
  const gap = size * RAIL_GAP
  const pad = size * RAIL_PAD
  const rowHeight = size * style.spacing

  // Measure across EVERY row, including names not revealed yet, so the panel is the
  // same width from the first clip to the last instead of growing as names appear.
  ctx.font = fontFor(size)
  let numberWidth = 0
  for (const row of rows) numberWidth = Math.max(numberWidth, ctx.measureText(String(row.rank)).width)

  // A name may run until the list as a whole has had its share of the width - measured
  // from where the list actually starts, so the setting means what it says on screen.
  const share = Math.min(1, Math.max(0.25, style.widthShare ?? RAIL_WIDTH_SHARE))
  const maxNameWidth = Math.max(
    size,
    CANVAS_W * share - RAIL_MARGIN - pad * 2 - numberWidth - gap,
  )

  ctx.font = fontFor(nameSize)
  let nameWidth = 0
  for (const row of rows) {
    const text = row.label.trim()
    if (text) nameWidth = Math.max(nameWidth, ctx.measureText(text).width)
  }
  const shownName = Math.min(nameWidth, maxNameWidth)

  return {
    rows,
    size,
    nameSize,
    gap,
    pad,
    rowHeight,
    numberWidth,
    maxNameWidth,
    nameWidth,
    panelW: numberWidth + (shownName ? gap + shownName : 0) + pad * 2,
    naturalW: numberWidth + (nameWidth ? gap + nameWidth : 0) + pad * 2,
    panelH: rowHeight * rows.length + pad * 2,
  }
}

/**
 * The countdown list down the side. Every number is there the whole video; a name
 * appears beside its number the moment that clip starts playing.
 */
function drawRail(
  ctx: CanvasRenderingContext2D,
  style: RailStyle,
  entries: RailEntry[],
  playing: number | null,
) {
  if (!style.show || !entries.length) return

  ctx.save()
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  ctx.miterLimit = 2

  const {
    rows, size, nameSize, gap, pad, rowHeight, numberWidth, maxNameWidth, panelW, panelH,
  } = railMetrics(ctx, style, entries)

  const top = CANVAS_H * style.y - panelH / 2
  const left = style.side === 'left' ? RAIL_MARGIN : CANVAS_W - RAIL_MARGIN - panelW

  if (style.panelOpacity > 0) {
    ctx.fillStyle = withAlpha(style.panelColor, style.panelOpacity)
    roundedRect(ctx, left, top, panelW, panelH, Math.min(26, panelW / 2, panelH / 2))
    ctx.fill()
  }

  // Numbers keep their own column; names run from there toward the middle of the screen.
  const onLeft = style.side === 'left'
  const numberX = onLeft ? left + pad : left + panelW - pad
  const nameX = onLeft ? left + pad + numberWidth + gap : left + panelW - pad - numberWidth - gap
  ctx.textAlign = onLeft ? 'left' : 'right'

  let y = top + pad + rowHeight / 2
  for (const row of rows) {
    const isNow = playing != null && row.order === playing
    const played = playing != null && row.order <= playing
    const label = row.label.trim()
    const revealed = !!label && (isNow || (style.keepRevealed && played))

    ctx.save()
    if (played && !isNow) ctx.globalAlpha = RAIL_PLAYED_ALPHA

    ctx.font = fontFor(size)
    const number = String(row.rank)
    if (style.outlineWidth > 0) {
      ctx.strokeStyle = style.outlineColor
      ctx.lineWidth = style.outlineWidth * 2
      ctx.strokeText(number, numberX, y)
    }
    ctx.fillStyle = isNow ? style.activeColor : style.color
    ctx.fillText(number, numberX, y)

    if (revealed) {
      ctx.font = fontFor(nameSize)
      const text = fit(ctx, label.toUpperCase(), maxNameWidth)
      if (style.outlineWidth > 0) {
        ctx.strokeStyle = style.outlineColor
        ctx.lineWidth = Math.max(2, style.outlineWidth * 1.5)
        ctx.strokeText(text, nameX, y)
      }
      ctx.fillStyle = isNow ? style.activeColor : style.nameColor
      ctx.fillText(text, nameX, y)
    }

    ctx.restore()
    y += rowHeight
  }

  ctx.restore()
}

function drawBadge(ctx: CanvasRenderingContext2D, rank: number, style: Style['badge']) {
  const text = `#${rank}`
  ctx.font = fontFor(style.fontSize)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  ctx.miterLimit = 2

  const width = ctx.measureText(text).width
  const padX = style.fontSize * 0.34
  const padY = style.fontSize * 0.18
  const boxW = width + padX * 2
  const boxH = style.fontSize + padY * 2
  const centreY = CANVAS_H * style.y

  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)'
  roundedRect(ctx, (CANVAS_W - boxW) / 2, centreY - boxH / 2, boxW, boxH, boxH * 0.28)
  ctx.fill()

  if (style.outlineWidth > 0) {
    ctx.strokeStyle = style.outlineColor
    ctx.lineWidth = style.outlineWidth * 2
    ctx.strokeText(text, CANVAS_W / 2, centreY)
  }
  ctx.fillStyle = style.color
  ctx.fillText(text, CANVAS_W / 2, centreY)
}

// --- the thing that grabs the eye in the first second ---------------------------------
// Drawn by hand rather than stamped: a ring that overshoots where it started and wobbles
// as it goes reads as somebody marking the screen, which is the whole point of it. A
// printed-looking circle reads as a watermark and the eye skates straight over it.

/** The dark edge round the pen, as a share of how fat the pen is, so it reads over a bright
 *  clip as well as a dark one. */
const OPENER_EDGE = 0.22

// --- the pop ------------------------------------------------------------------
//
// A mark that is simply THERE on frame one is a mark the eye has already finished reading
// by the time anybody notices it. What stops a scroll is something ARRIVING: a blob bursting
// out behind it and the mark springing in past its own size and settling back.
//
// All of it is worked out by openerBeat() and nowhere else, so the preview on screen and the
// run of pictures the export burns in cannot drift apart.

/** How long the mark takes to spring in, and to duck away again at the end. */
const POP_IN = 0.34
const POP_OUT = 0.16
/** How hard it overshoots on the way in. Bigger is bouncier; past about 4 it looks broken. */
const OVERSHOOT = 2.6
/** The slow breath it keeps once it has landed, so it never sits dead on the screen. */
const BREATH = 0.03
const BREATHS_A_SECOND = 1.1
/** The soft blob that bursts out behind it - the part that actually catches the eye. */
const BLOB_FOR = 0.5
const BLOB_TO = 1.9
const BLOB_ALPHA = 0.5

/** Where the mark is in its life: how big, how tilted, and how far the blob has opened. */
export type OpenerBeat = {
  /** How big the mark is drawn, 1 being its settled size. 0 means do not draw it at all. */
  scale: number
  /** A few degrees of wobble as it lands, in radians. */
  spin: number
  /** How far the blob behind it has opened out, 0 to 1. 0 means it is over. */
  blob: number
}

/** The mark standing still, which is what it looks like with the pop turned off. */
export const SETTLED: OpenerBeat = { scale: 1, spin: 0, blob: 0 }

/** 0 to 1, going past 1 on the way and coming back - the spring in a spring. */
function overshoot(p: number): number {
  const back = OVERSHOOT + 1
  return 1 + back * (p - 1) ** 3 + OVERSHOOT * (p - 1) ** 2
}

/**
 * What the opening mark is doing `at` seconds into the video, given how long it is up for.
 * Read by the preview every frame and by the export once per picture it burns.
 */
export function openerBeat(
  opener: OpenerStyle | undefined,
  at: number,
  seconds: number,
): OpenerBeat {
  if (!opener?.show || !(seconds > 0)) return SETTLED
  if (opener.pop === false) return SETTLED
  const t = Math.max(0, at)
  if (t >= seconds) return { scale: 0, spin: 0, blob: 0 }

  const landing = Math.min(1, t / POP_IN)
  let scale = overshoot(landing)
  // The tilt is strongest as it lands and gone by the time it has settled.
  const spin = (1 - landing) * Math.sin(landing * Math.PI * 2) * 0.09

  if (t > POP_IN) {
    scale *= 1 + BREATH * Math.sin((t - POP_IN) * Math.PI * 2 * BREATHS_A_SECOND)
  }

  // It only ducks away if there is room to - on a short mark that would be most of its life,
  // and it would read as a glitch rather than as an ending.
  const leaving = seconds - POP_OUT
  if (seconds > POP_IN + POP_OUT + 0.15 && t > leaving) {
    const gone = (t - leaving) / POP_OUT
    scale *= 1 - gone * gone
  }

  return {
    scale: Math.max(0, scale),
    spin,
    blob: t < BLOB_FOR ? t / BLOB_FOR : 0,
  }
}

/** '#rrggbb' at some transparency, which is what a gradient stop needs. */
function tint(color: string, alpha: number): string {
  const hex = /^#([0-9a-f]{6})$/i.exec(String(color || ''))
  if (!hex) return `rgba(255, 212, 0, ${alpha})`
  const n = parseInt(hex[1], 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`
}

/**
 * The blob: a soft round splash that opens out from behind the mark and fades as it goes.
 * Out of round on purpose, like everything else here - a stamped circle reads as a
 * watermark and the eye skates over it.
 */
function drawBlob(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  color: string,
  open: number,
) {
  // Fastest at the start, the way anything that bursts is.
  const eased = 1 - (1 - open) ** 3
  const r = (size / 2) * (0.45 + (BLOB_TO - 0.45) * eased)
  const alpha = (1 - open) * BLOB_ALPHA
  if (alpha <= 0.01 || r <= 1) return

  const paint = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r)
  paint.addColorStop(0, tint(color, alpha))
  paint.addColorStop(0.55, tint(color, alpha * 0.55))
  paint.addColorStop(1, tint(color, 0))

  const STEPS = 64
  ctx.beginPath()
  for (let i = 0; i <= STEPS; i++) {
    const angle = (i / STEPS) * Math.PI * 2
    const wobble = 1 + Math.sin(angle * 3 + open * 4) * 0.06 + Math.sin(angle * 5 - open * 3) * 0.035
    const x = cx + Math.cos(angle) * r * 1.06 * wobble
    const y = cy + Math.sin(angle) * r * wobble
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.closePath()
  ctx.fillStyle = paint
  ctx.fill()
}

function ringPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  const START = -0.7
  const SWEEP = Math.PI * 2 * 1.09   // past its own beginning, the way a real pen does
  const STEPS = 96
  ctx.beginPath()
  for (let i = 0; i <= STEPS; i++) {
    const t = i / STEPS
    const angle = START + SWEEP * t
    // A little out of round, and drifting wider as the hand comes back round.
    const wobble = 1 + Math.sin(angle * 3) * 0.014 + t * 0.03
    const x = cx + Math.cos(angle) * r * 1.1 * wobble
    const y = cy + Math.sin(angle) * r * wobble
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
}

/**
 * An arrow coming in from one side and stopping just short of the spot, as ONE path: a shaft
 * that starts narrow and fattens towards the head, and the head itself. One path rather than
 * a stroked line, because a pen stroke that does not taper reads as a printed diagram - and
 * because the black edge can then be stroked round the whole thing in one go.
 */
function arrowPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  thickness: number,
  from: OpenerStyle['from'],
) {
  const dir = from === 'left' ? [-1, 0] : from === 'right' ? [1, 0] : from === 'above' ? [0, -1] : [0, 1]
  const clear = size * 0.2                        // never land ON the thing it points at
  const tip = [x + dir[0] * clear, y + dir[1] * clear]
  const tail = [x + dir[0] * (clear + size), y + dir[1] * (clear + size)]
  // Bent slightly sideways, so it is a drawn arrow rather than a printed one.
  const bend = size * 0.1
  const mid = [(tip[0] + tail[0]) / 2 - dir[1] * bend, (tip[1] + tail[1]) / 2 - dir[0] * bend]

  // The head is sized off the PEN as well as off the arrow: a fine pen draws a small head,
  // a fat one a big head. Getting this wrong is what makes an arrow look like a dart.
  const headLength = Math.max(thickness * 3, size * 0.17)
  const HEAD_SPREAD = 0.62        // wide enough to read as an arrowhead, not a spear

  const at = (t: number): [number, number] => [
    (1 - t) * (1 - t) * tail[0] + 2 * (1 - t) * t * mid[0] + t * t * tip[0],
    (1 - t) * (1 - t) * tail[1] + 2 * (1 - t) * t * mid[1] + t * t * tip[1],
  ]

  // Where the shaft stops and the head takes over.
  const shaftEnd = Math.max(0, 1 - headLength / Math.max(1, size))
  const angle = Math.atan2(at(1)[1] - at(0.92)[1], at(1)[0] - at(0.92)[0])

  const STEPS = 20
  const left: [number, number][] = []
  const right: [number, number][] = []
  for (let i = 0; i <= STEPS; i++) {
    const t = (i / STEPS) * shaftEnd
    const [px, py] = at(t)
    const [nx, ny] = at(Math.min(1, t + 0.01))
    const dx = nx - px
    const dy = ny - py
    const len = Math.hypot(dx, dy) || 1
    // Narrow where the hand started, full width by the head.
    const half = (thickness * (0.34 + 0.66 * (i / STEPS))) / 2
    left.push([px - (dy / len) * half, py + (dx / len) * half])
    right.push([px + (dy / len) * half, py - (dx / len) * half])
  }

  ctx.beginPath()
  left.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)))
  for (let i = right.length - 1; i >= 0; i--) ctx.lineTo(right[i][0], right[i][1])
  ctx.closePath()

  ctx.moveTo(tip[0], tip[1])
  ctx.lineTo(
    tip[0] - Math.cos(angle - HEAD_SPREAD) * headLength,
    tip[1] - Math.sin(angle - HEAD_SPREAD) * headLength,
  )
  ctx.lineTo(
    tip[0] - Math.cos(angle + HEAD_SPREAD) * headLength,
    tip[1] - Math.sin(angle + HEAD_SPREAD) * headLength,
  )
  ctx.closePath()
}

/**
 * The ring or arrow over the opening of the video. Nothing else on the overlay comes and
 * goes with time, which is why the export draws this one on its own and composites it with
 * a timer rather than baking it into the first clip's picture.
 */
export function drawOpener(
  ctx: CanvasRenderingContext2D,
  opener: OpenerStyle,
  beat: OpenerBeat = SETTLED,
) {
  if (!opener?.show) return
  const size = Math.max(40, CANVAS_W * opener.size)
  const x = CANVAS_W * opener.x
  const y = CANVAS_H * opener.y
  const thickness = Math.max(2, opener.thickness)
  // The dark edge is a share of the pen, or a fine pen would lose its edge altogether.
  const edge = Math.max(3, thickness * OPENER_EDGE)

  // The blob goes down first, so the mark lands on top of its own splash.
  if (beat.blob > 0) drawBlob(ctx, x, y, size, opener.color, beat.blob)
  if (beat.scale <= 0.001) return

  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  // Grown about the very spot it is marking, so it springs OUT of that spot rather than
  // sliding across the picture towards it.
  if (beat.scale !== 1 || beat.spin !== 0) {
    ctx.translate(x, y)
    ctx.scale(beat.scale, beat.scale)
    ctx.rotate(beat.spin)
    ctx.translate(-x, -y)
  }

  if (opener.kind === 'circle') {
    ringPath(ctx, x, y, size / 2)
    ctx.strokeStyle = '#000000'
    ctx.lineWidth = thickness + edge * 2
    ctx.stroke()
    ringPath(ctx, x, y, size / 2)
    ctx.strokeStyle = opener.color
    ctx.lineWidth = thickness
    ctx.stroke()
    ctx.restore()
    return
  }

  // Shaft and head are one path, so the edge goes round the outside of the whole arrow -
  // the same trick the writing uses: stroke first, then fill over the inner half of it.
  arrowPath(ctx, x, y, size, thickness, opener.from)
  ctx.strokeStyle = '#000000'
  ctx.lineWidth = edge * 2
  ctx.stroke()
  ctx.fillStyle = opener.color
  ctx.fill()

  ctx.restore()
}

/** Draw everything that sits on top of the video for one moment in time. */
export function drawOverlay(ctx: CanvasRenderingContext2D, input: OverlayInput) {
  const {
    title, titleColors, subtitle, strapline, caption, rank, entries, playing, dim,
  } = input
  // Anything that looks after itself - the title's size, the side list's size and where it
  // sits - is worked out HERE, in the drawing, from the same settings the export is handed.
  // That is the whole reason the preview and the MP4 cannot come out differently: there is
  // no fitted copy of the style stored anywhere for the two to disagree about.
  const style = fitStyle(input.style, {
    title, subtitle, strapline, entries: entries ?? [],
  })
  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H)
  ctx.save()

  // Only the preview asks for this, and it goes down FIRST so everything below is drawn
  // over it - exactly the order ffmpeg uses when it blacks the picture out for a break.
  if (dim && dim > 0) {
    ctx.fillStyle = `rgba(0, 0, 0, ${Math.min(1, dim)})`
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H)
  }

  // The opening mark is NOT drawn here. It is the one part of the overlay that moves while
  // a clip plays, so it lives on its own layer under this one - a separate canvas in the
  // preview, a separate run of pictures in the export. Anything else would mean redrawing
  // every word of the title thirty times a second to animate one ring.

  if (title.trim()) {
    drawPanel(ctx, style.titleBox, CANVAS_H * style.title.y)
    drawTextBlock(ctx, title, style.title, titleColors, CANVAS_H * style.title.y)
  }
  if (style.subtitle?.show && subtitle?.trim()) {
    drawTextBlock(ctx, subtitle, style.subtitle, null, CANVAS_H * style.subtitle.y)
  }
  if (style.badge.show && rank != null) {
    drawBadge(ctx, rank, style.badge)
  }
  if (entries && entries.length) {
    drawRail(ctx, style.rail, entries, playing ?? null)
  }
  if (style.caption.show !== false && caption.trim()) {
    drawTextBlock(ctx, caption, style.caption, null, CANVAS_H * style.caption.y)
  }
  if (style.strap?.show && strapline?.trim()) {
    drawTextBlock(ctx, strapline, style.strap, null, CANVAS_H * style.strap.y)
  }

  ctx.restore()
}

// --- measuring, for working a setting out before it is drawn -------------------------
// Nothing below draws anything. It answers "how big would that come out?" using the very
// same font, wrapping and spacing as the drawing above, which is what lets the one-press
// tune-up fit a title and a side list to the screen instead of guessing at numbers.

/** The width a block of writing has to fit inside. */
export const TEXT_WIDTH = CANVAS_W - SIDE_MARGIN * 2
export { LINE_SPACING }

// One throwaway canvas, kept for measuring only, so a fit does not cost a new one each time.
let measuring: CanvasRenderingContext2D | null = null
function measuringCtx(): CanvasRenderingContext2D | null {
  if (measuring) return measuring
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = CANVAS_W
  canvas.height = CANVAS_H
  measuring = canvas.getContext('2d')
  return measuring
}

/** How many lines this writing would wrap onto at this size. 0 if there is nothing to say. */
export function measureTextLines(
  text: string,
  style: Pick<TextStyle, 'fontSize' | 'allCaps'>,
): number {
  const shown = style.allCaps ? String(text || '').toUpperCase() : String(text || '')
  if (!shown.trim()) return 0
  const ctx = measuringCtx()
  if (!ctx) return 1
  ctx.font = fontFor(style.fontSize)
  return layout(ctx, shown, TEXT_WIDTH).length
}

/** How tall a block of writing stands, from the top line to the bottom of the last one. */
export function measureTextHeight(
  text: string,
  style: Pick<TextStyle, 'fontSize' | 'allCaps'>,
): number {
  return measureTextLines(text, style) * style.fontSize * LINE_SPACING
}

/** How wide and how tall the side list comes out with these settings and these names. */
export function measureRail(
  style: RailStyle,
  entries: RailEntry[],
): { width: number; height: number; nameWidth: number; naturalWidth: number } {
  if (!entries.length) return { width: 0, height: 0, nameWidth: 0, naturalWidth: 0 }
  const ctx = measuringCtx()
  if (!ctx) {
    // No canvas to measure with - fall back to the row maths, which needs no measuring.
    const height = style.fontSize * style.spacing * entries.length + style.fontSize * RAIL_PAD * 2
    return { width: 0, height, nameWidth: 0, naturalWidth: 0 }
  }
  const { panelW, panelH, nameWidth, naturalW } = railMetrics(ctx, style, entries)
  return { width: panelW, height: panelH, nameWidth, naturalWidth: naturalW }
}

/** How far in from the edge the side list sits. */
export const RAIL_EDGE = RAIL_MARGIN

// --- fitting: the writing and the list look after themselves -------------------------
// The problem this solves is the one everybody hits on their second video: you write a
// longer title, it wraps onto another line, the black band behind it grows - and now the
// countdown list underneath has to be dragged smaller by hand to get out of the way,
// which is exactly the part of the video that is supposed to be big.
//
// So nothing here is stored. The title's size, the band's height and the whole side list
// are worked out from the room actually left on screen, every time the overlay is drawn,
// by the file that draws it. Change the title and the list has already re-fitted.

/** Phones put their own buttons and captions over the very top and the bottom fifth. */
export const SAFE_TOP = 0.035
export const SAFE_BOTTOM = 0.82
/** The gap left between one part of the overlay and the next. */
export const GAP_BETWEEN = 0.03
/** However long the title gets, it stops shrinking here - below this it cannot be read. */
export const TITLE_FLOOR = 40
/** The breathing room inside the black band, as a share of the title's size. */
const TITLE_PAD = 0.46

const round3 = (n: number) => Number(n.toFixed(3))

/**
 * The biggest this title comes out at while staying on `maxLines` lines - never bigger
 * than the size that was set by hand, only smaller. That one-way rule is what makes the
 * fitting safe to leave on: a short title is drawn at exactly the size you chose.
 */
export function fitTitleSize(
  text: string,
  style: Pick<TextStyle, 'fontSize' | 'allCaps'>,
  maxLines: number,
): { fontSize: number; lines: number } {
  const trimmed = String(text || '').trim()
  if (!trimmed) return { fontSize: style.fontSize, lines: 0 }
  let fontSize = Math.max(TITLE_FLOOR, style.fontSize)
  let lines = measureTextLines(trimmed, { fontSize, allCaps: style.allCaps })
  while (fontSize > TITLE_FLOOR && lines > maxLines) {
    fontSize -= 2
    lines = measureTextLines(trimmed, { fontSize, allCaps: style.allCaps })
  }
  return { fontSize, lines }
}

/**
 * The title and its black band, after fitting. The band is only ever made TALLER than it
 * was set - a title that needs three lines gets a band that holds three lines - and the
 * whole thing is nudged down if that would have pushed it off the top of the screen.
 */
export function fittedTitle(
  style: Style,
  title: string,
): { title: TextStyle; titleBox: PanelStyle } {
  if (!style.titleFit?.on || !String(title || '').trim()) {
    return { title: style.title, titleBox: style.titleBox }
  }
  const maxLines = Math.max(1, Math.round(style.titleFit.maxLines || 2))
  const { fontSize, lines } = fitTitleSize(title, style.title, maxLines)
  const blockH = lines * fontSize * LINE_SPACING
  const height = Math.max(style.titleBox.height, (blockH + fontSize * TITLE_PAD * 2) / CANVAS_H)
  const half = Math.max(style.titleBox.show ? CANVAS_H * height : 0, blockH) / 2
  const y = Math.max(style.title.y, half / CANVAS_H)
  return {
    title: { ...style.title, fontSize, y: round3(y) },
    titleBox: { ...style.titleBox, height: round3(height) },
  }
}

/**
 * The band of screen the side list has to live in: under the title (and the teaser, if
 * there is one), above anything written along the bottom.
 *
 * The writing about a clip is allowed for at TWO lines whatever it actually says, because
 * the list must not move between one clip and the next - a countdown that shuffles up and
 * down as the captions change length looks broken.
 *
 * `style` must be the FITTED style, or the room would be measured against a title that is
 * not the one being drawn.
 */
export function railRoom(
  style: Style,
  title: string,
  subtitle?: string,
  strapline?: string,
): { top: number; bottom: number } {
  let top = CANVAS_H * SAFE_TOP
  if (String(title || '').trim()) {
    const textH = measureTextHeight(title, style.title)
    const boxH = style.titleBox.show ? CANVAS_H * style.titleBox.height : 0
    top = Math.max(top, CANVAS_H * style.title.y + Math.max(textH, boxH) / 2 + CANVAS_H * GAP_BETWEEN)
  }
  if (style.subtitle?.show && String(subtitle || '').trim()) {
    const h = measureTextHeight(subtitle as string, style.subtitle)
    top = Math.max(top, CANVAS_H * style.subtitle.y + h / 2 + CANVAS_H * GAP_BETWEEN)
  }

  let bottom = CANVAS_H * SAFE_BOTTOM
  if (style.caption?.show !== false) {
    const capH = 2 * style.caption.fontSize * LINE_SPACING
    bottom = Math.min(bottom, CANVAS_H * style.caption.y - capH / 2 - CANVAS_H * GAP_BETWEEN)
  }
  if (style.strap?.show && String(strapline || '').trim()) {
    const h = measureTextHeight(strapline as string, style.strap)
    bottom = Math.min(bottom, CANVAS_H * style.strap.y - h / 2 - CANVAS_H * GAP_BETWEEN)
  }

  // Everything else has eaten the screen. Rather than hand back a negative amount of
  // room - which would fit nothing at all - give the list the middle of what is there.
  if (bottom - top < CANVAS_H * 0.12) {
    const middle = (top + bottom) / 2
    top = middle - CANVAS_H * 0.06
    bottom = middle + CANVAS_H * 0.06
  }
  return { top, bottom }
}

/**
 * The biggest side list that fits between `top` and `bottom`, and where to sit it.
 *
 * Height is solved rather than searched for: for a given number size, the spacing the
 * rows would need is arithmetic. The rows are squeezed toward each other first, down to
 * `RAIL_TIGHT`, and only then are the numbers made smaller - so a taller title costs you
 * the gaps between your numbers long before it costs you the numbers.
 *
 * Width is the second question, and it is asked in the same order: a long name shrinks
 * the NAMES first, down to `RAIL_NAME_MIN`, and only if that still will not do does the
 * whole list come down a size - and never by more than `WIDTH_GIVES` of what the height
 * allowed. Past that point a name is simply too long for the room, and is cut short with
 * dots when it is drawn rather than dragging the whole countdown down with it.
 */
export function fitRailIntoRoom(
  rail: RailStyle,
  entries: RailEntry[],
  top: number,
  bottom: number,
): RailStyle {
  if (!entries.length) return rail
  const rows = entries.length
  const room = Math.max(1, bottom - top)
  const wanted = Math.max(RAIL_TIGHT, rail.spacing)
  const cap = Math.max(RAIL_FLOOR, Math.round(rail.maxFontSize || rail.fontSize))
  const budget = CANVAS_W * Math.min(1, Math.max(0.25, rail.widthShare ?? RAIL_WIDTH_SHARE))
  const asked = rail.nameScale ?? RAIL_NAME_SCALE

  /** The rows this size would have to be spaced at to fit the room. */
  const spacingFor = (size: number) => (room - size * RAIL_PAD * 2) / (rows * size)

  let fontSize = RAIL_FLOOR
  let spacing = RAIL_TIGHT
  for (let size = cap; size >= RAIL_FLOOR; size -= 2) {
    const needed = spacingFor(size)
    if (needed >= wanted) { fontSize = size; spacing = wanted; break }
    if (needed >= RAIL_TIGHT) { fontSize = size; spacing = round3(needed); break }
  }

  /**
   * How small the names have to be at this size to stay inside the width, and whether
   * that is even enough. One measurement is all it takes: a name's width moves with its
   * size, so the amount it is over by says how much smaller to make it.
   */
  function namesFor(size: number, rowGap: number): { nameScale: number; fits: boolean } {
    const probe = measureRail({ ...rail, fontSize: size, spacing: rowGap, nameScale: asked }, entries)
    const over = RAIL_MARGIN + probe.naturalWidth - budget
    if (over <= 0 || probe.nameWidth <= 0) return { nameScale: asked, fits: true }
    const left = Math.max(0, probe.nameWidth - over)
    const wants = asked * (left / probe.nameWidth)
    return { nameScale: round3(Math.max(RAIL_NAME_MIN, wants)), fits: wants >= RAIL_NAME_MIN }
  }

  let nameScale = asked
  const widthFloor = Math.max(RAIL_FLOOR, Math.round(fontSize * WIDTH_GIVES))
  for (let size = fontSize; size >= widthFloor; size -= 2) {
    const rowGap = Math.max(RAIL_TIGHT, Math.min(wanted, spacingFor(size)))
    const names = namesFor(size, rowGap)
    fontSize = size
    spacing = round3(rowGap)
    nameScale = names.nameScale
    if (names.fits) break
  }

  // Sit it in the middle of the room it was given, and never let it hang off either end.
  const { height } = measureRail({ ...rail, fontSize, spacing, nameScale }, entries)
  const half = height / 2
  const centre = Math.min(
    Math.max((top + bottom) / 2, half + CANVAS_H * 0.02),
    CANVAS_H - half - CANVAS_H * 0.02,
  )
  return { ...rail, fontSize, spacing, nameScale, y: round3(centre / CANVAS_H) }
}

/**
 * Where the big #number sits, so the list can be kept out from under it. The widest rank
 * in the countdown is the one measured - the badge must not shove the list about as the
 * video moves from #5 to #10.
 */
function badgeBox(
  style: Style,
  entries: RailEntry[],
): { left: number; right: number; top: number; bottom: number } {
  const widest = entries.reduce((most, e) => Math.max(most, e.rank), 1)
  const size = style.badge.fontSize
  const ctx = measuringCtx()
  let textW = size * 1.2
  if (ctx) {
    ctx.font = fontFor(size)
    textW = ctx.measureText(`#${widest}`).width
  }
  const boxW = textW + size * 0.34 * 2
  const boxH = size + size * 0.18 * 2
  const middle = CANVAS_H * style.badge.y
  return {
    left: (CANVAS_W - boxW) / 2,
    right: (CANVAS_W + boxW) / 2,
    top: middle - boxH / 2,
    bottom: middle + boxH / 2,
  }
}

/** Everything the fitting needs to know that is not in the style itself. */
export type FitInput = {
  title: string
  subtitle?: string
  strapline?: string
  entries: RailEntry[]
}

// The overlay is redrawn thirty times a second while the preview plays, and the answer
// only changes when a setting or a word does. So the last one is kept.
let lastFitKey = ''
let lastFit: Style | null = null

/**
 * The style as it is actually drawn: your settings, with whatever looks after itself
 * fitted to the room on screen. Everything that needs a fitted number - the drawing, and
 * the settings panels that tell you what it came out at - comes through here, so there is
 * exactly one answer.
 */
export function fitStyle(style: Style, input: FitInput): Style {
  const entries = input.entries ?? []
  const wantsFit = style.titleFit?.on || (style.rail?.autoFit && style.rail.show)
  if (!wantsFit) return style

  const key = JSON.stringify([
    style, input.title, input.subtitle, input.strapline,
    entries.map((e) => [e.rank, e.label]),
  ])
  if (key === lastFitKey && lastFit) return lastFit

  const titled = fittedTitle(style, input.title)
  let next: Style = { ...style, title: titled.title, titleBox: titled.titleBox }
  if (style.rail?.autoFit && style.rail.show && entries.length) {
    const room = railRoom(next, input.title, input.subtitle, input.strapline)

    // The big #number is the one part of the overlay that is neither above the list nor
    // below it - it is a block dropped into the middle of the screen. So it is dealt with
    // twice over: the list takes the taller of the two pieces of room the badge leaves,
    // and only when the badge is sitting dead in the middle of that room - where moving
    // out of its way would cost more than half the screen - does the list give up WIDTH
    // instead, which costs a long name some size and costs the numbers nothing.
    let rail = next.rail
    let { top, bottom } = room
    if (next.badge.show) {
      const badge = badgeBox(next, entries)
      const level = badge.bottom > top && badge.top < bottom
      if (level) {
        const whole = bottom - top
        const above = badge.top - CANVAS_H * GAP_BETWEEN - top
        const below = bottom - (badge.bottom + CANVAS_H * GAP_BETWEEN)
        const best = Math.max(above, below)
        if (best >= whole * 0.45) {
          if (above >= below) bottom = top + above
          else top = bottom - below
        } else {
          const gap = CANVAS_W * 0.02
          const clear = rail.side === 'left' ? badge.left - gap : CANVAS_W - badge.right - gap
          rail = { ...rail, widthShare: Math.min(rail.widthShare, round3(clear / CANVAS_W)) }
        }
      }
    }

    next = { ...next, rail: fitRailIntoRoom(rail, entries, top, bottom) }
  }

  lastFitKey = key
  lastFit = next
  return next
}

// --- the cold open --------------------------------------------------------------------
// A few seconds in front of the video with the picture scrambled, the title sharp on top
// of it and the hook being read out. It is drawn here, by the same file as everything
// else, and in the same two layers the rest of the overlay uses: one STILL picture for the
// writing that does not move, and one picture PER FRAME for the things that do - the words
// appearing as they are spoken, and the mark springing in. The export gets exactly these
// two layers as PNGs, which is why the intro in the preview and the intro in the MP4 are
// the same intro.

/**
 * How small the picture is squashed down to before it is blown back up again - which is
 * all a mosaic is. `pixels` is the size of one block on the finished 1080-wide frame, so
 * the number on the slider means the same thing here and in ffmpeg.
 *
 * server/render.js has this sum in it too; change one and you must change the other, or
 * the preview would scramble the picture more (or less) than the video does.
 */
export function mosaicSize(pixels: number): { w: number; h: number } {
  const block = Math.max(4, Math.min(240, Math.round(pixels) || 0))
  return {
    w: Math.max(2, Math.round(CANVAS_W / block)),
    h: Math.max(2, Math.round(CANVAS_H / block)),
  }
}

// The little canvas the picture is squashed onto. Kept, so a moving intro does not make
// one thirty times a second.
let mosaic: HTMLCanvasElement | null = null

/**
 * Where a picture lands when it is filled to the frame and cropped - what `scale=...
 * :force_original_aspect_ratio=increase` then `crop` does to every clip in the render.
 * Both ways of drawing the intro's picture frame it through here, so a scrambled opening
 * and a clear one are cropped identically.
 */
function coverBox(sourceWidth: number, sourceHeight: number) {
  const scale = Math.max(CANVAS_W / sourceWidth, CANVAS_H / sourceHeight)
  const w = sourceWidth * scale
  const h = sourceHeight * scale
  return { x: (CANVAS_W - w) / 2, y: (CANVAS_H - h) / 2, w, h }
}

/**
 * Draw a picture into the frame as it is - filled and cropped, nothing done to it.
 *
 * This is the cold open with the scramble off, which is what an OPENING CLIP of its own
 * wants: it is seen here and nowhere else, so there is nothing to hide, and hiding it
 * would only waste the footage.
 */
export function drawCover(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  sourceWidth: number,
  sourceHeight: number,
) {
  if (!sourceWidth || !sourceHeight) return
  const box = coverBox(sourceWidth, sourceHeight)
  ctx.save()
  ctx.imageSmoothingEnabled = true
  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H)
  ctx.drawImage(source, box.x, box.y, box.w, box.h)
  ctx.restore()
}

/**
 * Draw a picture into the frame, scrambled: squashed down to a handful of blocks and blown
 * straight back up with the smoothing off. The source is fitted the way every clip is -
 * filled to the frame and cropped - so what is scrambled is what would have been on screen.
 */
export function drawPixelated(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  sourceWidth: number,
  sourceHeight: number,
  pixels: number,
) {
  if (!sourceWidth || !sourceHeight) return
  const { w, h } = mosaicSize(pixels)
  if (!mosaic) mosaic = document.createElement('canvas')
  mosaic.width = w
  mosaic.height = h
  const small = mosaic.getContext('2d')
  if (!small) return

  // Fill and crop, exactly as the render frames a clip.
  const box = coverBox(sourceWidth, sourceHeight)
  // Smoothing ON for the way down, so each block is the AVERAGE of what was in it. Turning
  // it off here would sample one pixel per block instead, and fine detail - a crowd, a
  // caption - would survive the scramble perfectly readable. ffmpeg is told `area` for the
  // same reason.
  small.imageSmoothingEnabled = true
  small.clearRect(0, 0, w, h)
  small.drawImage(
    source,
    box.x * (w / CANVAS_W),
    box.y * (h / CANVAS_H),
    box.w * (w / CANVAS_W),
    box.h * (h / CANVAS_H),
  )

  ctx.save()
  ctx.imageSmoothingEnabled = false
  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H)
  ctx.drawImage(mosaic, 0, 0, w, h, 0, 0, CANVAS_W, CANVAS_H)
  ctx.restore()
}

/**
 * The part of the intro that never moves: the black band and the title, in exactly the
 * place and at exactly the size the video itself will use them - which is the whole trick.
 * The cut out of the intro lands with the title unmoved, so it reads as the same video
 * coming into focus rather than as two videos stuck together.
 *
 * Nothing else is drawn. The side list, the rank badge and the writing about a clip all
 * belong to the video, and the point of the intro is that there is nothing to read but
 * the title.
 */
export function drawIntroWriting(
  ctx: CanvasRenderingContext2D,
  input: { style: Style; title: string; titleColors: Record<string, string> },
) {
  const style = fitStyle(input.style, { title: input.title, entries: [] })
  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H)
  if (!input.title.trim()) return
  ctx.save()
  drawPanel(ctx, style.titleBox, CANVAS_H * style.title.y)
  drawTextBlock(ctx, input.title, style.title, input.titleColors, CANVAS_H * style.title.y)
  ctx.restore()
}

/**
 * The part of the intro that DOES move, one frame at a time: the hook written up as it is
 * spoken, and the mark springing in. Both are see-through, so this layer is cheap to send
 * as a run of pictures - which is the only way a moving thing can reach ffmpeg at all.
 *
 * `words` is the lump of the line being said right now, empty for a silent moment. `at` is
 * how far into the video we are, and `null` draws the mark settled, for placing it.
 */
export function drawIntroMoment(
  ctx: CanvasRenderingContext2D,
  input: {
    style: Style
    words: string
    at: number | null
    markLife: number
  },
) {
  const { style, words, at, markLife } = input
  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H)

  if (style.opener?.show && markLife > 0 && (at == null || at < markLife)) {
    drawOpener(ctx, style.opener, at == null ? SETTLED : openerBeat(style.opener, at, markLife))
  }

  const subs = style.intro?.subs
  if (subs?.show && words.trim()) {
    drawTextBlock(ctx, words, subs, null, CANVAS_H * subs.y)
  }
}
