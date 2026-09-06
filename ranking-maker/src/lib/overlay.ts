// The one piece of drawing code in the app.
// The live preview uses it, and the exported video uses it too - which is why what
// you see on screen is exactly what ends up in the MP4.
import type { Style, TextStyle } from './types'

export const CANVAS_W = 1080
export const CANVAS_H = 1920

const SIDE_MARGIN = 70          // keep text away from the very edge
const LINE_SPACING = 1.12

// A heavy face that exists on both Windows and macOS, so a video looks the same anywhere.
const FONT_STACK = '"Arial Black", "Arial Bold", Gadget, "Helvetica Neue", Helvetica, Arial, sans-serif'
const fontFor = (size: number) => `900 ${size}px ${FONT_STACK}`

export type OverlayInput = {
  style: Style
  title: string
  highlightedWords: number[]
  caption: string
  rank: number | null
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
 * Draw one block of text, centred, with an outline, with chosen words in a second colour.
 * Returns the height it took up.
 */
function drawTextBlock(
  ctx: CanvasRenderingContext2D,
  text: string,
  style: TextStyle,
  highlighted: number[],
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
      ctx.fillStyle = highlighted.includes(word.index) ? style.highlightColor : style.color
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

/** Draw everything that sits on top of the video for one moment in time. */
export function drawOverlay(ctx: CanvasRenderingContext2D, input: OverlayInput) {
  const { style, title, highlightedWords, caption, rank } = input
  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H)
  ctx.save()

  if (title.trim()) {
    drawTextBlock(ctx, title, style.title, highlightedWords, CANVAS_H * style.title.y)
  }
  if (style.badge.show && rank != null) {
    drawBadge(ctx, rank, style.badge)
  }
  if (caption.trim()) {
    drawTextBlock(ctx, caption, style.caption, [], CANVAS_H * style.caption.y)
  }

  ctx.restore()
}
