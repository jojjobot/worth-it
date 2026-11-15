/**
 * DEFEAT video (src/lib/defeat.ts decides everything; this only draws it): "What Can DEFEAT A BLACK HOLE?".
 * Candidates = textured planets / recoloured stars on one orthographic canvas in screen pixels (like Planets3D),
 * frozen in grey with a red stamp; the threat + the answer = the size videos' black hole shader with its lensed sky.
 */
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { AbsoluteFill, Img, useCurrentFrame } from 'remotion'
import { ThreeCanvas } from '@remotion/three'
import {
  ANSWER, ANSWER_LOOK, CANDIDATES, DEFEAT_FPS, DEFEAT_H, DEFEAT_W, NAME_FROM, STAMP, THREAT_LOOK, TITLE,
  barOn, candidateAt, flashAt, shotAt, viewAt, type Candidate, type Words,
} from '../lib/defeat'
import { HOLE, hexRgb, type HoleLook } from '../lib/blackholes'
import { makeHoleMaterial, setHoleFrame } from './blackHoleShader'
import { makeStarMaterial, setStarFrame } from './starShader'
import { starCharacter, starLook, starVariety } from '../lib/stars'
import { DrawNow, useTextures } from './Planets3D'

export type DefeatProps = { engine: string }

const tex = (engine: string, f: string) => `${engine}/api/textures/file/${encodeURIComponent(f)}`
const IMPACT = 'Impact, "Anton", "Arial Narrow Bold", sans-serif'
const SANS = '"Segoe UI", "Helvetica Neue", Arial, sans-serif'
const CX = DEFEAT_W / 2, CY = DEFEAT_H / 2

/** On-screen radius of each candidate (px) - big close-ups like theirs; Saturn smaller so its rings fit. */
const radiusOf = (c: Candidate) => (c.kind === 'neutron' ? 120 : c.kind === 'planet' && c.ring ? 225 : 410)

const RING = { inner: 1.24, outer: 2.27 }
function ringGeometry() {
  const g = new THREE.RingGeometry(RING.inner, RING.outer, 256, 1)
  const pos = g.attributes.position, uv = g.attributes.uv, v = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i); uv.setXY(i, (v.length() - RING.inner) / (RING.outer - RING.inner), 0.5) }
  return g
}

function CandidateBody({ engine }: { engine: string }) {
  const frame = useCurrentFrame()
  const c = candidateAt(frame)
  const i = c.shot.cand!
  const cand = CANDIDATES[i]
  const urls = useMemo(() => {
    const u: Record<string, string> = { sun: tex(engine, 'sun.jpg') }
    CANDIDATES.forEach((x, k) => { if (x.kind === 'planet') { u['p' + k] = tex(engine, x.texture); if (x.ring) u['r' + k] = tex(engine, x.ring) } })
    return u
  }, [engine])
  const { maps, version, drawn } = useTextures(Object.values(urls))
  const sun = maps.get(urls.sun) ?? null
  const planetMats = useMemo(() => CANDIDATES.map((x, k) => (x.kind === 'planet' ? new THREE.MeshStandardMaterial({ map: maps.get(urls['p' + k]) ?? undefined, roughness: 1, metalness: 0 }) : null)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [version])
  const ringMat = useMemo(() => {
    const k = CANDIDATES.findIndex((x) => x.kind === 'planet' && x.ring)
    const map = maps.get(urls['r' + k]) ?? null
    return new THREE.MeshStandardMaterial({ map: map ?? undefined, transparent: true, side: THREE.DoubleSide, roughness: 1, emissive: new THREE.Color(0.25, 0.22, 0.18), emissiveMap: map ?? undefined, depthWrite: false })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version])
  const starMats = useMemo(() => CANDIDATES.map((x, k) => {
    if (x.kind === 'planet') return null
    const kelvin = x.kind === 'star' ? x.kelvin : 40000
    const kk = x.kind === 'star' ? x.k : 3
    const seed = 31 * (k + 1)
    return makeStarMaterial(starLook(kelvin, kk, x.kind === 'star' ? x.colour : null), starVariety(seed), starCharacter(kk, seed), seed, sun)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [version])
  const ringGeo = useMemo(ringGeometry, [])
  useEffect(() => () => { planetMats.forEach((m) => m?.dispose()); starMats.forEach((m) => m?.dispose()); ringMat.dispose() }, [planetMats, starMats, ringMat])

  const t = c.seconds
  const push = 1 + 0.05 * t // a slow push-in, like a camera creeping closer
  const R = radiusOf(cand) * push
  const turn = t * (2 * Math.PI / 9) + i * 1.7
  let body: React.ReactNode = null
  if (cand.kind === 'planet') {
    body = (
      <group rotation={[0, 0, (cand.tilt * Math.PI) / 180]} scale={[R, R, R]}>
        <mesh material={planetMats[i]!} rotation={[0, turn, 0]}><sphereGeometry args={[1, 96, 96]} /></mesh>
        {cand.ring && <mesh material={ringMat} geometry={ringGeo} rotation={[-Math.PI / 2 + 0.42, 0, 0]} />}
      </group>
    )
  } else {
    const m = starMats[i]!
    setStarFrame(m, t, false)
    body = <mesh material={m} scale={[R, R, R]} rotation={[0.2, turn * 0.6, 0]}><sphereGeometry args={[1, 96, 96]} /></mesh>
  }
  return (
    <>
      <ambientLight intensity={0.07} />
      <directionalLight position={[-0.7, 0.5, 1.25]} intensity={3} />
      <group position={[0, 0, 0]}>{body}</group>
      <DrawNow version={version} onDrawn={drawn} />
    </>
  )
}

const lookOf = (l: { inner: string; mid: string; outer: string }, jets: number, seed: number): HoleLook => ({
  inner: hexRgb(l.inner)!, mid: hexRgb(l.mid)!, outer: hexRgb(l.outer)!,
  tilt: 75, roll: 0, disc: HOLE.disc, doppler: HOLE.doppler, bright: HOLE.bright, spin: 1, jets, seed,
})

function Hole() {
  const frame = useCurrentFrame()
  const v = viewAt(frame)
  const mats = useMemo(() => [lookOf(THREAT_LOOK, 0.5, 211), lookOf(ANSWER_LOOK, 1, 618)].map((l) => {
    const m = makeHoleMaterial(l)
    m.uniforms.uSky.value = 1
    m.uniforms.uDetail.value = 1
    return m
  }), [])
  useEffect(() => () => mats.forEach((m) => m.dispose()), [mats])
  const m = mats[v.shot.what === 'answer' ? 1 : 0]
  const half = 2600
  setHoleFrame(m, frame / DEFEAT_FPS, v.r, half)
  m.uniforms.uTilt.value = (v.tilt * Math.PI) / 180
  m.uniforms.uRoll.value = (v.roll * Math.PI) / 180
  return (
    <mesh position={[v.cx - CX, CY - v.cy, 0]} material={m}>
      <planeGeometry args={[2 * half, 2 * half]} />
    </mesh>
  )
}

/** A star's glow behind the canvas (the canvas is see-through round the ball). */
function Glow({ cand, R }: { cand: Candidate; R: number }) {
  const g = cand.kind === 'star' ? cand.glow : '#8fd8ff'
  const reach = cand.kind === 'neutron' ? 5.5 : 1.7
  return <div style={{ position: 'absolute', inset: 0, background: `radial-gradient(circle at ${CX}px ${CY}px, ${g} ${R * 0.95}px, ${g}77 ${R * 1.02}px, ${g}33 ${R * 1.2}px, ${g}11 ${R * reach * 0.7}px, transparent ${R * reach}px)` }} />
}

/** The neutron star's two lighthouse beams, sweeping round. */
function Beams({ seconds }: { seconds: number }) {
  const a = -35 + seconds * 40
  return (
    <div style={{ position: 'absolute', left: CX - 45, top: CY - 1100, width: 90, height: 2200, transform: `rotate(${a}deg)`, mixBlendMode: 'screen',
      background: 'linear-gradient(to bottom, transparent 0%, rgba(150,220,255,0.15) 15%, rgba(200,240,255,0.85) 46%, rgba(255,255,255,1) 50%, rgba(200,240,255,0.85) 54%, rgba(150,220,255,0.15) 85%, transparent 100%)',
      WebkitMaskImage: 'linear-gradient(to right, transparent, #000 35%, #000 65%, transparent)', maskImage: 'linear-gradient(to right, transparent, #000 35%, #000 65%, transparent)' }} />
  )
}

function Bar() {
  return (
    <div style={{ position: 'absolute', left: 0, top: 0, width: DEFEAT_W, height: 88, background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 5 }}>
      <span style={{ fontFamily: IMPACT, fontSize: 56, color: '#000', letterSpacing: '0.01em' }}>{TITLE.before}{TITLE.key}{TITLE.after}</span>
    </div>
  )
}

/** The grey freeze's band and the red stamp, popping in. */
function Stamp({ since }: { since: number }) {
  const s = 1 + 0.25 * Math.max(0, 1 - since / 3)
  return (
    <>
      <div style={{ position: 'absolute', left: 0, right: 0, top: CY - 115, height: 230, background: 'linear-gradient(to bottom, rgba(0,0,0,0) 0%, rgba(0,0,0,0.72) 14%, rgba(0,0,0,0.78) 50%, rgba(0,0,0,0.72) 86%, rgba(0,0,0,0) 100%)' }} />
      <div style={{ position: 'absolute', left: 0, right: 0, top: CY - 80, textAlign: 'center', fontFamily: IMPACT, fontSize: 138, lineHeight: '160px', color: '#e8170f', letterSpacing: '0.02em',
        WebkitTextStroke: '5px #3d0000', paintOrder: 'stroke fill', textShadow: '0 4px 10px rgba(0,0,0,0.7)', transform: `scale(${s})` }}>{STAMP}</div>
    </>
  )
}

/** The threat's words: a small glowing line written one word at a time, then the big phrase. */
function Quote({ w, frame }: { w: Words; frame: number }) {
  const shown = Math.max(0, Math.min(w.small.length, Math.floor((frame - w.from) / 6) + 1))
  const big = frame >= w.bigFrom
  const pop = big ? 1 + 0.18 * Math.max(0, 1 - (frame - w.bigFrom) / 4) : 1
  return (
    <div style={{ position: 'absolute', left: 40, right: 40, top: DEFEAT_H * 0.66, textAlign: 'center', zIndex: 4 }}>
      {frame >= w.from && (
        <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 40, color: '#fff', textShadow: '0 0 10px rgba(255,255,255,0.85), 0 0 26px rgba(255,255,255,0.45), 0 2px 4px rgba(0,0,0,0.8)' }}>
          {w.small.slice(0, shown).join(' ')}
        </div>
      )}
      {big && (
        <div style={{ marginTop: 6, fontFamily: IMPACT, fontSize: 92, lineHeight: 1.1, transform: `scale(${pop})`, filter: `drop-shadow(0 0 14px ${w.bigColours[1]}) drop-shadow(0 0 30px ${w.bigColours[1]}88)` }}>
          <span style={{ backgroundImage: `linear-gradient(to bottom, ${w.bigColours[0]} 30%, ${w.bigColours[1]})`, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }}>{w.big}</span>
        </div>
      )}
    </div>
  )
}

function NameCard() {
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: DEFEAT_H * 0.7, textAlign: 'center', zIndex: 4 }}>
      <div style={{ fontFamily: IMPACT, fontSize: 132, lineHeight: 1, color: '#fff', filter: 'drop-shadow(0 0 16px #4fe3ff) drop-shadow(0 0 34px #4fe3ff99)' }}>{ANSWER.name}</div>
      <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 42, color: '#fff', marginTop: 8, letterSpacing: '0.06em', textShadow: '0 0 12px rgba(120,230,255,0.9), 0 2px 4px rgba(0,0,0,0.8)' }}>{ANSWER.line}</div>
    </div>
  )
}

export function DefeatScene({ engine }: DefeatProps) {
  const frame = useCurrentFrame()
  const s = shotAt(frame)
  const flash = flashAt(frame)
  const isCand = s.what === 'cand'
  const c = isCand ? candidateAt(frame) : null
  const cand = isCand ? CANDIDATES[s.cand!] : null
  const R = cand ? radiusOf(cand) * (1 + 0.05 * c!.seconds) : 0
  const grade = isCand ? (c!.stamped ? 'grayscale(1) brightness(0.8) contrast(1.15)' : 'saturate(1.15) contrast(1.05)') : s.what === 'answer' ? s.grade || 'none' : 'saturate(1.2)'
  return (
    <AbsoluteFill style={{ background: '#000', overflow: 'hidden' }}>
      <div style={{ position: 'absolute', inset: 0, filter: grade }}>
        {isCand && (
          <Img src={tex(engine, 'stars.jpg')} style={{ position: 'absolute', left: -200 - 60 * s.cand!, top: -150 - 40 * (s.cand! % 3), width: DEFEAT_W + 500, height: DEFEAT_H + 400, objectFit: 'cover',
            filter: 'brightness(1.8) contrast(1.2)', transform: `scale(${1 + 0.02 * c!.seconds})` }} />
        )}
        {cand && cand.kind !== 'planet' && <Glow cand={cand} R={R} />}
        <ThreeCanvas width={DEFEAT_W} height={DEFEAT_H} orthographic flat
          camera={{ position: [0, 0, 1500], near: 0.1, far: 4000, zoom: 1 }}
          style={{ position: 'absolute', left: 0, top: 0 }}>
          {isCand ? <CandidateBody engine={engine} /> : <Hole />}
        </ThreeCanvas>
        {cand?.kind === 'neutron' && <Beams seconds={c!.seconds} />}
      </div>
      {cand && (
        <div style={{ position: 'absolute', left: 0, right: 0, top: DEFEAT_H * 0.82, textAlign: 'center', fontFamily: IMPACT, fontSize: 64, color: '#fff', WebkitTextStroke: '6px #000', paintOrder: 'stroke fill', zIndex: 4 }}>{cand.name}</div>
      )}
      {c?.stamped && <Stamp since={c.sinceStamp} />}
      {s.words && frame < NAME_FROM && <Quote w={s.words} frame={frame} />}
      {s.what === 'answer' && frame >= NAME_FROM && <NameCard />}
      {barOn(frame) && <Bar />}
      {flash > 0 && <AbsoluteFill style={{ background: '#fff', opacity: flash, zIndex: 6 }} />}
    </AbsoluteFill>
  )
}
