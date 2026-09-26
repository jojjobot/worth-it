import { useRef } from 'react'

const EXAMPLE = `Human | 1.8
Bus | 12
Blue whale | 30
Statue of Liberty | 93
Eiffel Tower | 330
Burj Khalifa | 828`

type Props = {
  value: string
  onChange: (text: string) => void
  /** Lines with something wrong, so their numbers in the gutter can be marked. */
  problemLines: number[]
}

/**
 * The one paste box. Line numbers run down the side because every problem is reported by
 * line number - "line 4" is only useful if you can see which one line 4 is.
 */
export default function PasteBox({ value, onChange, problemLines }: Props) {
  const gutter = useRef<HTMLDivElement>(null)
  const count = Math.max(value.split('\n').length, 8)
  const bad = new Set(problemLines)

  return (
    <div className="paste">
      <p className="help">
        One object per line: its name, a <b>|</b> (or a comma), then how big it really is in metres.
        The order does not matter - the app puts them smallest first.
      </p>
      <div className="paste-box">
        <div className="gutter" ref={gutter} aria-hidden>
          {Array.from({ length: count }, (_, i) => (
            <div key={i} className={bad.has(i + 1) ? 'bad' : undefined}>{i + 1}</div>
          ))}
        </div>
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onScroll={(e) => { if (gutter.current) gutter.current.scrollTop = e.currentTarget.scrollTop }}
          placeholder={EXAMPLE}
          spellCheck={false}
          wrap="off"
          aria-label="Your objects, one per line"
        />
      </div>
      <div className="row">
        <button className="btn" onClick={() => onChange(EXAMPLE)} disabled={value === EXAMPLE}>
          Fill in an example
        </button>
        <button className="btn ghost" onClick={() => onChange('')} disabled={!value}>
          Clear the box
        </button>
      </div>
    </div>
  )
}
