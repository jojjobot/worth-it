import { useRef } from 'react'

const EXAMPLE = `Human | 1.8
Bus | 12
Blue whale | 30
Statue of Liberty | 93
Eiffel Tower | 330
Burj Khalifa | 828`

// Mean diameters (NASA planetary fact sheet), in km so the labels read in km too. The
// texture names are those of the Solar System Scope 2K set in assets/textures; Venus is its
// cloud tops (atmosphere), which is what Venus looks like from space.
const PLANETS = `Mercury | 4,879 km | sphere3d | 2k_mercury.jpg
Venus | 12,104 km | sphere3d | 2k_venus_atmosphere.jpg
Earth | 12,742 km | sphere3d | 2k_earth_daymap.jpg
Mars | 6,779 km | sphere3d | 2k_mars.jpg
Jupiter | 139,820 km | sphere3d | 2k_jupiter.jpg
Saturn | 116,460 km | sphere3d | 2k_saturn.jpg
Uranus | 50,724 km | sphere3d | 2k_uranus.jpg
Neptune | 49,244 km | sphere3d | 2k_neptune.jpg`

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
        The order does not matter - the app puts them smallest first. After the size you can add a
        shape (<b>rect</b>, <b>circle</b>, <b>image</b> or <b>sphere3d</b>) and a colour (<b>blue</b> or <b>#4a90d9</b>):
        {' '}<code>Earth | 12742 km | circle | #4a90d9</code>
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
        <button className="btn" onClick={() => onChange(PLANETS)} disabled={value === PLANETS}>
          Load planets example
        </button>
        <button className="btn ghost" onClick={() => onChange('')} disabled={!value}>
          Clear the box
        </button>
      </div>
    </div>
  )
}
