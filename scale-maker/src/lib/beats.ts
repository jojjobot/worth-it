/**
 * The beat list: plain seconds, sorted, no two closer than MIN_GAP. Everything that edits it
 * lives here so the page only calls these - and so node can test them (verify:beats).
 */

/** Two beats closer than this are one beat (a double tap, a nudge onto a neighbour). */
export const MIN_GAP = 0.05

export function tidy(beats: number[], seconds = Infinity): number[] {
  const sorted = beats.filter((t) => Number.isFinite(t) && t >= 0 && t <= seconds).sort((a, b) => a - b)
  const out: number[] = []
  for (const t of sorted) if (!out.length || t - out[out.length - 1] >= MIN_GAP) out.push(Math.round(t * 1000) / 1000)
  return out
}

/**
 * The detector gives ONE tempo and where the first beat falls; the track is assumed to keep
 * that tempo throughout, so the beats are a steady grid - reaching back before `offset` too.
 */
export function gridFrom(bpm: number, offset: number, seconds: number): number[] {
  if (!(bpm > 0) || !(seconds > 0)) return []
  const step = 60 / bpm
  const first = offset - Math.floor(offset / step) * step
  const out: number[] = []
  for (let t = first; t <= seconds; t += step) out.push(t)
  return tidy(out, seconds)
}

/** The usual spacing between beats (the median, so one odd tap does not skew it). */
export function typicalGap(beats: number[]): number | null {
  if (beats.length < 2) return null
  const gaps = beats.slice(1).map((t, i) => t - beats[i]).sort((a, b) => a - b)
  return gaps[Math.floor(gaps.length / 2)]
}

/** Twice as many: a beat added halfway between each pair. For a tempo found at HALF speed. */
export function doubled(beats: number[]): number[] {
  const out: number[] = []
  beats.forEach((t, i) => {
    out.push(t)
    if (i < beats.length - 1) out.push((t + beats[i + 1]) / 2)
  })
  return tidy(out)
}

/** Every other beat. For a tempo found at DOUBLE speed. */
export const halved = (beats: number[]): number[] => beats.filter((_, i) => i % 2 === 0)

/** Everything moved by half a beat: for a grid that landed on the off-beat. */
export function shiftedHalf(beats: number[], seconds = Infinity): number[] {
  const gap = typicalGap(beats)
  if (gap === null) return beats
  return tidy(beats.map((t) => t + gap / 2), seconds)
}

export function nudged(beats: number[], index: number, by: number, seconds = Infinity): number[] {
  return tidy(beats.map((t, i) => (i === index ? t + by : t)), seconds)
}

export const without = (beats: number[], index: number) => beats.filter((_, i) => i !== index)
export const withBeat = (beats: number[], t: number, seconds = Infinity) => tidy([...beats, t], seconds)
