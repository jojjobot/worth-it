/** 74.2 seconds -> "1:14" */
export function clock(seconds: number): string {
  const s = Math.max(0, seconds)
  const m = Math.floor(s / 60)
  const rest = Math.floor(s % 60)
  return `${m}:${String(rest).padStart(2, '0')}`
}

/** 4.25 -> "4.3 seconds", 0.5 -> "0.5 seconds" */
export function seconds(value: number): string {
  const v = Math.max(0, value)
  return `${v < 10 ? v.toFixed(1) : Math.round(v)} sec`
}
