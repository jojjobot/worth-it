import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { compact, postedAgo, type FoundTikTok, type SearchKey, type TikTokSearch } from '../lib/tiktok'
import { seconds } from '../lib/format'

const EXAMPLES = ['funny football moments', 'crazy street interviews', 'best movie scenes', 'satisfying cleaning videos']

/**
 * What you typed, what came back and what went wrong live OUT here, not in the screen, so
 * leaving for My videos and coming back finds the five still there - and a search that was
 * still on its way when you left lands anyway instead of being paid for and thrown away.
 */
const kept: {
  query: string
  when: string
  answer: TikTokSearch | null
  problem: string | null
  pending: Promise<void> | null
} = { query: '', when: 'all-time', answer: null, problem: null, pending: null }

/**
 * Type what you are after, get the five TikToks that match it best - with the most-watched
 * of those first, but never a famous video that has nothing to do with the search. The
 * engine does the asking and the choosing (server/tiktok.js); this only shows the answer.
 */
export function FindTikToks({ onClose, inVideo }: { onClose: () => void; inVideo: boolean }) {
  const [key, setKey] = useState<SearchKey | null>(null)
  const [windows, setWindows] = useState<Record<string, string>>({ 'all-time': 'Any time' })
  const [query, setQuery] = useState(kept.query)
  const [when, setWhen] = useState(kept.when)
  const [answer, setAnswer] = useState(kept.answer)
  const [problem, setProblem] = useState(kept.problem)
  const [searching, setSearching] = useState(kept.pending !== null)

  useEffect(() => {
    api.searchKey()
      .then((got) => {
        setKey({ set: got.set, from: got.from, last4: got.last4 })
        setWindows(got.when)
      })
      .catch((err) => setProblem(err.message))
    // Came back while a search was still out: wait for it here too.
    kept.pending?.then(() => {
      setAnswer(kept.answer)
      setProblem(kept.problem)
      setSearching(false)
    })
  }, [])

  useEffect(() => { kept.query = query }, [query])
  useEffect(() => { kept.when = when }, [when])

  function search(fresh = false) {
    if (searching) return
    const q = query.trim()
    setSearching(true)
    setProblem(null)
    kept.problem = null
    kept.pending = api.searchTikTok(q, when, fresh)
      .then((got) => { kept.answer = got })
      .catch((err) => { kept.problem = err.message })
      .finally(() => { kept.pending = null })
    kept.pending.then(() => {
      setAnswer(kept.answer)
      setProblem(kept.problem)
      setSearching(false)
    })
  }

  return (
    <div className="finder">
      <div className="panel start">
        <div>
          <h2>Find TikToks</h2>
          <p className="hint" style={{ marginBottom: 0 }}>
            Say what you are looking for and get the five TikToks that match it best - the
            well-watched ones first, but only ones that are really about what you typed.
          </p>
        </div>
        <button className="btn ghost" onClick={onClose}>
          {inVideo ? 'Back to my video' : 'Back to my videos'}
        </button>
      </div>

      {key && <KeyPanel status={key} onChange={setKey} />}

      {key?.set && (
        <div className="panel">
          <form
            className="finder-form"
            onSubmit={(e) => { e.preventDefault(); search() }}
          >
            <div className="field finder-query">
              <label htmlFor="tt-query">What are you looking for?</label>
              <input
                id="tt-query"
                className="text-input"
                type="search"
                value={query}
                maxLength={120}
                autoFocus
                placeholder="funny football moments"
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <div className="field finder-when">
              <label htmlFor="tt-when">Posted</label>
              <select id="tt-when" className="text-input" value={when} onChange={(e) => setWhen(e.target.value)}>
                {Object.entries(windows).map(([id, label]) => (
                  <option key={id} value={id}>{label}</option>
                ))}
              </select>
            </div>
            <button className="btn primary finder-go" type="submit" disabled={searching || query.trim().length < 2}>
              {searching ? 'Searching TikTok...' : 'Search'}
            </button>
          </form>
          <div className="finder-examples">
            <span className="hint" style={{ margin: 0 }}>Try:</span>
            {EXAMPLES.map((example) => (
              <button
                key={example}
                className="btn small ghost"
                disabled={searching}
                onClick={() => setQuery(example)}
              >
                {example}
              </button>
            ))}
          </div>
          <p className="hint" style={{ margin: '10px 0 0' }}>
            Each search uses one ScrapeCreators credit. Searching the same words again within
            a few hours is free - the answer is kept.
          </p>
        </div>
      )}

      {problem && (
        <div className="panel warn" role="status">
          {/* No key status yet means the screen could not even ask the engine - no search ran. */}
          <h2>{key ? 'That search did not work' : 'Find TikToks could not start'}</h2>
          <p className="hint" style={{ margin: 0 }}>{problem}</p>
        </div>
      )}

      {searching && <Searching />}

      {!searching && answer && <Results answer={answer} onFresh={() => search(true)} />}
    </div>
  )
}

/** Where the key comes from, and the one-time job of getting one. */
function KeyPanel({ status, onChange }: { status: SearchKey; onChange: (s: SearchKey) => void }) {
  const [editing, setEditing] = useState(!status.set)
  const [draft, setDraft] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => { setEditing(!status.set) }, [status.set])

  async function keep() {
    setBusy(true)
    setProblem(null)
    try {
      onChange(await api.saveSearchKey(draft))
      setDraft('')
      setEditing(false)
    } catch (err) {
      setProblem((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (!editing) {
    return (
      <div className="finder-keyline">
        <span className="engine-ok">Search is set up</span>
        <span className="hint" style={{ margin: 0 }}>
          {status.from === 'env'
            ? `Using the key in the SCRAPECREATORS_API_KEY setting (ending ${status.last4}).`
            : `Using your ScrapeCreators key ending ${status.last4}.`}
        </span>
        {status.from === 'saved' && (
          <button className="btn small ghost" onClick={() => setEditing(true)}>Change key</button>
        )}
      </div>
    )
  }

  return (
    <div className="panel">
      <h2>{status.set ? 'Change your search key' : 'Set up search - once'}</h2>
      <p className="hint">
        TikTok does not let other apps search it, so the searching is done by ScrapeCreators.
        It is free to start (100 searches, no card) and after that you pay only for what you use.
      </p>
      <ol className="finder-steps">
        <li>
          Make a free account at{' '}
          <a href="https://scrapecreators.com" target="_blank" rel="noreferrer">scrapecreators.com</a>.
        </li>
        <li>Copy the API key from your dashboard there.</li>
        <li>Paste it here and press Keep it. It stays on this computer.</li>
      </ol>
      <form
        className="finder-form"
        onSubmit={(e) => { e.preventDefault(); keep() }}
      >
        <input
          className="text-input"
          type="password"
          autoComplete="off"
          value={draft}
          placeholder="Paste your ScrapeCreators API key"
          onChange={(e) => setDraft(e.target.value)}
        />
        <button className="btn primary" type="submit" disabled={busy || draft.trim().length === 0}>
          {busy ? 'Keeping it...' : 'Keep it'}
        </button>
        {status.set && (
          <>
            <button className="btn ghost" type="button" onClick={() => setEditing(false)}>Cancel</button>
            <button
              className="btn ghost"
              type="button"
              onClick={async () => onChange(await api.forgetSearchKey())}
            >
              Remove key
            </button>
          </>
        )}
      </form>
      {problem && <p className="hint finder-bad" style={{ margin: '10px 0 0' }}>{problem}</p>}
    </div>
  )
}

/** Five empty cards while the search is out, so the page never looks stuck. */
function Searching() {
  return (
    <div className="panel" aria-busy="true">
      <h2>Searching TikTok...</h2>
      <p className="hint">Looking through what comes back and picking the best five. Usually a few seconds.</p>
      <div className="finds">
        {Array.from({ length: 5 }, (_, i) => (
          <div className="find ghost" key={i}>
            <div className="find-thumb" />
            <div className="find-line" />
            <div className="find-line short" />
          </div>
        ))}
      </div>
    </div>
  )
}

function Results({ answer, onFresh }: { answer: TikTokSearch; onFresh: () => void }) {
  const { results, considered } = answer
  const credits = answer.cached
    ? 'The same search was made a little earlier, so this is that answer and cost nothing.'
    : `Used ${answer.creditsUsed} credit${answer.creditsUsed === 1 ? '' : 's'}.`
  const left = answer.creditsLeft !== null ? ` ${compact(answer.creditsLeft)} left on your account.` : ''

  return (
    <div className="panel">
      <div className="finder-head">
        <div>
          <h2>
            {results.length === 0
              ? `Nothing close enough to "${answer.query}"`
              : results.length === 1
                ? `One match for "${answer.query}"`
                : `The best ${['', '', 'two', 'three', 'four', 'five'][results.length]} for "${answer.query}"`}
          </h2>
          <p className="hint" style={{ margin: 0 }}>
            Chosen from {considered} TikTok{considered === 1 ? '' : 's'} the search found. {credits}{left}
          </p>
        </div>
        {answer.cached && (
          <button className="btn small" onClick={onFresh} title="Uses one credit">
            Search again for fresh results
          </button>
        )}
      </div>

      {results.length > 0 && results.length < 5 && (
        <p className="hint finder-few">
          {results.length === 1
            ? 'Only one of them was really about what you typed, so only that one is shown.'
            : `Only ${results.length} of them were really about what you typed, so only those are shown.`} Fewer or broader words
          usually find more - "football fails" rather than "funny football fails from 2019".
        </p>
      )}
      {results.length === 0 && (
        <p className="hint finder-few">
          {considered === 0
            ? 'TikTok came back with no videos for that. Try fewer or more common words, or a longer time.'
            : `The search found ${considered}, but none were about what you typed. Try fewer or more common words.`}
        </p>
      )}

      <div className="finds">
        {results.map((video, i) => <FindCard key={video.id} video={video} place={i + 1} />)}
      </div>
    </div>
  )
}

function FindCard({ video, place }: { video: FoundTikTok; place: number }) {
  const [noPicture, setNoPicture] = useState(!video.thumbnail)
  const [copied, setCopied] = useState(false)

  async function copy() {
    try {
      await navigator.clipboard.writeText(video.url)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      window.prompt('Copy this link:', video.url)
    }
  }

  const why = [
    video.matched.length ? `Mentions ${video.matched.map((w) => `"${w}"`).join(', ')}` : 'Found by what is said or shown in it',
    `TikTok's #${video.tiktokPlace} for this search`,
  ].join(' - ')

  return (
    <article className="find">
      <a className="find-thumb" href={video.url} target="_blank" rel="noreferrer" title="Open on TikTok">
        {noPicture
          ? <span className="find-nopic">No preview</span>
          : (
            <img
              src={video.thumbnail!}
              alt=""
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setNoPicture(true)}
            />
          )}
        <span className="badge">{place}</span>
        <span className="len">{seconds(video.seconds)}</span>
      </a>

      <p className="find-desc" title={video.description}>
        {video.description || <em>No caption</em>}
      </p>
      <div className="find-who">
        @{video.username || 'unknown'}
        {video.creatorFollowers !== null && <span> - {compact(video.creatorFollowers)} followers</span>}
      </div>

      <dl className="find-stats">
        <div><dt>Views</dt><dd>{compact(video.views)}</dd></div>
        <div><dt>Likes</dt><dd>{compact(video.likes)}</dd></div>
        <div><dt>Comments</dt><dd>{compact(video.comments)}</dd></div>
        <div><dt>Shares</dt><dd>{compact(video.shares)}</dd></div>
      </dl>
      <div className="find-when">Posted {postedAgo(video.postedAt)}</div>
      <div className="find-why">{why}</div>

      <div className="find-actions">
        <a className="btn small primary" href={video.url} target="_blank" rel="noreferrer">Open on TikTok</a>
        <button className="btn small" onClick={copy}>{copied ? 'Copied' : 'Copy link'}</button>
      </div>
    </article>
  )
}
