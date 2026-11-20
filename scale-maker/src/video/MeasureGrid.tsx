/**
 * The measuring grid (settings.measureGrid, 2026-11-20, the user: "put some kind of scale with a z and x axis
 * into the background ... so it looks like each planet is actually being measured").
 *
 * A floor plane - the X/Z plane through the objects' centre line - seen in PERSPECTIVE from MEASURE.elevation
 * degrees above it, drawn under the objects. Its origin is the LEFT EDGE of the object the camera is on, so
 * the X axis reads 0 there and the object's own size at its right edge. Grid lines are real lengths: 1, 10,
 * 100 x a power of ten metres, the finer level fading in and out as the camera zooms, so the spacing never
 * jumps. Along the z = 0 line the scale is EXACT (the same px per metre as the object); behind it the plane
 * recedes to a vanishing point. Numbers on both axes in the object's own unit. Drawn from the camera alone,
 * so preview == export.
 */
import React from 'react'
import { formatMetres } from '../lib/parse'

export const MEASURE = {
  /** Degrees the eye is above the plane (rings drawn at tilt 12-16 then lie nearly in it). */
  elevation: 16,
  /** Perspective distance, px: smaller = stronger perspective. */
  distance: 1700,
  /** The finest grid's spacing on screen is at least this many px before it shows at all. */
  minPx: 14,
  /** ...and fully shown from this. */
  fullPx: 70,
  /** A level's lines get numbers once they are this far apart on screen. */
  labelPx: 190,
  /** How far towards the viewer (z < 0) and away (z > 0) the plane is drawn, x distance. */
  near: 0.55,
  far: 14,
  /** Colours: the grid, the X axis, the Z axis. */
  grid: '#7fdcff',
  x: '#ff5c8a',
  z: '#5cf0ff',
}

type Props = {
  /** px per metre at the object's centre line. */
  s: number
  /** Screen x of the measured object's left edge, and the y of its centre line. */
  ox: number
  oy: number
  width: number
  height: number
  /** The unit the object was typed in (labels use it). */
  unit: string | null
  /** 0-1, the whole grid. */
  opacity: number
  /** Caption scale (fontSize / 46). */
  k: number
  font: string
}

const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)))
  return t * t * (3 - 2 * t)
}

export function MeasureGrid({ s, ox, oy, width, height, unit, opacity, k, font }: Props) {
  if (!(s > 0) || opacity <= 0.002) return null
  const D = MEASURE.distance
  const e = (MEASURE.elevation * Math.PI) / 180
  const sin = Math.sin(e)
  const cos = Math.cos(e)
  const cx = width / 2
  // Floor point (x, z) in px at the centre line's scale, x from the origin -> screen.
  const at = (x: number, z: number) => {
    const depth = D + z * cos
    const f = D / depth
    return { x: cx + (ox + x - cx) * f, y: oy - z * sin * f }
  }
  const zNear = -MEASURE.near * D
  const zFar = MEASURE.far * D
  // How far either side of the origin lines are drawn: wide enough to fill the far end of the plane.
  const xSpan = width * (1 + MEASURE.far)

  // Three levels of lines, 10x apart: the finest fades in as it opens up past minPx.
  const base = Math.pow(10, Math.floor(Math.log10(MEASURE.minPx / s)))
  const levels = [base, base * 10, base * 100, base * 1000].map((metres) => ({ metres, px: metres * s }))
    .filter((l) => l.px <= width * 3)
    .map((l) => ({ ...l, a: smooth(MEASURE.minPx, MEASURE.fullPx, l.px) }))
    .filter((l) => l.a > 0.01)

  const lines: React.ReactNode[] = []
  const fogZ = (z: number) => (z >= 0 ? Math.exp(-z / (3.2 * D)) : 1 - Math.pow(z / zNear, 2))
  let key = 0
  for (const l of levels) {
    const strong = 0.08 + 0.22 * Math.min(1, l.px / 600)
    // Lines across (constant z): X-parallel, one horizontal segment each.
    const firstZ = Math.ceil(zNear / l.px)
    const lastZ = Math.min(Math.floor(zFar / l.px), firstZ + 400)
    for (let m = firstZ; m <= lastZ; m++) {
      const z = m * l.px
      if (m === 0) continue // the X axis is drawn on its own
      const a = l.a * strong * fogZ(z)
      if (a < 0.006) continue
      const p = at(-xSpan, z)
      const q = at(xSpan, z)
      lines.push(<line key={key++} x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke={MEASURE.grid} strokeOpacity={a} strokeWidth={1.4} />)
    }
    // Lines going back (constant x): Z-parallel, converging on the vanishing point.
    const firstX = Math.ceil((-ox - width * 2) / l.px)
    const lastX = Math.min(Math.floor((width * 3 - ox) / l.px), firstX + 400)
    for (let n = firstX; n <= lastX; n++) {
      if (n === 0) continue // the Z axis
      const x = n * l.px
      const p = at(x, zNear)
      const q = at(x, zFar)
      // Fades out sideways so the plane has no hard end.
      const side = 1 - smooth(width * 0.7, width * 1.6, Math.abs(ox + x - cx))
      const a = l.a * strong * side
      if (a < 0.006) continue
      lines.push(
        <line key={key++} x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke={MEASURE.grid} strokeOpacity={a} strokeWidth={1.4} />,
      )
    }
  }

  // Numbers: on the coarsest level that is at least labelPx apart (the next finer one fades in towards it).
  const labelLevels = levels.filter((l) => l.px >= MEASURE.labelPx * 0.6)
  const label = labelLevels.length ? labelLevels[0] : levels[levels.length - 1]
  const labelA = label ? smooth(MEASURE.labelPx * 0.6, MEASURE.labelPx, label.px) : 0
  const fs = 22 * k
  const words = (m: number) => (m === 0 ? '0' : formatMetres(Number(m.toPrecision(6)), unit))
  const texts: React.ReactNode[] = []
  if (label && labelA > 0.02) {
    // X ticks along the axis, just under it.
    // Never left of the origin: measuring starts at the object's edge (no negative lengths mid-slide).
    const first = Math.max(0, Math.ceil(-ox / label.px))
    const last = Math.floor((width - ox) / label.px)
    for (let n = first; n <= last && n - first < 40; n++) {
      const p = at(n * label.px, 0)
      if (p.x < 30 || p.x > width - 30) continue
      texts.push(<line key={key++} x1={p.x} y1={p.y - 12 * k} x2={p.x} y2={p.y + 12 * k} stroke={MEASURE.x} strokeOpacity={0.9 * labelA} strokeWidth={3} />)
      texts.push(
        <text key={key++} x={p.x} y={p.y + 14 * k + fs} fill="#fff" fillOpacity={0.85 * labelA} fontSize={fs} fontWeight={700} textAnchor="middle" style={{ fontVariantNumeric: 'tabular-nums' }}>
          {words(n * label.metres)}
        </text>,
      )
    }
    // Z ticks going back along the Z axis, beside it, shrinking with distance.
    let lastY = Infinity
    for (let m = 1; m <= 30; m++) {
      const z = m * label.px
      if (z > zFar) break
      const p = at(0, z)
      const f = D / (D + z * cos)
      if (f * fs < 9 || p.y < 60) break
      // Far back they bunch up: skip any that would sit on the one before.
      if (lastY - p.y < fs * f * 1.5) continue
      lastY = p.y
      const a = labelA * fogZ(z)
      texts.push(<line key={key++} x1={p.x - 10 * k * f} y1={p.y} x2={p.x + 10 * k * f} y2={p.y} stroke={MEASURE.z} strokeOpacity={0.9 * a} strokeWidth={3 * f} />)
      texts.push(
        <text key={key++} x={p.x - 16 * k * f} y={p.y + (fs * f) / 3} fill="#fff" fillOpacity={0.75 * a} fontSize={fs * f} fontWeight={700} textAnchor="end" style={{ fontVariantNumeric: 'tabular-nums' }}>
          {words(m * label.metres)}
        </text>,
      )
    }
  }

  // The axes themselves, brighter, with their letters.
  const xa = at(-ox - width, 0)
  const xb = at(width * 2 - ox, 0)
  const za = at(0, zNear)
  const zb = at(0, zFar)
  const xEnd = { x: width - 34 * k, y: oy }
  const vanish = at(0, zFar * 0.25)
  return (
    <svg width={width} height={height} style={{ position: 'absolute', left: 0, top: 0, opacity, fontFamily: font, overflow: 'visible' }}>
      <defs>
        <filter id="measure-glow" x="-10%" y="-10%" width="120%" height="120%">
          <feGaussianBlur stdDeviation="3" result="b" />
          <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>
      {lines}
      <g filter="url(#measure-glow)">
        <line x1={xa.x} y1={xa.y} x2={xb.x} y2={xb.y} stroke={MEASURE.x} strokeOpacity={0.85} strokeWidth={3} />
        <line x1={za.x} y1={za.y} x2={zb.x} y2={zb.y} stroke={MEASURE.z} strokeOpacity={0.85} strokeWidth={3} />
      </g>
      {texts}
      <text x={xEnd.x} y={xEnd.y - 16 * k} fill={MEASURE.x} fontSize={34 * k} fontWeight={900} textAnchor="end">X</text>
      {vanish.y > 80 && vanish.x > 0 && vanish.x < width && (
        <text x={vanish.x + 18 * k} y={vanish.y} fill={MEASURE.z} fontSize={30 * k} fontWeight={900}>Z</text>
      )}
    </svg>
  )
}
