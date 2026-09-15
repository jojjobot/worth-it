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

/**
 * When something was last touched, said the way a person would say it:
 * "just now", "20 minutes ago", "yesterday", "3 days ago", then the date itself.
 */
export function whenever(iso: string): string {
  const then = Date.parse(iso)
  if (!Number.isFinite(then)) return 'some time ago'
  const mins = Math.round((Date.now() - then) / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins} minute${mins === 1 ? '' : 's'} ago`
  const hours = Math.round(mins / 60)
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`
  const days = Math.round(hours / 24)
  if (days === 1) return 'yesterday'
  if (days < 14) return `${days} days ago`
  return new Date(then).toLocaleDateString()
}

/** 4.25 -> "4.3 seconds", 0.5 -> "0.5 seconds" */
export function seconds(value: number): string {
  const v = Math.max(0, value)
  return `${v < 10 ? v.toFixed(1) : Math.round(v)} sec`
}
