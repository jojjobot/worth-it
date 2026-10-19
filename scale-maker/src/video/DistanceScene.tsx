/**
 * A DISTANCE video (src/lib/distance.ts says where and when): the hub, the fan of lines out to
 * each thing with its distance along the line, the slow pull-back, the fade to black. Globes,
 * stars and black holes are drawn by the size videos' own 3D drawer (Planets3D); galaxies are
 * painted from noise (galaxy.ts), the spacecraft is an SVG. Preview == export, like ScaleScene.
 */
import { useMemo } from 'react'
import { AbsoluteFill, Audio, useCurrentFrame } from 'remotion'
import { cameraAt, DISTANCE, fadeAt, objectAt, spotsOf, startOf, timingOf, toScreen, type DistanceRead, type Far, type Timing } from '../lib/distance'
import { drawGalaxy, tiltOf } from '../lib/galaxy'
import { FPS, HEIGHT, placeRow, WIDTH, type Placed, type Textures } from '../lib/layout'


import { Planets3D, type Ball3D } from './Planets3D'

export type DistanceScene = {
  read: DistanceRead
  timing?: Partial<Timing>
  /** Small print at the bottom ("1 light year = 9.5 trillion km"); the part before "=" in yellow. Empty = none. */
  footer?: string
}

const FONT = '"Segoe UI", "Helvetica Neue", Arial, sans-serif'
const YELLOW = '#f2e35b'
const SHADOW_TEXT = '0 2px 6px rgba(0,0,0,0.85), 0 0 2px rgba(0,0,0,0.9)'

/** The sky: black at the top into deep blue at the bottom, like theirs, with fixed faint stars. */
function Sky() {
  const stars = useMemo(() => {
    let a = 12345
    const r = () => ((a = (a * 1103515245 + 12345) >>> 0) / 4294967296)
    return Array.from({ length: 260 }, () => ({ x: r() * WIDTH, y: r() * HEIGHT, s: 0.6 + r() * r() * 2.2, o: 0.25 + r() * 0.6 }))
  }, [])
  return (
    <AbsoluteFill style={{ background: 'linear-gradient(180deg, #000000 0%, #02040c 22%, #06102a 55%, #0f2654 82%, #1a3c7c 100%)' }}>
      <svg width={WIDTH} height={HEIGHT} style={{ position: 'absolute', inset: 0 }}>
        {stars.map((s, i) => <circle key={i} cx={s.x} cy={s.y} r={s.s / 2} fill="#fff" opacity={s.o} />)}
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

/** Voyager-style probe: dish, ten-sided bus, the magnetometer boom, the power boom and the science boom. */
function Spacecraft({ px, t }: { px: number; t: number }) {
  const sway = Math.sin(t * 0.7) * 7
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
    <div style={{ position: 'absolute', left: 0, right: 0, top: 1452, textAlign: 'center', fontFamily: FONT, fontSize: 34, fontWeight: 600, color: '#fff', textShadow: SHADOW_TEXT }}>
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
  const spots = useMemo(() => spotsOf(items), [items])
  const cam = cameraAt(spots, t, timing)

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
  const urls = useMemo(() => [...new Set([...drawn.values()].flatMap((p) => (p.draw.kind === 'globe' ? [p.draw.url] : p.draw.kind === 'star' && p.draw.surface ? [p.draw.surface] : [])))], [drawn])

  if (!hub) return <AbsoluteFill style={{ background: '#000' }} />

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

  const hubAt = toScreen(cam, 0, 0)
  const hubPx = DISTANCE.hubSize * cam.s
  const balls: Ball3D[] = []
  const flat: JSX.Element[] = []
  const lines: JSX.Element[] = []
  const words: JSX.Element[] = []
  const place = (f: Far, at: { x: number; y: number }, px: number) => {
    if (f.galaxy || f.spacecraft) {
      flat.push(
        <div key={'o' + f.thing.line} style={{ position: 'absolute', left: at.x, top: at.y }}>
          {f.galaxy ? <Galaxy far={f} px={px * 1.25} t={t} /> : <Spacecraft px={px} t={t} />}
        </div>,
      )
    } else {
      const b = ballOf(f, at.x, at.y, px)
      if (b) balls.push(b)
    }
    // Its name above it, scaled with the picture.
    const fs = Math.max(13, px * (f === hub ? 0.17 : 0.21))
    words.push(
      <div key={'n' + f.thing.line} style={{ position: 'absolute', left: at.x - 400, width: 800, top: at.y - px * 0.62 - fs * 1.1, textAlign: 'center', fontFamily: FONT, fontSize: fs, fontWeight: 600, color: '#fff', textShadow: SHADOW_TEXT, whiteSpace: 'nowrap' }}>
        {f.thing.name}
      </div>,
    )
  }
  place(hub, hubAt, hubPx)

  items.forEach((f, i) => {
    const o = objectAt(spots[i], i, t, timing)
    if (!o) return
    const at = toScreen(cam, o.x, o.y)
    const px = spots[i].size * cam.s
    if (o.line > 0) {
      const end = { x: hubAt.x + (at.x - hubAt.x) * o.line, y: hubAt.y + (at.y - hubAt.y) * o.line }
      lines.push(<line key={'l' + i} x1={hubAt.x} y1={hubAt.y} x2={end.x} y2={end.y} stroke={YELLOW} strokeWidth={2.6} strokeLinecap="round" opacity={0.92} />)
    }
    if (o.label > 0) {
      // Along the line, a little past halfway, standing on it; bigger for longer lines on screen.
      const len = Math.hypot(at.x - hubAt.x, at.y - hubAt.y)
      // ...but never longer than 60% of the line ("2.5 million light-years" ran into Andromeda's name); ~0.55 em a letter.
      const fs = Math.min(64, Math.max(13, Math.min(len * 0.062, (len * 0.6) / (f.label.length * 0.55))))
      const mid = { x: hubAt.x + (at.x - hubAt.x) * 0.5, y: hubAt.y + (at.y - hubAt.y) * 0.5 }
      const ang = Math.atan2(at.y - hubAt.y, at.x - hubAt.x)
      words.push(
        <div key={'d' + i} style={{
          position: 'absolute', left: mid.x - 600, top: mid.y - fs * 1.25, width: 1200, textAlign: 'center',
          transform: `rotate(${((ang * 180) / Math.PI).toFixed(3)}deg)`, transformOrigin: `600px ${(fs * 1.25).toFixed(2)}px`,
          fontFamily: FONT, fontSize: fs, fontWeight: 600, color: '#fff', opacity: o.label, textShadow: SHADOW_TEXT, whiteSpace: 'nowrap',
        }}>
          {f.label}
        </div>,
      )
    }
    place(f, at, px)
  })

  const fade = fadeAt(t, items.length, timing)
  return (
    <AbsoluteFill style={{ background: '#000', overflow: 'hidden' }}>
      <Sky />
      <svg width={WIDTH} height={HEIGHT} style={{ position: 'absolute', inset: 0 }}>{lines}</svg>
      {flat}
      <Planets3D balls={balls} textures={urls} />
      {words}
      <div style={{ position: 'absolute', left: 48, top: 200, fontFamily: FONT, fontSize: 40, fontWeight: 600, lineHeight: 1.25, textShadow: SHADOW_TEXT }}>
        <div style={{ color: '#fff' }}>{title}</div>
        <div style={{ color: YELLOW }}>{question}</div>
      </div>
      {distance.footer ? <Footer text={distance.footer} /> : null}
      {fade > 0 && <AbsoluteFill style={{ background: '#000', opacity: fade }} />}
      {audio?.music && <Audio src={audio.music} volume={audio.musicVolume} />}
      {audio?.voice && <Audio src={audio.voice} />}
    </AbsoluteFill>
  )
}

/** When object i's line has finished drawing - for the report. */
export const arrivedAt = (i: number, timing?: Partial<Timing>) => startOf(i, timingOf(timing)) + DISTANCE.lineTo
