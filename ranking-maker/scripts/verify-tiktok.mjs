// Proves the TikTok finder without spending a credit: how an answer is READ, how the five
// are CHOSEN, and how the search TALKS to ScrapeCreators - against a stand-in server on
// this computer that answers in ScrapeCreators' own shape (taken from its documentation
// on 2026-09-25) and can be told to refuse, run dry or fall over.
//
// Nothing here touches data/: the answers are kept in a throwaway folder and the key is
// handed in directly.
//
//   npm run verify:tiktok
import http from 'node:http'
import path from 'node:path'
import { mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'

import {
  normalise, queryTerms, textMatch, rankVideos, searchTikTok, keyStatus, saveKey, WANTED,
} from '../server/tiktok.js'
import { friendly } from '../server/errors.js'

let failures = 0
function check(name, ok, detail = '') {
  if (!ok) failures += 1
  console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${name}${detail ? ` - ${detail}` : ''}`)
}

const NOW = Date.parse('2026-09-25T12:00:00Z')
const DAY = 86400

/** One search result in ScrapeCreators' untrimmed shape: `{ aweme_info: {...} }`. */
function item({ id, desc, user, views, likes = Math.round(views / 20), daysOld = 30, ms = 15000, ad = false, photo = false, flat = false }) {
  const aweme = {
    aweme_id: id,
    desc,
    desc_language: 'en',
    create_time: NOW / 1000 - daysOld * DAY,
    is_ad: ad,
    url: `https://www.tiktok.com/@${user}/video/${id}`,
    statistics: { play_count: views, digg_count: likes, comment_count: 12, share_count: 3, collect_count: 7 },
    author: { unique_id: user, nickname: user.toUpperCase(), follower_count: 5000 },
    video: {
      duration: ms,
      origin_cover: { url_list: [`https://p19-sign.tiktokcdn-us.com/${id}~tplv-dmt-adapt-360p.heic?x-expires=1`] },
      cover: { url_list: [`https://p16-sign.tiktokcdn-us.com/${id}~tplv-tiktokx-cropcenter:500:800.jpeg?x-expires=1`] },
    },
    ...(photo ? { image_post_info: { images: [{}] } } : {}),
  }
  return flat ? aweme : { aweme_info: aweme }
}

// ---------------------------------------------------------------------------------------
console.log('Reading an answer')
{
  const wrapped = normalise(item({ id: '7268287584244124971', desc: 'x', user: 'grey', views: 1282645, ms: 22874 }))
  const flat = normalise(item({ id: '7268287584244124971', desc: 'x', user: 'grey', views: 1282645, ms: 22874, flat: true }))
  check('the wrapped shape is read', wrapped?.views === 1282645 && wrapped?.username === 'grey')
  check('the flat ("trim") shape reads the same', JSON.stringify(wrapped) === JSON.stringify(flat))
  check('length comes in milliseconds and goes out in seconds', wrapped?.seconds === 22.9, `${wrapped?.seconds}`)
  check('a HEIC cover is passed over for one a browser can show', /\.jpeg\?/.test(wrapped?.thumbnail ?? ''), wrapped?.thumbnail)
  check('the link is the video on tiktok.com', wrapped?.url === 'https://www.tiktok.com/@grey/video/7268287584244124971')
  check('the date is read from create_time', wrapped?.postedAt === new Date(NOW - 30 * DAY * 1000).toISOString())
  check('an advert is not footage', normalise(item({ id: '7000000000000000001', desc: 'buy', user: 'shop', views: 9e6, ad: true })) === null)
  check('a photo slideshow is not footage', normalise(item({ id: '7000000000000000002', desc: 'pics', user: 'p', views: 9e6, photo: true })) === null)
  check('an item with no video id is dropped', normalise({ aweme_info: { desc: 'hi' } }) === null)
  check('an item with no length is dropped', normalise(item({ id: '7000000000000000003', desc: 'x', user: 'u', views: 1, ms: 0 })) === null)
}

// ---------------------------------------------------------------------------------------
console.log('Reading a search')
{
  const terms = queryTerms('The best of crazy street interviews')
  check('little words are dropped', !terms.some((t) => ['the', 'of'].includes(t.word)))
  check('"best" still counts, but for a third', terms.find((t) => t.word === 'best')?.weight < 0.5)
  check('"interviews" is looked for as "interview"', terms.some((t) => t.root === 'interview'))
  const cat = textMatch(queryTerms('cat'), { description: 'study tips #education', username: 'x', creatorName: 'x' })
  check('a short word is not found inside a longer hashtag (#education is not "cat")', cat.score === 0)
  const run = textMatch(queryTerms('funny football'), { description: 'Sunday league #funnyfootball', username: 'x', creatorName: 'x' })
  check('run-together hashtags are read (#funnyfootball)', run.score === 1, `${run.score}`)
  const plural = textMatch(queryTerms('street interviews'), { description: 'Street interview in London', username: 'x', creatorName: 'x' })
  check('singular and plural match each other', plural.score === 1, `${plural.score}`)
  const most = textMatch(queryTerms('funny'), { description: 'Funniest fails ever', username: 'x', creatorName: 'x' })
  check('"funniest" counts as "funny"', most.score === 1, `${most.score}`)
}

// ---------------------------------------------------------------------------------------
console.log('Choosing five')
{
  // In the order TikTok's own search put them.
  const found = [
    item({ id: '7100000000000000001', desc: 'Funny football fails 😂 #football #funny', user: 'ballers', views: 2_000_000 }),
    item({ id: '7100000000000000002', desc: '', user: 'quiet', views: 100_000 }),
    item({ id: '7100000000000000003', desc: 'Sunday league madness #funnyfootball', user: 'sunday', views: 500_000 }),
    item({ id: '7100000000000000004', desc: 'Football skills tutorial', user: 'skills', views: 5_000_000 }),
    item({ id: '7100000000000000005', desc: 'football funny moments', user: 'tiny', views: 900 }),
    item({ id: '7100000000000000006', desc: 'My cat does a backflip', user: 'catlady', views: 90_000_000 }),
    item({ id: '7100000000000000007', desc: 'funny football moments part 2 #football', user: 'ballers', views: 3_000_000 }),
    item({ id: '7100000000000000008', desc: 'funny football moments part 3', user: 'ballers', views: 1_000_000 }),
    item({ id: '7100000000000000009', desc: 'Messi world cup final #messi', user: 'goat', views: 50_000_000 }),
    item({ id: '7100000000000000010', desc: 'Funniest football moments ever #fyp', user: 'old', views: 4_000_000, daysOld: 2000 }),
  ].map(normalise)

  const picked = rankVideos('funny football moments', found, NOW)
  const ids = picked.map((v) => v.id.slice(-2))
  console.log(`      picked: ${picked.map((v) => `${v.id.slice(-2)} (${v.score})`).join(', ')}`)

  check(`exactly ${WANTED} come back when there are enough`, picked.length === WANTED)
  check('the most-watched video of all (90M, about a cat) is left out', !ids.includes('06'))
  check('a 50M video that is not about the search is left out', !ids.includes('09'))
  check('no creator fills more than two places', Math.max(...['ballers', 'sunday', 'skills', 'tiny', 'old', 'quiet'].map((u) => picked.filter((v) => v.username === u).length)) <= 2)
  const top5ByViews = [...found].sort((a, b) => b.views - a.views).slice(0, 5).map((v) => v.id.slice(-2))
  check('it is not just the five most-watched', top5ByViews.join() !== ids.join(), `by views alone: ${top5ByViews.join(',')}`)
  const at = (id) => ids.indexOf(id)
  check('a close, popular match beats a close match hardly anyone saw', at('07') >= 0 && (at('05') === -1 || at('07') < at('05')))
  check('a 4M "Funniest football moments" beats a 900-view "football funny moments"',
    at('10') >= 0 && (at('05') === -1 || at('10') < at('05')), `10 at ${at('10')}, 05 at ${at('05')}`)
  check('every pick says which search words it mentions', picked.every((v) => Array.isArray(v.matched)))
  check('every pick carries its reasons as 0-100', picked.every((v) => Object.values(v.parts).every((n) => n >= 0 && n <= 100)))

  // TikTok's own top five are trusted only when their caption gives no reason to doubt them.
  const top = [
    item({ id: '7300000000000000001', desc: 'My cat does a backflip', user: 'a', views: 9e7 }),
    item({ id: '7300000000000000002', desc: 'wait for it 😂 #fyp #viral', user: 'b', views: 2e5 }),
    item({ id: '7300000000000000003', desc: '', user: 'c', views: 1e5 }),
    item({ id: '7300000000000000004', desc: 'Sunday league goal #football', user: 'd', views: 3e5 }),
    item({ id: '7300000000000000005', desc: 'Grandma bakes bread at dawn', user: 'e', views: 4e6 }),
    item({ id: '7300000000000000006', desc: 'lol', user: 'f', views: 8e6 }),
  ].map(normalise)
  const trusted = rankVideos('funny football', top, NOW).map((v) => v.id.slice(-1))
  console.log(`      trusted: ${trusted.join(', ')}`)
  check('a caption that says nothing ("wait for it #fyp") is trusted in TikTok\'s top five', trusted.includes('2'))
  check('...and so is an empty one', trusted.includes('3'))
  check('a caption about something else is NOT, even at TikTok\'s #1 with 90M views', !trusted.includes('1') && !trusted.includes('5'))
  check('past TikTok\'s top five, saying nothing is not enough', !trusted.includes('6'))

  const few = rankVideos('funny football moments', found.slice(0, 3), NOW)
  check('fewer than five found gives fewer than five - never padded out', few.length === 3)
  check('nothing found gives nothing, not an error', rankVideos('anything', [], NOW).length === 0)
}

// ---------------------------------------------------------------------------------------
console.log('Talking to ScrapeCreators (a stand-in on this computer)')
{
  const asked = []
  const page = (from, n) =>
    Array.from({ length: n }, (_, i) =>
      item({ id: String(7200000000000000000n + BigInt(from + i)), desc: `street interview number ${from + i}`, user: `u${(from + i) % 7}`, views: 1000 * (from + i + 1) }))

  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x')
    const q = url.searchParams.get('query')
    asked.push({ q, key: req.headers['x-api-key'], cursor: url.searchParams.get('cursor'), sort: url.searchParams.get('sort_by'), when: url.searchParams.get('date_posted') })
    const send = (status, body) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)) }
    if (req.headers['x-api-key'] !== 'test-key-1234') return send(401, { success: false, message: 'Invalid API key' })
    if (q === 'run dry') return send(402, { success: false, message: 'Out of credits' })
    if (q === 'dry in words') return send(400, { success: false, message: 'You have no credits remaining' })
    if (q === 'too busy') return send(429, { success: false })
    if (q === 'fall over') return send(500, { success: false, message: 'upstream' })
    if (q === 'thin answer') {
      // Four on the first page (one twice, as TikTok sometimes does) - worth a second page.
      if (!url.searchParams.get('cursor')) return send(200, { success: true, credits_remaining: 98, credits_charged: 1, cursor: 20, search_item_list: [...page(0, 4), page(0, 1)[0]] })
      return send(200, { success: true, credits_remaining: 97, credits_charged: 1, cursor: 40, search_item_list: [...page(3, 10)] })
    }
    send(200, { success: true, credits_remaining: 99, credits_charged: 1, cursor: 20, search_item_list: page(0, 15) })
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${server.address().port}/v1/tiktok/search/keyword`
  const cacheDir = mkdtempSync(path.join(tmpdir(), 'tiktok-search-'))
  const opts = { key: 'test-key-1234', base, cacheDir, now: NOW }
  const code = async (fn) => { try { await fn(); return 'no error' } catch (err) { return err.code } }

  try {
    const first = await searchTikTok({ query: 'crazy street interviews', when: 'last-3-months' }, opts)
    const call = asked.at(-1)
    check('the key goes in the x-api-key header', call.key === 'test-key-1234')
    check('it asks for TikTok\'s own relevance order', call.sort === 'relevance')
    check('the time window is passed on', call.when === 'last-3-months')
    check('a full first page costs one credit and one call', first.creditsUsed === 1 && asked.length === 1)
    check(`${WANTED} results, chosen from all ${first.considered}`, first.results.length === WANTED && first.considered === 15)
    check('the credits left are passed back to show', first.creditsLeft === 99)

    const again = await searchTikTok({ query: '  Crazy   STREET interviews ', when: 'last-3-months' }, opts)
    check('the same search again is kept - no call, no credit', again.cached === true && again.creditsUsed === 0 && asked.length === 1)
    check('...and gives the same five', JSON.stringify(again.results) === JSON.stringify(first.results))
    const otherWindow = await searchTikTok({ query: 'crazy street interviews', when: 'this-week' }, opts)
    check('a different time window is a different search', otherWindow.cached === false && asked.length === 2)
    const fresh = await searchTikTok({ query: 'crazy street interviews', when: 'last-3-months', fresh: true }, opts)
    check('"search again" really asks again', fresh.cached === false && asked.length === 3)
    const later = await searchTikTok({ query: 'crazy street interviews', when: 'last-3-months' }, { ...opts, now: NOW + 7 * 3600000 })
    check('a kept answer goes stale after a few hours (its thumbnails expire)', later.cached === false && asked.length === 4)

    const thin = await searchTikTok({ query: 'thin answer' }, opts)
    check('a thin first page fetches a second one', asked.at(-1).cursor === '20' && thin.creditsUsed === 2)
    check('the same video sent twice is only counted once', thin.considered === 13, `${thin.considered}`)
    const odd = await searchTikTok({ query: 'odd window', when: 'forever' }, opts)
    check('an unknown time window falls back to any time', odd.when === 'all-time' && asked.at(-1).when === 'all-time')

    check('a refused key says so', (await code(() => searchTikTok({ query: 'x y' }, { ...opts, key: 'wrong-key-00' }))) === 'SEARCH_KEY_REFUSED')
    check('an account out of credits says so (402)', (await code(() => searchTikTok({ query: 'run dry' }, opts))) === 'SEARCH_NO_CREDITS')
    check('an account out of credits says so (said in words)', (await code(() => searchTikTok({ query: 'dry in words' }, opts))) === 'SEARCH_NO_CREDITS')
    check('too many searches at once says so', (await code(() => searchTikTok({ query: 'too busy' }, opts))) === 'SEARCH_BUSY')
    check('a broken answer says so', (await code(() => searchTikTok({ query: 'fall over' }, opts))) === 'SEARCH_FAILED')
    check('being offline says so', (await code(() => searchTikTok({ query: 'x y' }, { ...opts, base: 'http://127.0.0.1:1/' }))) === 'SEARCH_OFFLINE')
    check('no key says so - and asks nothing', (await code(() => searchTikTok({ query: 'x y' }, { ...opts, key: '' }))) === 'NO_SEARCH_KEY')
    const before = asked.length
    check('an empty search is refused before any credit is spent',
      (await code(() => searchTikTok({ query: ' a ' }, opts))) === 'SEARCH_TOO_SHORT' && asked.length === before)
    check('a failed search is not kept as an answer', !readdirSync(cacheDir).some((f) => f.endsWith('.tmp')))
  } finally {
    server.close()
    rmSync(cacheDir, { recursive: true, force: true })
  }
}

// ---------------------------------------------------------------------------------------
console.log('The key, and what the page is told')
{
  const had = process.env.SCRAPECREATORS_API_KEY
  process.env.SCRAPECREATORS_API_KEY = 'env-key-abcd9876'
  const status = keyStatus()
  check('a key in the environment wins', status.set && status.from === 'env')
  check('the page is told only the last four characters', status.last4 === '9876' && !JSON.stringify(status).includes('env-key'))
  if (had === undefined) delete process.env.SCRAPECREATORS_API_KEY
  else process.env.SCRAPECREATORS_API_KEY = had
  let refused = null
  try { saveKey('not a key at all') } catch (err) { refused = err.message }
  check('a paste with spaces in it is not kept as a key', refused === 'BAD_SEARCH_KEY')

  const codes = ['NO_SEARCH_KEY', 'BAD_SEARCH_KEY', 'SEARCH_KEY_REFUSED', 'SEARCH_NO_CREDITS', 'SEARCH_BUSY',
    'SEARCH_OFFLINE', 'SEARCH_SLOW', 'SEARCH_FAILED', 'SEARCH_TOO_SHORT', 'SEARCH_TOO_LONG']
  const missing = codes.filter((c) => friendly(c).code === 'UNKNOWN')
  check('every way a search can fail has a plain sentence', missing.length === 0, missing.join(', '))
}

console.log(failures ? `\n${failures} check(s) failed.` : '\nAll checks passed.')
process.exit(failures ? 1 : 0)
