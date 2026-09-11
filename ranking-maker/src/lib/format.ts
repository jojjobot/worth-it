/** 74.2 seconds -> "1:14" */
export function clock(seconds: number): string {
  const s = Math.max(0, seconds)
  const m = Math.floor(s / 60)
  const rest = Math.floor(s % 60)
  return `${m}:${String(rest).padStart(2, '0')}`
}

/**
 * 13068402 -> "12.5 MB". Counted in 1024s, the way Windows and macOS count in their own
 * file lists, so the number here is the number the user sees next to the file.
 */
export function megabytes(bytes: number): string {
  const mb = Math.max(0, Number(bytes) || 0) / (1024 * 1024)
  if (mb < 0.1) return 'under 0.1 MB'
  return `${mb < 100 ? mb.toFixed(1) : Math.round(mb)} MB`
}

/** 4.25 -> "4.3 seconds", 0.5 -> "0.5 seconds" */
export function seconds(value: number): string {
  const v = Math.max(0, value)
  return `${v < 10 ? v.toFixed(1) : Math.round(v)} sec`
}
