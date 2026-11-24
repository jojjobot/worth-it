/**
 * INTRO: milkyway (2026-11-24, the user: "start it with a cool animation from the Milky Way zooming into Earth"): the first
 * INTRO_SECONDS of a distance video. One zoom, measured in km per screen pixel and eased in log space through three
 * resting points - the whole galaxy (a "you are here" ring on the Sun's spot, 26,000 light-years out from the middle), the
 * Solar System (the eight orbits at their true radii round the Sun), then Earth at exactly the size and place the first
 * shot of the video has, so the hand-over does not move a pixel. Stars rush outward while the zoom is fast. Earth itself is
 * the video's own 3D hub (DistanceScene draws it); this layer is everything else.
 */
import { useMemo } from 'react'
import { AbsoluteFill } from 'remotion'
import { drawGalaxy } from '../lib/galaxy'
import { HEIGHT, WIDTH } from '../lib/layout'
import { DISTANCE } from '../lib/distance'

const LY = 9.4607e12
const AU = 1.496e8
/** Earth -> the galaxy's middle (km): 26,000 light-years, up and to the left on screen. */
const TO_CENTRE = { d: 26000 * LY, angle: (-142 * Math.PI) / 180 }
/** Earth -> the Sun (1 AU), up and to the left. */
const TO_SUN = { d: AU, angle: (-128 * Math.PI) / 180 }
/** The Milky Way's width (km) and the painted picture's width against it (the paint fades out before its edge). */
const GALAXY_KM = 100000 * LY
const PAINT = 1.45
const ORBITS: { a: number; colour: string; at: number }[] = [
  { a: 0.387, colour: '#c9b49a', at: 40 }, { a: 0.723, colour: '#f2d29a', at: 200 }, { a: 1, colour: '#6fa8ff', at: 0 },
  { a: 1.524, colour: '#e0703e', at: 300 }, { a: 5.203, colour: '#e6b98a', at: 110 }, { a: 9.537, colour: '#e8d29a', at: 250 },
  { a: 19.19, colour: '#8fe0ea', at: 20 }, { a: 30.07, colour: '#4f7cff', at: 160 },
]
const FONT = '"Segoe UI Variable Display", "Segoe UI", "Helvetica Neue", Arial, sans-serif'

const smooth = (u: number) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (u * (u * 6 - 15) + 10))
const band = (t: number, a: number, b: number) => smooth((t - a) / (b - a))
/** 0 outside [a-fade, b+fade], 1 inside [a, b]. */
const within = (t: number, a: number, b: number, fade = 0.35) => Math.min(band(t, a - fade, a), 1 - band(t, b, b + fade))

/**
 * The zoom at t (log10 of km per px) through its key points: the galaxy (resting, drifting in), the dive, the Solar System
 * (resting), the dive to Earth. `end` = log10 km/px of the first shot. Scaled to the intro's length.
 */
function zoomAt(t: number, len: number, end: number) {
  const k = len / 7
  const keys: [number, number][] = [[0, 15.12], [1.5 * k, 14.92], [3.5 * k, 7.15], [4.5 * k, 6.9], [6.55 * k, end], [len, end - 0.02]]
  for (let i = 1; i < keys.length; i++) {
    if (t <= keys[i][0]) {
      const [t0, z0] = keys[i - 1], [t1, z1] = keys[i]
      return z0 + (z1 - z0) * smooth((t - t0) / (t1 - t0))
    }
  }
  return keys[keys.length - 1][1]
}

export type IntroState = { z: number; earth: { x: number; y: number }; earthPx: number; speed: number }

/** Where Earth is and how big at t, given the first shot's Earth (screen centre and px). */
export function introAt(t: number, len: number, endAt: { x: number; y: number }, endPx: number): IntroState {
  const end = Math.log10(DISTANCE_KM / endPx)
  const z = zoomAt(t, len, end)
  const Z = 10 ** z, Z0 = 10 ** zoomAt(0, len, end)
  const c = { x: (DISTANCE.box.left + DISTANCE.box.right) / 2, y: (DISTANCE.box.top + DISTANCE.box.bottom) / 2 }
  // The galaxy's middle starts in the middle of the frame; Earth slides to the middle as the zoom closes in.
  const off = (TO_CENTRE.d / Z0) * Math.sqrt(Z / Z0)
  const free = { x: c.x - Math.cos(TO_CENTRE.angle) * off, y: c.y - Math.sin(TO_CENTRE.angle) * off }
  const w = band(t, (4.6 * len) / 7, (6.5 * len) / 7)
  const earth = { x: free.x + (endAt.x - free.x) * w, y: free.y + (endAt.y - free.y) * w }
  const dt = 1 / 30
  const speed = Math.abs(zoomAt(t + dt, len, end) - zoomAt(t - dt, len, end)) / (2 * dt)
  return { z, earth, earthPx: DISTANCE_KM / Z, speed }
}
/** The hub is Earth (12,742 km across). */
const DISTANCE_KM = 12742

export function IntroLayer({ t, len, state }: { t: number; len: number; state: IntroState }) {
  const Z = 10 ** state.z
  const E = state.earth
  const galaxy = useMemo(() => drawGalaxy('barred', 'Milky Way', 640, null, null, null), [])
  const paint = (el: HTMLCanvasElement | null) => {
    if (!el || el.dataset.painted) return
    el.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(galaxy), 640, 640), 0, 0)
    el.dataset.painted = '1'
  }
  const stars = useMemo(() => {
    let a = 4242
    const r = () => ((a = (a * 1103515245 + 12345) >>> 0) / 4294967296)
    return Array.from({ length: 240 }, () => ({ ang: r() * Math.PI * 2, ph: r(), w: 0.6 + r() * 1.8, warm: r() < 0.2 }))
  }, [])

  // The galaxy: its middle at Earth + TO_CENTRE, as wide as it really is at this zoom; gone once it is far past the frame.
  const gPx = (GALAXY_KM * PAINT) / Z
  const gAt = { x: E.x + (Math.cos(TO_CENTRE.angle) * TO_CENTRE.d) / Z, y: E.y + (Math.sin(TO_CENTRE.angle) * TO_CENTRE.d) / Z }
  // Gone while still about two frames wide: blown up further its soft paint washed the whole frame grey.
  const gAlpha = gPx > 5200 ? 0 : 1 - band(gPx, 1700, 5200)
  // The Solar System: in once Neptune's orbit is a few px, out once Earth's orbit is several frames wide.
  const sun = { x: E.x + (Math.cos(TO_SUN.angle) * TO_SUN.d) / Z, y: E.y + (Math.sin(TO_SUN.angle) * TO_SUN.d) / Z }
  const nep = (30.07 * AU) / Z
  const sAlpha = band(nep, 8, 70) * (1 - band(AU / Z, 2500, 9000))
  const sunPx = Math.max(16, 1391400 / Z)
  // Stars rushing out from Earth: how far along each one is follows the zoom itself, so they race only while it races.
  const travel = (15.12 - state.z) * 0.32
  const rush = Math.min(1, state.speed / 3)
  const k = len / 7

  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      {gAlpha > 0 && (
        <canvas ref={paint} width={640} height={640} style={{
          position: 'absolute', left: gAt.x - gPx / 2, top: gAt.y - gPx / 2, width: gPx, height: gPx, opacity: gAlpha,
          transform: `scaleY(0.86) rotate(${(-18 + t * 2.2).toFixed(3)}deg)`, mixBlendMode: 'screen',
        }} />
      )}
      <svg width={WIDTH} height={HEIGHT} style={{ position: 'absolute', inset: 0, overflow: 'visible' }}>
        {rush > 0.02 && stars.map((s, i) => {
          const z = (s.ph + travel) % 1
          const r = 26 * Math.exp(3.7 * z)
          const tail = r * (1 - Math.min(0.5, 0.06 + 0.12 * state.speed))
          const a = Math.sin(Math.PI * z) * rush
          const cx = Math.cos(s.ang), cy = Math.sin(s.ang)
          return <line key={i} x1={E.x + cx * tail} y1={E.y + cy * tail} x2={E.x + cx * r} y2={E.y + cy * r} stroke={s.warm ? '#ffe2b0' : '#dfe9ff'} strokeWidth={s.w * (0.6 + z)} strokeLinecap="round" opacity={a * 0.85} />
        })}
        {sAlpha > 0 && (
          <g opacity={sAlpha}>
            {ORBITS.map((o) => <circle key={o.a} cx={sun.x} cy={sun.y} r={(o.a * AU) / Z} fill="none" stroke={o.a === 1 ? '#8fbfff' : '#cfd9ee'} strokeWidth={o.a === 1 ? 2.6 : 1.6} opacity={o.a === 1 ? 0.95 : 0.5} />)}
            {ORBITS.filter((o) => o.a !== 1).map((o) => {
              const r = (o.a * AU) / Z, a = (o.at * Math.PI) / 180 + t * (0.25 / Math.sqrt(o.a ** 3))
              return <circle key={'p' + o.a} cx={sun.x + Math.cos(a) * r} cy={sun.y + Math.sin(a) * r} r={o.a > 4 ? 5 : 3.5} fill={o.colour} style={{ filter: `drop-shadow(0 0 5px ${o.colour})` }} />
            })}
          </g>
        )}
        {/* "You are here" on the galaxy: a ring round the Sun's spot. */}
        {within(t, 0.35 * k, 1.75 * k) > 0 && (
          <g opacity={within(t, 0.35 * k, 1.75 * k)}>
            <circle cx={E.x} cy={E.y} r={22 + 4 * Math.sin(t * 5)} fill="none" stroke="#f6e85c" strokeWidth={3} />
            <line x1={E.x + 22} y1={E.y + 22} x2={E.x + 90} y2={E.y + 90} stroke="#f6e85c" strokeWidth={2.5} />
          </g>
        )}
      </svg>
      {sAlpha > 0 && (
        <div style={{ position: 'absolute', left: sun.x - sunPx * 2, top: sun.y - sunPx * 2, width: sunPx * 4, height: sunPx * 4, borderRadius: '50%', opacity: sAlpha,
          background: 'radial-gradient(circle, #fffbe8 0%, #ffd36a 12%, rgba(255,160,40,0.55) 24%, rgba(255,120,20,0) 50%)' }} />
      )}
      {/* Earth while it is a dot: a pale blue dot with a glow, so it is never lost (the 3D globe takes over as it grows). */}
      {state.earthPx < 24 && (
        <div style={{ position: 'absolute', left: E.x - 14, top: E.y - 14, width: 28, height: 28, borderRadius: '50%', opacity: 1 - band(state.earthPx, 8, 24),
          background: 'radial-gradient(circle, #e8f3ff 0%, #6fa8ff 22%, rgba(80,140,255,0.35) 45%, rgba(80,140,255,0) 70%)' }} />
      )}
      {within(t, 0.35 * k, 1.75 * k) > 0 && (
        <div style={{ position: 'absolute', left: E.x + 96, top: E.y + 80, fontFamily: FONT, fontSize: 30, fontWeight: 700, color: '#f6e85c', letterSpacing: '0.12em', opacity: within(t, 0.35 * k, 1.75 * k), textShadow: '0 2px 8px rgba(0,0,0,0.9)', whiteSpace: 'nowrap' }}>
          YOU ARE HERE
        </div>
      )}
      <Caption text="THE MILKY WAY" sub="100,000 light-years across" alpha={within(t, 0.3 * k, 1.6 * k)} />
      <Caption text="THE SOLAR SYSTEM" sub="Eight planets, true orbits" alpha={within(t, 3.45 * k, 4.6 * k, 0.3)} />
    </AbsoluteFill>
  )
}

function Caption({ text, sub, alpha }: { text: string; sub: string; alpha: number }) {
  if (alpha <= 0) return null
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: DISTANCE.box.bottom - 230, textAlign: 'center', fontFamily: FONT, opacity: alpha, transform: `translateY(${((1 - alpha) * 14).toFixed(1)}px)`, textShadow: '0 2px 10px rgba(0,0,0,0.9)' }}>
      <div style={{ fontSize: 58, fontWeight: 800, color: '#fff', letterSpacing: '0.16em' }}>{text}</div>
      <div style={{ fontSize: 30, fontWeight: 500, color: '#f6e85c', marginTop: 6, letterSpacing: '0.04em' }}>{sub}</div>
    </div>
  )
}
