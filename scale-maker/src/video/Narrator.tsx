/**
 * The NARRATOR of the magnitude video (2026-11-03, the user: "some kind of narrator figure standing there and watching
 * from space"; OutwardAnimates' Short has an astronaut on a lookout). An astronaut seen from BEHIND, standing on a rock
 * ledge in the bottom-right corner, watching Earth. Drawn in SVG from the time:
 *  - idle: breathes (a slow bob), sways, turns his helmet a little, his backpack light blinks;
 *  - big flashes: lights him up from the front (a rim of light round his outline) and he lifts an arm to shield his eyes;
 *  - fire and melt: the light on him turns orange;
 *  - the end (Earth breaks apart): the blast knocks him off the ledge, tumbling away.
 */
import { WIDTH, HEIGHT } from '../lib/layout'

export type NarratorLight = { flash: number; fire: number; shield: number; blown: number }

/** Where he is drawn: his feet's point on screen, his size, how visible, and whether the space ledge is under him. */
export type NarratorPose = { x: number; y: number; scale: number; opacity: number; ledge: boolean }
const ON_LEDGE: NarratorPose = { x: 880, y: 1792, scale: 1, opacity: 1, ledge: true }

export function Narrator({ t, light, pose = ON_LEDGE }: { t: number; light: NarratorLight; pose?: NarratorPose }) {
  const bob = Math.sin(t * 1.6) * 3
  const sway = Math.sin(t * 0.7) * 1.5
  const look = Math.sin(t * 0.35) * 5
  const b = light.blown
  // Blown away: pushed right and down, turning, fading.
  const fx = b * 520, fy = b * 260 - b * b * 120, rot = b * 140, fade = 1 - Math.min(1, Math.max(0, (b - 0.55) / 0.45))
  const rim = Math.min(1, 0.25 + light.flash * 1.4)
  const rimCol = light.fire > 0.3 ? `rgba(255,${Math.round(170 - 90 * light.fire)},${Math.round(90 - 70 * light.fire)},${rim})` : `rgba(255,248,232,${rim})`
  const suit = light.fire > 0.3 ? '#efd9c8' : '#eef0f2'
  const shade = '#a8adb4'
  // Right arm: hanging, or raised to shield the eyes when it gets too bright.
  const lift = Math.min(1, light.shield)
  const armAng = -15 - 135 * lift
  const blink = Math.floor(t * 1.5) % 2 === 0
  return (
    <svg width={WIDTH} height={HEIGHT} style={{ position: 'absolute', left: 0, top: 0, pointerEvents: 'none' }}>
      <defs>
        <linearGradient id="nar-suit" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor={shade} />
          <stop offset="0.45" stopColor={suit} />
          <stop offset="1" stopColor={shade} />
        </linearGradient>
        <radialGradient id="nar-helm" cx="0.4" cy="0.35" r="0.7">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.7" stopColor={suit} />
          <stop offset="1" stopColor="#8d939b" />
        </radialGradient>
        <linearGradient id="nar-rock" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6d6a66" />
          <stop offset="0.12" stopColor="#3b3936" />
          <stop offset="1" stopColor="#141312" />
        </linearGradient>
        <filter id="nar-rim"><feDropShadow dx="0" dy="0" stdDeviation="3.5" floodColor={rimCol} /></filter>
      </defs>
      {/* the ledge he stands on */}
      {pose.ledge && <>
      <path d="M 610 1920 L 640 1838 L 700 1808 L 760 1800 L 860 1790 L 960 1786 L 1030 1772 L 1080 1760 L 1080 1920 Z" fill="url(#nar-rock)" />
      <path d="M 640 1838 L 700 1808 L 760 1800 L 860 1790 L 960 1786 L 1030 1772 L 1080 1760" stroke="rgba(220,215,205,0.35)" strokeWidth="3" fill="none" />
      </>}
      <g opacity={fade * pose.opacity} transform={`translate(${pose.x + fx}, ${pose.y + fy}) scale(${pose.scale}) rotate(${rot}) translate(0, ${bob * (1 - b)}) rotate(${sway})`} filter="url(#nar-rim)">
        {/* legs and boots */}
        <rect x={-46} y={-150} width={38} height={120} rx={16} fill="url(#nar-suit)" />
        <rect x={8} y={-150} width={38} height={120} rx={16} fill="url(#nar-suit)" />
        <rect x={-52} y={-40} width={48} height={40} rx={12} fill="#5c6068" />
        <rect x={4} y={-40} width={48} height={40} rx={12} fill="#5c6068" />
        {/* left arm, hanging */}
        <rect x={-92} y={-292} width={34} height={128} rx={16} fill="url(#nar-suit)" transform="rotate(8 -75 -290)" />
        <circle cx={-82} cy={-160} r={17} fill="#d9dce0" />
        {/* torso */}
        <rect x={-68} y={-310} width={136} height={175} rx={40} fill="url(#nar-suit)" />
        {/* right arm: hangs, or comes up to shade the visor */}
        <g transform={`rotate(${armAng} 70 -290)`}>
          <rect x={56} y={-292} width={34} height={128} rx={16} fill="url(#nar-suit)" />
          <circle cx={74} cy={-160} r={17} fill="#d9dce0" />
        </g>
        {/* helmet (back of it) - turns a little as he looks about */}
        <circle cx={look} cy={-352} r={58} fill="url(#nar-helm)" />
        <path d={`M ${look - 46} -330 Q ${look} -306 ${look + 46} -330`} stroke="#9aa0a8" strokeWidth={5} fill="none" />
        {/* backpack: life support, panels, a blinking light */}
        <rect x={-58} y={-318} width={116} height={150} rx={16} fill="#d4d7db" stroke="#9da2a9" strokeWidth={3} />
        <rect x={-40} y={-300} width={80} height={36} rx={6} fill="#b9bdc3" />
        <rect x={-40} y={-254} width={36} height={60} rx={6} fill="#c3c7cc" />
        <rect x={4} y={-254} width={36} height={60} rx={6} fill="#c3c7cc" />
        <circle cx={30} cy={-282} r={6} fill={blink ? '#ff4040' : '#7a2a2a'} />
        <rect x={-14} y={-176} width={28} height={10} rx={4} fill="#8f949b" />
      </g>
    </svg>
  )
}
