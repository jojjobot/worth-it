import type { Settings } from '../lib/api'
import { DEFAULT_SETTINGS } from '../lib/api'
import { BACKDROP_FILES, type Backdrop, type PictureBackdrop } from '../lib/layout'
import { DEFAULT_PUNCH, PUNCH_LIMITS, type PunchLevels } from '../lib/punch'

type Props = {
  settings: Settings
  onChange: (patch: Partial<Settings>) => void
  /** Which of the two sky pictures are in assets/textures. */
  found: Record<PictureBackdrop, boolean>
}

const SKIES: { value: Backdrop; name: string }[] = [
  { value: 'plain', name: 'Plain' },
  { value: 'stars', name: 'Stars' },
  { value: 'milkyway', name: 'Milky Way' },
  { value: 'nebula', name: 'Violet nebula' },
  { value: 'ember', name: 'Ember nebula' },
  { value: 'cobalt', name: 'Cobalt nebula' },
  { value: 'aurora', name: 'Aurora nebula' },
  { value: 'pillars', name: 'Gold & teal nebula' },
  { value: 'crimson', name: 'Crimson nebula' },
  { value: 'snow', name: 'Snowfall' },
  { value: 'halloween', name: 'Halloween night' },
]

export default function LookControls({ settings, onChange, found }: Props) {
  const sky = settings.backdrop
  const missing = sky !== 'plain' && sky !== 'snow' && sky !== 'halloween' && !found[sky]
  const changed =
    settings.background !== DEFAULT_SETTINGS.background ||
    settings.objectColor !== DEFAULT_SETTINGS.objectColor ||
    settings.fontSize !== DEFAULT_SETTINGS.fontSize ||
    settings.glow !== DEFAULT_SETTINGS.glow
  const natural = settings.style === 'natural'
  const lv = { ...DEFAULT_PUNCH, ...settings.punch }
  const setLv = (patch: Partial<PunchLevels>) => onChange({ punch: { ...lv, ...patch } })
  const slider = (key: keyof PunchLevels, label: string, shown: string, step: number, about: string) => (
    <label className="field wide" style={natural ? { opacity: 0.5 } : undefined}>
      <span>{label} <b>{shown}</b> <span className="muted">- {about}</span></span>
      <input type="range" min={PUNCH_LIMITS[key][0]} max={PUNCH_LIMITS[key][1]} step={step} value={lv[key]} disabled={natural}
        onChange={(e) => setLv({ [key]: Number(e.target.value) })} />
    </label>
  )
  return (
    <div className="controls">
      <div className="field wide">
        <span>Style</span>
        <div className="seg">
          <button className={!natural ? 'on' : ''} onClick={() => onChange({ style: 'punch' })}>Punch</button>
          <button className={natural ? 'on' : ''} onClick={() => onChange({ style: 'natural' })}>Natural</button>
        </div>
        <span className="muted small">
          {natural
            ? 'Natural: colours and light as they really are. The sliders below only work with Punch.'
            : 'Punch: made to stop the scroll on a phone - richer colours, harder light, a bright rim and a glow round every object, the hurricane eye and Saturn\'s rings pushed. Every size and number stays exact.'}
        </span>
      </div>
      {slider('saturation', 'Colour strength', 'x' + lv.saturation.toFixed(2), 0.05, '1 = real colours')}
      {slider('contrast', 'Contrast', 'x' + lv.contrast.toFixed(2), 0.05, 'darker shadows, brighter lit sides')}
      {slider('rim', 'Rim light', lv.rim ? lv.rim + '%' : 'off', 5, 'a bright edge on the dark side of every object, so it stands off the background')}
      {slider('glow', 'Object glow', lv.glow ? lv.glow + '%' : 'off', 5, 'a soft light round every object in its own colour')}
      <label className="field wide">
        <span>Layout</span>
        <select value={settings.layout} onChange={(e) => onChange({ layout: e.target.value as Settings['layout'] })}>
          <option value="centred">Centred - for planets and anything in space</option>
          <option value="grounded">Grounded - for buildings, people, mountains</option>
          <option value="mirror">Mirror floor - standing on a shiny floor, reflected underneath</option>
          <option value="nested">One inside the next - pure zoom out, like a universe Short</option>
        </select>
        <span className="muted small">
          {settings.layout === 'centred'
            ? 'Every object sits on one centre line, so a big one reaches above AND below a small one.'
            : settings.layout === 'nested'
              ? 'Every object in the middle: the camera only zooms out - the old one shrinks to a dot and the next one comes in round it. Travel style only.'
              : settings.layout === 'mirror'
                ? 'Every object stands on one line with a soft, blurred reflection under it, like a shiny floor. Glued labels sit ABOVE the objects, so they never cover a reflection.'
                : 'Every object stands on the ground line and grows upward.'}
        </span>
      </label>
      <label className="check wide">
        <input type="checkbox" checked={settings.secondPart.on}
          onChange={(e) => onChange({ secondPart: { ...settings.secondPart, on: e.target.checked } })} />
        <span>
          <b>Two parts</b> - the first {settings.secondPart.first} objects as set here, then a CUT to a zoom-out, one inside
          the next{settings.secondPart.snap ? ', each one whipping away into black' : ''} (like An-Ki's "How Big is the Outerverse").
          {settings.secondPart.on && settings.secondPart.arrivals.length > 0 && (
            <span className="muted small"> Part 2 arrivals at {settings.secondPart.arrivals.map((t) => t.toFixed(2)).join(', ')} s,
              {' '}{settings.secondPart.hold} s holds{settings.secondPart.end != null ? `, ends at ${settings.secondPart.end} s` : ''}.</span>
          )}
        </span>
      </label>
      {settings.secondPart.on && (
        <label className="field">
          <span>Objects in part 1 <b>{settings.secondPart.first}</b></span>
          <input type="range" min={1} max={11} step={1} value={settings.secondPart.first}
            onChange={(e) => onChange({ secondPart: { ...settings.secondPart, first: Number(e.target.value) } })} />
        </label>
      )}
      <label className="check wide">
        <input type="checkbox" checked={settings.split.on}
          onChange={(e) => onChange({ split: { ...settings.split, on: e.target.checked } })} />
        <span>
          <b>Split screen</b> - two videos at once, one above the other, with two white bars across the middle (like
          An-Ki's "Evolution of Life vs Cosmic History"). The top bar says the title, the bottom bar the hook line.
          {settings.split.on && settings.secondPart.on && <span className="muted small"> Two parts is ignored while this is on.</span>}
        </span>
      </label>
      <label className="check wide">
        <input type="checkbox" checked={settings.pairs.on}
          onChange={(e) => onChange({ pairs: { ...settings.pairs, on: e.target.checked } })} />
        <span>
          <b>Pairs</b> - every two lines as typed are one short video, smallest then biggest, with a cut to the next pair.
          {settings.pairs.on && settings.split.on && <span className="muted small"> Pairs is ignored while Split screen is on.</span>}
        </span>
      </label>
      {settings.split.on && (
        <label className="field wide">
          <span>
            {settings.split.first === 0
              ? <>Both halves show <b>the same list</b> - the bottom one going the other way</>
              : <>The first <b>{settings.split.first}</b> objects on top, the rest underneath</>}
          </span>
          <input type="range" min={0} max={10} step={1} value={settings.split.first}
            onChange={(e) => { const n = Number(e.target.value); onChange({ split: { ...settings.split, first: n === 1 ? 2 : n } }) }} />
        </label>
      )}
      {settings.layout !== 'grounded' && settings.layout !== 'mirror' && (
        <label className="field wide">
          <span>Centre line <b>{Math.round(settings.centreLine * 100)}%</b> down from the top <span className="muted">- the name and size stay underneath</span></span>
          <input
            type="range" min={0.25} max={0.6} step={0.01} value={settings.centreLine}
            onChange={(e) => onChange({ centreLine: Number(e.target.value) })}
          />
        </label>
      )}
      <label className="field">
        <span>Background colour</span>
        <input type="color" value={settings.background} onChange={(e) => onChange({ background: e.target.value })} />
      </label>
      <label className="field">
        <span>Object colour</span>
        <input type="color" value={settings.objectColor} onChange={(e) => onChange({ objectColor: e.target.value })} />
      </label>
      <label className="field wide">
        <span>Label size <b>{settings.fontSize}</b></span>
        <input
          type="range" min={24} max={96} step={2} value={settings.fontSize}
          onChange={(e) => onChange({ fontSize: Number(e.target.value) })}
        />
      </label>
      <label className="field wide">
        <span>Glow <b>{settings.glow ? settings.glow + '%' : 'off'}</b> - a soft light round the objects and the writing, to catch the eye</span>
        <input
          type="range" min={0} max={100} step={5} value={settings.glow}
          onChange={(e) => onChange({ glow: Number(e.target.value) })}
        />
      </label>
      <label className="check wide">
        <input type="checkbox" checked={settings.turn} onChange={(e) => onChange({ turn: e.target.checked })} />
        <span>
          <b>Plain spheres turn</b> - every plain coloured ball turns slowly on the spot (one turn in 24 s),
          neighbours opposite ways, so nothing ever stands completely still. Costs nothing measurable.
        </span>
      </label>
      <label className="check wide">
        <input type="checkbox" checked={settings.ankiLook} onChange={(e) => onChange({ ankiLook: e.target.checked })} />
        <span>
          <b>An-Ki look</b> - every 3D planet is lit from the front like An-Ki Scale's videos, so its whole face and map
          show with only a soft darker edge; stars get a bright rim, richer colour and a bigger glow. Wins over Soft light
          and Evenly lit.
        </span>
      </label>
      <label className="check wide">
        <input type="checkbox" checked={settings.softLight} onChange={(e) => onChange({ softLight: e.target.checked })} />
        <span>
          <b>Soft light</b> - each 3D globe has a clearly lit side and a dim, coloured night side (never black), and
          its colours stay rich. Wins over "Evenly lit" when both are ticked.
        </span>
      </label>
      <label className="check wide">
        <input type="checkbox" checked={settings.paintIntro} onChange={(e) => onChange({ paintIntro: e.target.checked })} />
        <span>
          <b>Paint-splash opening</b> - the video starts black for a split second, then coloured paint splats hit the
          screen and wash the black away into the video (0.8 s).
        </span>
      </label>
      <label className="check wide">
        <input type="checkbox" checked={settings.showcase} onChange={(e) => onChange({ showcase: e.target.checked })} />
        <span>
          <b>Showcase look</b> - craters stand out in 3D on every rocky and icy world, worlds with air get a thin
          glowing atmosphere, the night side shows faintly instead of black, and the caption is bigger and clearer
          (the "x% bigger" line is left out when the note already gives the ratio).
        </span>
      </label>
      <label className="check wide">
        <input type="checkbox" checked={settings.factCard} onChange={(e) => onChange({ factCard: e.target.checked })} />
        <span>
          <b>Fact card captions</b> - under each name and size, a coloured "2.4× NEPTUNE" says how it compares, and
          the note becomes one quiet line that fades in just after the object lands. Keep notes short: one fact, no ratio.
        </span>
      </label>
      <label className="check wide">
        <input type="checkbox" checked={settings.evenLight} onChange={(e) => onChange({ evenLight: e.target.checked })} />
        <span>
          <b>Evenly lit</b> - 3D planets glow all round, with no dark night side (like An-Ki's Outerverse).
          Off: lit from the upper left, the far side in shadow.
        </span>
      </label>
      <label className="check wide">
        <input type="checkbox" checked={settings.skyMove} onChange={(e) => onChange({ skyMove: e.target.checked })} />
        <span>
          <b>Moving sky</b> - the background slowly turns and drifts closer all video long, so it is never a still picture.
        </span>
      </label>
      <label className="check wide">
        <input type="checkbox" checked={settings.holeDetail} onChange={(e) => onChange({ holeDetail: e.target.checked })} />
        <span>
          <b>Detailed black hole discs</b> - fine streaks and filaments in the glowing disc round every black
          hole (the Top 11 video's look). Only in the 3D preview and the saved video.
        </span>
      </label>
      <label className="check wide">
        <input type="checkbox" checked={settings.starspots} onChange={(e) => onChange({ starspots: e.target.checked })} />
        <span>
          <b>Starspots on cool stars</b> - a few big darker patches drifting slowly across stars under
          4,500K (red and orange ones). Hot blue stars never get them. Shown in the saved video and the 3D preview.
        </span>
      </label>
      <label className="check wide">
        <input type="checkbox" checked={settings.microGrid} onChange={(e) => onChange({ microGrid: e.target.checked })} />
        <span>
          <b>Microscope grid</b> - a faint grid behind micro objects (cells, viruses, atoms...) and a
          scale bar that measures the picture as the camera moves, like a microscope image. Fades
          in and out with them; nothing for anything else.
        </span>
      </label>
      <label className="check wide">
        <input type="checkbox" checked={settings.measureGrid} onChange={(e) => onChange({ measureGrid: e.target.checked })} />
        <span>
          <b>Measuring grid</b> - a glowing floor grid in 3D behind every object, with an X axis starting at the
          object's left edge and a Z axis going back into the picture, numbered in real lengths. The lines
          re-space themselves as the camera zooms, so each object looks measured.
        </span>
      </label>
      <label className="check wide">
        <input type="checkbox" checked={settings.measureRuler} onChange={(e) => onChange({ measureRuler: e.target.checked })} />
        <span>
          <b>Ruler on the left</b> - a still ruler standing on a thin white ground line (best with the Mirror floor),
          and each object's name in yellow with its size in white standing on its top edge while it is held. Copied
          from An-Ki Scale's "Venus to the Sun".
        </span>
      </label>
      <label className="check wide">
        <input type="checkbox" checked={settings.planetLabels} onChange={(e) => onChange({ planetLabels: e.target.checked })} />
        <span>
          <b>Name tags next to the objects</b> - off: only the big caption at the bottom names an object,
          and only once it is on screen. On: every object also gets a small tag, which can show up
          before the object itself is in view.
        </span>
      </label>
      <div className="field wide">
        <span>Background</span>
        <div className="seg">
          {SKIES.map((s) => (
            <button
              key={s.value}
              className={sky === s.value ? 'on' : ''}
              onClick={() => onChange({ backdrop: s.value })}
            >
              {s.name}
            </button>
          ))}
        </div>
        <span className="muted small">
          {sky === 'plain' && 'The background colour above, and nothing else.'}
          {sky === 'stars' && 'A starfield behind everything. It stays still while the camera moves - stars are that far away.'}
          {sky === 'milkyway' && 'The band of the Milky Way behind everything. It stays still while the camera moves.'}
          {(sky === 'nebula' || sky === 'ember' || sky === 'cobalt' || sky === 'aurora' || sky === 'pillars' || sky === 'crimson') && 'Painted space art: glowing nebula clouds, big stars and a far galaxy, slowly drifting closer over the video.'}
          {sky === 'halloween' && 'A purple night: a full moon a witch flies across, flapping bats, fog and a graveyard with a black cat. It stays put while the camera moves.'}
          {sky === 'snow' && 'Soft snow drifting down the whole video, far flakes small and slow, near ones big and quick. It stays put while the camera moves.'}
        </span>
        {missing && (
          <span className="warn-text small">
            Not found: needs <code>{BACKDROP_FILES[sky][0]}</code> in <code>scale-maker/assets/textures</code>, so the
            plain colour shows for now. Run <code>npm run fetch-textures</code> in the scale-maker folder to download it.
          </span>
        )}
      </div>
      {sky !== 'plain' && (
        <label className="field wide">
          <span>Background brightness <b>{settings.backdropBrightness}%</b> <span className="muted">- lower it if the sky pulls the eye away from the objects</span></span>
          <input
            type="range" min={0} max={100} step={5} value={settings.backdropBrightness}
            onChange={(e) => onChange({ backdropBrightness: Number(e.target.value) })}
          />
        </label>
      )}
      {sky === 'snow' && (
        <label className="field wide">
          <span>Wind <b>{settings.snowWind === 0 ? 'none - straight down' : settings.snowWind < 0 ? `${-settings.snowWind}, from the upper right` : `${settings.snowWind}, from the upper left`}</b></span>
          <input type="range" min={-100} max={100} step={5} value={settings.snowWind}
            onChange={(e) => onChange({ snowWind: Number(e.target.value) })} />
        </label>
      )}
      <button
        className="btn ghost"
        disabled={!changed}
        onClick={() => onChange({ background: DEFAULT_SETTINGS.background, objectColor: DEFAULT_SETTINGS.objectColor, fontSize: DEFAULT_SETTINGS.fontSize, glow: DEFAULT_SETTINGS.glow })}
      >
        Back to the starting look
      </button>
    </div>
  )
}
