// What a TikTok search hands back. The engine (server/tiktok.js) asks, reads and chooses;
// the page only shows what it chose, which is why nothing here scores anything.

export interface FoundTikTok {
  id: string
  url: string
  description: string
  username: string
  creatorName: string
  creatorFollowers: number | null
  /** A signed TikTok link that stops working after a few hours. May be missing. */
  thumbnail: string | null
  views: number | null
  likes: number | null
  comments: number | null
  shares: number | null
  saves: number | null
  seconds: number
  postedAt: string | null
  language: string | null
  /** Where TikTok's own search put it, before this app re-ordered them. */
  tiktokPlace: number
  /** The search words its caption or creator name contains. */
  matched: string[]
  score: number
  /** Each 0-100, so the card can say why it was picked. */
  parts: { relevance: number; popularity: number; recency: number }
}

export interface TikTokSearch {
  query: string
  when: string
  results: FoundTikTok[]
  /** How many usable videos the search came back with before the best five were chosen. */
  considered: number
  searchedAt: string
  cached: boolean
  creditsUsed: number
  creditsLeft: number | null
}

export interface SearchKey {
  set: boolean
  from: 'env' | 'saved' | null
  last4: string | null
}

/** 12400000 -> "12.4M", 8300 -> "8.3K", 950 -> "950". */
export function compact(n: number | null): string {
  if (n === null || !Number.isFinite(n)) return '-'
  const units: [number, string][] = [[1e9, 'B'], [1e6, 'M'], [1e3, 'K']]
  for (const [size, unit] of units) {
    if (n >= size) {
      const v = n / size
      return `${v < 10 ? v.toFixed(1).replace(/\.0$/, '') : Math.round(v)}${unit}`
    }
  }
  return String(Math.round(n))
}

/** When a video went up, the way a person says it: "3 days ago", "5 months ago", "2 years ago". */
export function postedAgo(iso: string | null, now = Date.now()): string {
  if (!iso) return 'date unknown'
  const days = Math.floor((now - Date.parse(iso)) / 86400000)
  if (!Number.isFinite(days)) return 'date unknown'
  if (days < 1) return 'today'
  if (days === 1) return 'yesterday'
  if (days < 31) return `${days} days ago`
  const months = Math.max(1, Math.floor(days / 30.4))
  if (months < 12) return `${months} month${months === 1 ? '' : 's'} ago`
  const years = Math.floor(days / 365)
  return `${years} year${years === 1 ? '' : 's'} ago`
}
