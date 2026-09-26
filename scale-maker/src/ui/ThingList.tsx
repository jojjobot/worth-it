import { formatMetres, MAX_THINGS, MIN_THINGS, type ParseResult } from '../lib/parse'
import type { Shapes } from '../lib/layout'

/** "460" / "1.5" / "12,000" - how many times bigger, rounded to something sayable. */
function times(n: number): string {
  if (n >= 100) return Math.round(n).toLocaleString('en-US')
  if (n >= 10) return n.toFixed(0)
  return n.toFixed(1).replace(/\.0$/, '')
}

export default function ThingList({ result, empty, pictures }: { result: ParseResult; empty: boolean; pictures: Shapes }) {
  const { things, problems, notes } = result

  if (empty) {
    return <p className="muted">Paste your list on the left and it shows up here, smallest first.</p>
  }

  const whole = problems.filter((p) => p.line === 0)
  const lines = problems.filter((p) => p.line > 0)
  const biggest = things.length ? things[things.length - 1].metres : 0
  const smallest = things.length ? things[0].metres : 0
  const ready = problems.length === 0 && things.length >= MIN_THINGS

  return (
    <div className="things">
      {whole.map((p, i) => (
        <div key={'w' + i} className="problem">{p.message}</div>
      ))}

      {lines.length > 0 && (
        <div className="problems">
          <h3>{lines.length === 1 ? '1 line needs fixing' : `${lines.length} lines need fixing`}</h3>
          <p className="muted small">These are left out of the video until they are fixed.</p>
          {lines.map((p) => (
            <div key={p.line} className="problem">
              <div className="problem-head">
                <span className="line-tag">Line {p.line}</span>
                <code>{p.text}</code>
              </div>
              <div>{p.message}</div>
            </div>
          ))}
        </div>
      )}

      {ready && (
        <p className="summary good-text">
          {things.length} objects, from {formatMetres(smallest)} to {formatMetres(biggest)}.
          {' '}The biggest is <b>{times(biggest / smallest)} times</b> the size of the smallest.
        </p>
      )}

      {things.length > 0 && (
        <ol className="thing-rows">
          {things.map((t, i) => {
            // Drawn to true scale against the biggest - which is exactly why the video needs
            // a camera: at this size the small ones barely show up.
            const share = t.metres / biggest
            return (
              <li key={t.line + ':' + t.name} className="thing">
                <span className="thing-num">{i + 1}</span>
                <div className="thing-body">
                  <div className="thing-top">
                    <span className="thing-name">{t.name}</span>
                    <span className="thing-size">{formatMetres(t.metres)}</span>
                  </div>
                  <div className="bar"><div style={{ width: `max(3px, ${share * 100}%)` }} /></div>
                  <div className="muted small">
                    Line {t.line} · {pictures[t.slug]
                      ? <span className="good-text">uses the picture {decodeURIComponent(pictures[t.slug].url.split('/').pop() ?? '')}</span>
                      : <>rectangle - a picture would be <code>{t.slug}.svg</code> or <code>{t.slug}.png</code></>}
                  </div>
                </div>
              </li>
            )
          })}
        </ol>
      )}

      {notes.length > 0 && (
        <div className="notes">
          <h3>Worth knowing</h3>
          {notes.map((n, i) => (
            <div key={i} className="note"><span className="line-tag soft">Line {n.line}</span> {n.message}</div>
          ))}
        </div>
      )}

      <p className="muted small">
        Between {MIN_THINGS} and {MAX_THINGS} objects. The bars are drawn to true scale against the biggest one.
      </p>
    </div>
  )
}
