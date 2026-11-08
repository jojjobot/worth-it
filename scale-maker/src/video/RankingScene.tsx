/**
 * RANKING video (src/lib/ranking.ts decides everything; this only draws it): one black hole per shot, traced by the
 * same shader as the size videos, seen from the shot's angle over a star sky that turns and shifts with the camera;
 * the title / entry writing in Impact with a black edge, as in the copied Short; a white flash on the block starts.
 */
import { useEffect, useMemo } from 'react'
import { AbsoluteFill, Img, useCurrentFrame } from 'remotion'
import { ThreeCanvas } from '@remotion/three'
import { ENTRIES, RANK_FPS, RANK_SIZE, TEXT, flashAt, viewAt, type Word } from '../lib/ranking'
import { HOLE, hexRgb, type HoleLook } from '../lib/blackholes'
import { makeHoleMaterial, setHoleFrame } from './blackHoleShader'

export type RankingProps = { engine: string }

const FONT = 'Impact, "Anton", "Arial Narrow Bold", sans-serif'
/** A hard black edge like theirs: the stroke painted under the fill, plus a soft drop. */
const edge = (px: number): React.CSSProperties => ({
  WebkitTextStroke: `${px}px #000`,
  paintOrder: 'stroke fill',
  textShadow: '0 3px 6px rgba(0,0,0,0.6)',
})

const lookOf = (i: number): HoleLook => {
  const e = ENTRIES[i]
  return {
    inner: hexRgb(e.inner)!, mid: hexRgb(e.mid)!, outer: hexRgb(e.outer)!,
    tilt: 75, roll: 0, disc: HOLE.disc, doppler: HOLE.doppler, bright: HOLE.bright,
    spin: e.spin, jets: e.jets, seed: 97 * (i + 1),
  }
}

function Hole({ frame }: { frame: number }) {
  const v = viewAt(frame)
  const materials = useMemo(() => ENTRIES.map((_, i) => makeHoleMaterial(lookOf(i))), [])
  useEffect(() => () => materials.forEach((m) => m.dispose()), [materials])
  const m = materials[v.shot.hole]
  const half = 2600
  setHoleFrame(m, frame / RANK_FPS + v.shot.hole * 3.1, v.r, half)
  m.uniforms.uTilt.value = (v.tilt * Math.PI) / 180
  m.uniforms.uRoll.value = (v.roll * Math.PI) / 180
  return (
    <mesh position={[v.cx - RANK_SIZE / 2, RANK_SIZE / 2 - v.cy, 0]} material={m}>
      <planeGeometry args={[2 * half, 2 * half]} />
    </mesh>
  )
}

function Lines({ words, size, top, pitch }: { words: Word[][]; size: number; top: number; pitch: number }) {
  return (
    <>
      {words.map((line, i) => (
        <div key={i} style={{ position: 'absolute', left: 0, right: 0, top: top + i * pitch - size * 0.6, textAlign: 'center', fontFamily: FONT, fontSize: size, lineHeight: 1.2, color: '#fff', ...edge(size * 0.14) }}>
          {line.map((w, k) => (
            <span key={k} style={{ color: w.colour ?? '#fff' }}>{(k ? ' ' : '') + w.text}</span>
          ))}
        </div>
      ))}
    </>
  )
}

export function RankingScene({ engine }: RankingProps) {
  const frame = useCurrentFrame()
  const v = viewAt(frame)
  const s = v.shot
  const flash = flashAt(frame)
  // The sky moves with the camera: turned by the roll, shifted by the framing, a touch bigger when close.
  const sky = `translate(${(v.cx - RANK_SIZE / 2) * 0.15}px, ${(v.cy - RANK_SIZE / 2) * 0.15}px) rotate(${v.roll * 0.5 + s.from * 0.37}deg) scale(${1.6 + 0.15 * v.zoom})`
  return (
    <AbsoluteFill style={{ background: '#000', overflow: 'hidden' }}>
      <Img src={`${engine}/api/textures/file/${encodeURIComponent('stars.jpg')}`}
        style={{ position: 'absolute', left: 0, top: 0, width: RANK_SIZE, height: RANK_SIZE, objectFit: 'cover', transform: sky, opacity: 0.55 }} />
      <ThreeCanvas width={RANK_SIZE} height={RANK_SIZE} orthographic flat
        camera={{ position: [0, 0, 1000], near: 0.1, far: 3000, zoom: 1 }}
        style={{ position: 'absolute', left: 0, top: 0 }}>
        <Hole frame={frame} />
      </ThreeCanvas>
      {s.text.kind === 'title' ? (
        <Lines words={s.text.words} size={TEXT.titleSize} top={TEXT.titleTop} pitch={TEXT.titlePitch} />
      ) : (
        <>
          <Lines words={[[{ text: `${ENTRIES[s.text.entry].rank}. ${ENTRIES[s.text.entry].name}` }]]} size={TEXT.nameSize} top={TEXT.nameY} pitch={0} />
          {frame >= s.text.lineFrom && (
            <Lines words={[[{ text: ENTRIES[s.text.entry].line, colour: ENTRIES[s.text.entry].text }]]} size={TEXT.lineSize} top={TEXT.lineY} pitch={0} />
          )}
        </>
      )}
      {flash > 0 && <AbsoluteFill style={{ background: '#fff', opacity: flash }} />}
    </AbsoluteFill>
  )
}
