/**
 * The measuring ruler (settings.measureRuler, 2026-11-20, copied from An-Ki Scale's "Planet Size Comparison:
 * Venus to the Sun", UqKB1mFbOmM, measured on its frames at 1080 wide): a STILL ruler on the left - it never
 * moves while the planets zoom past - standing on a thin white ground line across the whole frame, drawn OVER
 * the objects. Ten big sections, each with a half mark and ten small marks, centred 82 px from the left edge,
 * 736 px tall in theirs (their ground is at 69%, ours at GROUND_Y - the ruler stands on ours).
 */
import React from 'react'

export const RULER = { x: 82, tall: 736, sections: 10, major: 55, half: 38, minor: 16 }

export function MeasureRuler({ ground, width }: { ground: number; width: number }) {
  const top = ground - RULER.tall
  const step = RULER.tall / (RULER.sections * 10)
  const marks: React.ReactNode[] = []
  for (let i = 0; i <= RULER.sections * 10; i++) {
    const y = top + i * step
    const w = i % 10 === 0 ? RULER.major : i % 5 === 0 ? RULER.half : RULER.minor
    const big = i % 5 === 0
    marks.push(<line key={i} x1={RULER.x - w / 2} x2={RULER.x + w / 2} y1={y} y2={y} stroke="#fff" strokeOpacity={big ? 0.95 : 0.8} strokeWidth={big ? 2.6 : 1.6} />)
  }
  return (
    <svg width={width} height={ground + 4} style={{ position: 'absolute', left: 0, top: 0, pointerEvents: 'none' }}>
      <line x1={RULER.x} x2={RULER.x} y1={top} y2={ground} stroke="#fff" strokeOpacity={0.35} strokeWidth={1.2} />
      {marks}
      <line x1={0} x2={width} y1={ground} y2={ground} stroke="#fff" strokeOpacity={0.9} strokeWidth={2.5} />
    </svg>
  )
}
