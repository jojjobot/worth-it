/**
 * A DISTANCE video (src/lib/distance.ts says where and when): the hub, the fan of lines out to
 * each thing with its distance along the line, the slow pull-back, the fade to black. Globes,
 * stars and black holes are drawn by the size videos' own 3D drawer (Planets3D); galaxies are
 * painted from noise (galaxy.ts), the spacecraft is an SVG. Preview == export, like ScaleScene.
 */
import { useMemo } from 'react'
import { AbsoluteFill, Audio, useCurrentFrame } from 'remotion'
import { cameraAt, DISTANCE, TRUE_SCALE, GALAXY_MIN_PX, ladderLeast, MIN_PX, nameSize, fadeAt, objectAt, spotsAt, spotsOf, startOf, timingOf, toScreen, type CraftKind, type DistanceRead, type Far, type Timing } from '../lib/distance'
import { drawGalaxy, drawNebula, tiltOf } from '../lib/galaxy'
import { BODY_SPIN, facing, FPS, HEIGHT, placeRow, WIDTH, type Placed, type Textures } from '../lib/layout'
import { starHex } from '../lib/stars'

/** Objects never drawn smaller than this (px): spread far apart, the near ones would otherwise become specks. */
/** A line's note: how wide it may wrap (px) and how long it takes to fade once the next object starts (s). */
const NOTE_WIDTH = 560
const NOTE_OUT = 0.5
/** A note above its object never starts above this (px): the title and its line 2 end about here. */
const NOTE_CLEAR = 360
/** The texture names that ARE Earth's day map, and its turn (s) - quick enough to see it turn. */
const EARTH_MAP = /(^|\/)(earth|2k_earth_daymap)\.jpg$/i
const EARTH_TURN = 24


import { Planets3D, type Ball3D } from './Planets3D'
import type { CraftBall } from './Craft3D'
import { introAt, IntroLayer, IntroSky } from './DistanceIntro'

export type DistanceScene = {
  read: DistanceRead
  timing?: Partial<Timing>
  /** Small print at the bottom ("1 light year = 9.5 trillion km"); the part before "=" in yellow. Empty = none. */
  footer?: string
}

// Closer to theirs (2026-10-19, the user: "make the overall graphics better, more like the original"):
// lighter writing with a soft shadow, a thicker glowing line drawn OVER the objects into their centres,
// a soft halo round every object, a hazy star field.
const FONT = '"Segoe UI Variable Display", "Segoe UI", "Helvetica Neue", Arial, sans-serif'
const YELLOW = '#f6e85c'
const SHADOW_TEXT = '0 1px 3px rgba(0,0,0,0.75), 0 0 10px rgba(0,0,0,0.45)'

/** The sky: black at the top into deep blue at the bottom, like theirs - faint dust, many fine stars, a few bright ones. */
function Sky({ t }: { t: number }) {
  const stars = useMemo(() => {
    let a = 12345
    const r = () => ((a = (a * 1103515245 + 12345) >>> 0) / 4294967296)
    return Array.from({ length: 900 }, () => ({ x: r() * WIDTH, y: r() * HEIGHT, s: 0.5 + r() * r() * r() * 3.2, o: 0.2 + r() * 0.65, tw: r() * 6.28 }))
  }, [])
  const haze = useMemo(() => drawNebula(135, 240), [])
  const paint = (el: HTMLCanvasElement | null) => {
    if (!el || el.dataset.painted) return
    el.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(haze), 135, 240), 0, 0)
    el.dataset.painted = '1'
  }
  return (
    <AbsoluteFill style={{ background: 'linear-gradient(180deg, #000000 0%, #01030a 18%, #040c22 45%, #0a1d48 72%, #15336e 90%, #1d4389 100%)' }}>
      <canvas ref={paint} width={135} height={240} style={{ position: 'absolute', inset: 0, width: WIDTH, height: HEIGHT, filter: 'blur(14px)', opacity: 0.55 }} />
      <AbsoluteFill style={{ background: 'radial-gradient(120% 45% at 50% 100%, rgba(70,120,220,0.35), rgba(70,120,220,0) 70%)' }} />
      <svg width={WIDTH} height={HEIGHT} style={{ position: 'absolute', inset: 0 }}>
        {stars.map((s, i) => (
          <circle key={i} cx={s.x} cy={s.y} r={s.s / 2} fill="#fff" opacity={s.s > 2.4 ? s.o * (0.75 + 0.25 * Math.sin(t * 2 + s.tw)) : s.o}
            style={s.s > 2.4 ? { filter: 'drop-shadow(0 0 3px rgba(190,215,255,0.9))' } : undefined} />
        ))}
      </svg>
    </AbsoluteFill>
  )
}

/** A galaxy picture, painted once into a canvas when it is made (no effect: ready for the first frame). */
function Galaxy({ far, px, t }: { far: Far; px: number; t: number }) {
  const kind = far.galaxy!
  const tilt = useMemo(() => tiltOf(kind, far.thing.name), [kind, far.thing.name])
  const pixels = useMemo(() => {
    const c = far.thing.colour ? [1, 3, 5].map((i) => parseInt(far.thing.colour!.slice(i, i + 2), 16) / 255) as [number, number, number] : null
    return drawGalaxy(kind, far.thing.name, 512, c)
  }, [kind, far.thing.name, far.thing.colour])
  const paint = (el: HTMLCanvasElement | null) => {
    if (!el || el.dataset.painted) return
    el.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(pixels), 512, 512), 0, 0)
    el.dataset.painted = '1'
  }
  const spin = (360 * t) / tilt.turn
  return (
    <canvas ref={paint} width={512} height={512} style={{
      position: 'absolute', left: -px / 2, top: -px / 2, width: px, height: px,
      transform: `rotate(${tilt.pa}deg) scaleY(${Math.cos((tilt.incl * Math.PI) / 180).toFixed(4)}) rotate(${spin.toFixed(3)}deg)`,
    }} />
  )
}

/** A solar wing: a frame of cells, dark blue with a glint that moves as the craft turns. */
function Wing({ x, y, w, h, cols, rows, fill, glint }: { x: number; y: number; w: number; h: number; cols: number; rows: number; fill: string; glint: number }) {
  const cells = []
  for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
    const g = Math.max(0, 1 - Math.abs((c + r * 0.5) / cols - glint) * 4)
    cells.push(<rect key={`${c}-${r}`} x={x + (c * w) / cols + 0.6} y={y + (r * h) / rows + 0.6} width={w / cols - 1.2} height={h / rows - 1.2} fill={fill} opacity={0.85 + 0.15 * g} />)
    if (g > 0.05) cells.push(<rect key={`g${c}-${r}`} x={x + (c * w) / cols + 0.6} y={y + (r * h) / rows + 0.6} width={w / cols - 1.2} height={h / rows - 1.2} fill="#cfe6ff" opacity={0.55 * g} />)
  }
  return <g><rect x={x} y={y} width={w} height={h} fill="#1c2430" stroke="#c9d2dc" strokeWidth="1" />{cells}</g>
}

/** The other spacecraft: an ISS-like station, a GPS satellite, a big comsat, New Horizons. Each turns slowly; the solar cells catch the light. */
function Craft({ px, t, kind }: { px: number; t: number; kind: CraftKind }) {
  const turn = Math.sin(t * 0.5) * 9
  const glint = (t * 0.25) % 1.6 - 0.3
  let body: React.ReactElement
  if (kind === 'station') {
    body = (
      <g>
        <rect x="-96" y="-4" width="192" height="8" fill="#b8bec6" stroke="#e8ecf0" strokeWidth="0.8" />
        {[-88, -54, 30, 64].map((x) => <g key={x}><Wing x={x} y={-62} w={26} h={54} cols={3} rows={6} fill="#2a4a8a" glint={glint} /><Wing x={x} y={8} w={26} h={54} cols={3} rows={6} fill="#2a4a8a" glint={glint} /></g>)}
        <rect x="-10" y="-46" width="20" height="92" rx="9" fill="#e6e9ee" stroke="#9aa2ac" strokeWidth="1" />
        <rect x="-28" y="-10" width="56" height="20" rx="9" fill="#d8dce2" stroke="#9aa2ac" strokeWidth="1" />
        {[-16, 16].map((y) => <rect key={y} x="-22" y={y - 3} width="44" height="6" fill="#f2f0e8" opacity="0.9" />)}
        <rect x="-4" y="-30" width="8" height="60" fill="#c8a25a" opacity="0.6" />
      </g>
    )
  } else if (kind === 'gps') {
    body = (
      <g>
        <rect x="-70" y="-2" width="140" height="4" fill="#aab0b8" />
        <Wing x={-96} y={-26} w={66} h={52} cols={6} rows={4} fill="#26509e" glint={glint} />
        <Wing x={30} y={-26} w={66} h={52} cols={6} rows={4} fill="#26509e" glint={glint} />
        <rect x="-22" y="-24" width="44" height="48" fill="#d8a640" stroke="#f6d88a" strokeWidth="1.2" />
        <rect x="-22" y="-24" width="44" height="48" fill="url(#foil)" opacity="0.6" />
        {[-12, -4, 4, 12].map((x) => <rect key={x} x={x - 2} y="24" width="4" height="16" fill="#e8ecf0" />)}
        <rect x="-16" y="38" width="32" height="5" rx="2" fill="#c9ced6" />
      </g>
    )
  } else if (kind === 'comsat') {
    body = (
      <g>
        <rect x="-60" y="-2" width="120" height="4" fill="#aab0b8" />
        <Wing x={-100} y={-18} w={56} h={36} cols={5} rows={3} fill="#3a2a7a" glint={glint} />
        <Wing x={44} y={-18} w={56} h={36} cols={5} rows={3} fill="#3a2a7a" glint={glint} />
        <rect x="-26" y="-30" width="52" height="60" fill="#e0b04a" stroke="#ffe2a0" strokeWidth="1.2" />
        <rect x="-26" y="-30" width="52" height="60" fill="url(#foil)" opacity="0.7" />
        <ellipse cx="-30" cy="-34" rx="20" ry="13" fill="#f2f4f6" stroke="#9aa2ac" strokeWidth="1" transform="rotate(-25 -30 -34)" />
        <ellipse cx="30" cy="-34" rx="20" ry="13" fill="#f2f4f6" stroke="#9aa2ac" strokeWidth="1" transform="rotate(25 30 -34)" />
        <ellipse cx="0" cy="38" rx="16" ry="9" fill="#e6e9ee" stroke="#9aa2ac" strokeWidth="1" />
      </g>
    )
  } else {
    // New Horizons: a gold triangular body, the big dish facing out, the RTG on its arm.
    body = (
      <g>
        <polygon points="-44,30 44,30 0,-30" fill="#d8a640" stroke="#ffe2a0" strokeWidth="1.4" />
        <polygon points="-44,30 44,30 0,-30" fill="url(#foil)" opacity="0.6" />
        <ellipse cx="0" cy="-34" rx="42" ry="16" fill="url(#ndish)" stroke="#f4f6f8" strokeWidth="1" />
        <line x1="0" y1="-34" x2="0" y2="-52" stroke="#8d949e" strokeWidth="2" />
        <circle cx="0" cy="-52" r="3" fill="#cfd4da" />
        <line x1="30" y1="18" x2="78" y2="44" stroke="#aab0b8" strokeWidth="3" />
        <rect x="70" y="36" width="24" height="12" rx="3" fill="#3e444c" stroke="#9aa1aa" strokeWidth="1" transform="rotate(28 82 42)" />
        {[0, 1, 2, 3].map((k) => <line key={k} x1={74 + k * 5} y1={33 + k * 2.6} x2={70 + k * 5} y2={50 + k * 2.6} stroke="#6a7078" strokeWidth="1" />)}
        <rect x="-40" y="10" width="12" height="10" fill="#2a2e34" stroke="#888" strokeWidth="0.8" />
      </g>
    )
  }
  return (
    <svg viewBox="-100 -100 200 200" width={px} height={px} style={{ position: 'absolute', left: -px / 2, top: -px / 2, overflow: 'visible', transform: `rotate(${(-10 + turn).toFixed(2)}deg)` }}>
      <defs>
        <linearGradient id="foil" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fff2c0" />
          <stop offset="45%" stopColor="#c08a2a" stopOpacity="0.3" />
          <stop offset="100%" stopColor="#5a3a10" />
        </linearGradient>
        <radialGradient id="ndish" cx="45%" cy="40%" r="70%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#8a929e" />
        </radialGradient>
      </defs>
      {body}
    </svg>
  )
}

/** Voyager-style probe: dish, ten-sided bus, the magnetometer boom, the power boom and the science boom. */
function Spacecraft({ px, t, kind }: { px: number; t: number; kind?: CraftKind }) {
  const sway = Math.sin(t * 0.7) * 7
  if (kind && kind !== 'probe') return <Craft px={px} t={t} kind={kind} />
  return (
    <svg viewBox="-100 -100 200 200" width={px} height={px} style={{ position: 'absolute', left: -px / 2, top: -px / 2, overflow: 'visible', transform: `rotate(${(-12 + sway).toFixed(2)}deg)` }}>
      <defs>
        <radialGradient id="dish" cx="40%" cy="35%" r="70%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="60%" stopColor="#d6dbe2" />
          <stop offset="100%" stopColor="#8a929e" />
        </radialGradient>
        <linearGradient id="bus" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#e2b85a" />
          <stop offset="100%" stopColor="#7a5a22" />
        </linearGradient>
      </defs>
      {/* magnetometer boom: long and thin, off to the upper left */}
      <line x1="-6" y1="10" x2="-98" y2="-62" stroke="#c9ced6" strokeWidth="1.6" />
      {/* power boom with its three generators, lower left */}
      <line x1="-8" y1="22" x2="-62" y2="58" stroke="#aab0b8" strokeWidth="3" />
      {[0, 1, 2].map((k) => <rect key={k} x={-40 - k * 9} y={36 + k * 6} width="9" height="11" rx="2" fill="#5d636c" stroke="#9aa1aa" strokeWidth="0.8" transform={`rotate(34 ${-36 - k * 9} ${42 + k * 6})`} />)}
      {/* science boom and its platform, right */}
      <line x1="10" y1="22" x2="66" y2="40" stroke="#aab0b8" strokeWidth="3" />
      <rect x="60" y="30" width="18" height="16" rx="2" fill="#6d737c" stroke="#b4bac2" strokeWidth="1" />
      <rect x="74" y="34" width="10" height="6" fill="#3a3f46" />
      {/* the bus */}
      <polygon points="-16,12 -10,4 0,1 10,4 16,12 16,24 10,31 0,34 -10,31 -16,24" fill="url(#bus)" stroke="#f0d088" strokeWidth="0.8" />
      {/* the high-gain dish, seen a little from the side */}
      <ellipse cx="0" cy="-14" rx="46" ry="40" fill="url(#dish)" stroke="#f4f6f8" strokeWidth="1" />
      <ellipse cx="0" cy="-14" rx="30" ry="26" fill="none" stroke="#b9c0c9" strokeWidth="0.8" opacity="0.7" />
      <line x1="0" y1="-14" x2="0" y2="-40" stroke="#8d949e" strokeWidth="2" />
      <circle cx="0" cy="-40" r="3.5" fill="#cfd4da" />
    </svg>
  )
}

/** The footer: what comes before "=" in yellow, the rest white. */
function Footer({ text }: { text: string }) {
  const [a, ...rest] = text.split('=')
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: 1560, textAlign: 'center', fontFamily: FONT, fontSize: 34, fontWeight: 600, color: '#fff', textShadow: SHADOW_TEXT }}>
      {rest.length ? <><span style={{ color: YELLOW }}>{a.trim()}</span> = {rest.join('=').trim()}</> : text}
    </div>
  )
}

export function DistanceView({ distance, textures, title, question, audio }: {
  distance: DistanceScene; textures: Textures; title: string; question: string
  audio?: { music: string | null; voice: string | null; musicVolume: number }
}) {
  const frame = useCurrentFrame()
  const t = frame / FPS
  const { hub, items } = distance.read
  const timing = timingOf(distance.timing)
  const spots = useMemo(() => spotsOf(items, timing.scale), [items, timing.scale])
  const cam = cameraAt(spots, t, timing)
  // INTRO: milkyway - the first seconds zoom from the galaxy into the hub, ending exactly on the first shot's Earth.
  const introLen = timing.intro ?? 0
  const camEnd = introLen > 0 ? cameraAt(spots, introLen, timing) : null
  const intro = camEnd && t < introLen ? introAt(t, introLen, toScreen(camEnd, 0, 0), DISTANCE.hubSize * camEnd.s) : null
  const hubNameIn = introLen > 0 ? Math.min(1, Math.max(0, (t - introLen) / 0.6)) : 1
  // Orbit mode: where each one is round the hub right now (the same as `spots` without it).
  const now = spotsAt(spots, t, timing)

  // The 3D ones' drawing (texture, star surface, black-hole look) exactly as a size video works it out.
  const drawn = useMemo(() => {
    if (!hub) return new Map<Far, Placed>()
    const all = [hub, ...items]
    const three = all.filter((f) => !f.galaxy && !f.spacecraft)
    if (three.length === 0) return new Map<Far, Placed>()
    // placeRow wants two at least; its sizes do not matter here, only each one's `draw`.
    const things = three.map((f, i) => ({ ...f.thing, metres: i + 1 }))
    const row = placeRow(things.length > 1 ? things : [...things, { ...things[0], name: 'filler', line: -1, metres: 2 }], {}, {}, textures)
    return new Map(three.map((f, i) => [f, row.items.find((p) => p.thing.line === things[i].line && p.thing.name === things[i].name)!] as const))
  }, [hub, items, textures])
  // An Earth hub is drawn like the size videos' detailed Earth (faceShader): 8k day map, clouds, city lights.
  const earth = useMemo(() => {
    const clouds = textures['earth-clouds.jpg']?.url ?? null
    return clouds ? { day: textures['earth-8k.jpg']?.url ?? null, clouds, night: textures['earth-night.jpg']?.url ?? null } : null
  }, [textures])
  const urls = useMemo(() => [...new Set([
    ...[...drawn.values()].flatMap((p) => (p.draw.kind === 'globe' ? [p.draw.url] : p.draw.kind === 'star' && p.draw.surface ? [p.draw.surface] : [])),
    ...(earth ? [earth.day, earth.clouds, earth.night].filter((u): u is string => !!u) : []),
  ])], [drawn, earth])

  if (!hub) return <AbsoluteFill style={{ background: '#000' }} />

  const earthFace = (b: Ball3D): Ball3D => {
    if (!earth || !b.texture || b.kelvin !== null || !EARTH_MAP.test(decodeURIComponent(b.texture))) return b
    const side = facing({ lat: 12, lon: 15 })
    return { ...b, texture: earth.day ?? b.texture, face: { turn: side.turn + ((2 * Math.PI) / EARTH_TURN) * (t - 3), tilt: side.tilt, cloud: ((2 * Math.PI) / BODY_SPIN.cloudSeconds) * t, clouds: earth.clouds, night: earth.night } }
  }
  /** The halo's colour: a star's own, a planet's texture's average, warm for a black hole, blue-white for galaxies. */
  const glowOf = (f: Far): string => {
    if (f.galaxy) return f.thing.colour ?? (f.galaxy === 'elliptical' ? '#ffe2b0' : '#9cbcff')
    if (f.spacecraft) return '#d8e2f0'
    const p = drawn.get(f)
    if (p?.draw.kind === 'star') return starHex(p.draw.kelvin)
    if (p?.draw.kind === 'hole') return '#ffd08a'
    if (p?.draw.kind === 'globe') {
      const url = p.draw.url
      const avg = Object.values(textures).find((x) => x.url === url)?.average
      return EARTH_MAP.test(decodeURIComponent(url)) ? '#6fa8ff' : avg && /^#[0-9a-f]{6}$/i.test(avg) ? avg : '#b8c4d8'
    }
    return '#b8c4d8'
  }

  /** A 3D ball for one thing at screen (cx, cy), `px` across. */
  const ballOf = (f: Far, cx: number, cy: number, px: number): Ball3D | null => {
    const p = drawn.get(f)
    if (!p) return null
    const r = px / 2
    const key = f.thing.line + ':' + f.thing.name
    if (p.draw.kind === 'hole') {
      // The whole glowing disc is the drawn size (the shadow inside it), and no jets: a jet reached
      // up over the title, and the fan has no room for one.
      const s = r / (p.w / 2 + p.pad)
      const look = { ...p.draw.look, jets: 0 }
      return { key, cx, cy, r: (p.w / 2) * s, texture: null, ring: null, kelvin: null, hole: { look, half: Math.max(p.w / 2 + p.pad, p.h / 2) * s * 1.12 } }
    }
    if (p.draw.kind === 'star') return { key, cx, cy, r, texture: p.draw.surface, ring: null, kelvin: p.draw.kelvin }
    if (p.draw.kind === 'globe') return { key, cx, cy, r, texture: p.draw.url, ring: null, kelvin: null }
    return null
  }

  const hubAt = intro ? intro.earth : toScreen(cam, 0, 0)
  const hubPx = intro ? intro.earthPx : DISTANCE.hubSize * cam.s
  const balls: Ball3D[] = []
  const crafts: CraftBall[] = []
  const flat: JSX.Element[] = []
  const halos: JSX.Element[] = []
  const lines: JSX.Element[] = []
  const orbits: JSX.Element[] = []
  const words: JSX.Element[] = []
  /** Draws f and its name; gives back the size it was drawn at and where the name's top is. */
  // Writing that drifts up under the title fades out (the camera follows the newest one, so older ones can end up there).
  const clearOfTitle = (y: number) => Math.min(1, Math.max(0, (y - (DISTANCE.box.top - 70)) / 50))
  const place = (f: Far, at: { x: number; y: number }, drawnPx: number, nameBelow = false, nameAt: { x0: number; x1: number; y0: number } | null = null, exact = false, alpha = 1) => {
    // Pushed far apart for drama, the near ones would shrink to specks: never under MIN_PX.
    // Planets, stars and the hub a little bigger even when far back (the user, 2026-10-19: "make the planets and earth a little bit bigger").
    const round = !f.galaxy && !f.spacecraft && drawn.get(f)?.draw.kind !== 'hole'
    const px = exact ? drawnPx : Math.max(f.galaxy && f !== hub ? GALAXY_MIN_PX : round ? (f === hub ? (timing.scale ? TRUE_SCALE.hubMin : MIN_PX * 1.6) : MIN_PX * 1.3) : MIN_PX, drawnPx)
    if (px < 0.6 || alpha <= 0.01) return { px, nameFs: nameSize(Math.max(px, 1), f === hub), nameTop: at.y, below: false }
    // A soft halo in its own colour, like the glow round everything in theirs.
    const glow = glowOf(f)
    halos.push(<div key={'h' + f.thing.line} style={{ position: 'absolute', left: at.x - px * 1.1, top: at.y - px * 1.1, width: px * 2.2, height: px * 2.2, borderRadius: '50%', opacity: alpha, background: `radial-gradient(circle, ${glow}55 0%, ${glow}22 32%, ${glow}00 68%)` }} />)
    if (f.spacecraft) {
      // A real 3D model in the 3D canvas (Craft3D.tsx), lit by the same lamp as the planets.
      crafts.push({ key: 'c' + f.thing.line, cx: at.x, cy: at.y, r: px / 2, kind: f.craft ?? 'probe', opacity: alpha })
    } else if (f.galaxy) {
      flat.push(
        <div key={'o' + f.thing.line} style={{ position: 'absolute', left: at.x, top: at.y, mixBlendMode: f.galaxy ? 'screen' : undefined }}>
          {f.galaxy ? <Galaxy far={f} px={px * 1.3} t={t} /> : <Spacecraft px={px} t={t} kind={f.craft} />}
        </div>,
      )
    } else {
      const b = ballOf(f, at.x, at.y, px)
      if (b) balls.push(f === hub ? earthFace(b) : b)
    }
    // Its name above it, scaled with the picture - lighter and smaller than before, like theirs. Below it when it is
    // below the hub: its line comes in from above there and ran through the name ("4.2465 light-years" over Proxima's).
    const fs = nameSize(px, f === hub)
    const below = f !== hub && nameBelow
    const nameTop = nameAt ? nameAt.y0 : below ? at.y + px * (f.galaxy ? 0.7 : 0.55) + 4 : at.y - px * 0.6 - fs * 1.15
    const nameX = nameAt ? (nameAt.x0 + nameAt.x1) / 2 : at.x
    words.push(
      <div key={'n' + f.thing.line} style={{ position: 'absolute', left: nameX - 400, width: 800, top: nameTop, textAlign: 'center', fontFamily: FONT, fontSize: fs, fontWeight: 500, color: '#fff', opacity: clearOfTitle(nameTop) * alpha * (f === hub ? hubNameIn : 1), textShadow: SHADOW_TEXT, whiteSpace: 'nowrap', letterSpacing: '0.01em' }}>
        {f.thing.name}
      </div>,
    )
    return { px, nameFs: fs, nameTop, below }
  }

  // Where every object shown is, before anything is drawn, so each name can pick a side that is clear.
  const where = items.map((f, i) => {
    const o = objectAt(now[i], i, t, timing)
    if (!o) return null
    const px = Math.max(spots[i].size * cam.s, items[i].galaxy ? GALAXY_MIN_PX : 0)
    // A ladder near the hub: once pulled far back, the near ones would sit on top of it and of each
    // other, so on screen object i is never closer than the hub's edge plus i steps of MIN_PX.
    const natural = toScreen(cam, o.x, o.y)
    const dx = natural.x - hubAt.x, dy = natural.y - hubAt.y
    const dist = Math.hypot(dx, dy) || 1
    // The hub's and its own drawn radius plus a gap, so the bigger planets never touch Earth.
    const least = ladderLeast(hubPx, px, i)
    const at = dist >= least ? natural : { x: hubAt.x + (dx / dist) * least, y: hubAt.y + (dy / dist) * least }
    // Its orbit's radius on screen: where it sits once arrived, at any angle.
    const ring = Math.max(spots[i].length * cam.s, least)
    if (timing.scale) {
      // True scale: exactly where it is (no ladder). The one just arrived is drawn big; when the next one comes in it
      // shrinks to MIN_PX over the camera move, and once the zoom has put it inside the hub's disc it shrinks into it.
      const last = i + 1 >= items.length
      const nextStart = last ? startOf(i, timing) + DISTANCE.finalAt : startOf(i + 1, timing)
      const featured = 1 - Math.min(1, Math.max(0, (t - nextStart) / DISTANCE.camera))
      const small = items[i].spacecraft ? MIN_PX * 1.2 : MIN_PX * 1.3
      // The last one is not replaced: at the end pull-back it shrinks WITH the zoom instead (to TRUE_SCALE.finalBack of itself).
      const size = last ? spots[i].min * (TRUE_SCALE.finalBack + (1 - TRUE_SCALE.finalBack) * featured) : small + (spots[i].min - small) * featured
      const hubR = Math.max(hubPx, TRUE_SCALE.hubMin) / 2
      const out = featured > 0.99 ? 1 : Math.min(1, Math.max(0, (dist - hubR) / (size * 0.9)))
      return { o, px: size * (0.25 + 0.75 * out), at: natural, ring: spots[i].length * cam.s, alpha: out }
    }
    return { o, px, at, ring, alpha: 1 }
  })
  // Names: under an object below the hub (its line comes from above), over one above it - unless that side hits another
  // object or a name already placed, then the other side (the end shot put Proxima's and Betelgeuse's names side by side).
  type Box = { x0: number; x1: number; y0: number; y1: number }
  const hits = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1
  const drawnOf = (f: Far, px: number) => Math.max(f.galaxy ? GALAXY_MIN_PX : f.spacecraft || drawn.get(f)?.draw.kind === 'hole' ? MIN_PX : MIN_PX * 1.3, px) * (f.galaxy ? 1.3 : 1)
  const bodies: Box[] = [{ x0: hubAt.x - hubPx / 2, x1: hubAt.x + hubPx / 2, y0: hubAt.y - hubPx / 2, y1: hubAt.y + hubPx / 2 }]
  where.forEach((w, i) => { if (w) { const r = drawnOf(items[i], w.px) / 2; bodies[i + 1] = { x0: w.at.x - r, x1: w.at.x + r, y0: w.at.y - r, y1: w.at.y + r } } })
  const nameBox = (i: number, below: boolean): Box => {
    const w = where[i]!, d = drawnOf(items[i], w.px) / (items[i].galaxy ? 1.3 : 1), fs = nameSize(Math.max(d, w.px), false)
    const top = below ? w.at.y + d * (items[i].galaxy ? 0.7 : 0.55) + 4 : w.at.y - d * 0.6 - fs * 1.15
    const half = (items[i].thing.name.length * fs * 0.55) / 2
    return { x0: w.at.x - half, x1: w.at.x + half, y0: top, y1: top + fs * 1.2 }
  }
  // First choice: on the far side of the object from the hub, where its own line points (2026-10-23: a name UNDER a
  // galaxy sat as close to the galaxy below it, so in the end shot "Small Magellanic Cloud" read as IC 1101's name).
  const outward = (i: number): Box | null => {
    const w = where[i]!, d = drawnOf(items[i], w.px) / (items[i].galaxy ? 1.3 : 1), fs = nameSize(Math.max(d, w.px), false)
    const half = (items[i].thing.name.length * fs * 0.55) / 2, h = fs * 1.2
    const dx = w.at.x - hubAt.x, dy = w.at.y - hubAt.y, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len
    const reach = d * 0.5 + 10 + Math.abs(ux) * half + Math.abs(uy) * (h / 2)
    const cx = w.at.x + ux * reach, cy = w.at.y + uy * reach
    const box = { x0: cx - half, x1: cx + half, y0: cy - h / 2, y1: cy + h / 2 }
    return box.x0 < 24 || box.x1 > WIDTH - 24 ? null : box
  }
  // Every line as drawn when finished (hub -> object): no name or note may sit on one (2026-10-23: "Small Magellanic Cloud"
  // was written across its own line in the end shot, the GN-z11 note across the Coma Cluster).
  const segs = where.map((w) => (w ? { x0: hubAt.x, y0: hubAt.y, x1: w.at.x, y1: w.at.y } : null))
  const onLine = (b: Box) => segs.some((g) => {
    if (!g) return false
    for (let u = 0.04; u <= 1; u += 0.02) {
      const x = g.x0 + (g.x1 - g.x0) * u, y = g.y0 + (g.y1 - g.y0) * u
      if (x > b.x0 - 3 && x < b.x1 + 3 && y > b.y0 - 3 && y < b.y1 + 3) return true
    }
    return false
  })
  const shifted = (b: Box, dx: number): Box | null => {
    const out = { x0: b.x0 + dx, x1: b.x1 + dx, y0: b.y0, y1: b.y1 }
    return out.x0 < 24 || out.x1 > WIDTH - 24 ? null : out
  }
  const SHIFTS = [0, -40, 40, -80, 80, -120, 120, -160, 160, -200, 200, -240, 240]
  const names: Box[] = []
  /** The first candidate (each tried at its own place, then slid sideways) clear of other objects, placed names and every line. */
  const pick = (own: number, tries: (Box | null)[]): Box | null => {
    const clear = (box: Box) => !bodies.some((x, k) => x && k !== own + 1 && hits(box, x)) && !names.some((x) => hits(box, x)) && !onLine(box)
    for (const dx of SHIFTS) for (const b of tries) { const c = b && shifted(b, dx); if (c && clear(c)) return c }
    return null
  }
  // The hub's name over it, or - when a line runs through there (Earth's went straight up through "Sun") - under it,
  // then beside it; none clear = over it as before.
  {
    const px = Math.max(timing.scale ? TRUE_SCALE.hubMin : MIN_PX * 1.6, hubPx), fs = nameSize(px, true), half = (hub.thing.name.length * fs * 0.55) / 2, h = fs * 1.2
    const box = (cx: number, top: number): Box => ({ x0: cx - half, x1: cx + half, y0: top, y1: top + h })
    const tries = [box(hubAt.x, hubAt.y - px * 0.6 - fs * 1.15), box(hubAt.x, hubAt.y + px * 0.55 + 4), box(hubAt.x - px * 0.55 - 10 - half, hubAt.y - h / 2), box(hubAt.x + px * 0.55 + 10 + half, hubAt.y - h / 2)]
    const clear = tries.find((b) => !onLine(b) && !bodies.some((x, k) => x && k > 0 && hits(b, x))) ?? tries[0]
    names.push(clear)
    place(hub, hubAt, hubPx, false, clear, !!intro)
  }
  const nameAt: (Box | null)[] = []
  const below = where.map((w, i) => {
    if (!w) return false
    const want = w.at.y > hubAt.y
    const box = pick(i, [outward(i), nameBox(i, want), nameBox(i, !want)]) ?? nameBox(i, want)
    names.push(box)
    nameAt[i] = box
    return box.y0 > w.at.y
  })
  // A note (small print) the same way: over its name, under its name, under the object.
  const noteAt = where.map((w, i) => {
    const note = items[i].note
    if (!w || !note) return null
    const n = nameAt[i]!, fs = Math.max(24, Math.min(34, (n.y1 - n.y0) / 1.2 * 0.75))
    const wide = Math.min(NOTE_WIDTH, note.length * fs * 0.55), tall = fs * 1.2 * (note.length * fs * 0.55 > NOTE_WIDTH ? 2 : 1)
    const cx = (n.x0 + n.x1) / 2
    const at = (top: number): Box => ({ x0: cx - wide / 2, x1: cx + wide / 2, y0: top, y1: top + tall })
    const r = drawnOf(items[i], w.px) / (items[i].galaxy ? 1.3 : 1)
    const box = pick(i, [at(n.y0 - 6 - tall), at(n.y1 + 6), at(w.at.y + r * 0.6 + 10), at(w.at.y - r * 0.6 - 10 - tall)])
    if (box) names.push(box)
    return box
  })

  items.forEach((f, i) => {
    const w = where[i]
    if (!w) return
    const { o, px, at, alpha } = w
    // Orbit mode: the orbit, a thin ring round the hub, fading in as the line draws (under the objects).
    if (timing.orbit && o.line > 0) orbits.push(<circle key={'r' + i} cx={hubAt.x} cy={hubAt.y} r={w.ring} fill="none" stroke="#dfe8ff" strokeWidth={2.2} opacity={0.42 * o.line} />)
    if (o.line > 0) {
      // From the hub's centre into the object's centre, OVER both, like theirs.
      // True scale: the line stops at a spacecraft's edge, so it does not run across the model.
      const len0 = Math.hypot(at.x - hubAt.x, at.y - hubAt.y) || 1
      const stop = timing.scale && f.spacecraft ? Math.max(0, 1 - (px * 0.42) / len0) : 1
      const end = { x: hubAt.x + (at.x - hubAt.x) * o.line * stop, y: hubAt.y + (at.y - hubAt.y) * o.line * stop }
      lines.push(<line key={'l' + i} x1={hubAt.x} y1={hubAt.y} x2={end.x} y2={end.y} stroke={YELLOW} strokeWidth={3.4} strokeLinecap="round" opacity={alpha} />)
    }
    if (o.label > 0) {
      // Along the line, a little past halfway, standing on it; bigger for longer lines on screen.
      const len = Math.hypot(at.x - hubAt.x, at.y - hubAt.y)
      // ...but never longer than 60% of the line ("2.5 million light-years" ran into Andromeda's name); ~0.55 em a letter.
      const fit = (len * 0.6) / (f.label.length * 0.55)
      const fs = Math.min(64, Math.max(13, Math.min(len * 0.062, fit)))
      // A line too short on screen for its label at the smallest size: the label fades away instead of piling up by the hub.
      const room = Math.min(1, Math.max(0, (fit - 9) / 4))
      const mid = { x: hubAt.x + (at.x - hubAt.x) * 0.5, y: hubAt.y + (at.y - hubAt.y) * 0.5 }
      const ang = Math.atan2(at.y - hubAt.y, at.x - hubAt.x)
      // Turned the other way round when the line points left (only orbits take it there), so it never reads upside down.
      const turn = Math.cos(ang) < 0 ? ang + Math.PI : ang
      words.push(
        <div key={'d' + i} style={{
          position: 'absolute', left: mid.x - 600, top: mid.y - fs * 1.25, width: 1200, textAlign: 'center',
          transform: `rotate(${((turn * 180) / Math.PI).toFixed(3)}deg)`, transformOrigin: `600px ${(fs * 1.25).toFixed(2)}px`,
          fontFamily: FONT, fontSize: fs, fontWeight: 500, color: '#fff', opacity: o.label * room * alpha * clearOfTitle(mid.y - fs), textShadow: SHADOW_TEXT, whiteSpace: 'nowrap',
        }}>
          {f.label}
        </div>,
      )
    }
    const shown = place(f, at, px, below[i], nameAt[i] ?? null, !!timing.scale, alpha)
    if (f.note && o.label > 0) {
      // Small print under the object while it is the newest: in with its distance, out as the next one flies in.
      const next = i + 1 < items.length ? t - startOf(i + 1, timing) : -1
      const strength = o.label * Math.min(1, Math.max(0, 1 - next / NOTE_OUT))
      const fs = Math.max(24, Math.min(34, shown.nameFs * 0.75))
      // Where the pre-pass found room (clear of objects, names and lines); failing that, the old rule: on the side AWAY
      // from the hub, above the name when the object is above the hub (unless that reaches the title), else under it.
      const tall = fs * 1.2 * (f.note.length * fs * 0.55 > NOTE_WIDTH ? 2 : 1)
      const over = shown.nameTop - 6 - tall
      const spot = noteAt[i]
      const left = spot ? (spot.x0 + spot.x1) / 2 - NOTE_WIDTH / 2 : Math.min(WIDTH - 24 - NOTE_WIDTH, Math.max(24, at.x - NOTE_WIDTH / 2))
      const top = spot ? spot.y0 : at.y < hubAt.y && over > NOTE_CLEAR ? over : shown.below ? shown.nameTop + shown.nameFs * 1.4 + 4 : at.y + shown.px * (f.galaxy ? 0.7 : 0.55) + 10
      if (strength > 0) words.push(
        <div key={'c' + i} style={{ position: 'absolute', left, width: NOTE_WIDTH, top, textAlign: 'center', fontFamily: FONT, fontSize: fs, fontWeight: 500, lineHeight: 1.2, color: YELLOW, opacity: strength * 0.9 * clearOfTitle(top), textShadow: SHADOW_TEXT, letterSpacing: '0.01em' }}>
          {f.note}
        </div>,
      )
    }
  })

  const fade = fadeAt(t, items.length, timing)
  return (
    <AbsoluteFill style={{ background: '#000', overflow: 'hidden' }}>
      {introLen > 0 ? <IntroSky t={t} len={introLen} sky={textures['milkyway.jpg']?.url ?? null} /> : <Sky t={t} />}
      {orbits.length > 0 && <svg width={WIDTH} height={HEIGHT} style={{ position: 'absolute', inset: 0, filter: 'drop-shadow(0 0 3px rgba(190,210,255,0.5))' }}>{orbits}</svg>}
      {halos}
      {flat}
      {intro ? <IntroLayer t={t} len={introLen} state={intro} picture={textures['milkyway-faceon.jpg']?.url ?? null} /> : null}
      <Planets3D balls={balls} textures={urls} crafts={crafts} />
      <svg width={WIDTH} height={HEIGHT} style={{ position: 'absolute', inset: 0, filter: 'drop-shadow(0 0 4px rgba(246,232,92,0.55))' }}>{lines}</svg>
      {words}
      <div style={{ position: 'absolute', left: 48, top: 200, fontFamily: FONT, fontSize: 40, fontWeight: 500, lineHeight: 1.25, textShadow: SHADOW_TEXT }}>
        <div style={{ color: '#fff' }}>{title}</div>
        <div style={{ color: YELLOW }}>{question}</div>
      </div>
      {distance.footer ? <div style={{ opacity: hubNameIn }}><Footer text={distance.footer} /></div> : null}
      {fade > 0 && <AbsoluteFill style={{ background: '#000', opacity: fade }} />}
      {audio?.music && <Audio src={audio.music} volume={audio.musicVolume} />}
      {audio?.voice && <Audio src={audio.voice} />}
    </AbsoluteFill>
  )
}

/** When object i's line has finished drawing - for the report. */
export const arrivedAt = (i: number, timing?: Partial<Timing>) => startOf(i, timingOf(timing)) + DISTANCE.lineTo
