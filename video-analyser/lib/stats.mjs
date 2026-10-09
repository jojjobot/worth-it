// Small number helpers shared by the stages.

export function mean(xs) {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null
}

export function median(xs) {
  if (!xs.length) return null
  const s = [...xs].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

/** "3.47" - two decimals, the way every timestamp in the outputs is written. */
export const t2 = (s) => (s == null ? '-' : s.toFixed(2))

/** "0:03.47" for anything a minute or longer, "3.47 s" below. */
export function clock(s) {
  if (s == null) return '-'
  if (s < 60) return `${s.toFixed(2)} s`
  const m = Math.floor(s / 60)
  return `${m}:${(s - m * 60).toFixed(2).padStart(5, '0')}`
}

export function dB(x) {
  return x > 1e-10 ? 20 * Math.log10(x) : -200
}
