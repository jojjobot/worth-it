/**
 * The Halloween night background (settings.backdrop 'halloween', 2026-10-30, the user: "a funny
 * background since space doesn't really fit" - the Halloween planets video). A purple night sky, a
 * big full moon with a witch on a broom flying across it now and then, flapping bats, drifting fog
 * and a graveyard along the bottom with a black cat on a tombstone. All drawn from the FRAME
 * number, fixed to the screen like the stars, so preview == export. Kept dark in the middle so the
 * planets stay the brightest thing.
 */
import { useVideoConfig } from 'remotion'
import { WIDTH, HEIGHT, FPS } from '../lib/layout'

export const HALLOWEEN = {
  moon: { x: 820, y: 560, r: 120 },
  /** The witch crosses the screen once every `every` seconds, taking `cross` seconds. */
  witch: { every: 12, cross: 5, startAt: 2.5 },
  bats: 7,
  /** Where the graveyard's hill starts (px from the top). */
  ground: 1660,
  /**
   * "HAPPY HALLOWEEN" spelled out ONE LETTER AT A TIME over the whole video (the user: "so you have to stay till
   * the end"): the first letter at `firstAt` s, the last `lastBeforeEnd` s before the end, evenly in between.
   * Hung in the sky between the title bar and the planets, at `y`.
   */
  words: { text: 'HAPPY HALLOWEEN', y: 430, size: 92, firstAt: 3, lastBeforeEnd: 1.2, pop: 0.35 },
}

function seeded(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const BATS = (() => {
  const r = seeded(31)
  return Array.from({ length: HALLOWEEN.bats }, () => ({
    y: 380 + r() * 1100, size: 0.7 + r() * 0.9, speed: 70 + r() * 110, dir: r() < 0.5 ? -1 : 1,
    phase: r() * 4000, bob: 20 + r() * 50, bobHz: 0.3 + r() * 0.4, flapHz: 5 + r() * 4,
  }))
})()

const STARS = (() => {
  const r = seeded(7)
  return Array.from({ length: 70 }, () => ({ x: r() * WIDTH, y: r() * 1500, s: 0.8 + r() * 1.8, tw: r() * 6.28 }))
})()

/** One bat, wings flapping: `flap` 0..1 squashes the wings up and down. */
function Bat({ x, y, size, flap, dir }: { x: number; y: number; size: number; flap: number; dir: number }) {
  const w = 1 - 1.6 * flap // wing tips from up (1) to down (-0.6)
  return (
    <g transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${(size * dir).toFixed(3)} ${size.toFixed(3)})`}>
      <path d={`M0 0 Q-14 ${-14 * w} -34 ${-20 * w} Q-30 ${-6 * w} -40 ${2 - 8 * w} Q-26 ${2 - 2 * w} -20 6 Q-12 3 0 8 Q12 3 20 6 Q26 ${2 - 2 * w} 40 ${2 - 8 * w} Q30 ${-6 * w} 34 ${-20 * w} Q14 ${-14 * w} 0 0 Z`} fill="#0b0612" />
      <ellipse cx={0} cy={3} rx={6} ry={8} fill="#0b0612" />
      <path d="M-4 -4 L-6 -11 L-1 -6 Z M4 -4 L6 -11 L1 -6 Z" fill="#0b0612" />
      <circle cx={-2.2} cy={1} r={1.1} fill="#ffcf3a" />
      <circle cx={2.2} cy={1} r={1.1} fill="#ffcf3a" />
    </g>
  )
}

/** The witch on her broom, flying right, hat and cape flapping. */
function Witch({ x, y, t }: { x: number; y: number; t: number }) {
  const cape = Math.sin(t * 9) * 5
  const bob = Math.sin(t * 2.2) * 10
  return (
    <g transform={`translate(${x.toFixed(1)} ${(y + bob).toFixed(1)}) rotate(-8)`} fill="#0b0612">
      {/* broom */}
      <rect x={-70} y={18} width={120} height={5} rx={2} />
      <path d="M-70 14 L-110 4 L-112 20 L-108 36 L-70 27 Z" />
      {/* body + cape */}
      <path d={`M-10 20 Q-22 -4 -6 -22 L10 -22 Q16 0 14 20 Z M-6 -14 Q-40 ${-4 + cape} -52 ${18 + cape} Q-28 ${12 + cape} -10 10 Z`} />
      {/* leg */}
      <path d="M8 18 L22 38 L30 36 L16 16 Z" />
      {/* head + nose */}
      <circle cx={4} cy={-30} r={10} />
      <path d="M12 -32 L24 -27 L12 -26 Z" />
      {/* hat */}
      <path d={`M-16 -36 L22 -38 L18 -33 L-12 -31 Z M-6 -38 L10 -39 Q4 -60 ${-14 + cape * 0.6} -72 Q-2 -56 -6 -38 Z`} />
    </g>
  )
}

/** The slowly spelled greeting: each letter pops in (overshoot, then settles) with a flash of glow. */
function Spelled({ t, seconds }: { t: number; seconds: number }) {
  const { text, y, size, firstAt, lastBeforeEnd, pop } = HALLOWEEN.words
  const letters = [...text]
  const shown = letters.filter((c) => c !== ' ').length
  const step = Math.max(0.5, (seconds - lastBeforeEnd - firstAt) / Math.max(1, shown - 1))
  const em = size * 0.64 // letter advance, a heavy font in capitals
  const width = letters.length * em
  let n = 0
  return (
    <g>
      {letters.map((c, i) => {
        if (c === ' ') return null
        const at = firstAt + step * n++
        const u = (t - at) / pop
        if (u < 0) return null
        const scale = u >= 1 ? 1 : 1 + 0.6 * Math.sin(Math.PI * u) * (1 - u) // 0 -> big -> 1
        const grow = Math.min(1, u * 3)
        const flash = Math.max(0, 1 - (t - at) / 0.8)
        const x = WIDTH / 2 - width / 2 + em * (i + 0.5)
        const wob = Math.sin(t * 2.2 + i) * 4
        return (
          <text key={i} x={0} y={0} textAnchor="middle" dominantBaseline="middle"
            transform={`translate(${x.toFixed(1)} ${(y + wob).toFixed(1)}) scale(${(scale * grow).toFixed(3)})`}
            fontFamily="Impact, 'Arial Black', sans-serif" fontWeight={900} fontSize={size} fill="#ff8a1f" stroke="#2a0a00" strokeWidth={3}
            style={{ filter: `drop-shadow(0 0 ${(10 + 30 * flash).toFixed(1)}px rgba(255,140,30,${(0.7 + 0.3 * flash).toFixed(2)}))` }}>
            {c}
          </text>
        )
      })}
    </g>
  )
}

export default function Halloween({ frame }: { frame: number }) {
  const { durationInFrames } = useVideoConfig()
  const t = frame / FPS
  const { moon, witch, ground } = HALLOWEEN
  // The witch's trip: position along a gentle arc across the moon.
  const since = t - witch.startAt
  const trip = since >= 0 ? (since % witch.every) / witch.cross : -1
  const flying = trip >= 0 && trip <= 1
  const wx = -160 + trip * (WIDTH + 320)
  const wy = moon.y + 40 - Math.sin(trip * Math.PI) * 120
  return (
    <svg width={WIDTH} height={HEIGHT} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} style={{ position: 'absolute', inset: 0 }}>
      <defs>
        <linearGradient id="hw-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#12051f" />
          <stop offset="45%" stopColor="#2a0d45" />
          <stop offset="75%" stopColor="#3d1640" />
          <stop offset="100%" stopColor="#6b2a1c" />
        </linearGradient>
        <radialGradient id="hw-moonglow">
          <stop offset="0%" stopColor="#fff2b3" stopOpacity={0.55} />
          <stop offset="40%" stopColor="#ffd36b" stopOpacity={0.18} />
          <stop offset="100%" stopColor="#ffd36b" stopOpacity={0} />
        </radialGradient>
        <radialGradient id="hw-moon" cx="40%" cy="38%" r="70%">
          <stop offset="0%" stopColor="#fffbe0" />
          <stop offset="70%" stopColor="#f7e3a0" />
          <stop offset="100%" stopColor="#e2bf6a" />
        </radialGradient>
        <filter id="hw-fog" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="28" /></filter>
      </defs>
      <rect width={WIDTH} height={HEIGHT} fill="url(#hw-sky)" />
      {STARS.map((s, i) => (
        <circle key={i} cx={s.x} cy={s.y} r={s.s} fill="#fff" opacity={0.25 + 0.35 * (0.5 + 0.5 * Math.sin(t * 2 + s.tw))} />
      ))}
      {/* the moon */}
      <circle cx={moon.x} cy={moon.y} r={moon.r * 3} fill="url(#hw-moonglow)" />
      <circle cx={moon.x} cy={moon.y} r={moon.r} fill="url(#hw-moon)" />
      <circle cx={moon.x - 40} cy={moon.y - 30} r={18} fill="#e6c97a" opacity={0.6} />
      <circle cx={moon.x + 35} cy={moon.y + 20} r={26} fill="#e6c97a" opacity={0.5} />
      <circle cx={moon.x - 10} cy={moon.y + 55} r={12} fill="#e6c97a" opacity={0.55} />
      {flying && <Witch x={wx} y={wy} t={t} />}
      {/* bats */}
      {BATS.map((b, i) => {
        const span = WIDTH + 200
        const along = ((b.phase + t * b.speed) % span + span) % span
        const x = b.dir > 0 ? along - 100 : WIDTH + 100 - along
        const y = b.y + Math.sin(t * b.bobHz * 6.28 + i) * b.bob
        const flap = 0.5 + 0.5 * Math.sin(t * b.flapHz * 6.28 + i)
        return <Bat key={i} x={x} y={y} size={b.size} flap={flap} dir={b.dir} />
      })}
      {/* fog drifting along the ground */}
      {[0, 1, 2].map((i) => {
        const x = ((t * (25 + i * 12) + i * 400) % (WIDTH + 600)) - 300
        return <ellipse key={i} cx={x} cy={ground - 10 + i * 60} rx={340} ry={50} fill="#c9b8e8" opacity={0.13} filter="url(#hw-fog)" />
      })}
      {/* the graveyard */}
      <g fill="#0b0612">
        <path d={`M0 ${ground + 60} Q270 ${ground - 30} 560 ${ground + 30} Q820 ${ground + 80} 1080 ${ground + 10} L1080 ${HEIGHT} L0 ${HEIGHT} Z`} />
        {/* crooked tree, left */}
        <path d={`M70 ${ground + 50} L92 ${ground - 170} Q60 ${ground - 230} 20 ${ground - 250} L26 ${ground - 258} Q70 ${ground - 240} 96 ${ground - 200} L110 ${ground - 290} Q150 ${ground - 330} 190 ${ground - 320} L188 ${ground - 312} Q150 ${ground - 315} 120 ${ground - 280} L112 ${ground - 200} Q150 ${ground - 210} 175 ${ground - 250} L183 ${ground - 246} Q160 ${ground - 200} 112 ${ground - 170} L120 ${ground + 50} Z`} />
        {/* tombstones */}
        <path d={`M300 ${ground + 20} L300 ${ground - 70} Q340 ${ground - 120} 380 ${ground - 70} L380 ${ground + 20} Z`} />
        <path d={`M520 ${ground + 40} L520 ${ground - 30} L548 ${ground - 30} L548 ${ground - 70} L564 ${ground - 70} L564 ${ground - 30} L592 ${ground - 30} L592 ${ground - 14} L564 ${ground - 14} L564 ${ground + 40} Z`} />
        <path d={`M700 ${ground + 50} L700 ${ground - 40} Q735 ${ground - 82} 770 ${ground - 40} L770 ${ground + 50} Z`} />
        <rect x={900} y={ground - 20} width={70} height={80} rx={8} />
        {/* the cat on the first tombstone, tail swishing */}
        <path d={`M325 ${ground - 94} Q322 ${ground - 120} 334 ${ground - 128} L336 ${ground - 142} L344 ${ground - 132} L352 ${ground - 132} L360 ${ground - 142} L362 ${ground - 128} Q372 ${ground - 116} 366 ${ground - 94} Z`} />
        <path d={`M364 ${ground - 98} Q${392 + Math.sin(t * 2.5) * 14} ${ground - 110} ${386 + Math.sin(t * 2.5) * 18} ${ground - 140}`} fill="none" stroke="#0b0612" strokeWidth={6} strokeLinecap="round" />
      </g>
      <Spelled t={t} seconds={durationInFrames / FPS} />
      <circle cx={341} cy={ground - 120} r={2.6} fill="#9cff57" opacity={t % 4 < 3.85 ? 1 : 0} />
      <circle cx={355} cy={ground - 120} r={2.6} fill="#9cff57" opacity={t % 4 < 3.85 ? 1 : 0} />
    </svg>
  )
}
