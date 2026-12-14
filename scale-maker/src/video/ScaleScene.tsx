/**
 * The one scene. The page's preview plays it in Remotion's Player; the engine renders the
 * very same component frame by frame into the MP4. Everything about WHERE comes from
 * layout.ts - this file only draws.
 */
import Snow, { rushSeconds } from './Snow'
import Halloween from './Halloween'
import { MonsterFace } from './MonsterFace'
import { Fragment, useEffect, useMemo, useState } from 'react'
import { AbsoluteFill, Audio, continueRender, delayRender, getRemotionEnvironment, Img, Sequence, useCurrentFrame, useVideoConfig } from 'remotion'
import type { Thing } from '../lib/parse'
import { formatLike, formatMetres, isMass } from '../lib/parse'
import { COSMIC_REACH, cosmicReach } from '../lib/cosmic'
import {
  camerasAt, splitPanes, paneShift, SPLIT, INFO_SPLIT, captionAt, isNested, nestedAlpha, snapBlur, captionTop, compareLine, compareShort, coverOf, legAt, openingStage, zoomBodyAt, zoomCaptionAt, zoomSpin, facing, BODY_SPIN, DEFAULT_TOUR, firstSeen, FPS, GROUND_Y, HEIGHT, labelsAt, leadAt, microShare, onScreen, openingAt, placeRow, planTour, stageOf, backdropIn, type Backdrop,
  topFor, WIDTH, type Camera, type Placed, type Shapes, type Stage, type Textures, type TourOptions,
} from '../lib/layout'
import { blurAt, depthBlurAt, focusAt, fxOf, motionAt, shakeAt, speedLinesAt, streakAt, strength, type Effects } from '../lib/effects'
import { sphereBackground } from '../lib/sphere'
import { MOTTLE, mottleSeed, surfaceGreys, surfaceOf, type Surface } from '../lib/mottle'
import { glowReach, haloShape, starBackground, starGlowBackground, starHex } from '../lib/stars'
import { Planets3D, type Ball3D } from './Planets3D'
import { SHADOW, type HoleLook } from '../lib/blackholes'
import { JET_REACH } from './blackHoleShader'
import { MICRO_GRID, MICRO_SQUARE, scaleBar, type MicroLook } from '../lib/micro'
import { stormRect, type StormLook } from '../lib/storm'
import { MeasureGrid } from './MeasureGrid'
import { MeasureRuler } from './MeasureRuler'
import { ORBITER, orbiterAt, ringProfile, type RingLook } from '../lib/ring'
import { CRATER_REACH, CRATER_TURN, craterQuery, craterShadeAt } from '../lib/crater'
import { ICY_REACH, icyQuery } from '../lib/icy'
import { drawGalaxy } from '../lib/galaxy'
import { drawStructure, structurePx, type StructureKind } from '../lib/structure'
import type { GalaxyKind } from '../lib/parse'
import { PASS, punchOf, type PunchLevels, type Style } from '../lib/punch'
import { barTopOf, boxHeight, HOOK_TEXT, hookOf, questionFor, type Hook } from '../lib/hook'
import { HookText } from './hook/HookText'
import { IntroCard } from './hook/IntroCard'
import { duckAt, type SfxPlan } from '../lib/sfx'
import { HOOK_FONT } from './hook/safe'
import { PeekText } from './hook/PeekText'
import { ProgressCounter } from './hook/ProgressCounter'
import { TeaseText } from './hook/TeaseText'
import { TitleBox } from './hook/TitleBox'
import { DistanceView, type DistanceScene } from './DistanceScene'
import { DropHit, type Beat, type Hit } from './DropHit'
import { PaintIntro } from './PaintIntro'

/** An-Ki lineup (mirror floor + info box, one video), since 2026-12-05: the card is a big centred block under the floor -
 *  `below` px under the floor line, `side` px in from each edge, its writing sizes in px. (The scale bar under the title
 *  bar is gone: the user wanted fewer scales.) */
/** Painted background art (nebula / ember) drifts closer: +ART_DRIFT scale and ART_TURN degrees per 50 s (2026-12-08). */
const ART_DRIFT = 0.12
const ART_TURN = 2.5
/**
 * "Moving sky" (settings.skyMove, 2026-12-14, the user: "make the background simpler but add some movement"): the sky picture
 * turns SKY_MOVE.turn degrees per 30 s and pushes in SKY_MOVE.push of its size per 30 s - several times the painted art's drift,
 * so it is seen at a glance. It starts at SKY_MOVE.from, enough over the frame that a turned portrait picture never shows a corner.
 */
const SKY_MOVE = { turn: 7, push: 0.12, from: 1.32 }
const skyMoveAt = (frame: number) => {
  const t = frame / 900
  return `scale(${(SKY_MOVE.from * (1 + SKY_MOVE.push * t)).toFixed(5)}) rotate(${(SKY_MOVE.turn * t).toFixed(4)}deg)`
}
const LINEUP_CARD = { below: 24, side: 40, name: 92, size: 66, note: 46, compare: 38 }

export type Look = {
  background: string; objectColor: string; fontSize: number; backdrop?: Backdrop; backdropBrightness?: number; snowWind?: number
  /** The sky-dimming layer's colour (Settings.skyTint); null/absent = black. */
  skyTint?: string | null
  /** 0 = none, 100 = brightest: a soft glow round every object and every piece of writing. */
  glow?: number
  /** The Mirror floor layout: everything drawn is reflected, blurred and fading, under the ground line (MIRROR). */
  mirror?: boolean
  /** The lineup's big card with the objects centred (settings.bigCard). */
  bigCard?: boolean
  /** Starspots on the cool stars (under 4500K). Off unless ticked. */
  starspots?: boolean
  /** Plain spheres turn slowly on the spot (TURN). */
  turn?: boolean
  /** 3D globes evenly lit, no dark night side (Planets3D EVEN_LIGHT). */
  evenLight?: boolean
  /** Soft light: lit side + dim night side (Planets3D SOFT_LIGHT). */
  softLight?: boolean
  /** An-Ki look: globes lit from the viewer, stars with a bright rim and a stronger glow (Planets3D FACE_LIGHT). */
  ankiLook?: boolean
  /** Showcase look (SHOWCASE below, Planets3D showcase). */
  showcase?: boolean
  /** Paint-splash opening over the first 0.8 s (PaintIntro.tsx). */
  paintIntro?: boolean
  /** Fact card captions (FACT_CARD below). */
  factCard?: boolean
  /** The drop hit's times (video seconds), or null (DropHit.tsx). */
  drop?: number[] | null
  /** The beam also on every switch after the first drop (DropHit.tsx). */
  dropEvery?: boolean
  /** The beat kick from the drop on (DropHit.tsx), or null. */
  dropBeat?: Beat | null
  /** Fine filaments in black hole discs (Planets3D holeDetail). */
  holeDetail?: boolean
  /** The sky picture turns and pushes in all video long (settings.skyMove). */
  skyMove?: boolean
  /** Beat sync's beat, for the cosmic shapes' pulse (null = none). */
  beat?: { period: number; offset: number } | null
  /** The small name tags next to each object. Off unless ticked: they could name an object
   *  that had not been shown yet, so the big caption at the bottom does the naming. */
  planetLabels?: boolean
  /** The microscope grid and scale bar behind micro objects. Off unless ticked. */
  microGrid?: boolean
  /** The measuring grid (MeasureGrid.tsx): an X/Z floor with numbered axes behind every object. */
  measureGrid?: boolean
  /** The still ruler on the left, a white ground line, and yellow name + size standing on the object (MeasureRuler.tsx). */
  measureRuler?: boolean
  /** 'punch' (the default) or 'natural', and the four sliders under it (src/lib/punch.ts). */
  style?: Style
  punch?: Partial<PunchLevels>
}

export type SceneProps = {
  things: Thing[]
  /** assets/silhouettes: cut-outs filled with the colour. */
  shapes: Shapes
  /** assets/objects: pictures for the `image` shape, drawn as they are. */
  photos: Shapes
  /** assets/textures, for sphere3d. */
  textures: Textures
  /**
   * Draw sphere3d as real textured 3D spheres. Always on in the export; in the preview only
   * when "3D preview" is ticked - otherwise a flat circle in the texture's average colour,
   * so scrubbing stays quick.
   */
  threeD: boolean
  /** Hold time, travel speed and the last wide shot. The camera path itself is layout.ts's. */
  tour?: TourOptions
  /** The `@zoomfrom` body the video opens on and dives down from - not one of the objects. */
  zoomFrom?: Thing | null
  look: Look
  /** The hook's switches and words; older saved scenes have none, and get the defaults. */
  hook?: Partial<Hook>
  /**
   * The whole video's length in seconds, when fewer frames than that are drawn (the "first
   * 3 seconds" test) - so the tour is planned exactly as in the full video.
   */
  planSeconds?: number
  /** The movement effects; older saved scenes have none, and get the defaults. */
  fx?: Partial<Effects>
  /** true = hold the final wide shot the whole time (the still picture). */
  still: boolean
  /**
   * PREVIEW ONLY: the sound to hear while scrubbing. The export never passes this - there
   * the picture is drawn silent and ffmpeg levels and mixes the sound properly.
   */
  audio?: { voice: string | null; music: string | null; musicVolume: number; sfx?: string | null; duck?: Pick<SfxPlan, 'impacts' | 'layers'> | null }
  /** The engine's address, set by the engine for the export (crater pictures come from it); the page uses its own. */
  engine?: string
  /** A DISTANCE video (a `@from` line in the paste): drawn by DistanceScene.tsx instead, `things` = the hub and the objects. */
  distance?: DistanceScene
  /**
   * A video in TWO parts (settings.secondPart, src/lib/scene.ts): `things` above is the first part only; at second
   * `at` the video cuts to this second part - its own objects (opening on the first part's last), camera, hook and
   * look, everything else shared. Left out: one part, as before.
   */
  part2?: { at: number; things: Thing[]; tour: TourOptions; hook: Partial<Hook>; look: Look }
  /** PAIRS (settings.pairs, scene.ts pairsOf): short tours one after the other, a cut between them. */
  parts?: { at: number; end: number; swapAt: number; title: string; things: Thing[]; tour: TourOptions; hook: Partial<Hook> }[]
  /** One pair's scene: only the small one's caption is glued under it, as name + "(Diameter)"; the big one's is at the top (PairTitle). */
  pairCaption?: boolean
  /** Frames this part is drawn over, when it is one of two (the composition is longer). Left out: the whole video. */
  frames?: number
  /**
   * SPLIT SCREEN (settings.split, scene.ts splitOf): `things`/`tour` above are the TOP half; this is the bottom half's
   * list and camera, and each half's own hook line (empty = none). Left out: one scene, as before.
   */
  split?: { things: Thing[]; tour: TourOptions; topHook: string; bottomHook: string; info?: boolean }
  /** Set by SplitPanes only: where this half's caption goes, px of its whole-frame scene (one of the two is given). */
  paneCaption?: { top?: number; bottom?: number }
  /** Set by SplitPanes in the info-box look (split.info): the caption is a box of facts to the RIGHT of the object (InfoBox). */
  infoBox?: boolean
  /** A title card BEFORE the video (settings.intro): `frames` of IntroCard, then the video. The composition is that much longer. */
  intro?: { text: string; frames: number }
}

const FONT = '"Segoe UI", "Helvetica Neue", Arial, sans-serif'
/** The 'topLeft' caption (Hook.captionPlace), measured on An-Ki's Outerverse frames: px at label size 46. */
const TOP_LEFT = { left: 208, width: 660, top: 276, name: 54, note: 33, shadow: '0 2px 10px rgba(0,0,0,0.75)' }

/** An object faded by one-inside-the-next: wrapped only when it is, so every other video draws as before. */
function faded(key: string, alpha: number, el: JSX.Element | null): JSX.Element | null {
  if (!el || alpha >= 1) return el
  if (alpha < 0.01) return null
  return <div key={key} style={{ opacity: alpha }}>{el}</div>
}

// ---------- Earth, drawn in detail ----------
/** The texture names that ARE Earth's day map (as on a line: earth.jpg, or the set's own name). */
const EARTH_MAP = /(^|\/)(earth|2k_earth_daymap)\.jpg$/i
/** The side an Earth shows on its hold: Africa and Europe (lat 10 N, lon 20 E), land and city lights, not the empty Pacific. */
const EARTH_SIDE = { lat: 10, lon: 20 }
/** One turn in this many seconds - slow, so the side shown stays recognisable while it is on screen. */
const EARTH_TURN_SECONDS = 16

/** Captions glued to their objects (hook.followCaption): at most this much bigger than at arrival, and gone once the NAME would be under this many px. */
const FOLLOW = {
  most: 1.6, leastPx: 8,
  /** Their size against the fixed caption's, and how far (px, at arrival) under the object's bottom edge they hang. */
  text: 0.6, gap: 18,
  /** A soft dark shadow, so white writing still reads over a bright disc - no coloured glow. */
  shadow: '0 2px 8px rgba(0,0,0,0.9), 0 0 3px rgba(0,0,0,0.75), 0 1px 1px rgba(0,0,0,0.6)',
}

/**
 * The Showcase look's captions (settings.showcase, 2026-11-22): glued labels a little bigger (`text` of the fixed caption's
 * size, not FOLLOW.text), the note full strength and bigger (`note` px at 1080), and the "x% bigger than ..." line left out when
 * the note already gives a ratio ("1.46 times Pluto" over "46% bigger than Pluto" said it twice).
 */
const SHOWCASE = { text: 0.72, note: 42, noteOpacity: 0.95 }
/**
 * Showcase text, 2nd round (2026-11-22, the user: "make it all white, a bigger font for the name and a smaller one for the
 * fun fact"): every line white; the glued label's name at `name` of the fixed caption's size, the size line at `size`, the
 * note and the comparison at `small` px (at 1080). The split's top-left block: `paneName` / `paneSmall` px.
 */
/**
 * Fact card captions (settings.factCard, 2026-11-24, the user: "make the text more engaging and interesting with better facts but
 * still don't draw too much attention, keep most on the planet comparison"). Under name + size: the COMPARISON in one glance
 * ("2.4× NEPTUNE", the number in `accent`), always shown, then the note as ONE quiet line (`fact` px, `factOpacity`) that fades
 * in `delay` s after its object has landed, over `fade` s - the object first, the comparison second, the fact last.
 */
const FACT_CARD = { accent: '#ffd166', compare: 30, fact: 27, factOpacity: 0.72, delay: 0.45, fade: 0.6 }
const SHOWCASE_TEXT = { name: 0.95, size: 0.6, small: 30, paneName: 62, paneSize: 30, paneSmall: 25 }
/** A note that already compares sizes: "1.46 times Pluto", "Only 1.4 times the Moon", "46% bigger" (not "99.8% of the mass"). */
const saysRatio = (note: string | null | undefined) => !!note && /\d\s*(times|x)\b|\d\s*%\s*(bigger|smaller|wider|larger|narrower)\b|\btwice\b/i.test(note)

/**
 * The Mirror floor (2026-10-18, copied from An-Ki's exoplanet Short): the objects layer is cut at the
 * ground line and reflected under it by Chrome's own -webkit-box-reflect - the FINAL pixels, so every
 * shape (flat, 3D, black holes, Punch's rim) is mirrored alike without drawing anything twice - then a
 * backdrop blur over the floor softens the reflection. `top` = its strength right under the line,
 * gone `reach` px further down; `blur` in px.
 */
const MIRROR = { top: 0.5, reach: 620, blur: 12 }

// ---------- the caption fits itself ----------
// A 23-digit size ran off the right edge (the number on screen was WRONG), and a three-line name
// pushed the note and the comparison off the bottom. Measured with a canvas in the drawing browser,
// worked out during render (no effect), so preview == export.
const CAPTION_WIDTH = WIDTH - 80
const CAPTION_BOTTOM = HEIGHT - 24
let measurer: CanvasRenderingContext2D | null = null
/**
 * Letter spacing of the caption lines, in em (2026-10-17, the user: "make the text wider on
 * everything"). Counted in textWidth, so the fit below still keeps every line inside the frame.
 */
const TRACK = { name: 0.08, size: 0.06, small: 0.04 }
function textWidth(text: string, px: number, weight: number, track = 0): number {
  measurer ??= document.createElement('canvas').getContext('2d')
  if (!measurer) return text.length * px * (0.55 + track)
  measurer.font = `${weight} ${px}px ${FONT}`
  return measurer.measureText(text).width + text.length * track * px
}
/** A typed colour (#hex or any CSS name) as 0-1 RGB with its brightest channel at 1, for tinting a texture; null if unreadable. */
function tintOf(colour: string): [number, number, number] | null {
  measurer ??= document.createElement('canvas').getContext('2d')
  if (!measurer) return null
  measurer.fillStyle = '#000'
  measurer.fillStyle = colour
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(String(measurer.fillStyle))
  if (!m) return null
  const rgb = [m[1], m[2], m[3]].map((h) => parseInt(h, 16) / 255)
  const top = Math.max(...rgb)
  return top > 0 ? (rgb.map((v) => v / top) as [number, number, number]) : null
}

/** Lines a centred block of this text wraps to at this size (greedy, by words). */
/** A name wraps only at its spaces, never at a hyphen ("Stephenson 2-18" broke as "Stephenson 2-" / "18"): linesOf counts spaces only. */
function Unbroken({ name }: { name: string }) {
  if (!name.includes('-')) return <>{name}</>
  return <>{name.split(' ').map((w, i) => <span key={i}>{i ? ' ' : ''}{w.includes('-') ? <span style={{ whiteSpace: 'nowrap' }}>{w}</span> : w}</span>)}</>
}

function linesOf(text: string, px: number, weight: number, track = 0): number {
  let lines = 1
  let line = ''
  for (const word of text.split(/\s+/)) {
    const next = line ? line + ' ' + word : word
    if (line && textWidth(next, px, weight, track) > CAPTION_WIDTH) { lines++; line = word } else line = next
  }
  return lines
}
/** Font sizes for the caption: the size line on ONE line, the name shrunk only if it all would not fit. */
function fitCaption(k: number, name: string, finalSize: string | null, note: string | undefined, compare: boolean) {
  const sizePx = finalSize ? Math.min(64 * k, (64 * k * CAPTION_WIDTH * 0.97) / textWidth(finalSize, 64 * k, 700, TRACK.size)) : 0
  const rest = (finalSize ? 10 * k + sizePx * 1.1 : 0)
    + (note ? 8 * k + Math.min(2, linesOf(note, 36 * k, 500, TRACK.small)) * 36 * k * 1.2 : 0)
    + (compare ? 12 * k + 42 * k * 1.1 : 0)
  let namePx = 104 * k
  while (namePx > 104 * k * 0.6 && captionTop(46 * k) + linesOf(name, namePx, 900, TRACK.name) * namePx * 1.1 + rest > CAPTION_BOTTOM) namePx *= 0.96
  return { namePx, sizePx }
}

/**
 * Silhouettes are drawn as a MASK filled with the object colour, so any picture - black,
 * white or coloured - comes out in the colour you chose. A mask image is not something
 * Remotion knows to wait for, so the render is held until every picture has loaded.
 */
function useSilhouettesLoaded(shapes: Shapes) {
  const urls = useMemo(() => [...new Set(Object.values(shapes).map((s) => s.url))], [shapes])
  const [handle] = useState(() => (urls.length ? delayRender('Loading silhouettes') : null))
  useEffect(() => {
    if (handle === null) return
    let left = urls.length
    const done = () => { if (--left === 0) continueRender(handle) }
    for (const url of urls) {
      const img = new Image()
      img.crossOrigin = 'anonymous'
      img.onload = done
      img.onerror = done // a broken picture must not hang the render; it simply draws nothing
      img.src = url
    }
  }, [handle, urls])
}

/** Each circle's surface, made once per surface + name (0.1-0.3 s) and kept for every frame after. */
const mottles = new Map<string, ImageData>()
function mottleImage(kind: Surface, seed: number): ImageData {
  const key = kind + ':' + seed
  let img = mottles.get(key)
  if (!img) {
    const greys = surfaceGreys(kind, seed)
    img = new ImageData(MOTTLE.size, MOTTLE.size)
    for (let i = 0; i < greys.length; i++) {
      img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = greys[i]
      img.data[i * 4 + 3] = 255
    }
    mottles.set(key, img)
  }
  return img
}

/**
 * A plain circle's surface: one of six (mottle.ts, `surfaceOf` - in turn down the row) laid over
 * its shading with soft-light, and a thin rim light on the edge facing the light (upper left, like
 * the planets). A small canvas stretched over the disc - the same cost at any size - painted in the
 * ref callback, i.e. during the commit and before the frame is captured (an effect can run too late).
 */
/** With `look.turn`, a plain sphere's surface turns on the spot: one turn in this many seconds, every other one the other way. */
const TURN_SECONDS = 24

function SphereSurface({ name, kind, turn = 0 }: { name: string; kind: Surface; turn?: number }) {
  const key = kind + ':' + mottleSeed(name)
  return (
    <>
      <canvas
        width={MOTTLE.size} height={MOTTLE.size}
        ref={(c) => { if (c && c.dataset.surface !== key) { c.getContext('2d')?.putImageData(mottleImage(kind, mottleSeed(name)), 0, 0); c.dataset.surface = key } }}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', borderRadius: '50%', mixBlendMode: 'soft-light', opacity: MOTTLE.strength[kind], transform: turn ? `rotate(${turn.toFixed(2)}deg)` : undefined }}
      />
      <div style={{
        position: 'absolute', inset: 0, borderRadius: '50%',
        // Centred down-right, so only the disc's upper-left edge is far enough out to light up (the
        // edge there sits ~80% out, the left and top edges ~73%); no mask - one did not apply when exporting.
        background: 'radial-gradient(circle at 70% 72%, rgba(255,255,255,0) 70%, rgba(255,255,255,0.3) 80%)',
      }} />
    </>
  )
}

/**
 * A galaxy (galaxy.ts's picture, the distance videos' too), painted once per name into a canvas in the ref
 * callback like SphereSurface. The square picture is as wide as the box, squashed to the box's height by the
 * tilt, and turns in its own plane - so its width stays the size typed.
 */
const GALAXY_PX = 512
const galaxyPictures = new Map<string, ImageData>()
const galaxySources = new Map<string, HTMLCanvasElement>()
/** Wider than this (px), a galaxy is drawn into a frame-sized canvas instead of a CSS box (see FlatGalaxy). */
const GALAXY_HUGE = 20000
/** Screen px per picture pixel past which FlatGalaxy's frame canvas shows one flat colour. */
const GALAXY_TEXEL = 4000
function FlatGalaxy({ kind, name, colour, palette, form, box, spin, filter }: { kind: GalaxyKind; name: string; colour: string | null; palette: number; form: number; box: { left: number; top: number; width: number; height: number }; spin: number; filter?: string }) {
  const paint = (el: HTMLCanvasElement | null) => {
    if (!el || el.dataset.painted) return
    const id = `${kind}|${name}|${colour}|${palette}|${form}`
    let img = galaxyPictures.get(id)
    if (!img) {
      const c = colour && /^#[0-9a-f]{6}$/i.test(colour) ? [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16) / 255) as [number, number, number] : null
      img = new ImageData(new Uint8ClampedArray(drawGalaxy(kind, name, GALAXY_PX, c, palette, form)), GALAXY_PX, GALAXY_PX)
      galaxyPictures.set(id, img)
    }
    el.getContext('2d')!.putImageData(img, 0, 0)
    el.dataset.painted = '1'
  }
  // Many screens wide (a 5.5-billion-x jump slides one in edge first), a CSS box that size is past what
  // the browser draws - the frame came out pure black for 0.7 s (2026-11-02). So past GALAXY_HUGE the
  // same picture, tilt and turn are drawn straight into a frame-sized canvas, re-drawn every frame
  // (an inline ref is called again on every render, in the commit phase, before the frame is taken).
  if (box.width > GALAXY_HUGE) {
    const draw = (el: HTMLCanvasElement | null) => {
      if (!el) return
      const id = `${kind}|${name}|${colour}|${palette}|${form}`
      let src = galaxySources.get(id)
      if (!src) {
        let img = galaxyPictures.get(id)
        if (!img) {
          const c = colour && /^#[0-9a-f]{6}$/i.test(colour) ? [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16) / 255) as [number, number, number] : null
          img = new ImageData(new Uint8ClampedArray(drawGalaxy(kind, name, GALAXY_PX, c, palette, form)), GALAXY_PX, GALAXY_PX)
          galaxyPictures.set(id, img)
        }
        src = document.createElement('canvas')
        src.width = GALAXY_PX
        src.height = GALAXY_PX
        src.getContext('2d')!.putImageData(img, 0, 0)
        galaxySources.set(id, src)
      }
      const g = el.getContext('2d')!
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.clearRect(0, 0, WIDTH, HEIGHT)
      // Past GALAXY_TEXEL one picture pixel is wider than the frame, and stretching the picture that far hung
      // the export browser (30 s timeout, a Milky Way 10^8 x its picture while a star arrived, 2026-11-11).
      // The frame then shows a single pixel: fill it with the colour under the frame's centre.
      const s = box.width / GALAXY_PX
      if (s > GALAXY_TEXEL) {
        const d = galaxyPictures.get(id)!.data
        let dx = WIDTH / 2 - (box.left + box.width / 2)
        let dy = (HEIGHT / 2 - (box.top + box.height / 2)) / (box.height / box.width)
        const a = (-spin * Math.PI) / 180
        ;[dx, dy] = [dx * Math.cos(a) - dy * Math.sin(a), dx * Math.sin(a) + dy * Math.cos(a)]
        const x = Math.floor(dx / s + GALAXY_PX / 2), y = Math.floor(dy / s + GALAXY_PX / 2)
        if (x < 0 || y < 0 || x >= GALAXY_PX || y >= GALAXY_PX) return
        const i = (y * GALAXY_PX + x) * 4
        g.fillStyle = `rgba(${d[i]},${d[i + 1]},${d[i + 2]},${(d[i + 3] / 255).toFixed(4)})`
        g.fillRect(0, 0, WIDTH, HEIGHT)
        return
      }
      g.imageSmoothingEnabled = true
      g.translate(box.left + box.width / 2, box.top + box.height / 2)
      g.scale(1, box.height / box.width)
      g.rotate((spin * Math.PI) / 180)
      g.scale(box.width / GALAXY_PX, box.width / GALAXY_PX)
      g.drawImage(src, -GALAXY_PX / 2, -GALAXY_PX / 2)
    }
    return (
      <div style={{ position: 'absolute', left: 0, top: 0, width: WIDTH, height: HEIGHT, filter, mixBlendMode: 'screen' }}>
        <canvas ref={draw} width={WIDTH} height={HEIGHT} style={{ position: 'absolute', left: 0, top: 0, width: WIDTH, height: HEIGHT }} />
      </div>
    )
  }
  return (
    <div style={{ position: 'absolute', left: box.left, top: box.top, width: box.width, height: box.height, filter, mixBlendMode: 'screen' }}>
      <canvas ref={paint} width={GALAXY_PX} height={GALAXY_PX} style={{
        position: 'absolute', left: 0, top: (box.height - box.width) / 2, width: box.width, height: box.width,
        transform: `scaleY(${(box.height / box.width).toFixed(5)}) rotate(${spin.toFixed(3)}deg)`,
      }} />
    </div>
  )
}

/**
 * A large-scale structure (structure.ts's picture), painted once per name into a canvas in the ref callback like
 * FlatGalaxy. It fills its box (a wall's is wide and thin) and turns slowly in its own plane, except a wall.
 */
const STRUCTURE_PX = 768
const structurePictures = new Map<string, ImageData>()
function FlatStructure({ kind, name, colour, palette, box, spin, filter }: { kind: StructureKind; name: string; colour: string | null; palette: number; box: { left: number; top: number; width: number; height: number }; spin: number; filter?: string }) {
  const { w, h } = structurePx(kind, STRUCTURE_PX)
  const paint = (el: HTMLCanvasElement | null) => {
    if (!el || el.dataset.painted) return
    const id = `${kind}|${name}|${colour}|${palette}`
    let img = structurePictures.get(id)
    if (!img) {
      const c = colour && /^#[0-9a-f]{6}$/i.test(colour) ? [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16) / 255) as [number, number, number] : null
      img = new ImageData(new Uint8ClampedArray(drawStructure(kind, name, STRUCTURE_PX, c, palette)), w, h)
      structurePictures.set(id, img)
    }
    el.getContext('2d')!.putImageData(img, 0, 0)
    el.dataset.painted = '1'
  }
  return (
    <div style={{ position: 'absolute', left: box.left, top: box.top, width: box.width, height: box.height, filter, mixBlendMode: 'screen' }}>
      <canvas ref={paint} width={w} height={h} style={{ position: 'absolute', left: 0, top: 0, width: box.width, height: box.height, transform: spin ? `rotate(${spin.toFixed(3)}deg)` : undefined }} />
    </div>
  )
}

/** A crater ball's day and night (craterShadeAt), painted once into a canvas in the ref callback like SphereSurface. */
const SHADE_PX = 384
let shadeImage: ImageData | null = null
function CraterShade() {
  return (
    <canvas
      width={SHADE_PX} height={SHADE_PX}
      ref={(c) => {
        if (!c || c.dataset.shade) return
        if (!shadeImage) {
          shadeImage = new ImageData(SHADE_PX, SHADE_PX)
          for (let j = 0; j < SHADE_PX; j++) for (let i = 0; i < SHADE_PX; i++) {
            shadeImage.data[(j * SHADE_PX + i) * 4 + 3] = Math.round(255 * craterShadeAt((i + 0.5) / SHADE_PX * 2 - 1, (j + 0.5) / SHADE_PX * 2 - 1))
          }
        }
        c.getContext('2d')?.putImageData(shadeImage, 0, 0)
        c.dataset.shade = '1'
      }}
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
    />
  )
}

/** The style for one object's box. Where it goes comes from layout.ts; this is only how it looks. */
function drawn(item: Placed, fallback: string, width: number, height: number): React.CSSProperties {
  const colour = item.thing.colour ?? fallback
  switch (item.draw.kind) {
    case 'sphere':
      return { borderRadius: '50%', background: sphereBackground(colour) }
    case 'star': // the flat stand-in: limb-darkened, no light direction - it is its own light
      return { borderRadius: '50%', background: starBackground(item.draw.kelvin, STAR_NO.get(item), item.thing.colour) }
    case 'globe': // the flat stand-in: shaded in the texture's own average colour
      return { borderRadius: '50%', background: sphereBackground(item.thing.colour ?? item.draw.average ?? fallback) }
    case 'photo':
      return {} // the <Img> inside fills it; the box already has the picture's own shape
    case 'silhouette': {
      const url = `url("${item.draw.url}")`
      return {
        background: colour,
        WebkitMaskImage: url, maskImage: url,
        WebkitMaskSize: '100% 100%', maskSize: '100% 100%',
        WebkitMaskRepeat: 'no-repeat', maskRepeat: 'no-repeat',
      }
    }
    default:
      return { background: colour, borderRadius: Math.min(width, height) * 0.04 }
  }
}

/**
 * A colour as the planets' lamp shows the face turned straight at the camera: the sun at
 * N.L 0.40 with strength 2.6 (over pi, three's diffuse) plus 0.1 ambient - x0.43 in linear light.
 * Measured on the render: the open ocean under the dive read #1d2a4f; Earth's average lit like
 * this is #324154, against #4a607b unlit.
 */
const FACE_LIGHT = 0.43
function litFace(colour: string): string {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(colour)
  if (!m) return colour
  const lin = (v: number) => Math.pow(v / 255, 2.2) * FACE_LIGHT
  const out = [m[1], m[2], m[3]].map((h) => Math.round(255 * Math.pow(lin(parseInt(h, 16)), 1 / 2.2)))
  return `rgb(${out.join(',')})`
}

const css = (c: [number, number, number]) => `rgb(${c.map((v) => Math.round(v * 255)).join(',')})`

/**
 * The flat stand-in for a black hole while scrubbing without "3D preview": the disc as a
 * flattened glowing ellipse behind, a black shadow with a thin bright ring, and the disc's
 * far side as an arc over the top. Only a sketch - the export always traces the real thing.
 */
function FlatHole({ look, box, pad }: { look: HoleLook; box: { left: number; top: number; width: number; height: number }; pad: number }) {
  const r = box.width / 2
  const cx = box.left + r
  const cy = box.top + box.height / 2
  const discW = 2 * (r + pad)
  const flat = Math.max(0.08, Math.cos((look.tilt * Math.PI) / 180))
  const glow = `radial-gradient(closest-side, ${css(look.inner)} 0%, ${css(look.mid)} 45%, ${css(look.outer)} 75%, transparent 100%)`
  return (
    <div style={{ position: 'absolute', left: cx, top: cy, width: 0, height: 0, transform: `rotate(${look.roll}deg)` }}>
      <div style={{ position: 'absolute', left: -discW / 2, top: -discW * flat / 2, width: discW, height: discW * flat, borderRadius: '50%', background: glow, opacity: 0.9 }} />
      {/* The photon ring hugging the black disc (r = the size on the line), as in the export. */}
      <div style={{ position: 'absolute', left: -r * 1.03, top: -r * 1.03, width: 2.06 * r, height: 2.06 * r, borderRadius: '50%', border: `${Math.max(1, r * 0.03)}px solid ${css(look.inner)}` }} />
      <div style={{ position: 'absolute', left: -r, top: -r, width: 2 * r, height: 2 * r, borderRadius: '50%', background: '#000', boxShadow: `0 0 ${Math.max(1, r * 0.06)}px ${Math.max(1, r * 0.03)}px ${css(look.inner)}` }} />
    </div>
  )
}

/**
 * The flat stand-in for something microscopic while scrubbing without "3D preview": a quick CSS
 * sketch of each kind in its colour. Only a sketch - the export always draws the real thing.
 */
function FlatMicro({ look, box }: { look: MicroLook; box: { left: number; top: number; width: number; height: number } }) {
  const c = css(look.colour)
  const light = `color-mix(in srgb, ${c} 55%, white)`
  const dark = `color-mix(in srgb, ${c} 55%, black)`
  const at = { position: 'absolute' as const, left: box.left, top: box.top, width: box.width, height: box.height }
  // A 7-sided chunk for the mineral, its corners from the seed.
  const chunk = Array.from({ length: 7 }, (_, i) => {
    const a = (i / 7) * 2 * Math.PI + look.seed * 6
    const r = 42 + 8 * Math.sin(look.seed * 97 + i * 2.3)
    return `${50 + r * Math.cos(a)}% ${50 + r * Math.sin(a)}%`
  }).join(', ')
  switch (look.kind) {
    case 'cell':
      return <div style={{ ...at, borderRadius: '50%', background: `radial-gradient(circle, ${look.dimple ? dark : light} 0%, ${c} 45%, ${c} 78%, ${dark} 93%, transparent 100%)` }} />
    case 'bacterium':
      return <div style={{ ...at, top: box.top + box.height * 0.2, height: box.height * 0.6, borderRadius: 9999, background: `linear-gradient(to bottom, ${light}, ${c} 45%, ${dark})` }} />
    case 'virus':
      return <div style={{ ...at, clipPath: 'polygon(50% 2%, 92% 26%, 92% 74%, 50% 98%, 8% 74%, 8% 26%)', background: `radial-gradient(circle at 35% 30%, ${light}, ${c} 55%, ${dark})` }} />
    case 'helix':
      return <div style={{ ...at, borderRadius: box.width / 3, background: `repeating-linear-gradient(160deg, ${c} 0 4%, transparent 4% 8%, ${light} 8% 10%, transparent 10% 16.5%)` }} />
    case 'atom':
      return <div style={{ ...at, borderRadius: '50%', background: `radial-gradient(circle, #fff 0 3%, ${light} 5%, color-mix(in srgb, ${c} 55%, transparent) 25%, color-mix(in srgb, ${c} 15%, transparent) 55%, transparent 72%)` }} />
    case 'mineral':
      return <div style={{ ...at, clipPath: `polygon(${chunk})`, background: `linear-gradient(135deg, ${light}, ${c} 50%, ${dark})` }} />
    case 'comet':
      return <div style={{ ...at, borderRadius: '45% 55% 50% 50%', background: `radial-gradient(circle at 35% 30%, ${c}, ${dark} 70%)`, boxShadow: `0 0 ${box.width / 3}px ${css(look.comet!.gas)}` }} />
  }
}

/**
 * The flat stand-in for a storm while scrubbing without "3D preview": a still CSS sketch of each
 * kind. Only a sketch - the 3D preview and the export draw the real, turning thing.
 */
function FlatStorm({ look, box }: { look: StormLook; box: { left: number; top: number; width: number; height: number } }) {
  const c = css(look.colour)
  const light = `color-mix(in srgb, ${c} 45%, white)`
  const dark = `color-mix(in srgb, ${c} 30%, black)`
  const at = { position: 'absolute' as const, left: box.left, top: box.top, width: box.width, height: box.height }
  const fadeOut = 'radial-gradient(closest-side, #000 75%, transparent 100%)'
  switch (look.topDown ? 'hurricane' : look.kind) {
    case 'hurricane':
      return <div style={{ ...at, borderRadius: '50%', background: `radial-gradient(circle, ${dark} 0 6%, ${light} 9%, transparent 70%), conic-gradient(from ${look.seed * 360}deg, ${light}, ${c} 12%, transparent 22%, ${light} 34%, ${c} 45%, transparent 56%, ${light} 67%, ${c} 78%, transparent 89%, ${light})`, maskImage: fadeOut, WebkitMaskImage: fadeOut }} />
    case 'oval':
      return (
        <>
          {look.bands && <div style={{ ...at, top: box.top - box.height * 0.55, height: box.height * 2.1, background: `repeating-linear-gradient(180deg, ${light} 0 9%, ${dark} 9% 17%)`, maskImage: fadeOut, WebkitMaskImage: fadeOut, opacity: 0.8 }} />}
          <div style={{ ...at, borderRadius: '50%', background: `radial-gradient(closest-side, ${dark} 0%, ${c} 45%, ${c} 78%, ${light} 90%, transparent 100%)` }} />
        </>
      )
    case 'hexagon':
      return <div style={{ ...at, clipPath: 'polygon(2% 50%, 26% 8%, 74% 8%, 98% 50%, 74% 92%, 26% 92%)', background: `radial-gradient(circle, ${dark} 0 8%, ${c} 18%, ${c} 70%, ${light} 82%, ${c} 90%)` }} />
    case 'funnel':
      return <div style={{ ...at, clipPath: 'polygon(0% 0%, 100% 0%, 100% 6%, 72% 12%, 56% 60%, 50% 100%, 43% 100%, 40% 60%, 28% 12%, 0% 6%)', background: `linear-gradient(90deg, ${light}, ${c} 50%, ${dark})` }} />
  }
}

/**
 * The flat stand-in for a ring system while scrubbing without "3D preview": the same band strip
 * (ring.ts) as a radial gradient on a flattened ellipse, the far half behind the body and the near
 * half in front of it. Still - the 3D preview and the export turn it and light its edges.
 */
function FlatRing({ look, body, box, orbiter = null, seconds = 0 }: { look: RingLook; body: { size: number; average: string | null } | null; box: { left: number; top: number; width: number; height: number }; orbiter?: { average: string | null } | null; seconds?: number }) {
  const stops = useMemo(() => {
    const p = ringProfile(look)
    const c = look.colour.map((v) => Math.round(v * 255))
    const at = (x: number) => Math.min(p.alpha.length - 1, Math.floor(x * p.alpha.length))
    const list: string[] = [`transparent ${(look.hole * 100).toFixed(2)}%`]
    for (let k = 0; k <= 48; k++) {
      const x = k / 48
      const i = at(x)
      const b = Math.min(1.4, p.bright[i])
      list.push(`rgba(${c.map((v) => Math.min(255, Math.round(v * b))).join(',')},${p.alpha[i].toFixed(3)}) ${((look.hole + x * (1 - look.hole)) * 100).toFixed(2)}%`)
    }
    return `radial-gradient(closest-side, ${list.join(', ')}, transparent 100%)`
  }, [look])
  const w = box.width
  const h = w * Math.sin((look.tilt * Math.PI) / 180)
  const cx = box.left + w / 2
  const cy = box.top + box.height / 2
  const band = (half: 'far' | 'near') => (
    <div style={{
      position: 'absolute', left: cx - w / 2, top: cy - h / 2, width: w, height: h, background: stops, borderRadius: '50%',
      clipPath: half === 'far' ? 'inset(0 0 50% 0)' : 'inset(50% 0 0 0)',
    }} />
  )
  return (
    <>
      {band('far')}
      {/* No picture: the ring's own colour lightened, as the 3D layer does. (sphereBackground reads #hex only.) */}
      {body && <div style={{ position: 'absolute', left: cx - body.size / 2, top: cy - body.size / 2, width: body.size, height: body.size, borderRadius: '50%', background: sphereBackground(body.average ?? '#' + look.colour.map((v) => Math.round((0.55 * v + 0.45) * 255).toString(16).padStart(2, '0')).join('')) }} />}
      {band('near')}
      {orbiter && (() => {
        // The planet riding on the ring (ORBITER): over the near half, behind nothing - flat has no depth.
        const o = orbiterAt(seconds, look)
        const d = ORBITER.share * w
        return <div style={{ position: 'absolute', left: cx + o.x * (w / 2) - d / 2, top: cy + o.y * (w / 2) - d / 2, width: d, height: d, borderRadius: '50%', background: sphereBackground(orbiter.average ?? '#cccccc') }} />
      })()}
    </>
  )
}

/**
 * The Style's pass (punch.ts PASS), as one SVG filter over the objects layer:
 *  1. a little sharpening (unsharp mask) - crater rims, band edges, cloud edges crisper;
 *  2. the RIM: the object's own outline on the side away from the light (its alpha, less itself
 *     moved towards the light), softened, coloured white plus its own blurred colour brightened;
 *  3. the GLOW: the picture blurred, tinted by itself, laid underneath.
 * Every shape gets the same, because it works on what was drawn, not on what kind of thing it is.
 * The filter region reaches 10% past the frame so the rim never draws along the frame's own edge.
 */
function PunchFilter({ rim, glow }: { rim: number; glow: number }) {
  const w = PASS.rimWidth
  // The light comes from the upper left (-1, 0.75 on screen, y up): moving the alpha that way.
  const dx = -w
  const dy = -w * 0.75
  return (
    <svg width={0} height={0} style={{ position: 'absolute' }}>
      <filter id="scale-punch" x="-10%" y="-10%" width="120%" height="120%" colorInterpolationFilters="sRGB">
        <feGaussianBlur in="SourceGraphic" stdDeviation={PASS.sharpenRadius} result="soft" />
        <feComposite in="SourceGraphic" in2="soft" operator="arithmetic" k1={0} k2={1 + PASS.sharpen} k3={-PASS.sharpen} k4={0} result="sharp" />
        <feOffset in="SourceAlpha" dx={dx} dy={dy} result="moved" />
        <feComposite in="SourceAlpha" in2="moved" operator="out" result="edge" />
        <feGaussianBlur in="edge" stdDeviation={PASS.rimSoft} result="edgeBlur" />
        {/* Kept inside the object: the light falls ON it, fading inwards - never a halo outside it. */}
        <feComposite in="edgeBlur" in2="SourceAlpha" operator="in" result="edgeSoft" />
        <feGaussianBlur in="SourceGraphic" stdDeviation={PASS.glowRadius} result="blurred" />
        <feFlood floodColor="#ffffff" result="white" />
        <feComposite in="white" in2="blurred" operator="arithmetic" k1={0} k2={PASS.rimWhite} k3={PASS.rimOwn} k4={0} result="rimColour" />
        <feComposite in="rimColour" in2="edgeSoft" operator="in" result="rimShape" />
        <feComponentTransfer in="rimShape" result="rimLight">
          <feFuncA type="linear" slope={rim} />
        </feComponentTransfer>
        <feComponentTransfer in="blurred" result="glowLight">
          <feFuncA type="linear" slope={glow * PASS.glowMost} />
        </feComponentTransfer>
        <feMerge>
          <feMergeNode in="glowLight" />
          <feMergeNode in="sharp" />
          <feMergeNode in="rimLight" />
        </feMerge>
      </filter>
    </svg>
  )
}

/** `colour` at `share` (0-1) of full strength. Works for #hex AND colour names from the paste. */
const fade = (colour: string, share: number) => `color-mix(in srgb, ${colour} ${Math.round(Math.min(1, share) * 100)}%, transparent)`

/**
 * The glow round an object, as a shadow list (the same list serves `drop-shadow` and
 * `box-shadow`). It grows with the object but stays within 6-80 px, so a speck still gets a
 * halo you can find and a planet filling the frame does not fog the whole picture.
 */
function glowShadows(colour: string, size: number, g: number): string[] {
  const r = Math.min(80, Math.max(6, size * 0.12)) * (0.6 + 0.8 * g)
  return [`0 0 ${r * 0.3}px ${fade(colour, g)}`, `0 0 ${r}px ${fade(colour, 0.85 * g)}`, `0 0 ${r * 2}px ${fade(colour, 0.5 * g)}`]
}

/** The glow on writing: a bright core in the writing's own colour, a wider one in `outer`. */
function textGlow(core: string, outer: string, fontSize: number, g: number): string | undefined {
  if (g <= 0) return undefined
  return `0 0 ${fontSize * 0.15}px ${fade(core, g)}, 0 0 ${fontSize * 0.5}px ${fade(outer, 0.9 * g)}, 0 0 ${fontSize}px ${fade(outer, 0.5 * g)}`
}

/**
 * The colour an object glows in: its own (for a textured planet the texture's average),
 * lifted towards white - Earth's average is a dark navy that would barely glow at all.
 */
function glowColour(item: Placed, fallback: string): string {
  const own = item.draw.kind === 'star' ? starHex(item.draw.kelvin, STAR_NO.get(item), item.thing.colour)
    : item.draw.kind === 'globe' ? item.thing.colour ?? item.draw.average ?? fallback : item.thing.colour ?? fallback
  return `color-mix(in srgb, ${own} 65%, white)`
}

/**
 * Each star's place among the STARS of the whole row (0 = first), filled from row.items every frame - ballsAt is
 * often handed only part of the row (the opening, a sorted copy), which must not renumber them.
 */
const STAR_NO = new WeakMap<Placed, number>()
/** A multiple of the 5 tints (tint 0, plain) that is 1 more than a multiple of the 6 characters (granules). */
const SUN_LOOK = 25

/** The textured spheres on screen at this frame, in pixels. */
function ballsAt(items: Placed[], camFor: (item: Placed) => Camera, stage: Stage, alphaOf?: (item: Placed) => number): Ball3D[] {
  const out: Ball3D[] = []
  for (const item of items) {
    if (item.draw.kind === 'hole') {
      // Its square reaches the disc's edge sideways and the bent light up and down.
      const cam = camFor(item)
      const box = onScreen(item, cam, stage)
      // Jets reach JET_REACH disc radii; one horizon radius is the shadow's radius / SHADOW.
      const jets = item.draw.look.jets > 0 ? (JET_REACH * item.draw.look.disc * item.w) / 2 / SHADOW : 0
      const half = Math.max(item.w / 2 + item.pad, item.h / 2, jets) * cam.s * 1.12
      const cx = box.left + box.width / 2
      // Culled by its DISC, not its square: one still waiting off the edge at a huge zoom
      // would otherwise lay the faint rim of its disc across the whole picture.
      const disc = (item.w / 2 + item.pad) * cam.s
      if (cx - disc > WIDTH || cx + disc < 0 || box.width < 0.5) continue
      out.push({ key: item.thing.line + ':' + item.thing.name, cx, cy: box.top + box.height / 2, r: box.width / 2, texture: null, ring: null, kelvin: null, hole: { look: item.draw.look, half } })
      continue
    }
    if (item.draw.kind === 'micro') {
      const box = onScreen(item, camFor(item), stage)
      const body = Math.max(box.width, box.height) / 2
      const half = body * MICRO_SQUARE[item.draw.look.kind]
      const cx = box.left + box.width / 2
      if (cx - half > WIDTH || cx + half < 0 || body < 0.4) continue
      out.push({ key: item.thing.line + ':' + item.thing.name, cx, cy: box.top + box.height / 2, r: body, texture: null, ring: null, kelvin: null, micro: { look: item.draw.look, body, half, haze: 1 - Math.min(1, Math.max(0, (cx - WIDTH * 0.8) / (WIDTH * 0.3))) } })
      continue
    }
    if (item.draw.kind === 'storm') {
      const box = onScreen(item, camFor(item), stage)
      const half = { x: box.width / 2, y: box.height / 2 }
      const rect = stormRect(item.draw.look, half.x, half.y, true)
      const cx = box.left + box.width / 2
      if (cx - rect.x > WIDTH || cx + rect.x < 0 || Math.max(half.x, half.y) < 0.4) continue
      out.push({ key: item.thing.line + ':' + item.thing.name, cx, cy: topFor(box.height, stage) + half.y, r: Math.max(half.x, half.y), texture: null, ring: null, kelvin: null, storm: { look: item.draw.look, half, rect } })
      continue
    }
    if (item.draw.kind === 'cosmic') {
      const box = onScreen(item, camFor(item), stage)
      const r = box.width / 2
      const half = r * cosmicReach(r) // glow capped in px: a giant waiting off-screen must not flood the frame
      const cx = box.left + r
      if (cx - half > WIDTH || cx + half < 0 || r < 0.4) continue
      out.push({ key: item.thing.line + ':' + item.thing.name, cx, cy: topFor(box.height, stage) + r, r, texture: null, ring: null, kelvin: null, cosmic: { look: item.draw.look, half, alpha: alphaOf ? alphaOf(item) : 1 } })
      continue
    }
    if (item.draw.kind === 'ring') {
      const cam = camFor(item)
      const box = onScreen(item, cam, stage)
      const r = box.width / 2
      const cx = box.left + r
      if (cx - r > WIDTH || cx + r < 0 || r < 0.4) continue
      const body = item.draw.body ? { r: Math.max(0.3, (item.draw.body.metres * cam.s) / 2), texture: item.draw.body.url } : null
      const orbiter = item.draw.orbiter ? { r: Math.max(0.3, ORBITER.share * r), texture: item.draw.orbiter.url } : null
      out.push({ key: item.thing.line + ':' + item.thing.name, cx, cy: box.top + box.height / 2, r, texture: null, ring: null, kelvin: null, ringSystem: { look: item.draw.look, body, orbiter } })
      continue
    }
    if (item.draw.kind !== 'globe' && item.draw.kind !== 'star') continue
    const cam = camFor(item)
    const box = onScreen(item, cam)
    // Rings reach out past the planet and a star's glow past the star: still drawn while
    // either shows, or it would pop in at the edge of the frame.
    const pad = item.draw.kind === 'star' ? glowReach(haloShape(item.draw.kelvin, box.width / 2)) * box.width / 2 : item.pad * cam.s
    if (box.left - pad > WIDTH || box.left + box.width + pad < 0) continue
    // A giant waiting just off the edge (2026-11-19: RW Cephei, 70 million times the first object, sat
    // ~10^10 px wide beside the frame): at that size the GPU's float32 maths falls apart and its glow
    // drew as a flat translucent slab over half the picture. Its body is off screen and its halo is
    // capped at a few hundred px, so it is simply left out until it comes nearer.
    if (box.width > 2e5 && (box.left > WIDTH || box.left + box.width < 0)) continue
    const r = Math.max(box.width / 2, 0.75)
    const at = { key: item.thing.line + ':' + item.thing.name, cx: box.left + box.width / 2, cy: topFor(2 * r, stage) + r, r }
    out.push(item.draw.kind === 'star'
      ? { ...at, texture: item.draw.surface, ring: null, kelvin: item.draw.kelvin, star: STAR_NO.get(item), starColour: item.thing.colour }
      : { ...at, texture: item.draw.url, ring: item.draw.ring, kelvin: null, colour: item.thing.colour ? tintOf(item.thing.colour) ?? undefined : undefined })
  }
  return out
}

/**
 * Depth blur on the 3D planets: three layers - everything else (blurred as much as the
 * biggest of them allows), the one being left (going soft) and the one in focus (sharp, or
 * sharpening). Worked out from the same focus numbers as the flat objects.
 */
function focusLayers(items: Placed[], focus: number[], camFor: (item: Placed) => Camera, stage: Stage, fx: Effects): { balls: Ball3D[]; blur: number }[] {
  const all = ballsAt(items, camFor, stage)
  const byKey = new Map(items.map((it, i) => [it.thing.line + ':' + it.thing.name, i]))
  const sizeOf = (b: Ball3D) => b.r * 2
  const ranked = items.map((_, i) => i).sort((a, b) => focus[b] - focus[a])
  const sharp = ranked[0]
  const second = focus[ranked[1]] > 0 ? ranked[1] : -1
  const layers = [
    { balls: [] as Ball3D[], blur: 0, pick: (i: number) => i !== sharp && i !== second },
    { balls: [] as Ball3D[], blur: 0, pick: (i: number) => i === second },
    { balls: [] as Ball3D[], blur: 0, pick: (i: number) => i === sharp },
  ]
  for (const b of all) {
    const i = byKey.get(b.key) ?? -1
    const layer = layers.find((l) => l.pick(i))!
    layer.balls.push(b)
    layer.blur = Math.max(layer.blur, depthBlurAt(fx, focus[i], sizeOf(b)))
  }
  return layers.map(({ balls, blur }) => ({ balls, blur }))
}

/** The one scene: a distance video when the scene carries one, else the size video. */
export function ScaleScene(scene: SceneProps) {
  // The drop hit goes over the WHOLE picture (both halves of a split too), on the video's own clock.
  const drop = scene.look?.drop
  const body = drop?.length && !scene.still && scene.split
    ? <DropHit hits={drop.map((t) => ({ t, big: true }))} beat={scene.look?.dropBeat}><SceneBody {...scene} /></DropHit>
    : <SceneBody {...scene} />
  // The paint-splash opening: a sibling OVER the picture, decided by the setting alone (never by the frame), so the tree never changes mid-video.
  return scene.look?.paintIntro ? <AbsoluteFill>{body}<PaintLayer /></AbsoluteFill> : body
}

function PaintLayer() {
  return <PaintIntro frame={useCurrentFrame()} />
}

function SceneBody(scene: SceneProps) {
  if (scene.intro && scene.intro.frames > 0 && !scene.still && !scene.distance) return <WithIntro {...scene} intro={scene.intro} />
  if (scene.distance) {
    const h = hookOf(scene.hook)
    return <DistanceView distance={scene.distance} textures={scene.textures ?? {}} title={h.titleBox ? h.titleText : ''} question={h.hookText ? h.question : ''} audio={scene.audio} />
  }
  if (scene.split) return <SplitPanes {...scene} split={scene.split} />
  if (scene.parts?.length && !scene.still) return <PairParts {...scene} parts={scene.parts} />
  if (scene.part2 && !scene.still) return <TwoParts {...scene} part2={scene.part2} />
  return <SizeScene {...scene} />
}

/**
 * The title card, then the video (SceneProps.intro): the card on its own frames, the whole video after it in a Sequence with
 * its own clock - planned over its own length, so nothing in it moves because the card is there.
 */
function WithIntro(scene: SceneProps & { intro: NonNullable<SceneProps['intro']> }) {
  const { durationInFrames } = useVideoConfig()
  const { intro, ...rest } = scene
  const n = Math.min(durationInFrames - 1, intro.frames)
  const whole = scene.planSeconds ?? durationInFrames / FPS
  return (
    <AbsoluteFill style={{ background: '#000' }}>
      <Sequence durationInFrames={n}>
        <IntroCard text={intro.text} frames={n} />
      </Sequence>
      <Sequence from={n}>
        <ScaleScene {...rest} frames={durationInFrames - n} planSeconds={Math.max(1 / FPS, whole - n / FPS)} />
      </Sequence>
    </AbsoluteFill>
  )
}

/**
 * Two parts back to back (SceneProps.part2): the first part, then a CUT to the second at `at` seconds - the same
 * cut An-Ki makes in the Outerverse Short. Each part is an ordinary scene with its own clock (a Sequence), so
 * neither knows the other is there. The preview's sound plays once across both.
 */
function TwoParts(scene: SceneProps & { part2: NonNullable<SceneProps['part2']> }) {
  const config = useVideoConfig()
  const durationInFrames = scene.frames ?? config.durationInFrames
  const { part2, audio, ...rest } = scene
  const cut = Math.max(1, Math.min(durationInFrames - 1, Math.round(part2.at * FPS)))
  const whole = scene.planSeconds ?? durationInFrames / FPS
  return (
    <AbsoluteFill style={{ background: scene.look.background }}>
      <Sequence durationInFrames={cut}>
        <SizeScene {...rest} frames={cut} planSeconds={part2.at} />
      </Sequence>
      <Sequence from={cut}>
        <SizeScene {...rest} things={part2.things} tour={part2.tour} hook={part2.hook} look={part2.look} zoomFrom={null}
          frames={durationInFrames - cut} planSeconds={Math.max(1 / FPS, whole - part2.at)} />
      </Sequence>
      {audio?.voice && <Audio src={audio.voice} />}
      {audio?.music && <Audio src={audio.music} loop volume={audio.musicVolume} />}
    </AbsoluteFill>
  )
}

/** Pairs back to back (SceneProps.parts): each an ordinary scene with its own frames, a CUT between them, one soundtrack. */
function PairParts(scene: SceneProps & { parts: NonNullable<SceneProps['parts']> }) {
  const { parts, audio, ...rest } = scene
  return (
    <AbsoluteFill style={{ background: scene.look.background }}>
      {parts.map((p, i) => {
        const from = Math.round(p.at * FPS)
        const frames = Math.round(p.end * FPS) - from
        return (
          <Sequence key={i} from={from} durationInFrames={frames}>
            <PairPart scene={rest as SceneProps} part={p} frames={frames} />
          </Sequence>
        )
      })}
      {audio?.voice && <Audio src={audio.voice} />}
      {audio?.music && <Audio src={audio.music} loop volume={audio.musicVolume} />}
    </AbsoluteFill>
  )
}

/** The writing: title and the big one's name + size at the top, each block popping from small when it appears. */
const PAIR_TEXT = { top: 170, title: 54, name: 42, size: 40, popSeconds: 0.5, popFrom: 0.3, font: '"Arial Rounded MT Bold", "Segoe UI Black", "Arial Black", sans-serif', yellow: '#ffe600' }

function PairPart({ scene, part, frames }: { scene: SceneProps; part: NonNullable<SceneProps['parts']>[number]; frames: number }) {
  const t = useCurrentFrame() / FPS
  const big = t >= part.swapAt
  const v = Math.min(1, (big ? t - part.swapAt : t) / PAIR_TEXT.popSeconds)
  const textScale = PAIR_TEXT.popFrom + (1 - PAIR_TEXT.popFrom) * (1 - Math.pow(1 - v, 3))
  const giant = part.things[1]
  // Both names sit up here under the yellow line (2026-11-12, the user: the small one's label under the object
  // stayed on while the big one's was at the top): the small one's until the swap, then the big one's replaces it.
  const shown = big ? giant : part.things[0]
  const shadow = '0 2px 8px rgba(0,0,0,0.95), 0 0 3px rgba(0,0,0,0.95)'
  return (
    <AbsoluteFill>
      <SizeScene {...scene} things={part.things} tour={part.tour} hook={part.hook} zoomFrom={null} frames={frames} planSeconds={frames / FPS}
        fx={{ ...scene.fx, master: 0 } as SceneProps['fx']} pairCaption />
      <div style={{ position: 'absolute', left: 20, right: 20, top: PAIR_TEXT.top, textAlign: 'center', fontFamily: PAIR_TEXT.font, lineHeight: 1.18, transform: `scale(${textScale.toFixed(4)})`, transformOrigin: '50% 0', textShadow: shadow }}>
        <div style={{ color: PAIR_TEXT.yellow, fontSize: PAIR_TEXT.title }}>{isMass(giant.unit) ? (big ? 'HEAVIEST' : 'LIGHTEST') : big ? 'LARGEST' : 'SMALLEST'} {part.title}:</div>
        <div style={{ color: '#fff', fontSize: PAIR_TEXT.name, marginTop: 14 }}>{shown.name}</div>
        <div style={{ color: '#fff', fontSize: PAIR_TEXT.size }}>{formatLike(shown.metres, shown.metres, shown.unit)}{isMass(shown.unit) ? '' : ' (Diameter)'}</div>
      </div>
    </AbsoluteFill>
  )
}

/** The split's caption: An-Ki's left-aligned block, a little smaller, beside the bars. */
const PANE_CAPTION = { left: 48, width: 760, name: 46, note: 28 }

/**
 * Split screen (SceneProps.split): two ordinary videos on one screen, one above the other, a white line between them.
 * Each half is a whole-frame scene moved so its centre line lands in its half (layout.ts splitPanes) and clipped there,
 * with its OWN hook line - the normal white bar that drops in and leaves - hung at the top of its half; title box,
 * counter, peek and tease are off. Each caption hangs next to the line, where neither the phone's top bar nor YouTube's
 * own writing covers it. The preview's sound plays once.
 */
function SplitPanes(scene: SceneProps & { split: NonNullable<SceneProps['split']> }) {
  const { split, audio, ...rest } = scene
  const { panes, lineTop } = splitPanes()
  const own = hookOf(scene.hook)
  // A pane's hook line, hung at `y` px of the FRAME - turned into its own whole-frame scene's px.
  const hookFor = (text: string, i: 0 | 1, y: number): Partial<Hook> => ({
    ...scene.hook, titleBox: false, hookText: !!text.trim(), question: text, barTop: y - panes[i].top - paneShift(panes[i]),
    // instantCaption off too (2026-11-22): it names the newest object SEEN, and with the travelling camera the small ones
    // are seen as dots beside the big one long before they arrive - the bottom half named Larissa from 18 s on.
    counter: false, peek: false, tease: false, captionPlace: 'topLeft', followCaption: false, instantCaption: false,
    // 2026-12-13 (the user): the white bars ALWAYS leave after a while - the info-box look no longer keeps them up.
  })
  // The bottom half's caption goes under its hook bar, which would cover it while it hangs there.
  const underBar = (split.bottomHook.trim() ? SPLIT.hookY + boxHeight(split.bottomHook, HOOK_TEXT.fontSize, HOOK_TEXT.padX, HOOK_TEXT.padY) + SPLIT.captionGap : 0) + SPLIT.captionGap
  // Showcase (2026-11-22): once the bar has lifted out, the caption rises after it to the top of the pane - hung under
  // the bar all video it sat over every big planet's top (Neptune, Triton, Nereid). Eased over the bar's own rise.
  const t = useCurrentFrame() / FPS
  const rise = scene.look?.showcase ? Math.min(1, Math.max(0, (t - (HOOK_TEXT.seconds - HOOK_TEXT.rise)) / HOOK_TEXT.rise)) : 0
  const eased = rise * rise * (3 - 2 * rise)
  const bottomCaption = underBar + (SPLIT.captionGap - underBar) * eased
  const halves = [
    { things: scene.things, tour: scene.tour, zoomFrom: scene.zoomFrom ?? null, hook: hookFor(split.topHook, 0, barTopOf(own)), caption: { bottom: HEIGHT - (panes[0].height - SPLIT.captionGap - paneShift(panes[0])) } },
    { things: split.things, tour: split.tour, zoomFrom: null, hook: hookFor(split.bottomHook, 1, panes[1].top + SPLIT.hookY), caption: { top: bottomCaption - paneShift(panes[1]) } },
  ]
  return (
    <AbsoluteFill style={{ background: '#000' }}>
      {halves.map((h, i) => (
        <div key={i} style={{ position: 'absolute', left: 0, top: panes[i].top, width: WIDTH, height: panes[i].height, overflow: 'hidden' }}>
          <div style={{ position: 'absolute', left: 0, top: paneShift(panes[i]), width: WIDTH, height: HEIGHT }}>
            <SizeScene {...rest} things={h.things} tour={h.tour} zoomFrom={h.zoomFrom} hook={h.hook} paneCaption={h.caption} infoBox={!!split.info} />
          </div>
        </div>
      ))}
      <div style={{ position: 'absolute', left: 0, top: lineTop, width: WIDTH, height: SPLIT.line, background: '#fff' }} />
      {audio?.voice && <Audio src={audio.voice} />}
      {audio?.music && <Audio src={audio.music} loop volume={audio.musicVolume} />}
    </AbsoluteFill>
  )
}

function SizeScene(scene: SceneProps) {
  const { things, shapes, photos, look, still, audio } = scene
  // The info box: a split's halves say so; a single video in that look parks its objects off centre (tour.aimX).
  const infoBox = !!scene.infoBox || scene.tour?.aimX != null
  const textures = scene.textures ?? {}
  const threeD = Boolean(scene.threeD)
  const frame = useCurrentFrame()
  const config = useVideoConfig()
  // One of two parts draws only its own frames (TwoParts); the composition is longer than that.
  const durationInFrames = scene.frames ?? config.durationInFrames
  useSilhouettesLoaded(shapes)

  // Older saved scenes lack the newer options; the defaults fill them in.
  const opts = { ...DEFAULT_TOUR, ...scene.tour }
  const row = useMemo(
    () => placeRow(things, shapes, photos, textures, { opts, fontSize: look.fontSize }, scene.zoomFrom ?? null),
    [things, shapes, photos, textures, opts.fill, opts.keep, opts.layout, opts.centre, opts.style, opts.direction, opts.firstSame, look.fontSize, scene.zoomFrom],
  )
  // The zoom-from body's own pictures (its texture, its rings), loaded up front like the rest.
  const body = row.zoom ?? null
  // Earth gets the extra pictures fetch-textures brings: the 8k day map (detail 4x further down
  // the dive), its clouds and its city lights. Any other body wears its own texture alone.
  const bodyMaps = useMemo(() => {
    if (!body || body.draw.kind !== 'globe') return null
    const earth = /(^|\/)(earth|2k_earth_daymap)\.jpg$/i.test(decodeURIComponent(body.draw.url))
    const extra = (f: string) => (earth ? textures[f]?.url ?? null : null)
    return { day: extra('earth-8k.jpg') ?? body.draw.url, clouds: extra('earth-clouds.jpg'), night: extra('earth-night.jpg') }
  }, [body, textures])
  const bodyUrls = useMemo(
    () => (body && body.draw.kind === 'globe' && bodyMaps
      ? [bodyMaps.day, ...(bodyMaps.clouds ? [bodyMaps.clouds] : []), ...(bodyMaps.night ? [bodyMaps.night] : []), ...(body.draw.ring ? [body.draw.url, body.draw.ring.url] : [])]
      : []),
    [body, bodyMaps],
  )
  // Every Earth in the row is drawn like the zoom-from body (faceShader.ts) - the 8k day map, its own
  // clouds, city lights on the night side, ocean glint, the blue limb - instead of a plain textured
  // ball (the user, 2026-10-15: "more detailed ... show the more active side of the earth and add clouds").
  // Needs earth-clouds.jpg (fetch-textures); without it an Earth stays the plain ball it was.
  const earthMaps = useMemo(() => {
    const clouds = textures['earth-clouds.jpg']?.url ?? null
    return clouds ? { day: textures['earth-8k.jpg']?.url ?? null, clouds, night: textures['earth-night.jpg']?.url ?? null } : null
  }, [textures])
  const isEarth = (url: string) => !!earthMaps && EARTH_MAP.test(decodeURIComponent(url))
  // Every texture in the row, loaded up front so no later frame has to wait for one.
  const textureUrls = useMemo(
    () => [...new Set(row.items.flatMap((p) => (p.draw.kind === 'globe' ? [p.draw.url, ...(p.draw.ring ? [p.draw.ring.url] : []), ...(p.draw.ring?.moon?.url ? [p.draw.ring.moon.url] : []), ...(!p.draw.ring && isEarth(p.draw.url) ? [earthMaps!.day, earthMaps!.clouds, earthMaps!.night].filter((u): u is string => !!u) : [])]
      : p.draw.kind === 'star' && p.draw.surface ? [p.draw.surface]
      : p.draw.kind === 'ring' ? [p.draw.body?.url, p.draw.orbiter?.url].filter((u): u is string => !!u) : [])))],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [row, earthMaps],
  )
  const hook = hookOf(scene.hook)
  const videoSeconds = scene.planSeconds ?? durationInFrames / FPS
  // The page makes the video at least as long as the tour; any extra (a longer narration)
  // is shared out over the holds by planTour.
  const tour = useMemo(
    () => (row.items.length ? planTour(row, opts, look.fontSize, videoSeconds) : null),
    [row, opts.hold, opts.speed, opts.finalShot, opts.direction, opts.zoomHold, opts.zoomPace, opts.zoomBack, opts.zoomCaption, opts.fill, opts.keep, opts.layout, opts.centre, opts.firstSame, opts.opening, opts.instantStart, opts.openingHold, opts.peek, opts.punch, opts.drift, opts.style, opts.slideSeconds, opts.slideHold, opts.slideEase, opts.keepPrevious, opts.slideEmpty, opts.firstExtra, opts.lastHold, opts.finalMove, opts.keepBody, opts.endAt, opts.pullAt, String(opts.arriveAt), look.fontSize, videoSeconds],
  )
  const stage = stageOf(opts)
  // The snow falls faster while the camera moves: how much "full rush" has built up by each frame (Snow.tsx).
  const snowRush = useMemo(
    () => (look.backdrop === 'snow' && tour && !still ? rushSeconds((f) => { const c = camerasAt(row, tour, f / FPS); return c[leadAt(tour, f / FPS)].s }, durationInFrames) : [0]),
    [look.backdrop, row, tour, still, durationInFrames],
  )
  // Preview only: until the black hole shader is built (seconds, in the background) a hole wears its flat stand-in.
  const [holesReady, setHolesReady] = useState(() => getRemotionEnvironment().isRendering)
  // Anything for the 3D layer to draw: a textured planet or a star.
  const any3D = textureUrls.length > 0 || row.items.some((p) => p.draw.kind === 'star' || p.draw.kind === 'hole' || p.draw.kind === 'micro' || p.draw.kind === 'storm' || p.draw.kind === 'ring' || p.draw.kind === 'cosmic')
  // When each object first comes into view. Worked out once, not on every frame.
  const seen = useMemo(
    () => (tour && !still ? firstSeen(row, (f) => camerasAt(row, tour, f / FPS), durationInFrames) : row.items.map(() => 0)),
    [row, tour, still, durationInFrames],
  )

  if (!tour) {
    return (
      <AbsoluteFill style={{ background: look.background, color: '#fff', fontFamily: FONT, justifyContent: 'center', alignItems: 'center', fontSize: 48 }}>
        Paste at least two objects
      </AbsoluteFill>
    )
  }

  // One camera per object: all the same while travelling, each its own while sliding.
  const cams = still ? row.items.map(() => tour.wide) : camerasAt(row, tour, frame / FPS)
  const camFor = (item: Placed) => cams[row.items.indexOf(item)]
  // "Caption already there": the newest object to have shown up owns the caption, in full, from its first frame.
  const newest = seen.reduce((at, f, i) => (f <= frame ? i : at), -1)
  const caption = still ? null : hook.instantCaption || hook.followCaption ? (newest < 0 ? null : { index: newest, opacity: 1, count: 1, rise: 0 }) : captionAt(tour, frame / FPS)
  const bodyCaption = still || !body ? null : zoomCaptionAt(tour, frame / FPS)
  // The zoom-from body: where it is and how strongly it shows - in the opening, and in the last
  // shot when it comes back (the still picture IS the last shot).
  const bodyNow = !body ? null : still ? (tour.zoom?.back ? { cam: tour.wide, alpha: 1 } : null) : zoomBodyAt(row, tour, frame / FPS)
  // The zoom opening is framed centred whatever the layout (openingStage); otherwise the layout's own.
  const zoomStage = still ? null : openingStage(row, tour, frame / FPS)
  const drawStage = zoomStage ?? stage
  const bodyBox = bodyNow && body ? onScreen(body, bodyNow.cam, ('stage' in bodyNow && bodyNow.stage) || drawStage) : null
  // 3D: the mesh globe until it covers the picture, then its FACE worked out per pixel
  // (faceShader.ts) - it keeps growing for the whole dive, with nothing handed over to.
  // The flat preview has no such thing: past covering it gives way to a wash of the colour.
  const bodyCover = bodyBox ? coverOf(bodyBox) : 0
  // Drawn per pixel at every size - one way of drawing it, so nothing is ever handed over. (A
  // ringed body keeps the mesh, which draws its rings; it switches once it covers the picture.)
  const asFace = !body?.draw || body.draw.kind !== 'globe' || !body.draw.ring || bodyCover >= 1
  const spin = zoomSpin(row, tour, frame / FPS)
  const globeA = bodyNow ? bodyNow.alpha : 0
  const washA = bodyNow && !(threeD && body?.draw.kind === 'globe') ? bodyNow.alpha * Math.min(1, Math.max(0, (bodyCover - 2) / 2)) : 0
  // The wash is the globe's colour LIT the way its face is lit, or it would be brighter than the
  // globe it takes over from. (The flat stand-in is shaded too, so the same holds there.)
  const bodyColour = litFace(body ? (body.draw.kind === 'globe' ? body.thing.colour ?? body.draw.average ?? look.objectColor : body.thing.colour ?? look.objectColor) : look.objectColor)
  // The opening: one object on its own - the biggest in the sneak peek, then the first fading
  // and growing in - and no writing of the objects' own until it has settled.
  const open = still ? null : openingAt(row, tour, frame / FPS, stage)
  const opening = !!open
  // One inside the next: the bigger ones are drawn FIRST, so the one shrinking into the middle stays on top.
  const nested = isNested(opts)
  // Stars and plain spheres start `variety` along their lists too (TourOptions.variety), so each video looks new.
  const variety = opts.variety ?? 0
  // The Sun is never handed a look: viewers know its colour (2026-11-06, the shuffle drew it redder than Betelgeuse).
  // SUN_LOOK = the plain tint + granules. The other stars keep their places in the turn.
  row.items.filter((it) => it.draw.kind === 'star').forEach((it, k) => STAR_NO.set(it, /^(the\s+)?sun$/i.test(it.thing.name.trim()) ? SUN_LOOK : k + variety))
  const drawnItems = open ? [row.items[open.index]] : nested ? [...row.items].sort((a, b) => b.w - a.w) : row.items
  const nestA = nested && !still ? nestedAlpha(row, tour, frame / FPS, cams) : null
  const alphaOf = (item: Placed) => (nestA ? nestA[row.items.indexOf(item)] : 1)
  // The 3D layer is one picture: it takes the strongest fade of what it draws (two globes only ever
  // cross when one is a dot inside the other), and a globe faded out is not drawn at all.
  const shown3D = nestA ? drawnItems.filter((it) => alphaOf(it) > 0.03) : drawnItems
  // (Cosmic shapes fade one by one in their own shader, so they do not count here.)
  const globesShown = shown3D.filter((it) => it.draw.kind === 'globe' || it.draw.kind === 'star')
  const alpha3D = nestA && globesShown.length ? Math.max(...globesShown.map(alphaOf)) : 1
  // The k-th plain sphere in the WHOLE row wears the k-th surface, so neighbours never share one.
  const surfaceIndex = new Map(row.items.filter((it) => it.draw.kind === 'sphere').map((it, k) => [it, k + variety]))
  const t = frame / FPS
  // An Earth turns so that EARTH_SIDE faces the camera in the middle of its own hold.
  const earthMid = new Map(row.items.map((it, i) => {
    const hold = tour.legs.find((l) => l.kind === 'hold' && l.index === i)
    return [it.thing.line + ':' + it.thing.name, hold ? (hold.start + hold.end) / 2 : 0] as const
  }))
  const withEarth = (balls: Ball3D[]): Ball3D[] => balls.map((b) => {
    if (!earthMaps || !b.texture || b.ring || b.face || b.kelvin !== null || !isEarth(b.texture)) return b
    const side = facing(EARTH_SIDE)
    const turn = side.turn + ((2 * Math.PI) / EARTH_TURN_SECONDS) * (t - (earthMid.get(b.key) ?? 0))
    return { ...b, texture: earthMaps.day ?? b.texture, face: { turn, tilt: side.tilt, cloud: ((2 * Math.PI) / BODY_SPIN.cloudSeconds) * t, clouds: earthMaps.clouds, night: earthMaps.night } }
  })
  const k = look.fontSize / 46 // the caption scales with the label size setting
  // The first object's own hold ends here: until then its glued caption stays put (see followCaption below).
  const firstHold = tour.legs.find((l) => l.kind === 'hold' && l.index === 0)
  const firstHoldEnd = firstHold?.end ?? 0
  /** The caption's lines for object `ci` (name, size counting to `count` of it, note, comparison), at font sizes `f`. */
  /**
   * The caption's lines for object `ci` (name, size counting to `count` of it, note, comparison), at font
   * sizes `f`. `quiet` = the glued labels' look (2026-10-15, the user: "smaller and just white ... the viewer
   * should focus on the object, not the text"): every line white, FOLLOW.text of the size, a soft dark
   * shadow for legibility instead of the glow.
   */
  const captionLines = (ci: number, f: { namePx: number; sizePx: number }, count: number, quiet = false) => {
    const show = !!look.showcase
    const m = quiet ? (show ? SHOWCASE.text : FOLLOW.text) : 1
    // Showcase: the name big, the rest small (SHOWCASE_TEXT) - overrides m line by line.
    const big = quiet && show
    const gold = quiet ? '#fff' : '#ffd166'
    const note = row.items[ci].thing.caption
    const notePx = show ? SHOWCASE.note : hook.sizeNumber ? 36 : 54
    const glow = (core: string, outer: string, px: number, strength: number) => (quiet ? FOLLOW.shadow : textGlow(core, outer, px, strength))
    if (quiet && look.factCard) {
      const landed = tour.legs.find((l) => l.kind === 'hold' && l.index === ci)?.start
      const factIn = landed === undefined ? 1 : Math.min(1, Math.max(0, (t - landed - FACT_CARD.delay) / FACT_CARD.fade))
      const cmp = ci > 0 && hook.sizeNumber ? compareShort(row.items[ci].thing, row.items[ci - 1].thing) : null
      const at = cmp ? cmp.indexOf(' ') : -1
      return (
        <>
          <div style={{ fontSize: f.namePx * (show ? SHOWCASE_TEXT.name : m), fontWeight: 900, letterSpacing: `${TRACK.name}em`, textShadow: FOLLOW.shadow }}>
            <Unbroken name={row.items[ci].thing.name} />
          </div>
          {hook.sizeNumber && (
            <div style={{ fontSize: f.sizePx * (show ? SHOWCASE_TEXT.size : m), whiteSpace: 'nowrap', fontWeight: 800, letterSpacing: `${TRACK.size}em`, marginTop: 10 * k * m, fontVariantNumeric: 'tabular-nums', textShadow: FOLLOW.shadow }}>
              {formatLike(row.items[ci].thing.metres * count, row.items[ci].thing.metres, row.items[ci].thing.unit)}
            </div>
          )}
          {cmp && (
            <div style={{ fontSize: FACT_CARD.compare * k, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', whiteSpace: 'nowrap', marginTop: 8 * k, textShadow: FOLLOW.shadow }}>
              <span style={{ color: FACT_CARD.accent }}>{cmp.slice(0, at)}</span>{cmp.slice(at)}
            </div>
          )}
          {note && (
            <div style={{ fontSize: FACT_CARD.fact * k, fontWeight: 500, letterSpacing: `${TRACK.small}em`, marginTop: 8 * k, lineHeight: 1.2, opacity: FACT_CARD.factOpacity * factIn,
              transform: `translateY(${((1 - factIn) * 8 * k).toFixed(1)}px)`, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', textShadow: FOLLOW.shadow }}>
              {note}
            </div>
          )}
        </>
      )
    }
    return (
      <>
        <div style={{ fontSize: f.namePx * (big ? SHOWCASE_TEXT.name : m), fontWeight: 900, letterSpacing: `${TRACK.name}em`, textShadow: glow('#fff', glowColour(row.items[ci], look.objectColor), f.namePx, g) }}>
          <Unbroken name={row.items[ci].thing.name} />
        </div>
        {hook.sizeNumber && (
          <div style={{ fontSize: f.sizePx * (big ? SHOWCASE_TEXT.size : m), whiteSpace: 'nowrap', fontWeight: quiet ? 800 : 700, letterSpacing: `${TRACK.size}em`, marginTop: 10 * k * m, fontVariantNumeric: 'tabular-nums', color: gold, textShadow: glow('#ffd166', '#ffd166', f.sizePx, g) }}>
            {formatLike(row.items[ci].thing.metres * count, row.items[ci].thing.metres, row.items[ci].thing.unit)}
          </div>
        )}
        {row.items[ci].thing.caption && (
          // The line's `note:` - small print qualifying the size, as typed, never more than two lines.
          <div style={{
            // With the size line switched off the note is all there is under the name, so it is bigger (the Halloween planets).
            fontSize: big ? SHOWCASE_TEXT.small * k : notePx * k * m, fontWeight: quiet ? 600 : 500, letterSpacing: `${TRACK.small}em`, marginTop: 8 * k * m, lineHeight: 1.2, color: gold, opacity: show ? SHOWCASE.noteOpacity : quiet ? 0.75 : 0.62,
            display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden',
            textShadow: glow('#ffd166', '#ffd166', 36 * k, 0.4 * g),
          }}>
            {row.items[ci].thing.caption}
          </div>
        )}
        {ci > 0 && hook.sizeNumber && !(show && saysRatio(note)) && (
          // "5% bigger than Venus" is a size too: it goes with the size line (made-up sizes stay hidden).
          <div style={{ fontSize: big ? SHOWCASE_TEXT.small * k : 42 * k * m, fontWeight: quiet ? 700 : 600, letterSpacing: `${TRACK.small}em`, marginTop: 12 * k * m, opacity: quiet ? 0.8 : 0.85, textShadow: glow('#fff', '#fff', 42 * k, 0.6 * g) }}>
            {compareLine(row.items[ci].thing, row.items[ci - 1].thing)}
          </div>
        )}
      </>
    )
  }
  const fitThing = caption ? row.items[caption.index].thing : null
  const fit = fitThing ? fitCaption(k, fitThing.name, hook.sizeNumber ? formatLike(fitThing.metres, fitThing.metres, fitThing.unit) : null, fitThing.caption ?? undefined, caption!.index > 0 && hook.sizeNumber) : null
  const g = Math.min(1, Math.max(0, (look.glow ?? 0) / 100))
  const fx = fxOf(scene.fx)
  // The Style: one pass over everything the objects layer draws (flat, 3D, every shape alike).
  const pl = punchOf(look.style, look.punch)
  const tone = pl.on ? `saturate(${pl.saturation.toFixed(3)}) contrast(${pl.contrast.toFixed(3)})` : ''
  const punchFilter = pl.on ? `${tone} url(#scale-punch)` : ''
  // How strongly the microscope grid shows: only with the tick, and only as much as micro objects are on screen.
  const grid = look.microGrid ? (still ? microShare(row, tour, tour.total) : microShare(row, tour, frame / FPS)) : 0
  const motion = still ? { pan: 0, zoom: 0 } : motionAt(row, tour, frame / FPS)
  const blur = blurAt(fx, motion)
  // A snap move's arriving level comes in soft and sharpens as it settles (An-Ki's Outerverse jumps).
  const defocus = still ? 0 : snapBlur(row, tour, frame / FPS)
  const stars = backdropIn(textures, look.backdrop ?? 'plain')
  // The sky's brightness: a black layer over the picture (and its streak), never over the objects.
  const dim = 1 - Math.min(1, Math.max(0, (look.backdropBrightness ?? 100) / 100))
  const streak = streakAt(fx, stars ? motion : { pan: 0, zoom: 0 })
  const lines = still ? [] : speedLinesAt(fx, motion, frame)
  // Shake moves the objects and the ground, never the stars: they are too far away to move
  // when the camera does - which is also why their edge never shows.
  const shake = still ? { x: 0, y: 0 } : shakeAt(fx, tour, frame / FPS)
  const shaken = shake.x !== 0 || shake.y !== 0 ? `translate(${shake.x.toFixed(2)}px, ${shake.y.toFixed(2)}px)` : undefined
  // Depth blur: 0-1 in focus per object, and whether it is on at all.
  const depth = strength(fx, 'focus') > 0
  // (The whole ROW is asked, not what is on now: its layer must exist from the first frame, or the preview only starts
  // building the black hole's shader once one slides in and the first hole of the video is invisible - 2026-12-10.)
  // With Punch on (and no depth blur, which splits the 3D its own way), black holes leave the punched layer.
  const holesApart = pl.on && !!threeD && !depth && row.items.some((p) => p.draw.kind === 'hole')
  const focusAll = depth && !still ? focusAt(tour, frame / FPS, row.items.length) : row.items.map(() => 1)
  // Lined up with drawnItems, which in the opening is one object, not the row.
  const focus = drawnItems.map((it) => focusAll[row.items.indexOf(it)])

  // The drop's beam (DropHit.tsx): on each drop (with the push forward), and with `dropEvery` at the start of every
  // switch (a travel or slide leg) after the first drop - from this tour, so it follows the camera.
  const hits: Hit[] = useMemo(() => {
    const drops = look.drop ?? []
    if (!drops.length || scene.paneCaption || still) return []
    const own = drops.map((t) => ({ t, big: true }))
    if (!look.dropEvery) return own
    const after = Math.min(...drops) + 0.5
    const switches = tour.legs.filter((l) => l.kind === 'travel' && l.start > after && !drops.some((d) => Math.abs(d - l.start) < 0.5)).map((l) => ({ t: l.start, big: false }))
    return [...own, ...switches]
  }, [look.drop, look.dropEvery, tour, scene.paneCaption, still])

  const picture = (
    <AbsoluteFill style={{ background: look.background, overflow: 'hidden', fontFamily: FONT }}>
      {audio?.voice && !still && <Audio src={audio.voice} />}
      {audio?.music && !still && (audio.duck
        ? <Audio src={audio.music} loop volume={(f) => audio.musicVolume * duckAt(audio.duck!, f / 30)} />
        : <Audio src={audio.music} loop volume={audio.musicVolume} />)}
      {audio?.sfx && !still && <Audio src={audio.sfx} />}
      {/* The sky (stars or the Milky Way): one still picture filling the frame, behind
          everything. It does not move with the camera - stars are so far away that they would not. */}
      {stars && <Img src={stars.url} style={{ position: 'absolute', inset: 0, width: WIDTH, height: HEIGHT, objectFit: 'cover',
        ...(look.skyMove ? { transform: skyMoveAt(frame) } : look.backdrop === 'nebula' || look.backdrop === 'ember' || look.backdrop === 'cobalt' || look.backdrop === 'aurora' || look.backdrop === 'pillars' || look.backdrop === 'crimson' ? { transform: `scale(${(1 + ART_DRIFT * frame / 1500).toFixed(5)}) rotate(${(ART_TURN * frame / 1500).toFixed(4)}deg)` } : {}) }} />}
      {/* Star streak: the starfield once more, smeared sideways into lines, brightened back up,
          shifted half a line back so it trails - over the stars. Only while moving. */}
      {stars && streak.length > 0 && look.backdrop !== 'nebula' && look.backdrop !== 'ember' && look.backdrop !== 'cobalt' && look.backdrop !== 'aurora' && look.backdrop !== 'pillars' && look.backdrop !== 'crimson' && (
        <>
          <svg width={0} height={0} style={{ position: 'absolute' }}>
            <filter id="scale-star-streak" x="-10%" y="0" width="120%" height="100%" colorInterpolationFilters="sRGB">
              <feGaussianBlur stdDeviation={`${streak.spread.toFixed(2)} 0`} />
              <feComponentTransfer>
                <feFuncR type="linear" slope={streak.gain} />
                <feFuncG type="linear" slope={streak.gain} />
                <feFuncB type="linear" slope={streak.gain} />
              </feComponentTransfer>
            </filter>
          </svg>
          <Img src={stars.url} style={{
            position: 'absolute', top: 0, left: (streak.dir * streak.length) / 2, width: WIDTH, height: HEIGHT,
            objectFit: 'cover', filter: 'url(#scale-star-streak)', mixBlendMode: 'screen',
          }} />
        </>
      )}
      {/* Snowfall: drawn from the frame number, fixed to the screen like the stars. */}
      {look.backdrop === 'snow' && <Snow frame={frame} wind={look.snowWind ?? -35} rush={snowRush[Math.min(frame, snowRush.length - 1)] ?? 0} />}
      {/* The Halloween night (moon, bats, witch, graveyard): its own colours, not dimmed - it is dark where the planets are. */}
      {look.backdrop === 'halloween' && <Halloween frame={frame} />}
      {(stars || look.backdrop === 'snow') && dim > 0 && <div style={{ position: 'absolute', inset: 0, background: look.skyTint ? `radial-gradient(ellipse 130% 85% at 50% 40%, ${look.skyTint} 0%, #000 90%)` : '#000', opacity: dim }} />}
      {/* The microscope grid: fixed to the screen like an eyepiece's, under the objects. */}
      {grid > 0 && (
        <div style={{
          position: 'absolute', inset: 0, opacity: grid,
          backgroundImage: [0, 90].map((deg) => `repeating-linear-gradient(${deg}deg, rgba(255,255,255,${MICRO_GRID.alpha}) 0 1.5px, transparent 1.5px ${MICRO_GRID.spacing}px)`).join(', '),
          backgroundPosition: `${(WIDTH / 2) % MICRO_GRID.spacing}px ${(HEIGHT / 2) % MICRO_GRID.spacing}px`,
        }} />
      )}
      {/* ...and its scale bar: the longest round length that fits, measured off the camera now. */}
      {grid > 0 && (() => {
        const bar = scaleBar(still ? tour.wide.s : cams[leadAt(tour, t)].s)
        const right = 64
        const y = captionTop(look.fontSize) - 30 * k
        return (
          <div style={{ position: 'absolute', left: WIDTH - right - bar.px, top: y - 40 * k, width: bar.px, opacity: grid, color: '#fff', fontFamily: FONT, textAlign: 'center' }}>
            <div style={{ fontSize: 26 * k, fontWeight: 700, marginBottom: 6 * k, textShadow: '0 1px 6px #000' }}>{formatMetres(bar.metres)}</div>
            <div style={{ height: 5 * k, background: '#fff', boxShadow: '0 0 6px #000' }} />
          </div>
        )
      })()}
      {/* The measuring grid: a floor through the objects' centre line, origin at the measured object's left edge. */}
      {look.measureGrid && (() => {
        const li = still ? row.items.length - 1 : leadAt(tour, t)
        const item = row.items[li]
        const cam = cams[li]
        const box = onScreen(item, cam, drawStage)
        const fade = still ? 1 : Math.min(1, t / 0.6)
        return <MeasureGrid s={cam.s} ox={box.left} oy={box.top + box.height / 2} width={WIDTH} height={HEIGHT} unit={item.thing.unit} opacity={fade} k={k} font={FONT} />
      })()}
      <AbsoluteFill style={{ transform: shaken }}>
      {/* The zoom-from body, behind everything of the list's own: first a wash of its colour
          (only once it covers the whole picture), then the globe itself over it. */}
      <div style={{ position: 'absolute', inset: 0, filter: tone || undefined }}>
      {body && washA > 0.002 && <div style={{ position: 'absolute', inset: 0, background: bodyColour, opacity: washA }} />}
      {body && bodyBox && globeA > 0.002 && bodyCover < 4 && !(threeD && body.draw.kind === 'globe') && (
        <div style={{ position: 'absolute', left: bodyBox.left, top: bodyBox.top, width: bodyBox.width, height: bodyBox.height, opacity: globeA, ...drawn(body, look.objectColor, bodyBox.width, bodyBox.height) }} />
      )}
      {/* Its own 3D layer, mounted for the whole video so its texture loads once, before frame 1. */}
      {body && threeD && body.draw.kind === 'globe' && (
        <div style={{ position: 'absolute', inset: 0, opacity: globeA }}>
          <Planets3D
            balls={bodyBox && globeA > 0.002 ? [{ key: 'zoom-from', cx: bodyBox.left + bodyBox.width / 2, cy: bodyBox.top + bodyBox.height / 2, r: bodyBox.width / 2, texture: asFace ? bodyMaps!.day : body.draw.url, ring: body.draw.ring, kelvin: null,
              face: asFace ? { ...spin, clouds: bodyMaps!.clouds, night: bodyMaps!.night } : undefined }] : []}
            textures={bodyUrls}
            deepest={Math.hypot(WIDTH, HEIGHT) * (body.draw.ring ? body.draw.ring.outer : 1)}
            punch={pl.on}
          />
        </div>
      )}
      </div>
      {/* the ground - only when things stand on it; centred, they float in space. With a zoom
          opening it is not there on the body, and comes in over the dive. */}
      {stage.layout === 'grounded' && !look.mirror && (zoomStage === null || legAt(tour, frame / FPS).kind === 'entrance') && (
        <div style={{ opacity: zoomStage ? Math.max(0, (frame / FPS - legAt(tour, frame / FPS).start) / Math.max(1e-9, legAt(tour, frame / FPS).end - legAt(tour, frame / FPS).start)) ** 2 : undefined }}>
          <div style={{ position: 'absolute', left: 0, top: GROUND_Y, width: WIDTH, height: HEIGHT - GROUND_Y, background: 'rgba(255,255,255,0.05)' }} />
          <div style={{ position: 'absolute', left: 0, top: GROUND_Y - 2, width: WIDTH, height: 4, background: 'rgba(255,255,255,0.55)' }} />
        </div>
      )}

      {/* Motion blur: one sideways SVG blur over the objects (and the 3D layer) - never over
          the writing. Only there on frames that move, which is what keeps its cost down. */}
      {pl.on && <PunchFilter rim={pl.rim} glow={pl.glow} />}
      {/* Mirror floor: everything above the ground line, reflected under it (MIRROR). Plain otherwise. */}
      <div style={look.mirror ? {
        position: 'absolute', left: 0, top: 0, width: WIDTH, height: GROUND_Y, overflow: 'hidden',
        WebkitBoxReflect: `below 0px linear-gradient(to bottom, transparent ${GROUND_Y - MIRROR.reach}px, rgba(0,0,0,${MIRROR.top}) ${GROUND_Y}px)`,
      } as React.CSSProperties : { display: 'contents' }}>
      <div style={look.mirror ? { position: 'absolute', left: 0, top: 0, width: WIDTH, height: HEIGHT } : { display: 'contents' }}>
      {blur > 0 && (
        <svg width={0} height={0} style={{ position: 'absolute' }}>
          <filter id="scale-motion-blur" x="-5%" y="0" width="110%" height="100%" colorInterpolationFilters="sRGB">
            <feGaussianBlur stdDeviation={`${blur.toFixed(2)} 0`} />
          </filter>
        </svg>
      )}
      <AbsoluteFill style={{
        // Motion blur first, then the Style over what it left - so the rim and glow are not smeared.
        filter: [blur > 0 ? 'url(#scale-motion-blur)' : '', punchFilter, defocus > 0.05 ? `blur(${defocus.toFixed(2)}px)` : ''].filter(Boolean).join(' ') || undefined,
        // The entrance (and the peek sinking away): one fade and one scale round the object's
        // own centre, over the flat shapes, the glow AND the 3D layer alike.
        opacity: open && open.opacity < 1 ? open.opacity : undefined,
        transform: open && open.scale !== 1 ? `scale(${open.scale})` : undefined,
        transformOrigin: open ? `${open.cx}px ${open.cy}px` : undefined,
      }}>
      {drawnItems.map((item, i) => faded(item.thing.line + ':' + item.thing.name, alphaOf(item), (() => {
        const box = onScreen(item, camFor(item), drawStage)
        // Off to the side: nothing to draw (a star's glow reaches further than the star).
        const reach = item.draw.kind === 'star' ? glowReach(haloShape(item.draw.kelvin, box.width / 2)) * box.width / 2
          : item.draw.kind === 'hole' ? item.pad * camFor(item).s
          : item.draw.kind === 'micro' ? Math.max(box.width, box.height) / 2 * (MICRO_SQUARE[item.draw.look.kind] - 1)
          : item.draw.kind === 'storm' ? stormRect(item.draw.look, box.width / 2, box.height / 2).x - box.width / 2
          : item.draw.kind === 'crater' ? box.width / 2 * (CRATER_REACH[item.draw.look.style] - 1)
          : item.draw.kind === 'icy' ? box.width / 2 * (ICY_REACH[item.draw.look.style] - 1) : 0
        if (box.left - reach > WIDTH || box.left + box.width + reach < 0) return null
        const width = Math.max(box.width, 1.5)
        const height = Math.max(box.height, 1.5)
        const size = Math.max(width, height)
        // Not on something many screens big passing through: its glow is off screen anyway,
        // and a filter that size would slow every frame.
        // A picture brings its own light (the verse discs have glowing rims); a halo in the object colour would fight it.
        const glow = g > 0 && size < 3 * HEIGHT && item.draw.kind !== 'photo' ? glowShadows(glowColour(item, look.objectColor), size, g) : null
        const soft = depth ? depthBlurAt(fx, focus[i], size) : 0
        const filters = [...(glow ?? []).map((s) => `drop-shadow(${s})`), ...(soft > 0 ? [`blur(${soft.toFixed(2)}px)`] : [])]
        const key = item.thing.line + ':' + item.thing.name
        // A black hole: the 3D layer traces it; without 3D, a quick flat stand-in.
        if (item.draw.kind === 'hole') return threeD && (holesReady || !holesApart) ? null : <FlatHole key={key} look={item.draw.look} box={box} pad={item.pad * camFor(item).s} />
        // Microscopic: drawn by the 3D layer with its own faint glow; without 3D, a flat sketch.
        if (item.draw.kind === 'micro') return threeD ? null : <FlatMicro key={key} look={item.draw.look} box={{ ...box, top: topFor(box.height, drawStage) }} />
        // A storm: drawn (and kept turning) by the 3D layer; without 3D, a flat sketch.
        // Neon line-work: the 3D layer draws (and moves) it; without 3D, a soft glow of its colour.
        if (item.draw.kind === 'cosmic') return threeD ? null : <div key={key} style={{ position: 'absolute', left: box.left, top: topFor(height, drawStage), width, height, borderRadius: '50%', background: `radial-gradient(circle, #fff 0%, ${item.thing.colour ?? look.objectColor} 18%, transparent 70%)` }} />
        if (item.draw.kind === 'storm') return threeD ? null : <FlatStorm key={key} look={item.draw.look} box={{ ...box, top: topFor(box.height, drawStage) }} />
        // A ring system: the 3D layer draws it, with its own edge glow (a round halo behind a
        // flat band would look wrong); without 3D, a flat sketch.
        if (item.draw.kind === 'ring') return threeD ? null : <FlatRing key={key} look={item.draw.look} body={item.draw.body ? { size: item.draw.body.metres * camFor(item).s, average: item.draw.body.average } : null} box={{ ...box, top: topFor(box.height, drawStage) }} orbiter={item.draw.orbiter ?? null} seconds={frame / FPS} />
        // A crater: the engine's picture of it, the rim exactly the box; its ground and rays reach past it.
        // The same file in the preview and the export, and no halo (round ground in a glow looks wrong).
        if (item.draw.kind === 'crater') {
          const over = box.width * (CRATER_REACH[item.draw.look.style] - 1) / 2
          // Its surface TURNS (one turn per CRATER_TURN s); the ball's day and night lie over it, fixed.
          return (
            <div key={key} style={{
              position: 'absolute', left: box.left - over, top: topFor(height, drawStage) - over, width: width + 2 * over, height: height + 2 * over,
              filter: soft > 0 ? `blur(${soft.toFixed(2)}px)` : undefined,
            }}>
              <Img src={`${scene.engine ?? ''}/api/craters/draw?${craterQuery(item.draw.look)}`} delayRenderTimeoutInMilliseconds={180000} style={{
                position: 'absolute', inset: 0, width: '100%', height: '100%', transform: `rotate(${((frame / FPS) * (360 / CRATER_TURN)).toFixed(3)}deg)`,
              }} />
              <CraterShade />
            </div>
          )
        }
        // An icy moon: the engine's picture of it, the body exactly the box (a hazy one's glow reaches past it).
        // The same file in the preview and the export; the glow slider's halo round it like any shape.
        if (item.draw.kind === 'icy') {
          const reachX = width * (ICY_REACH[item.draw.look.style] - 1) / 2
          const reachY = height * (ICY_REACH[item.draw.look.style] - 1) / 2
          return (
            <div key={key} style={{ position: 'absolute', left: box.left - reachX, top: topFor(height, drawStage) - reachY, width: width + 2 * reachX, height: height + 2 * reachY, filter: filters.length ? filters.join(' ') : undefined }}>
              <Img src={`${scene.engine ?? ''}/api/icy/draw?${icyQuery(item.draw.look)}`} delayRenderTimeoutInMilliseconds={180000} style={{ width: '100%', height: '100%', display: 'block' }} />
            </div>
          )
        }
        // A galaxy: painted by galaxy.ts, turning slowly (one turn per draw.turn s, from the frame number).
        // A large-scale structure: painted by structure.ts, turning slowly (not a wall).
        if (item.draw.kind === 'structure') {
          return <FlatStructure key={key} kind={item.draw.structure} name={item.thing.name} colour={item.thing.colour} palette={item.draw.palette} box={{ left: box.left, top: topFor(height, drawStage), width, height }}
            spin={item.draw.turn ? (360 * frame) / FPS / item.draw.turn : 0} filter={filters.length ? filters.join(' ') : undefined} />
        }
        if (item.draw.kind === 'galaxy') {
          return <FlatGalaxy key={key} kind={item.draw.galaxy} name={item.thing.name} colour={item.thing.colour} palette={item.draw.palette} form={item.draw.form} box={{ left: box.left, top: topFor(height, drawStage), width, height }}
            spin={(360 * frame) / FPS / item.draw.turn} filter={filters.length ? filters.join(' ') : undefined} />
        }
        if ((item.draw.kind === 'globe' || item.draw.kind === 'star') && threeD) {
          // The 3D layer draws the planet; its halo is a disc UNDER that transparent canvas.
          return glow && (
            <div key={key} style={{ position: 'absolute', left: box.left, top: topFor(box.width, drawStage), width: box.width, height: box.width, borderRadius: '50%', boxShadow: glow.join(', '), filter: soft > 0 ? `blur(${soft.toFixed(2)}px)` : undefined }} />
          )
        }
        // The flat stand-in for a star: its own glow, the same shape as the 3D one, behind the disc.
        const starGlow = item.draw.kind === 'star' && size < 3 * HEIGHT ? starGlowBackground(item.draw.kelvin, width / 2, STAR_NO.get(item), item.thing.colour) : null
        // The glow goes on a WRAPPER: on the object itself a silhouette's mask would cut it away.
        return (
          <Fragment key={key}>
          {starGlow && (
            <div style={{
              position: 'absolute', left: box.left - reach, top: topFor(width, drawStage) - reach, width: width + 2 * reach, height: width + 2 * reach,
              background: starGlow.background, filter: soft > 0 ? `blur(${soft.toFixed(2)}px)` : undefined,
            }} />
          )}
          <div style={{ position: 'absolute', left: box.left, top: topFor(height, drawStage), width, height, filter: filters.length ? filters.join(' ') : undefined }}>
            <div style={{ width: '100%', height: '100%', ...drawn(item, look.objectColor, width, height), ...(item.draw.kind === 'sphere' ? { position: 'relative', isolation: 'isolate' } : {}) }}>
              {item.draw.kind === 'photo' && <Img src={item.draw.url} style={{ width: '100%', height: '100%', display: 'block' }} />}
              {item.draw.kind === 'sphere' && size >= 24 && <SphereSurface name={item.thing.name} kind={item.thing.surface ?? surfaceOf(surfaceIndex.get(item) ?? 0)} turn={look.turn && !item.thing.face ? ((surfaceIndex.get(item) ?? 0) % 2 ? -1 : 1) * (frame / FPS) * (360 / TURN_SECONDS) : 0} />}
              {item.draw.kind === 'sphere' && item.thing.face && size >= 24 && <MonsterFace kind={item.thing.face} name={item.thing.name} t={frame / FPS} />}
            </div>
          </div>
          </Fragment>
        )
      })()))}

      {threeD && any3D && !depth && faded('3d', alpha3D < 1 ? Math.max(alpha3D, 0.011) : 1, <Planets3D balls={withEarth(ballsAt(shown3D, camFor, drawStage, nestA ? (it) => alphaOf(it) : undefined).filter((b) => !(holesApart && b.hole)))} textures={textureUrls} spots={!!look.starspots} punch={pl.on} beat={look.beat ?? null} even={!!look.evenLight} soft={!!look.softLight} anki={!!look.ankiLook} showcase={!!look.showcase} holeDetail={!!look.holeDetail} />)}
      {/* With depth blur the globes are split over three 3D layers - the rest, the one being
          left, the one in focus - because one WebGL picture cannot be blurred a planet at a time.
          All three stay mounted so none has to load its textures mid-video. */}
      {threeD && any3D && depth && focusLayers(drawnItems, focus, camFor, drawStage, fx).map((layer, n) => (
        <Planets3D key={'focus' + n} balls={withEarth(layer.balls)} textures={textureUrls} spots={!!look.starspots} punch={pl.on} even={!!look.evenLight} soft={!!look.softLight} anki={!!look.ankiLook} showcase={!!look.showcase} holeDetail={!!look.holeDetail} filter={layer.blur > 0 ? `blur(${layer.blur.toFixed(2)}px)` : undefined} />
      ))}
      </AbsoluteFill>
      {/* Black holes on a layer of their own, outside Punch's rim (2026-10-09): the rim lights the
          night-side edge of everything drawn, and a black hole has none - it laid a grey crescent
          INSIDE the black disc, which must be pure black. Same fade, scale and blur as the layer
          above, and Punch's colour; only the rim and glow pass are left out. */}
      {holesApart && (
        <AbsoluteFill style={{
          filter: [blur > 0 ? 'url(#scale-motion-blur)' : '', tone].filter(Boolean).join(' ') || undefined,
          opacity: open && open.opacity < 1 ? open.opacity : undefined,
          transform: open && open.scale !== 1 ? `scale(${open.scale})` : undefined,
          transformOrigin: open ? `${open.cx}px ${open.cy}px` : undefined,
        }}>
          <Planets3D balls={ballsAt(drawnItems, camFor, drawStage).filter((b) => b.hole)} textures={textureUrls} spots={false} punch={pl.on} holeDetail={!!look.holeDetail} holesAhead onHolesReady={() => setHolesReady(true)} />
        </AbsoluteFill>
      )}
      </div>
      </div>
      {/* ...and the floor's blur over the reflection (and the sky under it): a soft, glossy floor, not a sharp mirror. */}
      {look.mirror && <div style={{ position: 'absolute', left: 0, top: GROUND_Y, width: WIDTH, height: HEIGHT - GROUND_Y, backdropFilter: `blur(${MIRROR.blur}px)`, WebkitBackdropFilter: `blur(${MIRROR.blur}px)` }} />}
      </AbsoluteFill>

      {look.measureRuler && <MeasureRuler ground={GROUND_Y} width={WIDTH} />}

      {/* Speed lines along the top and bottom edges, only while the camera moves. */}
      {lines.map((l, n) => (
        <div key={'line' + n} style={{
          position: 'absolute', left: l.x, top: l.y - l.thickness / 2, width: l.length, height: l.thickness, opacity: l.opacity,
          background: 'linear-gradient(90deg, rgba(255,255,255,0), #fff 45%, #fff 55%, rgba(255,255,255,0))', borderRadius: l.thickness,
        }} />
      ))}

      {bodyCaption && body && (
        <div
          style={{
            position: 'absolute', left: 40, right: 40, top: captionTop(look.fontSize), textAlign: 'center',
            color: '#fff', opacity: bodyCaption.opacity, lineHeight: 1.1,
            transform: bodyCaption.rise ? `translateY(${bodyCaption.rise.toFixed(1)}px)` : undefined,
          }}
        >
          <div style={{ fontSize: 104 * k, fontWeight: 900, letterSpacing: -1, textShadow: textGlow('#fff', glowColour(body, look.objectColor), 104 * k, g) }}>
            <Unbroken name={body.thing.name} />
          </div>
          {hook.sizeNumber && (
            <div style={{ fontSize: 64 * k, fontWeight: 700, marginTop: 10 * k, fontVariantNumeric: 'tabular-nums', color: '#ffd166', textShadow: textGlow('#ffd166', '#ffd166', 64 * k, g) }}>
              {formatLike(body.thing.metres * bodyCaption.count, body.thing.metres, body.thing.unit)}
            </div>
          )}
        </div>
      )}

      {caption && caption.opacity > 0.01 && infoBox && ((kk: number) => {
        // The info-box look (An-Ki's "Largest vs Smallest", measured at 1080 wide): no background, a thin white line on the
        // left, then the name, the size (counting up), the jump from the one before and the note - centred on the object's
        // line, to the right of where it is parked (INFO_SPLIT). Fades and rises in with the caption, like every caption.
        const item = row.items[caption.index]
        const shadow = '0 2px 8px rgba(0,0,0,0.95), 0 0 2px rgba(0,0,0,0.9)'
        // On the last pull-back it fades out over 0.4 s - left up, it lay over the biggest one in the wide shot (2026-12-04).
        const lastLeg = legAt(tour, frame / FPS)
        const leaving = lastLeg.kind === 'final' ? Math.max(0, 1 - (frame / FPS - lastLeg.start) / 0.4) : 1
        const lineup = !scene.infoBox && (!!look.mirror || !!look.bigCard)
        if (lineup) {
          // 2026-12-05 (the user: "less scales, more of what's actually going on, make the information cover more of the
          // screen"): the card is a BIG block in the empty space under the floor, centred under the object.
          const C = LINEUP_CARD
          return (
            <div style={{
              position: 'absolute', left: C.side, right: C.side, top: GROUND_Y + C.below, textAlign: 'center',
              transform: `translateY(${(caption.rise ?? 0).toFixed(1)}px)`, opacity: caption.opacity * leaving,
              color: '#fff', textShadow: '0 3px 12px rgba(0,0,0,1), 0 0 4px rgba(0,0,0,1)', fontFamily: HOOK_FONT,
            }}>
              <div style={{ fontSize: Math.min(C.name, (WIDTH - 2 * C.side) / (0.58 * item.thing.name.length)), fontWeight: 900, lineHeight: 1.05, letterSpacing: '0.01em', whiteSpace: 'nowrap' }}>{item.thing.name}</div>
              {hook.sizeNumber && (
                <div style={{ fontSize: C.size, fontWeight: 800, marginTop: 10, color: '#ffd166', fontVariantNumeric: 'tabular-nums' }}>
                  {formatLike(item.thing.metres * caption.count, item.thing.metres, item.thing.unit)}
                </div>
              )}
              {item.thing.caption && (
                <div style={{ fontSize: C.note, fontWeight: 600, marginTop: 12, lineHeight: 1.25 }}>{item.thing.caption}</div>
              )}
              {caption.index > 0 && hook.sizeNumber && (
                <div style={{ fontSize: C.compare, fontWeight: 700, marginTop: 10, lineHeight: 1.2, color: '#9fe3ff' }}>
                  {compareLine(item.thing, row.items[caption.index - 1].thing)}
                </div>
              )}
            </div>
          )
        }
        const k = kk
        return (
          <div style={{
            position: 'absolute', left: WIDTH * INFO_SPLIT.boxX, width: INFO_SPLIT.boxW, top: HEIGHT * SPLIT.centre, textAlign: 'left',
            transform: `translateY(calc(-50% + ${(caption.rise ?? 0).toFixed(1)}px))`, opacity: caption.opacity * leaving,
            borderLeft: '3px solid rgba(255,255,255,0.9)', padding: '26px 0 26px 22px', color: '#fff', textShadow: shadow, fontFamily: HOOK_FONT,
          }}>
            <div style={{ fontSize: 40 * k, fontWeight: 800, lineHeight: 1.1 }}><Unbroken name={item.thing.name} /></div>
            {hook.sizeNumber && (
              <div style={{ fontSize: 27 * k, fontWeight: 700, marginTop: 12 * k, color: '#ffd166', fontVariantNumeric: 'tabular-nums' }}>
                {formatLike(item.thing.metres * caption.count, item.thing.metres, item.thing.unit)}
              </div>
            )}
            {caption.index > 0 && hook.sizeNumber && (
              <div style={{ fontSize: 22 * k, fontWeight: 700, marginTop: 8 * k, lineHeight: 1.2 }}>
                {compareLine(item.thing, row.items[caption.index - 1].thing)}
              </div>
            )}
            {item.thing.caption && (
              <div style={{ fontSize: 22 * k, fontWeight: 500, marginTop: 16 * k, lineHeight: 1.3, opacity: 0.92, display: '-webkit-box', WebkitLineClamp: 5, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                {item.thing.caption}
              </div>
            )}
          </div>
        )
      })(k)}
      {caption && caption.opacity > 0.01 && !hook.followCaption && hook.captionPlace === 'topLeft' && !infoBox && (() => {
        // Showcase: a bigger name, everything white, the rest small (SHOWCASE_TEXT).
        const sc = !!look.showcase && !!scene.paneCaption
        const tl = scene.paneCaption ? { ...TOP_LEFT, ...PANE_CAPTION, ...(sc ? { name: SHOWCASE_TEXT.paneName, note: SHOWCASE_TEXT.paneSmall } : {}) } : TOP_LEFT
        const at = scene.paneCaption ? (scene.paneCaption.bottom != null ? { bottom: scene.paneCaption.bottom } : { top: scene.paneCaption.top ?? TOP_LEFT.top }) : { top: TOP_LEFT.top }
        return (
        // An-Ki's Outerverse captions (measured on their 1080x1920 frames): a left-aligned block in the upper part,
        // the name bold white (~52 px, left edge 210, top 290), the note under it in THIN white (~32 px, 40 px a
        // line, up to three lines, ~650 px wide). No glow - a soft shadow keeps it readable over a bright object.
        <div
          style={{
            position: 'absolute', left: tl.left, width: tl.width, ...at, textAlign: 'left',
            color: '#fff', opacity: caption.opacity, textShadow: TOP_LEFT.shadow,
            transform: caption.rise ? `translateY(${caption.rise.toFixed(1)}px)` : undefined,
          }}
        >
          <div style={{ fontSize: tl.name * k, fontWeight: 700, lineHeight: 1.15, letterSpacing: '0.01em' }}>
            <Unbroken name={row.items[caption.index].thing.name} />
          </div>
          {hook.sizeNumber && (
            <div style={{ fontSize: sc ? SHOWCASE_TEXT.paneSize * k : tl.note * k * 1.15, fontWeight: 600, marginTop: 6 * k, color: sc ? '#fff' : '#ffd166', fontVariantNumeric: 'tabular-nums' }}>
              {formatLike(row.items[caption.index].thing.metres * caption.count, row.items[caption.index].thing.metres, row.items[caption.index].thing.unit)}
            </div>
          )}
          {scene.paneCaption && caption.index > 0 && hook.sizeNumber && (
            // Split screen only (2026-11-21, the user: "little things that make viewers stay"): "12 times bigger than Europa",
            // the jump from the one before, under the size - the size difference the halves' own scales hide.
            <div style={{ fontSize: tl.note * k, fontWeight: 700, marginTop: 6 * k, color: '#fff' }}>
              {compareLine(row.items[caption.index].thing, row.items[caption.index - 1].thing)}
            </div>
          )}
          {row.items[caption.index].thing.caption && (
            <div style={{
              fontSize: tl.note * k, fontWeight: sc ? 400 : 300, lineHeight: 1.24, marginTop: (sc ? 8 : 14) * k, letterSpacing: '0.01em',
              display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden',
            }}>
              {row.items[caption.index].thing.caption}
            </div>
          )}
        </div>
        )
      })()}
      {caption && caption.opacity > 0.01 && !hook.followCaption && look.measureRuler && !infoBox && (() => {
        // An-Ki's Venus-to-Sun label: the name in yellow standing ON the held object's top edge, the size in
        // white just inside it, fading in and out with the hold (captionAt). Measured at 1080: name 72 px, size 44 px.
        const item = row.items[caption.index]
        const box = onScreen(item, tour.cams[caption.index], stage)
        const shadow = '0 3px 10px rgba(0,0,0,0.85), 0 0 3px rgba(0,0,0,0.9)'
        const RULER_LABEL_GAP = 16
        return (
          // Stands wholly ABOVE the object (2026-11-20, the user: the writing "appears over the planets"): its BOTTOM
          // is RULER_LABEL_GAP px over the object's top edge, so however many lines it has it grows upwards, never onto the object.
          <div style={{ position: 'absolute', left: 30, right: 30, bottom: HEIGHT - (box.top - RULER_LABEL_GAP), textAlign: 'center', opacity: caption.opacity, lineHeight: 1.05 }}>
            <div style={{ fontSize: 72 * k, fontWeight: 900, color: '#f2d21b', letterSpacing: '0.01em', textShadow: shadow }}>{item.thing.name.toUpperCase()}</div>
            {hook.sizeNumber && <div style={{ fontSize: 44 * k, fontWeight: 800, color: '#fff', marginTop: 8 * k, fontVariantNumeric: 'tabular-nums', textShadow: shadow }}>{formatLike(item.thing.metres, item.thing.metres, item.thing.unit)}</div>}
            {item.thing.caption && <div style={{ fontSize: 30 * k, fontWeight: 700, color: '#fff', opacity: 0.9, marginTop: 6 * k, textShadow: shadow, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{item.thing.caption}</div>}
          </div>
        )
      })()}
      {caption && caption.opacity > 0.01 && !hook.followCaption && !look.measureRuler && hook.captionPlace !== 'topLeft' && (
        // Fixed to the SCREEN in the lower part of the frame, whatever the layout and however
        // big the object: the name, its size counting up to the real figure, and how much
        // bigger it is than the one before.
        <div
          style={{
            position: 'absolute', left: 40, right: 40, top: captionTop(look.fontSize), textAlign: 'center',
            color: '#fff', opacity: caption.opacity, lineHeight: 1.1,
            transform: caption.rise ? `translateY(${caption.rise.toFixed(1)}px)` : undefined,
          }}
        >
          {captionLines(caption.index, fit!, caption.count)}
        </div>
      )}
      {hook.followCaption && !still && (() => {
        // Each label's box is worked out first, so a PARKED object's label can give way to a newer one it runs
        // into (2026-11-23, black holes: "GW231123 black hole one" parked at the left ran over "...two"). The older
        // label fades as the overlap grows - gone once it covers a fifth of its width - so nothing pops.
        const boxes = row.items.map((item, ci) => {
        // Glued to its object like An-Ki's labels: always JUST UNDER the object's bottom edge, centred
        // on it, growing and shrinking with it - so a huge object sliding in has its label down in the
        // bottom-right corner, cut off by the frame, and never on top of it. At the object's arrival it
        // sits exactly where the fixed caption would. The FIRST object's label is already there, in
        // place, the moment its object has slid in (the user's call) - it only moves when its object leaves.
        // The first object's label comes in WITH it, glued under it like every other one (2026-10-17,
        // the user: it "just pops up" when it appeared once the slide-in was over). Only the zoom-in
        // opening still holds it back until its hold, and keeps it put through that hold.
        if (scene.pairCaption) return null // pairs write both names at the top (PairPart)
        if (infoBox) return null // the info box on the right is the caption (An-Ki lineup on the mirror floor)
        const first = ci === 0 && !!tour.zoom
        if (first ? t < (firstHold?.start ?? 0) : seen[ci] > frame) return null
        const now = onScreen(item, cams[ci], drawStage)
        const arrived = onScreen(item, tour.cams[ci], stage)
        // On arrival it hangs FOLLOW.gap px under the object's bottom edge; that gap scales with the object.
        // On a mirror floor it stands FOLLOW.gap px ABOVE the object instead (like An-Ki's) - under it is the reflection.
        const above = !!look.mirror
        const top = above ? arrived.top - FOLLOW.gap : arrived.top + arrived.height + FOLLOW.gap
        const settled = first && t < firstHoldEnd
        // Grown past its arrival size (the last pull-back can frame the biggest one WIDER than it arrived), the label stops
        // growing once its widest line spans the frame - "The Oort cloud" ran off both edges of the last shot (2026-11-24).
        const fNote = item.thing.caption
        const widest = Math.min(WIDTH - 80, Math.max(
          textWidth(item.thing.name, 104 * k * (look.showcase ? SHOWCASE_TEXT.name : FOLLOW.text), 900, TRACK.name),
          fNote ? textWidth(fNote, look.showcase ? SHOWCASE_TEXT.small * k : 36 * k * FOLLOW.text, 500, TRACK.small) : 0))
        const grown = now.width / Math.max(1e-9, arrived.width)
        const fs = settled ? 1 : Math.min(FOLLOW.most, grown > 1 ? Math.min(grown, Math.max(1, (WIDTH - 40) / Math.max(1, widest))) : grown)
        if (fs * 104 * k * FOLLOW.text < FOLLOW.leastPx) return null
        const dx = settled ? 0 : now.left + now.width / 2 - WIDTH / 2
        const dy = settled ? 0 : (above ? now.top - FOLLOW.gap * fs : now.top + now.height + FOLLOW.gap * fs) - top
        const cx = WIDTH / 2 + dx
        if (cx - (WIDTH / 2) * fs > WIDTH || cx + (WIDTH / 2) * fs < 0 || (above ? top + dy < 0 : top + dy > HEIGHT)) return null
        const f = fitCaption(k, item.thing.name, hook.sizeNumber ? formatLike(item.thing.metres, item.thing.metres, item.thing.unit) : null, item.thing.caption ?? undefined, ci > 0 && hook.sizeNumber)
        const namePx = f.namePx * (look.showcase ? SHOWCASE_TEXT.name : FOLLOW.text)
        const w = Math.min(WIDTH - 80, textWidth(item.thing.name, namePx, 900, TRACK.name)) * fs
        const h = (linesOf(item.thing.name, namePx, 900, TRACK.name) * namePx * 1.1 + 100 * k) * fs
        const y0 = above ? top + dy - h : top + dy
        return { item, ci, f, top, dx, dy, fs, above, x0: cx - w / 2, x1: cx + w / 2, y0, y1: y0 + h, w }
        })
        return boxes.map((b, i) => {
          if (!b) return null
          const { item, ci, f, top, dx, dy, fs, above } = b
          let hide = 0
          for (const n of boxes.slice(i + 1)) {
            if (!n) continue
            const ox = Math.min(b.x1, n.x1) - Math.max(b.x0, n.x0)
            const oy = Math.min(b.y1, n.y1) - Math.max(b.y0, n.y0)
            if (ox > 0 && oy > 0) hide = Math.max(hide, ox / Math.max(1, 0.2 * b.w))
          }
          if (hide >= 1) return null
        return (
          <div
            key={'follow:' + item.thing.line}
            style={{
              position: 'absolute', left: 40, right: 40, ...(above ? { bottom: HEIGHT - top } : { top }), textAlign: 'center', color: '#fff', lineHeight: 1.1,
              transformOrigin: `${WIDTH / 2 - 40}px ${above ? '100%' : '0px'}`,
              transform: `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(${fs.toFixed(4)})`,
              opacity: hide > 0 ? 1 - hide : undefined,
            }}
          >
            {captionLines(ci, f, 1, true)}
          </div>
        )
        })
      })()}

      {!opening && look.planetLabels && labelsAt(row, cams, still ? durationInFrames : frame, seen, look.fontSize, (i) => (caption?.index === i ? caption.opacity : 0), stage).map((label) =>
        label.opacity <= 0.01 ? null : (
          <div
            key={'label:' + label.item.thing.line}
            style={{
              position: 'absolute',
              left: label.cx,
              top: label.top,
              transform: 'translateX(-50%)',
              opacity: label.opacity,
              textAlign: 'center',
              color: '#fff',
              whiteSpace: 'nowrap',
              lineHeight: 1.1,
              padding: `${look.fontSize * label.scale * 0.14}px ${look.fontSize * label.scale * 0.4}px`,
              borderRadius: look.fontSize * label.scale * 0.3,
              // A soft backing so a name stays readable where it crosses a taller object.
              background: 'rgba(0,0,0,0.38)',
            }}
          >
            <div style={{ fontSize: look.fontSize * label.scale, fontWeight: 800, textShadow: textGlow('#fff', glowColour(label.item, look.objectColor), look.fontSize * label.scale, g) }}><Unbroken name={label.item.thing.name} /></div>
            <div style={{ fontSize: look.fontSize * label.scale * 0.72, fontWeight: 600, opacity: 0.8 }}>{formatMetres(label.item.thing.metres, label.item.thing.unit)}</div>
          </div>
        ),
      )}

      {/* The hook. Each piece draws nothing when switched off, so none can shift the others. */}
      {!still && (
        <>
          <PeekText hook={hook} tour={tour} t={t} fontSize={look.fontSize} />
          <TeaseText hook={hook} t={t} videoSeconds={videoSeconds} />
          <HookText hook={hook} text={questionFor(hook, things)} t={t} still={!!tour.still} />
          <ProgressCounter hook={hook} tour={tour} t={t} question={questionFor(hook, things)} />
          <TitleBox hook={hook} t={t} still={!!tour.still} />
        </>
      )}
    </AbsoluteFill>
  )
  return hits.length ? <DropHit hits={hits} beat={look.dropBeat}>{picture}</DropHit> : picture
}
