import { formatMetres, MAX_THINGS, MIN_THINGS, type ParseResult } from '../lib/parse'
import { missingBodies, missingTextures, ringCandidates, ringFor, starsWithoutSurface, textureCandidates, textureFor, type Shapes, type Textures } from '../lib/layout'
import { sphereBackground } from '../lib/sphere'
import { starBackground, starHex } from '../lib/stars'
import type { Thing } from '../lib/parse'
import { holeLook } from '../lib/blackholes'
import { STORM_COLOURS } from '../lib/storm'
import { BODY_FILL, RING_COLOUR, RING_TILT } from '../lib/ring'

/** A black hole's disc colour, as the video will have it (the k-th in the list takes the k-th palette). */
function holeColour(thing: Thing, all: Thing[]): string {
  const k = all.filter((t) => t.shape === 'blackhole').indexOf(thing)
  const c = holeLook(Math.max(0, k), thing.name, thing.colour).mid
  return `rgb(${c.map((v) => Math.round(v * 255)).join(',')})`
}

/** A small picture of what will be drawn: the colour, in the shape. */
function ShapeIcon({ thing, colour, textures, all }: { thing: Thing; colour: string; textures: Textures; all: Thing[] }) {
  const c = thing.colour ?? colour
  if (thing.shape === 'blackhole') {
    // Black in the middle, its disc's own colour glowing round it.
    return <span className="icon icon-circle" style={{ background: `radial-gradient(circle, #000 0 42%, ${holeColour(thing, all)} 55%, transparent 75%)` }} title="Black hole" />
  }
  if (thing.shape === 'sphere3d') {
    const t = textureFor(thing, textures)
    // The texture itself, round, with the sphere shading laid over it.
    return t
      ? <span className="icon icon-circle" style={{ background: `radial-gradient(circle at 34% 30%, rgba(255,255,255,0.25), rgba(0,0,0,0) 40%, rgba(0,0,0,0.6) 85%), url("${t.url}") center / cover` }} title="3D planet" />
      : <span className="icon icon-circle" style={{ background: sphereBackground(c) }} title="3D planet - texture not found" />
  }
  if (thing.shape === 'storm') {
    const sc = thing.colour ?? STORM_COLOURS[thing.storm ?? 'hurricane']
    return <span className="icon icon-circle" style={{ background: `radial-gradient(circle, #111 0 12%, color-mix(in srgb, ${sc} 50%, white) 18%, ${sc} 45%, transparent 72%)` }} title="Storm" />
  }
  if (thing.shape === 'ring') {
    // A flattened band with a hole: what makes a ring read as a ring, not a planet.
    const rc = thing.colour ?? RING_COLOUR
    const hole = Math.round((thing.ringSystem?.hole ?? 0.5) * 70)
    return <span className="icon icon-circle" style={{ borderRadius: '50%', transform: 'scaleY(0.5)', background: `radial-gradient(closest-side, transparent ${hole}%, ${rc} ${hole + 4}%, color-mix(in srgb, ${rc} 40%, transparent) 88%, transparent 100%)` }} title="Ring system" />
  }
  if (thing.shape === 'icy') {
    // A bright ball (an egg for rubble), lit from the upper left.
    const ic = thing.colour ?? '#dfe6ec'
    return <span className="icon icon-circle" style={{ borderRadius: thing.icy === 'rubble' ? '50% / 40%' : '50%', background: `radial-gradient(circle at 36% 34%, color-mix(in srgb, ${ic} 70%, white) 0 25%, ${ic} 55%, color-mix(in srgb, ${ic} 40%, black) 100%)` }} title="Icy moon" />
  }
  if (thing.shape === 'crater') {
    // A bowl: dark on the upper left where the wall is in shadow, lit on the lower right.
    const cc = thing.colour ?? '#9e9991'
    return <span className="icon icon-circle" style={{ background: `radial-gradient(circle at 42% 40%, color-mix(in srgb, ${cc} 35%, black) 0 30%, color-mix(in srgb, ${cc} 80%, white) 46%, ${cc} 56%, color-mix(in srgb, ${cc} 60%, black) 100%)` }} title="Crater" />
  }
  if (thing.shape === 'star3d') return <span className="icon icon-circle" style={{ background: starBackground(thing.kelvin ?? 5778) }} title="Star" />
  if (thing.shape === 'circle') return <span className="icon icon-circle" style={{ background: sphereBackground(c) }} title="Circle (drawn as a sphere)" />
  if (thing.shape === 'image') {
    return (
      <span className="icon icon-image" title="Picture from assets/objects">
        <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden>
          <rect x="1.5" y="3.5" width="17" height="13" rx="2" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <circle cx="7" cy="8" r="1.8" fill="currentColor" />
          <path d="M3 15l5-5 3.5 3.5L14 11l3 4z" fill="currentColor" />
        </svg>
      </span>
    )
  }
  return <span className="icon icon-rect" style={{ background: c }} title="Rectangle" />
}

/** "460" / "1.5" / "12,000" - how many times bigger, rounded to something sayable. */
function times(n: number): string {
  if (n >= 100) return Math.round(n).toLocaleString('en-US')
  if (n >= 10) return n.toFixed(0)
  return n.toFixed(1).replace(/\.0$/, '')
}

type Props = {
  result: ParseResult
  empty: boolean
  /** assets/silhouettes (filled with the colour) and assets/objects (drawn as they are). */
  pictures: Shapes
  photos: Shapes
  textures: Textures
  /** The object colour from the settings, for lines that do not give one. */
  colour: string
}

const fileOf = (url: string) => decodeURIComponent(url.split('/').pop() ?? '')

export default function ThingList({ result, empty, pictures, photos, textures, colour }: Props) {
  const { things, problems, notes } = result

  if (empty) {
    return <p className="muted">Paste your list on the left and it shows up here, smallest first.</p>
  }

  const whole = problems.filter((p) => p.line === 0)
  const lines = problems.filter((p) => p.line > 0)
  const biggest = things.length ? things[things.length - 1].metres : 0
  const smallest = things.length ? things[0].metres : 0
  const ready = problems.length === 0 && things.length >= MIN_THINGS
  const missing = things.filter((t) => t.shape === 'image' && !photos[t.slug])
  const lostTextures = missingTextures(things, textures)
  const bareStars = starsWithoutSurface(things, textures)
  const lostBodies = missingBodies(things, textures)
  // A textured planet's square shows the texture's average - the colour of its flat preview.
  const swatchOf = (t: Thing) => (t.kelvin !== null ? starHex(t.kelvin) : null) ?? t.colour ?? (t.shape === 'sphere3d' ? textureFor(t, textures)?.average : null) ?? colour
  // Rings asked for (a rings: field) but not found - and Saturn without rings, which looks
  // wrong even when nobody asked. Both are said out loud, naming the files looked for.
  const ringless = things.filter((t) => t.shape === 'sphere3d' && (t.rings || t.slug === 'saturn') && textureFor(t, textures) && !ringFor(t, textures))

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

      {ready && result.zoomFrom && (
        // The opening body is not one of the objects: no number, not counted - said apart.
        <p className="small">
          Opens on <b>{result.zoomFrom.name}</b> ({formatMetres(result.zoomFrom.metres, result.zoomFrom.unit)}, line {result.zoomFrom.line}) and
          zooms down into it - settings under <i>4. Hook settings</i>.{' '}
          {result.zoomFrom.shape === 'sphere3d' && !textureFor(result.zoomFrom, textures) && (
            <span className="warn-text">Its texture was not found ({textureCandidates(result.zoomFrom).join(', ')}), so it is a flat circle for now.</span>
          )}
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
                <span className="swatch" style={{ background: swatchOf(t) }} title={swatchOf(t)} />
                <ShapeIcon thing={t} colour={colour} textures={textures} all={things} />
                <div className="thing-body">
                  <div className="thing-top">
                    <span className="thing-name">{t.name}</span>
                    <span className="thing-size">{formatMetres(t.metres, t.unit)}</span>
                  </div>
                  <div className="bar"><div style={{ width: `max(3px, ${share * 100}%)` }} /></div>
                  <div className="muted small">
                    Line {t.line} · {t.shape === 'sphere3d'
                      ? textureFor(t, textures)
                        ? <span className="good-text">3D planet, texture {fileOf(textureFor(t, textures)!.url)}{!t.noRings && ringFor(t, textures) && <>, rings {fileOf(ringFor(t, textures)!.url)}</>}</span>
                        : <span className="warn-text">texture not found, so a flat circle for now</span>
                      : t.shape === 'star3d'
                      ? <>star, {t.kelvin?.toLocaleString('en-US')}K</>
                      : t.shape === 'blackhole'
                      ? <span className="good-text">black hole, glowing disc</span>
                      : t.shape === 'storm'
                      ? <span className="good-text">storm, {t.storm}{t.bands ? ' with cloud bands' : ''}{t.storm === 'funnel' ? (result.zoomFrom && t.metres < result.zoomFrom.metres ? `, seen from above on ${result.zoomFrom.name} (the size is its width)` : ' (the size is its width)') : ''}</span>
                      : t.shape === 'ring' && t.ringSystem
                      ? <span className="good-text">ring system, hole {Math.round(t.ringSystem.hole * 100)}% of the width, tilted {t.ringSystem.tilt ?? RING_TILT.default}°{t.ringSystem.faint ? ', faint' : ''}{t.ringSystem.busy ? ', busy' : ''}{t.ringSystem.body ? (t.ringSystem.body.small ? `, ${t.ringSystem.body.file} in the middle, drawn small (not to scale - the caption says so)` : t.ringSystem.body.metres !== null ? `, ${t.ringSystem.body.file} in the middle at ${formatMetres(t.ringSystem.body.metres)}` : `, ${t.ringSystem.body.file} filling ${Math.round(BODY_FILL * 100)}% of the hole (no size given)`) : ''} (the size is the outer width)</span>
                      : t.shape === 'icy'
                      ? <span className="good-text">icy moon, {t.icy}{t.icy === 'rubble' ? (t.axes ? `, ${formatMetres(t.axes[0], t.unit)} long (its real shape; the size is the mean)` : ', a made-up potato shape (add axes: for the real one)') : ''}</span>
                      : t.shape === 'crater'
                      ? <span className="good-text">crater, {t.crater} (the size is the rim's width)</span>
                      : t.shape === 'circle'
                      ? <>sphere</>
                      : t.shape === 'image' && photos[t.slug]
                        ? <span className="good-text">picture {fileOf(photos[t.slug].url)}</span>
                        : t.shape === 'image'
                          ? <span className="warn-text">no picture found, so a rectangle for now</span>
                          : pictures[t.slug]
                            ? <span className="good-text">uses the silhouette {fileOf(pictures[t.slug].url)}</span>
                            : <>rectangle</>}
                  </div>
                </div>
              </li>
            )
          })}
        </ol>
      )}

      {missing.length > 0 && (
        <div className="notes">
          <h3 className="warn-text">Pictures not found</h3>
          <p className="muted small">
            These are drawn as rectangles until the picture is in <code>scale-maker/assets/objects</code>. Then press
            {' '}<b>Look for new pictures</b>.
          </p>
          {missing.map((t) => (
            <div key={t.line} className="note">
              <span className="line-tag soft">Line {t.line}</span> {t.name}: looked for <code>{t.slug}.png</code> and <code>{t.slug}.svg</code>, found neither.
            </div>
          ))}
        </div>
      )}

      {lostTextures.length > 0 && (
        <div className="notes">
          <h3 className="warn-text">Textures not found</h3>
          <p className="muted small">
            These are drawn as flat circles until the texture is in <code>scale-maker/assets/textures</code>
            {' '}(<code>npm run fetch-textures</code> in the scale-maker folder downloads the whole planet set). Then press
            {' '}<b>Look for new pictures</b>.
          </p>
          {lostTextures.map((t) => (
            <div key={t.line} className="note">
              <span className="line-tag soft">Line {t.line}</span> {t.name}: looked for{' '}
              {textureCandidates(t).map((f, i, all) => <span key={f}>{i > 0 && (i === all.length - 1 ? ' and ' : ', ')}<code>{f}</code></span>)}, found {textureCandidates(t).length > 2 ? 'none of them' : textureCandidates(t).length > 1 ? 'neither' : 'nothing'}.
            </div>
          ))}
        </div>
      )}

      {lostBodies.map((t) => (
        <div key={'body' + t.line} className="note warn-text small">
          <span className="line-tag soft">Line {t.line}</span> {t.name}: the body in the middle is a plain ball - <code>{t.ringSystem!.body!.file}</code> is
          {' '}not in <code>scale-maker/assets/textures</code>. Put it there, then press <b>Look for new pictures</b>.
        </div>
      ))}

      {bareStars.length > 0 && (
        <div className="note warn-text small">
          {bareStars.length === 1 ? 'The star is' : `The ${bareStars.length} stars are`} drawn as plain glowing discs: their surface
          picture <code>sun.jpg</code> is not in <code>scale-maker/assets/textures</code>. <code>npm run fetch-textures</code> gets
          it; then press <b>Look for new pictures</b>.
        </div>
      )}

      {ringless.map((t) => (
        <div key={'ring' + t.line} className="note warn-text small">
          <span className="line-tag soft">Line {t.line}</span> {t.name} is drawn without rings: looked for{' '}
          {ringCandidates(t).map((f, i) => <span key={f}>{i > 0 && ' and '}<code>{f}</code></span>)} in <code>assets/textures</code>,
          {' '}found {ringCandidates(t).length > 1 ? 'neither' : 'nothing'}.
          {t.rings?.file.toLowerCase() === 'generic-ring.png' && <> <code>npm run fetch-textures</code> makes it.</>}
        </div>
      ))}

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
