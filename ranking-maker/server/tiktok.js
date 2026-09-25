// Finding TikToks to use as footage: type what you are after, get the five best back.
//
// WHERE THE VIDEOS COME FROM. TikTok has no search a program is allowed to use, and every
// free way round that was tried on 2026-09-25 and is shut: tiktok.com answers 403 to
// anything that is not its own web app (its search needs a signature its security script
// makes), yt-dlp has no TikTok search at all and marks its hashtag reader broken, the free
// tikwm scraper sits behind a Cloudflare challenge, and DuckDuckGo/Bing either refuse or
// return one result. So this uses ScrapeCreators (scrapecreators.com): one plain web
// request per search, ONE credit each, 100 free credits with no card, pay as you go, and
// credits that never expire. It needs a key, which is the only secret in this app.
//
// THE KEY is read from the SCRAPECREATORS_API_KEY environment variable if that is set, or
// else from data/scrapecreators.json, where the page puts one pasted into it. data/ is
// git-ignored, and only the last four characters ever go back to the page.
//
// NOTHING IS SPENT BY ITSELF. A search happens on a press, never on typing, and an answer
// is kept for a few hours under its own question, so asking the same thing twice is free.
// It is kept for hours and not for ever because every thumbnail TikTok hands out is a
// signed link with an expiry stamp in it - an old answer would come back with no pictures.
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { DATA_DIR } from './paths.js'

export const SEARCH_URL = 'https://api.scrapecreators.com/v1/tiktok/search/keyword'
const KEY_FILE = path.join(DATA_DIR, 'scrapecreators.json')
const CACHE_DIR = path.join(DATA_DIR, 'tiktok-search')
const KEEP_FOR_HOURS = 6
const WAIT_SECONDS = 45

/** How many come back. Five, because a ranking video is a top five. */
export const WANTED = 5
/** One creator may not fill the list: five clips from one account is one clip, five times. */
const PER_CREATOR = 2
/** Below this many usable videos on the first page, a second page is worth a second credit. */
const FETCH_MORE_BELOW = 12
const MAX_PAGES = 2

/** The time windows ScrapeCreators understands, in the words the page shows. */
export const WHEN = {
  'all-time': 'Any time',
  'last-6-months': 'The last 6 months',
  'last-3-months': 'The last 3 months',
  'this-month': 'This month',
  'this-week': 'This week',
}

// --- the key -------------------------------------------------------------------------

function savedKey() {
  try {
    const key = JSON.parse(readFileSync(KEY_FILE, 'utf8'))?.key
    return typeof key === 'string' && key.trim() ? key.trim() : null
  } catch {
    return null
  }
}

/** The key to use, and where it came from. The environment wins over a pasted one. */
export function currentKey() {
  const fromEnv = process.env.SCRAPECREATORS_API_KEY?.trim()
  if (fromEnv) return { key: fromEnv, from: 'env' }
  const saved = savedKey()
  return saved ? { key: saved, from: 'saved' } : { key: null, from: null }
}

/** What the page is told about the key: whether there is one, never the key itself. */
export function keyStatus() {
  const { key, from } = currentKey()
  return { set: Boolean(key), from, last4: key ? key.slice(-4) : null }
}

export function saveKey(raw) {
  const key = String(raw ?? '').trim()
  // A key is one unbroken run of characters. Anything with spaces in it is a paste of
  // the wrong thing (a sentence from the website, a whole line of the dashboard).
  if (key.length < 8 || key.length > 200 || /\s/.test(key)) throw new Error('BAD_SEARCH_KEY')
  mkdirSync(DATA_DIR, { recursive: true })
  const tmp = `${KEY_FILE}.tmp`
  writeFileSync(tmp, JSON.stringify({ key }, null, 2), 'utf8')
  renameSync(tmp, KEY_FILE)
  return keyStatus()
}

export function forgetKey() {
  rmSync(KEY_FILE, { force: true })
  return keyStatus()
}

// --- reading what comes back --------------------------------------------------------

const firstUrl = (image) => (Array.isArray(image?.url_list) ? image.url_list.find(Boolean) : null) ?? null

/**
 * A browser can show a JPEG or a WebP but not a HEIC, and TikTok hands out all three -
 * `origin_cover` is often .heic. So the first picture that is not a HEIC wins, in the
 * order that looks best in a card: the still cover, then the others.
 */
function pickThumbnail(video) {
  const candidates = [video?.cover, video?.origin_cover, video?.dynamic_cover, video?.ai_dynamic_cover]
    .map(firstUrl)
    .filter(Boolean)
  return candidates.find((url) => !/\.heic(\?|$)/i.test(url)) ?? null
}

const count = (value) => {
  const n = Number(value)
  return Number.isFinite(n) && n >= 0 ? n : null
}

/**
 * One search result as the page will use it, or null if it is not a video you could use.
 *
 * ScrapeCreators' own description says each item is `{ aweme_info: {...} }`, while the
 * example in its documentation has the same fields straight on the item (its "trim" form).
 * Both are read, so neither answer comes back empty.
 */
export function normalise(item) {
  const v = item?.aweme_info ?? item
  if (!v || typeof v !== 'object') return null
  const id = String(v.aweme_id ?? v.id ?? '')
  if (!/^\d{6,}$/.test(id)) return null
  // An advert is not footage, and a photo slideshow has no clip to take.
  if (v.is_ad === true) return null
  if (v.image_post_info && Object.keys(v.image_post_info).length) return null

  const stats = v.statistics ?? v.stats ?? {}
  const author = v.author ?? {}
  const username = String(author.unique_id ?? author.uniqueId ?? '').trim()
  // TikTok gives the length in MILLISECONDS here (22874 = 22.9s); older answers used seconds.
  const rawLength = Number(v.video?.duration ?? v.duration ?? 0)
  const seconds = rawLength > 1000 ? rawLength / 1000 : rawLength
  if (!(seconds > 0)) return null

  const created = Number(v.create_time ?? 0)
  const url = typeof v.url === 'string' && /^https:\/\/(www\.)?tiktok\.com\//.test(v.url)
    ? v.url
    : `https://www.tiktok.com/@${encodeURIComponent(username || '_')}/video/${id}`

  return {
    id,
    url,
    description: String(v.desc ?? '').trim(),
    username,
    creatorName: String(author.nickname ?? '').trim() || username,
    creatorFollowers: count(author.follower_count),
    thumbnail: pickThumbnail(v.video),
    views: count(stats.play_count ?? stats.playCount),
    likes: count(stats.digg_count ?? stats.diggCount),
    comments: count(stats.comment_count ?? stats.commentCount),
    shares: count(stats.share_count ?? stats.shareCount),
    saves: count(stats.collect_count ?? stats.collectCount),
    seconds: Math.round(seconds * 10) / 10,
    postedAt: created > 0 ? new Date(created * 1000).toISOString() : null,
    language: typeof v.desc_language === 'string' ? v.desc_language : null,
  }
}

// --- deciding which five -------------------------------------------------------------

/** Words that carry no meaning in a search: they never count for or against a video. */
const STOP = new Set(
  'a an and are as at be but by for from how i in into is it its me my of on or so that the their them these they this those to us was we what when where which who why will with you your'.split(' '),
)
/**
 * Words that are nearly always true of what comes back ("best", "moments", "video"), so a
 * video matching one of them has shown very little. They count, but for a third.
 */
const WEAK = new Set(
  'best top most moment moments video videos clip clips tiktok tiktoks compilation viral part new'.split(' '),
)
const WEAK_WEIGHT = 0.33

const words = (text) =>
  String(text ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .split(/[^a-z0-9]+/)
    .filter(Boolean)

/**
 * Forms of one word are the same word to someone searching: interviews == interview, and
 * funniest == funnier == funny (without that, "Funniest football moments ever" read as
 * barely matching "funny football moments").
 */
const root = (word) =>
  word.length > 5 && word.endsWith('iest') ? word.slice(0, -4) + 'y'
    : word.length > 4 && word.endsWith('ier') ? word.slice(0, -3) + 'y'
    : word.length > 4 && word.endsWith('ies') ? word.slice(0, -3) + 'y'
    : word.length > 3 && word.endsWith('es') && /(ch|sh|x|s|z)es$/.test(word) ? word.slice(0, -2)
      : word.length > 3 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1)
        : word

/** The words of a search worth looking for, each with how much it counts. */
export function queryTerms(query) {
  const seen = new Set()
  const terms = []
  for (const word of words(query)) {
    if (STOP.has(word)) continue
    const r = root(word)
    if (seen.has(r)) continue
    seen.add(r)
    terms.push({ word, root: r, weight: WEAK.has(word) || WEAK.has(r) ? WEAK_WEIGHT : 1 })
  }
  return terms
}

/**
 * How well one video's own words match the search, 0 to 1.
 *
 * A term counts when it is a WORD of the caption or the creator's name, or - only for
 * words of four letters or more - when it is inside a hashtag, because hashtags are
 * written run together (#funnyfootball). Short words are not looked for inside hashtags,
 * or "cat" would be found in #education. Two search words sitting side by side in the
 * caption, the way they were typed, add a little on top.
 */
export function textMatch(terms, video) {
  if (terms.length === 0) return { score: 0, matched: [] }
  const captionWords = words(video.description).map(root)
  const own = new Set([...captionWords, ...words(video.username).map(root), ...words(video.creatorName).map(root)])
  const hashtags = (String(video.description).toLowerCase().match(/#[^\s#]+/g) ?? []).join(' ')

  let total = 0
  let got = 0
  const matched = []
  for (const term of terms) {
    total += term.weight
    const found = own.has(term.root) || (term.root.length >= 4 && hashtags.includes(term.root))
    if (found) {
      got += term.weight
      matched.push(term.word)
    }
  }
  let score = got / total

  const strong = terms.filter((t) => t.weight === 1)
  for (let i = 0; i + 1 < strong.length; i++) {
    const at = captionWords.indexOf(strong[i].root)
    if (at >= 0 && captionWords[at + 1] === strong[i + 1].root) {
      score += 0.15
      break
    }
  }
  return { score: Math.min(1, score), matched }
}

/**
 * How the five are chosen. Relevance comes first, popularity second, and they are MIXED,
 * so the five are not simply the five most-watched things that came back.
 *
 *   relevance   0.55  - how well the caption matches (0.6) and where TikTok's own search
 *                       placed it (0.4). TikTok also matches what is SAID and SHOWN in a
 *                       video, which no caption shows, so its order is evidence too. The
 *                       place counts on a curve (1st 1.0, 6th 0.5, 11th 0.33), not a
 *                       straight line - on a straight line the last video on the page
 *                       scored zero for place however well its caption matched.
 *   popularity  0.30  - views on a log scale, measured against the others that came back:
 *                       1M against 10k is a real difference, 41M against 38M is not.
 *   recency     0.10  - halves every year. Old is fine; newer wins a tie.
 *   engagement  0.05  - likes per view. A tie-breaker, no more.
 *
 * A video only gets in at all if its caption matches at least a third of the search, or
 * TikTok itself put it in its top five AND its caption gives no reason to doubt it - one
 * that matches something, or says nothing ("wait for it 😂 #fyp"). So a video TikTok found
 * by what is said in it is still found, while "My cat does a backflip" is not let in for
 * "funny football" however high TikTok put it or however many people watched it.
 */
export const WEIGHTS = { relevance: 0.55, popularity: 0.3, recency: 0.1, engagement: 0.05 }
const MIN_TEXT = 0.34
const TRUST_TIKTOK_TOP = 5
const HALF_LIFE_DAYS = 365

/** Hashtags that are on everything and say nothing about what a video shows. */
const FILLER_TAGS = /#(fyp\w*|foryou\w*|for_you\w*|viral\w*|trending\w*|xyzbca|capcut|tiktok\w*)\b/g

/** True when a caption has too few real words to tell what the video is about. */
function saysNothing(description) {
  const real = words(String(description).toLowerCase().replace(FILLER_TAGS, ' ')).filter((w) => !STOP.has(w))
  return real.length < 3
}

export function rankVideos(query, videos, now = Date.now()) {
  const terms = queryTerms(query)
  const logViews = videos.map((v) => Math.log10((v.views ?? 0) + 1))
  const low = Math.min(...logViews)
  const high = Math.max(...logViews)

  const scored = videos.map((video, index) => {
    const { score: text, matched } = textMatch(terms, video)
    const place = 1 / (1 + index / 5)
    const relevance = 0.6 * text + 0.4 * place
    const popularity = high > low ? (logViews[index] - low) / (high - low) : 1
    const ageDays = video.postedAt ? Math.max(0, (now - Date.parse(video.postedAt)) / 86400000) : null
    const recency = ageDays === null ? 0.5 : Math.pow(0.5, ageDays / HALF_LIFE_DAYS)
    const perView = video.views && video.likes !== null ? video.likes / video.views : 0
    const engagement = Math.min(1, perView / 0.12)
    const score =
      WEIGHTS.relevance * relevance +
      WEIGHTS.popularity * popularity +
      WEIGHTS.recency * recency +
      WEIGHTS.engagement * engagement
    return {
      ...video,
      relevant: text >= MIN_TEXT || (index < TRUST_TIKTOK_TOP && (text > 0 || saysNothing(video.description))),
      matched,
      tiktokPlace: index + 1,
      score: Math.round(score * 1000) / 1000,
      parts: {
        relevance: Math.round(relevance * 100),
        popularity: Math.round(popularity * 100),
        recency: Math.round(recency * 100),
      },
    }
  })

  const picked = []
  const perCreator = new Map()
  for (const video of scored.filter((v) => v.relevant).sort((a, b) => b.score - a.score)) {
    const who = video.username.toLowerCase()
    if ((perCreator.get(who) ?? 0) >= PER_CREATOR) continue
    perCreator.set(who, (perCreator.get(who) ?? 0) + 1)
    picked.push(video)
    if (picked.length === WANTED) break
  }
  return picked.map(({ relevant, ...video }) => video)
}

// --- asking ScrapeCreators ------------------------------------------------------------

function fail(code, detail) {
  const err = new Error(code)
  err.code = code
  if (detail) err.detail = detail
  return err
}

async function askOnce({ query, when, cursor, key, base }) {
  const url = new URL(base)
  url.searchParams.set('query', query)
  url.searchParams.set('sort_by', 'relevance')
  url.searchParams.set('date_posted', when)
  if (cursor) url.searchParams.set('cursor', String(cursor))

  let res
  try {
    res = await fetch(url, {
      headers: { 'x-api-key': key, accept: 'application/json' },
      signal: AbortSignal.timeout(WAIT_SECONDS * 1000),
    })
  } catch (err) {
    throw fail(err?.name === 'TimeoutError' ? 'SEARCH_SLOW' : 'SEARCH_OFFLINE', err?.message)
  }

  const body = await res.json().catch(() => null)
  if (res.status === 401 || res.status === 403) throw fail('SEARCH_KEY_REFUSED')
  if (res.status === 402) throw fail('SEARCH_NO_CREDITS')
  if (res.status === 429) throw fail('SEARCH_BUSY')
  if (!res.ok || !body || body.success === false) {
    // A key that has run dry is sometimes a 400 with the reason in words.
    if (/credit/i.test(String(body?.message ?? ''))) throw fail('SEARCH_NO_CREDITS')
    throw fail('SEARCH_FAILED', `${res.status} ${body?.message ?? ''}`.trim())
  }
  return {
    items: Array.isArray(body.search_item_list) ? body.search_item_list : [],
    cursor: body.cursor ?? null,
    charged: Number(body.credits_charged ?? 1) || 1,
    left: Number.isFinite(Number(body.credits_remaining)) ? Number(body.credits_remaining) : null,
  }
}

const cacheName = (query, when) =>
  createHash('sha1').update(`${words(query).join(' ')}|${when}`).digest('hex').slice(0, 16) + '.json'

function fromCache(dir, query, when, now) {
  try {
    const kept = JSON.parse(readFileSync(path.join(dir, cacheName(query, when)), 'utf8'))
    if (now - Date.parse(kept.searchedAt) < KEEP_FOR_HOURS * 3600000) return kept
  } catch { /* nothing kept, or unreadable - ask again */ }
  return null
}

function toCache(dir, answer) {
  try {
    mkdirSync(dir, { recursive: true })
    const file = path.join(dir, cacheName(answer.query, answer.when))
    writeFileSync(`${file}.tmp`, JSON.stringify(answer), 'utf8')
    renameSync(`${file}.tmp`, file)
  } catch { /* a search that cannot be remembered is still a search */ }
}

/**
 * The whole search: ask, read, choose five. `fresh` skips the kept answer (and costs a
 * credit). `options` exist so the check script can point this at a stand-in server and a
 * throwaway folder instead of the real account and the user's data folder.
 */
export async function searchTikTok({ query, when = 'all-time', fresh = false }, options = {}) {
  const q = String(query ?? '').replace(/\s+/g, ' ').trim()
  if (q.length < 2) throw fail('SEARCH_TOO_SHORT')
  if (q.length > 120) throw fail('SEARCH_TOO_LONG')
  const window = Object.hasOwn(WHEN, when) ? when : 'all-time'
  const key = options.key ?? currentKey().key
  if (!key) throw fail('NO_SEARCH_KEY')
  const base = options.base ?? process.env.SCRAPECREATORS_URL ?? SEARCH_URL
  const dir = options.cacheDir ?? CACHE_DIR
  const now = options.now ?? Date.now()

  if (!fresh) {
    const kept = fromCache(dir, q, window, now)
    if (kept) return { ...kept, cached: true, creditsUsed: 0 }
  }

  const byId = new Map()
  let cursor = null
  let used = 0
  let left = null
  for (let page = 0; page < MAX_PAGES; page++) {
    const got = await askOnce({ query: q, when: window, cursor, key, base })
    used += got.charged
    left = got.left ?? left
    // TikTok itself sends the same video twice now and then; the first place it had wins.
    for (const item of got.items) {
      const video = normalise(item)
      if (video && !byId.has(video.id)) byId.set(video.id, video)
    }
    cursor = got.cursor
    if (byId.size >= FETCH_MORE_BELOW || !cursor || got.items.length === 0) break
  }

  const considered = [...byId.values()]
  const answer = {
    query: q,
    when: window,
    results: rankVideos(q, considered, now),
    considered: considered.length,
    searchedAt: new Date(now).toISOString(),
    creditsLeft: left,
  }
  toCache(dir, answer)
  return { ...answer, cached: false, creditsUsed: used }
}

