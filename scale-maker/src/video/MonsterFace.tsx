import { useId, type ReactElement } from 'react'
import type { FaceKind } from '../lib/parse'

/**
 * A creature's face on a plain `circle` sphere (`| face:goblin`, 2026-10-30, the user's Halloween
 * planets: "put a face of the creature on the planet"). Drawn in a 100x100 SVG over the sphere,
 * clipped to the disc, and shaded by the same light as the ball (upper left): a dark wash masked to
 * the features themselves, so the planet is not darkened twice. Moves from the FRAME time, so
 * preview == export: eyes look about and blink, the skeleton's pupils pulse, the pumpkin flickers.
 */

const DARK = '#1a1012'

/** 0..1 hash of a name, for each face's own blink/look timing. */
function seedOf(name: string): number {
  let h = 2166136261
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619)
  return ((h >>> 0) % 1000) / 1000
}

/** 1 = open, down to 0.08 for ~0.18 s every BLINK seconds. */
const BLINK = 3.4
function openness(t: number, seed: number): number {
  const p = ((t + seed * BLINK) % BLINK) / BLINK
  const d = Math.abs(p - 0.5) * BLINK // seconds from the blink's middle
  return d > 0.09 ? 1 : 0.08 + 0.92 * (d / 0.09)
}

/** Squash a group vertically round y (a blink). */
const squash = (y: number, s: number) => `translate(0 ${y}) scale(1 ${s.toFixed(3)}) translate(0 ${-y})`

type Ctx = { t: number; seed: number; open: number; lx: number; ly: number }

function Goblin({ open, lx, ly }: Ctx) {
  return (
    <g>
      <g transform={squash(47, open)}>
        <ellipse cx={36} cy={47} rx={8.5} ry={6} fill="#ffe14a" />
        <ellipse cx={64} cy={47} rx={8.5} ry={6} fill="#ffe14a" />
        <ellipse cx={36 + lx} cy={47 + ly * 0.5} rx={1.7} ry={5} fill={DARK} />
        <ellipse cx={64 + lx} cy={47 + ly * 0.5} rx={1.7} ry={5} fill={DARK} />
      </g>
      <path d="M22 33 L45 41 L44 44 L21 37 Z M78 33 L55 41 L56 44 L79 37 Z" fill="#173d12" />
      <path d="M50 50 Q57 60 51 63 Q46 63 47 59" fill="none" stroke="#173d12" strokeWidth={2} strokeLinecap="round" />
      <path d="M25 66 Q50 72 75 66 Q62 86 50 86 Q38 86 25 66 Z" fill="#2a0f0a" />
      {[31, 39, 47, 55, 63].map((x) => <path key={x} d={`M${x} ${67.6 + (x === 47 ? 1 : 0.4)} L${x + 6} ${68.4 + (x === 47 ? 0.6 : 0.6)} L${x + 3} ${74.5} Z`} fill="#f4ecd0" />)}
      <path d="M40 84.5 L43 78 L46 84.8 Z M54 84.8 L57 78 L60 84.5 Z" fill="#f4ecd0" />
    </g>
  )
}

function Skeleton({ t, lx, ly }: Ctx) {
  const glow = 0.55 + 0.45 * Math.sin(t * 3.1)
  return (
    <g>
      <path d="M58 6 L54 17 L60 23 L55 31" fill="none" stroke={DARK} strokeWidth={1.3} strokeLinejoin="round" />
      <ellipse cx={35} cy={45} rx={11} ry={12.5} fill={DARK} />
      <ellipse cx={65} cy={45} rx={11} ry={12.5} fill={DARK} />
      <circle cx={35 + lx} cy={46 + ly} r={2.6} fill="#ff3b2f" opacity={glow} />
      <circle cx={65 + lx} cy={46 + ly} r={2.6} fill="#ff3b2f" opacity={glow} />
      <path d="M50 55 L44.5 66 Q50 63 55.5 66 Z" fill={DARK} />
      <rect x={28.5} y={69} width={43} height={14} rx={3} fill={DARK} />
      {Array.from({ length: 8 }, (_, i) => (
        <g key={i}>
          <rect x={29.6 + i * 5.2} y={70} width={4.4} height={5.6} rx={0.8} fill="#f6f1e6" />
          <rect x={29.6 + i * 5.2} y={76.4} width={4.4} height={5.6} rx={0.8} fill="#f6f1e6" />
        </g>
      ))}
    </g>
  )
}

function Zombie({ open, lx, ly }: Ctx) {
  return (
    <g>
      <ellipse cx={35} cy={47} rx={11} ry={10} fill="#4d5a42" opacity={0.7} />
      <ellipse cx={65} cy={45} rx={13} ry={12} fill="#4d5a42" opacity={0.7} />
      <g transform={squash(47, open)}>
        <ellipse cx={35} cy={47} rx={7.5} ry={6.5} fill="#e8e4c9" />
        <circle cx={36 + lx * 0.6} cy={48.5} r={1.8} fill={DARK} />
        {/* the heavy lid */}
        <path d="M26.5 46 Q35 38 43.5 46 Q35 43.5 26.5 46 Z" fill="#5f6d52" />
      </g>
      <g transform={squash(43, open)}>
        <circle cx={65} cy={43} r={9.5} fill="#efe9d0" />
        <path d="M56 41 L60 42 M57 47 L61 45.5 M74 40 L70 41.5" stroke="#c0392b" strokeWidth={0.7} />
        <circle cx={67 + lx} cy={41 + ly} r={3} fill={DARK} />
      </g>
      <path d="M20 31 L41 21" stroke={DARK} strokeWidth={1.4} />
      {[0, 1, 2, 3, 4].map((i) => {
        const x = 22.5 + i * 4.2, y = 30 - i * 2
        return <path key={i} d={`M${x - 1.2} ${y - 3} L${x + 1.2} ${y + 3}`} stroke={DARK} strokeWidth={1.1} />
      })}
      <path d="M31 70 Q46 63 67 72 Q53 84 34 77 Z" fill="#2b1a14" />
      <rect x={40} y={68.6} width={4.5} height={5} fill="#e3dcc0" transform="rotate(-8 42 71)" />
      <rect x={52} y={69.6} width={4.5} height={4.4} fill="#e3dcc0" transform="rotate(6 54 72)" />
    </g>
  )
}

function Witch({ open, lx, ly }: Ctx) {
  const eye = (x: number) => (
    <g key={x}>
      <path d={`M${x - 9} 46 Q${x} 38 ${x + 9} 46 Q${x} 51 ${x - 9} 46 Z`} fill="#f5f0d0" />
      <circle cx={x + lx * 0.8} cy={45.5 + ly * 0.4} r={3.3} fill="#3ddc84" />
      <circle cx={x + lx * 0.8} cy={45.5 + ly * 0.4} r={1.5} fill={DARK} />
    </g>
  )
  return (
    <g>
      <g transform={squash(45, open)}>{eye(35)}{eye(65)}</g>
      <path d="M24 37 Q35 28 45 36 M55 36 Q65 28 76 37" fill="none" stroke={DARK} strokeWidth={2} strokeLinecap="round" />
      <path d="M50 44 Q53 57 60 64 Q53 67 47 62 Q49 55 50 44 Z" fill="#5a3b7a" stroke={DARK} strokeWidth={1.2} strokeLinejoin="round" />
      <circle cx={56.5} cy={59} r={1.9} fill="#4e7a36" />
      <path d="M34 72 Q50 81 67 69" fill="none" stroke={DARK} strokeWidth={2.6} strokeLinecap="round" />
      <path d="M44 75.6 L46.5 75.8 L45.3 79.5 Z" fill="#f2ead0" />
    </g>
  )
}

function Werewolf({ t, open, lx, ly }: Ctx) {
  const glow = 0.35 + 0.2 * Math.sin(t * 2.3)
  return (
    <g>
      <circle cx={35} cy={46} r={12} fill="#ffb627" opacity={glow} />
      <circle cx={65} cy={46} r={12} fill="#ffb627" opacity={glow} />
      <g transform={squash(46, open)}>
        <path d="M26 44 L44 41 Q44 50 35 51 Q27 50 26 44 Z" fill="#ffcf3a" />
        <path d="M74 44 L56 41 Q56 50 65 51 Q73 50 74 44 Z" fill="#ffcf3a" />
        <ellipse cx={35.5 + lx * 0.6} cy={46.5 + ly * 0.3} rx={1.5} ry={3.8} fill={DARK} />
        <ellipse cx={64.5 + lx * 0.6} cy={46.5 + ly * 0.3} rx={1.5} ry={3.8} fill={DARK} />
      </g>
      <path d="M20 38 L24 33 L27 37 L31 31 L34 36 L38 31 L41 36 L46 34 L45 40 Z M80 38 L76 33 L73 37 L69 31 L66 36 L62 31 L59 36 L54 34 L55 40 Z" fill="#3b2614" />
      <ellipse cx={50} cy={65} rx={17} ry={13} fill="#b08a5e" />
      <path d="M44 55 Q50 52 56 55 Q53 61 50 61 Q47 61 44 55 Z" fill={DARK} />
      <path d="M50 61 L50 67 M37 67 Q50 75 63 67" fill="none" stroke={DARK} strokeWidth={2} strokeLinecap="round" />
      <path d="M41 69 L45 70.2 L43.6 77.5 Z M59 69 L55 70.2 L56.4 77.5 Z" fill="#f7f1df" />
    </g>
  )
}

function Vampire({ t, open, lx, ly }: Ctx) {
  const drip = (t * 0.35) % 1 // the drop grows and falls, again and again
  return (
    <g>
      <path d="M0 37 Q22 17 41 23 L50 35 L59 23 Q78 17 100 37 L100 0 L0 0 Z" fill="#140a0e" />
      <path d="M24 39 L44 44 M76 39 L56 44" stroke="#140a0e" strokeWidth={2.6} strokeLinecap="round" />
      <g transform={squash(49, open)}>
        <ellipse cx={36} cy={49} rx={7.5} ry={4.6} fill="#f3ecea" />
        <ellipse cx={64} cy={49} rx={7.5} ry={4.6} fill="#f3ecea" />
        <circle cx={36 + lx * 0.7} cy={49 + ly * 0.3} r={3} fill="#ff1f3d" />
        <circle cx={64 + lx * 0.7} cy={49 + ly * 0.3} r={3} fill="#ff1f3d" />
        <circle cx={36 + lx * 0.7} cy={49 + ly * 0.3} r={1.2} fill={DARK} />
        <circle cx={64 + lx * 0.7} cy={49 + ly * 0.3} r={1.2} fill={DARK} />
      </g>
      <path d="M48 52 L46 61 L50 62" fill="none" stroke="#4a0a0a" strokeWidth={1.4} strokeLinecap="round" />
      <path d="M33 68 Q50 77 67 68" fill="none" stroke="#2a0306" strokeWidth={2.4} strokeLinecap="round" />
      <path d="M40.5 70.6 L45 72.2 L42.4 80.5 Z M59.5 70.6 L55 72.2 L57.6 80.5 Z" fill="#fbf7f2" />
      <ellipse cx={57.6} cy={81 + drip * 7} rx={0.9 + drip * 0.7} ry={1.2 + drip * 1.3} fill="#ff2a3c" opacity={1 - drip * 0.6} />
    </g>
  )
}

function Ghost({ open, lx, ly }: Ctx) {
  return (
    <g>
      <g transform={squash(44, open)}>
        <ellipse cx={37} cy={44} rx={7.5} ry={11} fill={DARK} />
        <ellipse cx={63} cy={44} rx={7.5} ry={11} fill={DARK} />
        <circle cx={35 + lx * 0.5} cy={40 + ly * 0.5} r={2} fill="#ffffff" opacity={0.85} />
        <circle cx={61 + lx * 0.5} cy={40 + ly * 0.5} r={2} fill="#ffffff" opacity={0.85} />
      </g>
      <ellipse cx={50} cy={71} rx={7} ry={9.5} fill={DARK} />
    </g>
  )
}

function Pumpkin({ t, seed }: Ctx) {
  // A candle flickers: two sines out of step, never fully dark.
  const flick = 0.78 + 0.13 * Math.sin(t * 11 + seed * 9) + 0.09 * Math.sin(t * 17.3 + seed * 3)
  const id = 'pk' + Math.round(seed * 1000)
  const cut = 'M24 51 L37 31 L46 52 Z M76 51 L63 31 L54 52 Z M50 54 L45 63 L55 63 Z '
    + 'M21 64 L29 68 L33 64 L39 70 L45 65 L50 71 L55 65 L61 70 L67 64 L71 68 L79 64 Q74 83 50 85 Q26 83 21 64 Z'
  return (
    <g>
      <defs>
        <radialGradient id={id} cx="50%" cy="60%" r="60%">
          <stop offset="0%" stopColor="#fff7b0" />
          <stop offset="55%" stopColor="#ffc63a" />
          <stop offset="100%" stopColor="#ff7b00" />
        </radialGradient>
      </defs>
      <path d={cut} fill="#5a2000" transform="translate(0.8 1.2)" />
      <path d={cut} fill={`url(#${id})`} opacity={flick} />
      <path d={cut} fill="none" stroke="#6b2a00" strokeWidth={1.1} strokeLinejoin="round" />
    </g>
  )
}

const FACES: Record<FaceKind, (c: Ctx) => ReactElement> = {
  goblin: Goblin, skeleton: Skeleton, zombie: Zombie, witch: Witch,
  werewolf: Werewolf, vampire: Vampire, ghost: Ghost, pumpkin: Pumpkin,
}

export function MonsterFace({ kind, name, t }: { kind: FaceKind; name: string; t: number }) {
  const uid = useId().replace(/:/g, '')
  const seed = seedOf(name)
  // Eyes look about: a slow figure that is plainly visible on the ball.
  const lx = 2.6 * Math.sin(t * 0.9 + seed * 6.28)
  const ly = 1.2 * Math.sin(t * 0.63 + seed * 4.1)
  const ctx: Ctx = { t, seed, open: openness(t, seed), lx, ly }
  const Face = FACES[kind]
  return (
    <svg viewBox="0 0 100 100" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'hidden', borderRadius: '50%' }}>
      <defs>
        <clipPath id={'c' + uid}><circle cx={50} cy={50} r={50} /></clipPath>
        {/* The ball's own light: upper left lit, lower right in shadow - laid over the face only. */}
        <radialGradient id={'s' + uid} cx="32%" cy="30%" r="80%">
          <stop offset="0%" stopColor="#000" stopOpacity={0} />
          <stop offset="55%" stopColor="#000" stopOpacity={0.1} />
          <stop offset="100%" stopColor="#000" stopOpacity={0.6} />
        </radialGradient>
        <mask id={'m' + uid}><g fill="#fff" stroke="#fff"><Face {...ctx} /></g></mask>
      </defs>
      <g clipPath={`url(#c${uid})`}>
        <Face {...ctx} />
        <rect x={0} y={0} width={100} height={100} fill={`url(#s${uid})`} mask={`url(#m${uid})`} />
      </g>
    </svg>
  )
}
