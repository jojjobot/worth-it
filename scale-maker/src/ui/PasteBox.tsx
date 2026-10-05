import { useRef } from 'react'

const EXAMPLE = `Human | 1.8
Bus | 12
Blue whale | 30
Statue of Liberty | 93
Eiffel Tower | 330
Burj Khalifa | 828`

// Mean diameters (NASA planetary fact sheet), in km so the labels read in km too. No texture
// named: each finds its own - "venus.jpg" from npm run fetch-textures (Venus's cloud tops,
// which is what Venus looks like from space) or the set's own "2k_venus_atmosphere.jpg".
const PLANETS = `Mercury | 4,879 km | sphere3d
Venus | 12,104 km | sphere3d
Earth | 12,742 km | sphere3d
Mars | 6,779 km | sphere3d
Jupiter | 139,820 km | sphere3d
Saturn | 116,460 km | sphere3d
Uranus | 50,724 km | sphere3d
Neptune | 49,244 km | sphere3d`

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
        shape (<b>rect</b>, <b>circle</b>, <b>image</b>, <b>sphere3d</b>, <b>star3d</b> with a temperature like <b>3500K</b>, <b>blackhole</b> - glowing disc and all, or <b>storm</b> with <b>hurricane</b>, <b>oval</b>, <b>hexagon</b> or <b>funnel</b>; an oval can add <b>bands</b>; or <b>ring</b> with its hole like <b>0.43</b>, then optionally <b>body:saturn.jpg 116460 km</b>, <b>tilt:40</b>, <b>faint</b>, <b>busy</b>)
        and a colour (<b>blue</b> or <b>#4a90d9</b>). A sphere3d planet can have <b>rings:generic-ring.png</b>:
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
