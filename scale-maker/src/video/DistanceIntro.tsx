/**
 * INTRO: milkyway (2026-11-24, the user: "start it with a cool animation from the Milky Way zooming into Earth"; second
 * round: "use an actual picture of the Milky Way, skip the solar system, go straight to Earth, black background with stars,
 * and after the zoom a Milky Way background"). The first INTRO_SECONDS of a distance video: the real face-on Milky Way
 * picture (milkyway-faceon.jpg, NASA/JPL-Caltech/R. Hurt - an illustration, as no picture of our galaxy from outside exists)
 * at its true width, a "you are here" ring on the Sun's spot, then ONE dive, eased in log space, straight into Earth -
 * ending at exactly the size and place the first shot of the video has, so the hand-over does not move a pixel. Stars rush
 * outward while the dive is fast. Earth itself is the video's own 3D hub (DistanceScene draws it).
 */
import { useMemo } from 'react'
import { AbsoluteFill, Img } from 'remotion'
import { HEIGHT, WIDTH } from '../lib/layout'
import { DISTANCE } from '../lib/distance'

const LY = 9.4607e12
/** The picture's width in light-years (its disc, ~85% of it, is the Milky Way's ~100,000) and where the Sun is in it (share of its size from the top-left). */
const PICTURE_LY = 118000
const SUN_IN_PICTURE = { x: 0.5, y: 0.715 }
/** The hub is Earth (12,742 km across). */
const EARTH_KM = 12742
const FONT = '"Segoe UI Variable Display", "Segoe UI", "Helvetica Neue", Arial, sans-serif'

const smooth = (u: number) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (u * (u * 6 - 15) + 10))
const band = (t: number, a: number, b: number) => smooth((t - a) / (b - a))
/** 0 outside [a-fade, b+fade], 1 inside [a, b]. */
const within = (t: number, a: number, b: number, fade = 0.35) => Math.min(band(t, a - fade, a), 1 - band(t, b, b + fade))

/** The whole galaxy fits the frame's width at the start: km per px then (log10). */
const START = Math.log10((PICTURE_LY * LY) / 1000)

/** The zoom at t (log10 km per px): resting on the galaxy, drifting in, then one dive to the first shot's Earth (`end`). */
function zoomAt(t: number, len: number, end: number) {
  const k = len / 7
  const keys: [number, number][] = [[0, START], [1.9 * k, START - 0.22], [6.4 * k, end], [len, end - 0.02]]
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
  const end = Math.log10(EARTH_KM / endPx)
  const z = zoomAt(t, len, end)
  const Z = 10 ** z, Z0 = 10 ** START
  const c = { x: (DISTANCE.box.left + DISTANCE.box.right) / 2, y: (DISTANCE.box.top + DISTANCE.box.bottom) / 2 }
  // The galaxy's middle starts in the middle of the frame; Earth (the Sun's spot) slides to the middle as the dive closes in.
  const w0 = (PICTURE_LY * LY) / Z0
  const off = { x: (SUN_IN_PICTURE.x - 0.5) * w0, y: (SUN_IN_PICTURE.y - 0.5) * w0 }
  const shrink = Math.sqrt(Z / Z0)
  const free = { x: c.x + off.x * shrink, y: c.y + off.y * shrink }
  const w = band(t, (3.2 * len) / 7, (6.4 * len) / 7)
  const earth = { x: free.x + (endAt.x - free.x) * w, y: free.y + (endAt.y - free.y) * w }
  const dt = 1 / 30
  const speed = Math.abs(zoomAt(t + dt, len, end) - zoomAt(t - dt, len, end)) / (2 * dt)
  return { z, earth, earthPx: EARTH_KM / Z, speed }
}

/** Black with stars during the intro; the Milky Way sky picture fades in as Earth arrives and stays for the rest. */
export function IntroSky({ t, len, sky }: { t: number; len: number; sky: string | null }) {
  const stars = useMemo(() => {
    let a = 9876
    const r = () => ((a = (a * 1103515245 + 12345) >>> 0) / 4294967296)
    return Array.from({ length: 700 }, () => ({ x: r() * WIDTH, y: r() * HEIGHT, s: 0.5 + r() * r() * r() * 3, o: 0.25 + r() * 0.6, tw: r() * 6.28 }))
  }, [])
  const milky = sky ? band(t, len - 0.9, len + 0.5) : 0
  return (
    <AbsoluteFill style={{ background: '#000' }}>
      <svg width={WIDTH} height={HEIGHT} style={{ position: 'absolute', inset: 0 }}>
        {stars.map((s, i) => (
          <circle key={i} cx={s.x} cy={s.y} r={s.s / 2} fill="#fff" opacity={s.s > 2.2 ? s.o * (0.75 + 0.25 * Math.sin(t * 2 + s.tw)) : s.o} />
        ))}
      </svg>
      {/* The sky picture is very dark as stored (mean luma ~1.5 of 255): brightened so its band of stars shows. */}
      {sky && milky > 0 && <Img src={sky} style={{ position: 'absolute', left: (WIDTH - HEIGHT) / 2, top: (HEIGHT - WIDTH) / 2, width: HEIGHT, height: WIDTH, objectFit: 'cover', opacity: milky, filter: 'brightness(2.6) saturate(1.2)', transform: 'rotate(70deg) scale(1.9)' }} />}
    </AbsoluteFill>
  )
}

export function IntroLayer({ t, len, state, picture }: { t: number; len: number; state: IntroState; picture: string | null }) {
  const Z = 10 ** state.z
  const E = state.earth
  const stars = useMemo(() => {
    let a = 4242
    const r = () => ((a = (a * 1103515245 + 12345) >>> 0) / 4294967296)
    return Array.from({ length: 240 }, () => ({ ang: r() * Math.PI * 2, ph: r(), w: 0.6 + r() * 1.8, warm: r() < 0.2 }))
  }, [])

  // The picture: the Sun's spot on Earth, as wide as the galaxy really is at this zoom; gone while still a few frames wide
  // (blown up further, a picture is only blur).
  const W = (PICTURE_LY * LY) / Z
  const gAlpha = W > 9000 ? 0 : 1 - band(W, 3200, 9000)
  // Stars rushing out from Earth: how far along each one is follows the zoom itself, so they race only while it races.
  const travel = (START - state.z) * 0.32
  const rush = Math.min(1, state.speed / 3)
  const k = len / 7

  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      {picture && gAlpha > 0 && (
        <Img src={picture} style={{
          position: 'absolute', left: E.x - SUN_IN_PICTURE.x * W, top: E.y - SUN_IN_PICTURE.y * W, width: W, height: W, opacity: gAlpha,
          transformOrigin: `${(SUN_IN_PICTURE.x * 100).toFixed(1)}% ${(SUN_IN_PICTURE.y * 100).toFixed(1)}%`, transform: `rotate(${(t * 1.6).toFixed(3)}deg)`, mixBlendMode: 'screen',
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
        {/* "You are here" on the galaxy: a ring round the Sun's spot. */}
        {within(t, 0.35 * k, 2.1 * k) > 0 && (
          <g opacity={within(t, 0.35 * k, 2.1 * k)}>
            <circle cx={E.x} cy={E.y} r={22 + 4 * Math.sin(t * 5)} fill="none" stroke="#f6e85c" strokeWidth={3} />
            <line x1={E.x + 22} y1={E.y + 22} x2={E.x + 90} y2={E.y + 90} stroke="#f6e85c" strokeWidth={2.5} />
          </g>
        )}
      </svg>
      {/* Earth while it is a dot: a pale blue dot with a glow, so it is never lost (the 3D globe takes over as it grows). */}
      {state.earthPx < 24 && (
        <div style={{ position: 'absolute', left: E.x - 14, top: E.y - 14, width: 28, height: 28, borderRadius: '50%', opacity: 1 - band(state.earthPx, 8, 24),
          background: 'radial-gradient(circle, #e8f3ff 0%, #6fa8ff 22%, rgba(80,140,255,0.35) 45%, rgba(80,140,255,0) 70%)' }} />
      )}
      {within(t, 0.35 * k, 2.1 * k) > 0 && (
        <div style={{ position: 'absolute', left: E.x + 96, top: E.y + 80, fontFamily: FONT, fontSize: 30, fontWeight: 700, color: '#f6e85c', letterSpacing: '0.12em', opacity: within(t, 0.35 * k, 2.1 * k), textShadow: '0 2px 8px rgba(0,0,0,0.9)', whiteSpace: 'nowrap' }}>
          YOU ARE HERE
        </div>
      )}
      <Caption text="THE MILKY WAY" sub="100,000 light-years across" alpha={within(t, 0.3 * k, 2.0 * k)} />
    </AbsoluteFill>
  )
}

function Caption({ text, sub, alpha }: { text: string; sub: string; alpha: number }) {
  if (alpha <= 0) return null
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: DISTANCE.box.bottom - 120, textAlign: 'center', fontFamily: FONT, opacity: alpha, transform: `translateY(${((1 - alpha) * 14).toFixed(1)}px)`, textShadow: '0 2px 10px rgba(0,0,0,0.9)' }}>
      <div style={{ fontSize: 58, fontWeight: 800, color: '#fff', letterSpacing: '0.16em' }}>{text}</div>
      <div style={{ fontSize: 30, fontWeight: 500, color: '#f6e85c', marginTop: 6, letterSpacing: '0.04em' }}>{sub}</div>
    </div>
  )
}
