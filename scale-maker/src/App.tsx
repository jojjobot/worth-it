import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { craterLookIn, craterQuery } from './lib/crater'
import { icyLook, icyQuery } from './lib/icy'
import { is3D, MAX_THINGS, MIN_THINGS, parseThings, SPLIT_MAX_THINGS } from './lib/parse'
import { framesFor, FPS, missingPhotos, missingPictures, missingTextures, placeRow, planTour, punchAt, backdropIn, type Shapes, type Textures, type TourOptions } from './lib/layout'
import { hookOf } from './lib/hook'
import { firstPartLength, lookOf, pairsOf, secondPartOf, splitOf, tourOf } from './lib/scene'
import { INTRO_SECONDS, isDistancePaste, parseDistance, totalSeconds, timingOf } from './lib/distance'
import HookPanel from './ui/HookPanel'
import TourControls from './ui/TourControls'
import EffectsPanel from './ui/EffectsPanel'
import BeatPanel from './ui/BeatPanel'
import PresetPanel from './ui/PresetPanel'
import {
  checkEngine, DEFAULT_SETTINGS, SLOT, loadObjects, loadSettings, loadTextures, textureUrl, loadSilhouettes, objectUrl, saveSettings, silhouetteUrl, soundUrl,
  type EngineState, type Settings, type Silhouettes, type TextureList,
} from './lib/api'
import { introSeconds } from './lib/api'
import type { SceneProps } from './video/ScaleScene'
import PasteBox from './ui/PasteBox'
import ThingList from './ui/ThingList'
import Preview from './ui/Preview'
import LookControls from './ui/LookControls'
import SoundPanel from './ui/SoundPanel'
import SavePanel from './ui/SavePanel'
import BeatSyncPanel from './ui/BeatSyncPanel'
import { sfxOf, sfxPlan } from './lib/sfx'

export default function App() {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS)
  const [loaded, setLoaded] = useState(false)
  const [engine, setEngine] = useState<EngineState>({ kind: 'checking' })
  const [saveError, setSaveError] = useState<string | null>(null)
  const [pictures, setPictures] = useState<Silhouettes>({ found: {}, unreadable: [] })
  const [objects, setObjects] = useState<Silhouettes>({ found: {}, unreadable: [] })
  const [textureList, setTextureList] = useState<TextureList>({ files: {} })
  const [threeD, setThreeD] = useState(false)
  const [mode, setMode] = useState<'video' | 'still'>('video')
  const [firstOnly, setFirstOnly] = useState(false)

  const lookForPictures = useCallback(() => {
    loadSilhouettes().then(setPictures, () => { /* the engine banner says why */ })
    loadObjects().then(setObjects, () => { /* the engine banner says why */ })
    loadTextures().then(setTextureList, () => { /* the engine banner says why */ })
  }, [])

  // Bring back everything from last time.
  useEffect(() => {
    checkEngine().then(setEngine)
    lookForPictures()
    loadSettings()
      .then((s) => setSettings({ ...DEFAULT_SETTINGS, ...s }))
      .catch(() => { /* the engine banner already says it is not running */ })
      .finally(() => setLoaded(true))
  }, [lookForPictures])

  // Keep it saved as you go - a moment after you stop, not on every key.
  const timer = useRef<number>()
  useEffect(() => {
    if (!loaded) return
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      saveSettings(settings).then(() => setSaveError(null), (e: Error) => setSaveError(e.message))
    }, 600)
    return () => window.clearTimeout(timer.current)
  }, [settings, loaded])

  const change = useCallback((patch: Partial<Settings>) => setSettings((s) => ({ ...s, ...patch })), [])

  const result = useMemo(() => parseThings(settings.paste, settings.split?.on ? SPLIT_MAX_THINGS : MAX_THINGS), [settings.paste, settings.split?.on])
  useEffect(() => { if (SLOT) document.title = `Scale Maker - ${SLOT}` }, [])

  // Crater pictures are made by the engine the first time they are asked for (up to ~15 s each).
  // Ask for them all once the list has stood still a moment, so the preview and the export find
  // them made; never while a line is half typed (every colour typed on the way would be drawn).
  useEffect(() => {
    if (result.problems.length) return
    const urls = result.things.filter((t) => t.shape === 'crater')
      .map((t) => `/api/craters/draw?${craterQuery(craterLookIn(t, result.things))}`)
      .concat(result.things.filter((t) => t.shape === 'icy')
        .map((t) => `/api/icy/draw?${icyQuery(icyLook(t.icy ?? 'cratered', t.name, t.colour, t.metres, t.axes ?? null))}`))
    if (!urls.length) return
    const wait = window.setTimeout(() => urls.forEach((u) => fetch(u).catch(() => {})), 1500)
    return () => window.clearTimeout(wait)
  }, [result])
  const ready = result.problems.length === 0 && result.things.length >= MIN_THINGS

  const shapes = useMemo<Shapes>(() => {
    const out: Shapes = {}
    for (const [slug, p] of Object.entries(pictures.found)) out[slug] = { url: silhouetteUrl(p.file), aspect: p.aspect }
    return out
  }, [pictures])

  const textures = useMemo<Textures>(() => {
    const out: Textures = {}
    for (const [file, t] of Object.entries(textureList.files)) out[file.toLowerCase()] = { url: textureUrl(file), average: t.average }
    return out
  }, [textureList])

  const photos = useMemo<Shapes>(() => {
    const out: Shapes = {}
    for (const [slug, p] of Object.entries(objects.found)) out[slug] = { url: objectUrl(p.file), aspect: p.aspect }
    return out
  }, [objects])

  const hook = useMemo(() => hookOf(settings.hook), [settings.hook])
  const tour = useMemo<TourOptions>(
    () => tourOf(settings, hook),
    [settings.holdSeconds, settings.travelSpeed, settings.finalShot, settings.finalShotDown, settings.direction, settings.arriveFill, settings.keepInView, settings.layout, settings.centreLine,
      hook.opening, hook.instantStart, settings.openingHold, hook.peek, hook.punch, settings.drift,
      settings.moveStyle, settings.slideSeconds, settings.slideHold, settings.slideEase, settings.keepPrevious, settings.slideEmpty,
      settings.zoomHold, settings.zoomPace, settings.zoomBack, settings.zoomCaption, settings.firstHoldExtra, settings.lastHold, settings.finalMoveSeconds, settings.zoomKeep, settings.beatSync],
  )

  // A video in two parts (settings.secondPart): the first part is the first `split` objects with every setting
  // as usual; the second opens on the last of them and zooms out (scene.ts secondPartOf).
  // Split screen (settings.split): two halves on one clock - the top half takes the place of the one scene below.
  const halves = useMemo(() => splitOf(settings, hook, result.things), [settings, hook, result.things])
  // Pairs (settings.pairs): short tours one after the other; the first takes the one scene's place.
  const pairs = useMemo(() => (halves ? null : pairsOf(settings, hook, result.things)), [halves, settings, hook, result.things])
  const split = useMemo(() => (halves || pairs ? null : firstPartLength(settings, result.things.length)), [halves, pairs, settings.secondPart, result.things.length]) // eslint-disable-line react-hooks/exhaustive-deps
  const firstThings = useMemo(() => (pairs ? pairs.parts[0].things : halves ? halves.top : split ? result.things.slice(0, split) : result.things), [pairs, halves, split, result.things])
  const tourShown = pairs ? pairs.parts[0].tour : halves ? halves.topTour : tour

  const scene = useMemo<SceneProps | null>(
    () =>
      ready
        ? {
            things: firstThings,
            zoomFrom: result.zoomFrom,
            shapes,
            photos,
            textures,
            threeD,
            tour: tourShown,
            look: lookOf(settings),
            fx: settings.effects,
            hook,
            still: false,
            audio: {
              voice: settings.voice ? soundUrl(settings.voice) : null,
              music: settings.music ? soundUrl(settings.music) : null,
              // The export levels both files first; the preview can only approximate that.
              musicVolume: settings.voice ? Math.pow(10, settings.musicDb / 20) : 1,
            },
          }
        : null,
    [ready, firstThings, result.zoomFrom, shapes, photos, textures, threeD, tourShown, settings.background, settings.objectColor, settings.fontSize, settings.backdrop, settings.backdropBrightness, settings.skyTint, settings.snowWind, settings.glow, settings.starspots, settings.planetLabels, settings.microGrid, settings.measureGrid, settings.measureRuler, settings.evenLight, settings.ankiLook, settings.softLight, settings.bigCard, settings.showcase, settings.paintIntro, settings.factCard, settings.dropHit, settings.turn, settings.holeDetail, settings.skyMove, settings.layout, settings.style, settings.punch, settings.effects, hook, settings.voice, settings.music, settings.musicDb],
  )

  // The length comes from the tour; a longer narration stretches the holds to fit it.
  const tourPlan = useMemo(() => {
    if (!ready) return null
    const row = placeRow(firstThings, shapes, photos, textures, { opts: tourShown, fontSize: settings.fontSize }, result.zoomFrom)
    return planTour(row, tourShown, settings.fontSize)
  }, [ready, firstThings, result.zoomFrom, shapes, photos, textures, tourShown, settings.fontSize])
  // The bottom half's own length: the video runs as long as the longer of the two.
  const bottomTotal = useMemo(() => {
    if (!ready || !halves) return 0
    const row = placeRow(halves.bottom, shapes, photos, textures, { opts: halves.bottomTour, fontSize: settings.fontSize }, null)
    return planTour(row, halves.bottomTour, settings.fontSize).total
  }, [ready, halves, shapes, photos, textures, settings.fontSize])
  // The second part starts where the first one's tour ends, and runs its own.
  const second = useMemo(() => {
    if (!ready || !split || !tourPlan) return null
    const at = tourPlan.total
    const part = secondPartOf(settings, hook, at)
    const things = result.things.slice(split - 1)
    const row = placeRow(things, shapes, photos, textures, { opts: part.tour, fontSize: settings.fontSize }, null)
    return { at, things, ...part, total: planTour(row, part.tour, settings.fontSize).total }
  }, [ready, split, tourPlan, settings, hook, result.things, shapes, photos, textures])
  // The title card before the video (settings.intro): its frames go on the front, the video is planned without them.
  const introFrames = Math.round(introSeconds(settings) * FPS)
  const introPart = introFrames ? { intro: { text: settings.intro.text, frames: introFrames } } : {}
  const sceneShownRaw = useMemo<SceneProps | null>(
    () => (scene && pairs ? { ...scene, parts: pairs.parts } : scene && halves ? { ...scene, split: { things: halves.bottom, tour: halves.bottomTour, topHook: hook.titleText, bottomHook: hook.question, info: !!settings.split?.info } }
      : scene && second ? { ...scene, part2: { at: second.at, things: second.things, tour: second.tour, hook: second.hook, look: second.look } } : scene),
    [scene, second, halves, pairs, hook.titleText, hook.question],
  )
  const sceneShown = useMemo<SceneProps | null>(() => (sceneShownRaw && introFrames ? { ...sceneShownRaw, ...introPart } : sceneShownRaw),
    [sceneShownRaw, introFrames, settings.intro?.text]) // eslint-disable-line react-hooks/exhaustive-deps
  const videoSeconds = tourPlan ? Math.max(pairs ? pairs.total : second ? second.at + second.total : Math.max(tourPlan.total, bottomTotal), settings.voice?.seconds ?? 0) : null
  const sizeFrames = framesFor(videoSeconds ?? 10) + introFrames

  // A DISTANCE video (a @from line in the paste, src/lib/distance.ts): its own reading, scene and length.
  const dist = useMemo(() => (isDistancePaste(settings.paste) ? parseDistance(settings.paste) : null), [settings.paste])
  const distTiming = useMemo(() => timingOf({ step: settings.distanceStep, at: settings.distanceAt, end: settings.distanceEnd, orbit: settings.distanceOrbit, scale: settings.distanceScale, intro: settings.distanceIntro ? INTRO_SECONDS : 0 }), [settings.distanceStep, settings.distanceAt, settings.distanceEnd, settings.distanceOrbit, settings.distanceScale, settings.distanceIntro])
  const distScene = useMemo<SceneProps | null>(() => {
    if (!dist || dist.problems.length || !dist.hub || dist.items.length < 1) return null
    return {
      things: [dist.hub, ...dist.items].map((f) => f.thing), shapes, photos, textures, threeD: true, look: lookOf(settings), hook, still: false,
      distance: { read: dist, timing: distTiming, ...(settings.distanceFooter ? { footer: settings.distanceFooter } : {}) },
      audio: { voice: settings.voice ? soundUrl(settings.voice) : null, music: settings.music ? soundUrl(settings.music) : null, musicVolume: 1 },
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dist, distTiming, settings.distanceFooter, shapes, photos, textures, hook, settings.voice, settings.music])
  const durationInFrames = dist ? framesFor(totalSeconds(dist.items.length, distTiming)) : sizeFrames
  const plainScene = dist ? distScene : sceneShown

  // Sound effects (src/lib/sfx.ts, step 2a): planned from the same tour as the picture, for an ordinary
  // one-row video only - the other kinds say why the switch is greyed instead of silently doing nothing.
  const sfx = sfxOf(settings.sfx)
  const sfxBlocked = dist ? 'Not for distance videos yet.' : pairs ? 'Not for pairs videos yet.' : halves ? 'Not for split-screen videos yet.'
    : second ? 'Not for two-part videos yet.' : introFrames ? 'Not with a title card before the video yet.' : null
  const sfxPlanned = useMemo(() => {
    if (!ready || !sfx.on || sfxBlocked) return null
    const row = placeRow(firstThings, shapes, photos, textures, { opts: tourShown, fontSize: settings.fontSize }, result.zoomFrom)
    return sfxPlan(row, planTour(row, tourShown, settings.fontSize), sfx, sizeFrames / FPS)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, sfx.on, sfx.impacts, sfx.whoosh, sfx.drone, sfx.duck, sfx.sub, sfx.level, sfxBlocked, firstThings, shapes, photos, textures, tourShown, settings.fontSize, result.zoomFrom, sizeFrames])
  // The engine synthesises the plan into a WAV (the same file the export mixes in); asked for once the list settles.
  const [sfxUrl, setSfxUrl] = useState<{ plan: unknown; url: string } | null>(null)
  useEffect(() => {
    if (!sfxPlanned) return
    let gone = false
    const wait = setTimeout(() => {
      fetch('/api/sfx', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(sfxPlanned) })
        .then((r) => r.json())
        .then((j) => { if (!gone && j.url) setSfxUrl({ plan: sfxPlanned, url: j.url }) }, () => {})
    }, 500)
    return () => { gone = true; clearTimeout(wait) }
  }, [sfxPlanned])
  const shownScene = useMemo<SceneProps | null>(() => {
    if (!plainScene || !sfxPlanned || sfxUrl?.plan !== sfxPlanned) return plainScene
    return { ...plainScene, audio: { ...(plainScene.audio ?? { voice: null, music: null, musicVolume: 1 }), sfx: sfxUrl.url, duck: { impacts: sfxPlanned.impacts, layers: sfxPlanned.layers } } }
  }, [plainScene, sfxPlanned, sfxUrl])

  // A sound upload answers with the whole settings file, but only the sounds are taken from
  // it - anything typed in the last moment and not yet saved must not be overwritten.
  const takeSounds = useCallback((s: Settings) => change({ voice: s.voice, music: s.music, whoosh: s.whoosh }), [change])
  // When the punch-in lands - the engine lays the whoosh there.
  const whooshAt = tourPlan ? (punchAt(tourPlan) ?? null) : null
  const whooshShown = whooshAt != null ? whooshAt + introFrames / FPS : null

  const usedPictures = result.things.filter((t) => t.shape !== 'circle' && !(t.shape === 'image' && photos[t.slug]) && shapes[t.slug]).length
  const usedPhotos = result.things.filter((t) => t.shape === 'image' && photos[t.slug]).length
  const unfound = missingPhotos(result.things, photos).length + missingTextures(result.things, textures).length
  const unreadable = [...pictures.unreadable, ...objects.unreadable]
  // Export is refused while any of these is missing - a stand-in must never reach a video unsaid.
  const lostPictures = missingPictures(result.zoomFrom ? [...result.things, result.zoomFrom] : result.things, textures, photos)

  // The lists of pictures are read when the page opens - so a texture added while it was open
  // (made by fetch-textures, or dropped in the folder) said "not found" until a reload. Look
  // again whenever the page comes back into view, and a moment after the list changes while
  // anything it names is missing.
  useEffect(() => {
    const again = () => { if (document.visibilityState === 'visible') lookForPictures() }
    window.addEventListener('focus', again)
    document.addEventListener('visibilitychange', again)
    return () => { window.removeEventListener('focus', again); document.removeEventListener('visibilitychange', again) }
  }, [lookForPictures])
  useEffect(() => {
    if (!unfound) return
    const t = window.setTimeout(lookForPictures, 800)
    return () => window.clearTimeout(t)
  }, [unfound, settings.paste, lookForPictures])

  return (
    <div className="app">
      <header className="topbar">
        <h1>Scale Maker</h1>
        <div className="spacer" />
        {engine.kind === 'ok' && <span className="badge good">Ready</span>}
        {engine.kind === 'no-ffmpeg' && <span className="badge warn">ffmpeg missing - needed for the sound</span>}
        {engine.kind === 'down' && <span className="badge warn">The app is not running</span>}
      </header>

      {engine.kind === 'down' && (
        <div className="banner">
          The app's engine is not running, so nothing you change will be remembered. Close this tab,
          then double-click <b>Start Scale Maker</b> in the games folder.
        </div>
      )}
      {saveError && <div className="banner">{saveError}</div>}

      <main className="columns">
        <div className="stack">
          <section className="panel">
            <h2>Presets - the settings every video shares</h2>
            <PresetPanel settings={settings} onChange={change} />
          </section>

          <section className="panel">
            <h2>1. Paste your objects</h2>
            <PasteBox value={settings.paste} onChange={(paste) => change({ paste })} problemLines={(dist ? dist.problems : result.problems).map((p) => p.line)} />
          </section>

          <section className="panel">
            <h2>What the app read</h2>
            {dist ? (
              <div className="small">
                <p className="muted">A <b>distance video</b> (there is a @from line): {dist.hub ? <>everything is measured from <b>{dist.hub.thing.name}</b>.</> : 'no @from line read yet.'} The lines are not to scale - only the numbers are.</p>
                {dist.problems.map((p, i) => <div key={i} className="problem">{p.line ? `Line ${p.line}: ` : ''}{p.message}</div>)}
                <ol>{dist.items.map((f) => <li key={f.thing.line}>{f.thing.name} - {f.label} ({f.galaxy ? `galaxy, ${f.galaxy}` : f.spacecraft ? 'spacecraft' : f.thing.shape})</li>)}</ol>
                <label className="field"><span>Small print at the bottom (empty = none)</span>
                  <input type="text" value={settings.distanceFooter} maxLength={80} onChange={(e) => change({ distanceFooter: e.target.value })} /></label>
                <label className="field"><span>Seconds per object: {settings.distanceStep.toFixed(1)}</span>
                  <input type="range" min={1.5} max={8} step={0.1} value={settings.distanceStep} disabled={settings.distanceAt.length > 0} onChange={(e) => change({ distanceStep: Number(e.target.value) })} /></label>
                <label className="check"><input type="checkbox" checked={settings.distanceOrbit} onChange={(e) => change({ distanceOrbit: e.target.checked })} /> Orbit the {dist.hub?.thing.name ?? 'middle'} - each one goes round once shown, with its orbit drawn (inner ones faster; not real speeds)</label>
                {settings.distanceAt.length > 0 && <p className="muted small">Not used: each line connects at a set second (today.txt CONNECT: {settings.distanceAt.join(', ')} s, video {settings.distanceEnd} s), to land on the soundtrack's sounds.</p>}
              </div>
            ) : <ThingList result={result} empty={!settings.paste.trim()} pictures={shapes} photos={photos} textures={textures} colour={settings.objectColor} />}
          </section>

          <section className="panel">
            <h2>2. The look</h2>
            <LookControls settings={settings} onChange={change} found={{ stars: !!backdropIn(textures, 'stars'), milkyway: !!backdropIn(textures, 'milkyway'), nebula: !!backdropIn(textures, 'nebula'), ember: !!backdropIn(textures, 'ember'), cobalt: !!backdropIn(textures, 'cobalt'), aurora: !!backdropIn(textures, 'aurora'), pillars: !!backdropIn(textures, 'pillars'), crimson: !!backdropIn(textures, 'crimson') }} />
            <div className="pictures">
              <p className="muted small">
                A line can say <b>circle</b> (drawn as a sphere), <b>sphere3d</b> (a textured planet from
                {' '}<code>assets/textures</code>, with <b>rings:</b> if it has them), <b>star3d</b> (a glowing star -
                give its temperature, like <b>3500K</b>), <b>image</b> (a picture from
                {' '}<code>assets/objects</code>, in its own colours) or nothing (a rectangle - or a silhouette
                from <code>assets/silhouettes</code>, filled with the colour).
                {usedPhotos > 0 && ` ${usedPhotos} ${usedPhotos === 1 ? 'object uses a picture' : 'objects use a picture'}.`}
                {usedPictures > 0 && ` ${usedPictures} ${usedPictures === 1 ? 'uses a silhouette' : 'use a silhouette'}.`}
              </p>
              {unfound > 0 && (
                <p className="warn-text small">
                  {unfound === 1 ? '1 picture was' : `${unfound} pictures were`} not found - see "Pictures not found" above.
                </p>
              )}
              {unreadable.length > 0 && (
                <p className="warn-text small">
                  These pictures could not be read, so they are not used: {unreadable.join(', ')}. Save them again as PNG or SVG.
                </p>
              )}
              <button className="btn ghost" onClick={lookForPictures}>Look for new pictures</button>
            </div>
          </section>

          <section className="panel">
            <h2>3. The camera</h2>
            <TourControls
              settings={settings} onChange={change}
              tourSeconds={tourPlan?.total ?? null} videoSeconds={videoSeconds}
              finalTiny={!!tourPlan?.finalTiny}
            />
            <BeatSyncPanel settings={settings} onChange={change} zoomName={result.zoomFrom?.name ?? null}
              names={(settings.direction === 'descending' ? [...result.things].sort((a, b) => b.metres - a.metres) : result.things).map((t) => t.name)} />
            <div className="subsection">
              <h3>Movement effects</h3>
              <EffectsPanel
                settings={settings} onChange={change}
                hasStars={!!backdropIn(textures, settings.backdrop)}
                has3D={result.things.some(is3D)}
              />
            </div>
          </section>

          <section className="panel">
            <h2>4. Hook settings - the first seconds</h2>
            <HookPanel settings={settings} onChange={change} onSettings={takeSounds} firstName={result.things[0]?.name ?? null} count={result.things.length}
              zoomFrom={result.zoomFrom} zoom={tourPlan?.zoom ?? null} biggest={result.things[result.things.length - 1] ?? null} />
          </section>

          <section className="panel">
            <h2>5. Sound</h2>
            <SoundPanel settings={settings} onChange={change} onSettings={takeSounds} sfxBlocked={sfxBlocked} sfxPlan={sfxPlanned} />
            {settings.music && (
              <div className="subsection">
                <h3>The beats of your music</h3>
                <BeatPanel settings={settings} onChange={change} />
              </div>
            )}
          </section>

          <section className="panel">
            <h2>6. Save the video</h2>
            <SavePanel scene={shownScene} durationInFrames={durationInFrames} hasSound={!!(settings.voice || settings.music || sfxPlanned)} whooshAt={whooshShown} sfx={sfxPlanned} missing={lostPictures} />
            {result.things.some((t) => t.shape === 'sphere3d') && (
              <div className="credit">
                <label className="field">
                  <span>For your video description - the textures' licence asks for credit</span>
                  <input type="text" value={settings.attribution} onChange={(e) => change({ attribution: e.target.value })} />
                </label>
                <button className="btn ghost" onClick={() => navigator.clipboard?.writeText(settings.attribution)}>Copy</button>
                <p className="muted small">This is not put into the video. Paste it under the video when you upload.</p>
              </div>
            )}
          </section>
        </div>

        <div className="stick">
          <section className="panel">
            <h2>Preview</h2>
            <Preview scene={shownScene} durationInFrames={durationInFrames} mode={mode} onMode={setMode} firstOnly={firstOnly} onFirstOnly={setFirstOnly} />
            {result.things.some(is3D) && (
              <label className="check">
                <input type="checkbox" checked={threeD} onChange={(e) => setThreeD(e.target.checked)} />
                <span>
                  <b>3D preview</b> - show the planets and stars in real 3D here too. Slower to scrub; the saved
                  video always has them in 3D.
                </span>
              </label>
            )}
          </section>
        </div>
      </main>
    </div>
  )
}
