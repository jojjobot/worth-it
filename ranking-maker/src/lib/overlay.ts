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
  const nameSize = Math.round(size * RAIL_NAME_SCALE)
  const gap = size * RAIL_GAP
  const pad = size * RAIL_PAD
  const rowHeight = size * style.spacing
  const maxNameWidth = CANVAS_W * 0.5

  // Measure across EVERY row, including names not revealed yet, so the panel is the
  // same width from the first clip to the last instead of growing as names appear.
  ctx.font = fontFor(size)
  let numberWidth = 0
  for (const row of rows) numberWidth = Math.max(numberWidth, ctx.measureText(String(row.rank)).width)
  ctx.font = fontFor(nameSize)
  let nameWidth = 0
  for (const row of rows) {
    const text = row.label.trim()
    if (text) nameWidth = Math.max(nameWidth, Math.min(ctx.measureText(text).width, maxNameWidth))
  }

  return {
    rows,
    size,
    nameSize,
    gap,
    pad,
    rowHeight,
    numberWidth,
    maxNameWidth,
    panelW: numberWidth + (nameWidth ? gap + nameWidth : 0) + pad * 2,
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
    style, title, titleColors, subtitle, strapline, caption, rank, entries, playing, dim,
  } = input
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
): { width: number; height: number } {
  if (!entries.length) return { width: 0, height: 0 }
  const ctx = measuringCtx()
  if (!ctx) {
    // No canvas to measure with - fall back to the row maths, which needs no measuring.
    return { width: 0, height: style.fontSize * style.spacing * entries.length + style.fontSize * RAIL_PAD * 2 }
  }
  const { panelW, panelH } = railMetrics(ctx, style, entries)
  return { width: panelW, height: panelH }
}

/** How far in from the edge the side list sits. */
export const RAIL_EDGE = RAIL_MARGIN
