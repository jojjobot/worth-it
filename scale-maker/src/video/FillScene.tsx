/**
 * FILL video (src/lib/fill.ts decides everything; this only draws it): the container as a real sphere cut by a
 * clipping plane (the slice, the dish, the shell growing back with the pile, closing), the balls as ONE instanced
 * mesh, the white bar, the name / question / counter / fact.
 */
import { useEffect, useMemo } from 'react'
import { AbsoluteFill, Img, useCurrentFrame } from 'remotion'
import { ThreeCanvas } from '@remotion/three'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { HEIGHT, WIDTH } from '../lib/layout'
import {
  FILL_FPS, ballAt, counterAt, fillStory, formatCount, pileOf, popAt, setFillStory, shellAt, stepAt, textAt, DISH,
  type FillStory,
} from '../lib/fill'
import { DrawNow, useTextures } from './Planets3D'

export type FillProps = { engine: string; story: FillStory }

const FONT = '"Montserrat", "Arial Black", "Segoe UI Black", sans-serif'
const tex = (engine: string, f: string) => `${engine}/api/textures/file/${encodeURIComponent(f)}`

/** Camera: a little above, the container 70% of the width, its centre 43% down the frame. */
const CAM = { fov: 30, dist: 9.5, elevation: 20, lookY: -0.36 }
/** Container's centre on screen (px) and radius (px) at full size - for the glow behind it. */
const SCREEN = { x: WIDTH / 2, y: HEIGHT * 0.43, r: WIDTH * 0.35 }
const LAYOUT = { barTop: 300, barH: 104, barFont: 50, textY: 1330, counterFont: 112, nameFont: 96, questionFont: 54, factY: 1450, factFont: 40 }

function CameraRig({ push }: { push: number }) {
  const { camera, gl } = useThree()
  gl.localClippingEnabled = true
  const e = (CAM.elevation * Math.PI) / 180
  const d = CAM.dist / push
  camera.position.set(0, Math.sin(e) * d + CAM.lookY, Math.cos(e) * d)
  camera.lookAt(0, CAM.lookY, 0)
  return null
}

const colourOf = (hex?: string) => new THREE.Color(hex ?? '#ffffff')

function Container({ i, t, maps, urls }: { i: number; t: number; maps: Map<string, THREE.Texture | null>; urls: Record<string, string> }) {
  const st = fillStory().steps[i]
  const map = maps.get(urls[st.texture]) ?? null
  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, -1, 0), 1), [])
  const [outside, inside] = useMemo(() => {
    const glow = !!st.glow
    const make = (side: THREE.Side, shade: number) => {
      const c = colourOf(st.tint).multiplyScalar(shade)
      return glow
        ? new THREE.MeshBasicMaterial({ map: map ?? undefined, color: c, side, clippingPlanes: [plane] })
        : new THREE.MeshStandardMaterial({ map: map ?? undefined, color: c, side, roughness: 0.85, metalness: 0, clippingPlanes: [plane] })
    }
    return [make(THREE.FrontSide, 1), make(THREE.BackSide, glow ? 0.8 : 0.72)]
  }, [map, st.glow, st.tint, plane])
  useEffect(() => () => { outside.dispose(); inside.dispose() }, [outside, inside])
  const s = popAt(t)
  plane.constant = shellAt(i, t) * s // the plane is in world units; the container is scaled by s
  if (!map) return null
  return (
    <group scale={s} rotation={[0.18, t * 0.25 + i * 1.7, 0]}>
      <mesh material={outside}><sphereGeometry args={[1, 96, 64]} /></mesh>
      <mesh material={inside}><sphereGeometry args={[1, 96, 64]} /></mesh>
    </group>
  )
}

const dummy = new THREE.Object3D()

function Balls({ i, t, maps, urls }: { i: number; t: number; maps: Map<string, THREE.Texture | null>; urls: Record<string, string> }) {
  const st = fillStory().steps[i]
  const pile = pileOf(i)
  const map = maps.get(urls[st.fillerTexture]) ?? null
  const mesh = useMemo(() => {
    const seg = pile.drawn > 1200 ? [14, 10] : [28, 20]
    const geo = new THREE.SphereGeometry(pile.r, seg[0], seg[1])
    const mat = st.fillerGlow
      ? new THREE.MeshBasicMaterial({ map: map ?? undefined, color: colourOf(st.fillerTint) })
      : new THREE.MeshStandardMaterial({ map: map ?? undefined, color: colourOf(st.fillerTint), roughness: 0.6 })
    const m = new THREE.InstancedMesh(geo, mat, pile.drawn)
    m.frustumCulled = false
    return m
  }, [pile, map, st.fillerGlow, st.fillerTint])
  useEffect(() => () => { mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose() }, [mesh])
  pile.balls.forEach((b, k) => {
    const p = ballAt(b, t, pile.r)
    if (!p) dummy.scale.setScalar(0)
    else { dummy.scale.setScalar(p.grow); dummy.position.set(p.x, p.y, p.z); dummy.rotation.set(b.ax, b.ay + p.turn, 0) }
    if (!p) dummy.position.set(0, 0, 0)
    dummy.updateMatrix()
    mesh.setMatrixAt(k, dummy.matrix)
  })
  mesh.instanceMatrix.needsUpdate = true
  if (!map) return null
  return <group scale={popAt(t)}><primitive object={mesh} /></group>
}

function World({ i, t, engine }: { i: number; t: number; engine: string }) {
  const story = fillStory()
  const urls = useMemo(() => {
    const files = new Set<string>()
    for (const st of story.steps) { files.add(st.texture); files.add(st.fillerTexture) }
    return Object.fromEntries([...files].map((f) => [f, tex(engine, f)]))
  }, [story, engine])
  const { maps, version, drawn } = useTextures(Object.values(urls))
  const local = stepAt(t).local
  return (
    <>
      <CameraRig push={1 + local * 0.006} />
      <ambientLight intensity={1.05} />
      <directionalLight position={[-3, 5, 9]} intensity={2.3} />
      <Container key={`c${i}`} i={i} t={local} maps={maps} urls={urls} />
      <Balls key={`b${i}`} i={i} t={local} maps={maps} urls={urls} />
      <DrawNow version={version} onDrawn={drawn} />
    </>
  )
}

const shadow = '0 4px 14px rgba(0,0,0,0.85), 0 0 3px rgba(0,0,0,0.9)'

function Writing({ i, t }: { i: number; t: number }) {
  const st = fillStory().steps[i]
  const w = textAt(i, t)
  // Sized for the FINAL number, so the writing does not shrink as it counts; one line, inside the frame.
  const counterSize = Math.min(LAYOUT.counterFont, 980 / (0.66 * `${formatCount(st.count)} ${st.filler}`.length))
  const line = (y: number, size: number, opacity: number, text: string, colour = '#fff', weight = 900) => opacity > 0.001 && (
    <div style={{ position: 'absolute', left: 50, right: 50, whiteSpace: size >= 80 ? 'nowrap' : 'normal', top: y - size * 0.6, textAlign: 'center', fontFamily: FONT, fontWeight: weight, fontSize: size, lineHeight: 1.2, color: colour, opacity, textShadow: shadow, transform: `translateY(${(1 - opacity) * 18}px)` }}>{text}</div>
  )
  return (
    <>
      {line(LAYOUT.textY, LAYOUT.nameFont, w.name, st.container.toUpperCase())}
      {line(LAYOUT.textY, LAYOUT.questionFont, w.question, `How many ${st.filler} fit inside?`, '#fff', 800)}
      {line(LAYOUT.textY, counterSize, w.counter, `${formatCount(counterAt(i, t))} ${st.filler}`)}
      {line(LAYOUT.factY, LAYOUT.factFont, w.fact, st.fact, '#ffd84a', 700)}
    </>
  )
}

export function FillScene({ engine, story }: FillProps) {
  setFillStory(story)
  const frame = useCurrentFrame()
  const t = frame / FILL_FPS
  const { i, step, local } = stepAt(t)
  const shell = Math.max(0, Math.min(1, (shellAt(i, local) - DISH) / (1.05 - DISH)))
  const s = popAt(local)
  return (
    <AbsoluteFill style={{ background: '#000', overflow: 'hidden' }}>
      <Img src={tex(engine, 'stars.jpg')} style={{ position: 'absolute', left: -200 - t * 4, top: -100, width: WIDTH + 600, height: HEIGHT + 200, objectFit: 'cover', filter: 'brightness(1.9) contrast(1.2)' }} />
      {step.glow && (
        <div style={{ position: 'absolute', left: SCREEN.x - SCREEN.r * 2.2 * s, top: SCREEN.y - SCREEN.r * 2.2 * s, width: SCREEN.r * 4.4 * s, height: SCREEN.r * 4.4 * s, borderRadius: '50%',
          background: `radial-gradient(circle, ${step.glow} 0%, ${step.glow}cc 30%, ${step.glow}44 46%, transparent 68%)`, opacity: 0.35 + 0.65 * shell }} />
      )}
      <ThreeCanvas width={WIDTH} height={HEIGHT} flat camera={{ fov: CAM.fov, near: 0.1, far: 100, position: [0, 3, 9] }} style={{ position: 'absolute', left: 0, top: 0 }}>
        <World i={i} t={t} engine={engine} />
      </ThreeCanvas>
      <div style={{ position: 'absolute', left: 0, right: 0, top: LAYOUT.barTop, height: LAYOUT.barH, background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: FONT, fontWeight: 900, fontSize: LAYOUT.barFont, color: '#0b0d12', letterSpacing: '0.02em' }}>
        {story.bar}
      </div>
      <Writing i={i} t={local} />
    </AbsoluteFill>
  )
}
