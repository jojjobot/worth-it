/**
 * The HILL scene of the magnitude video (2026-11-03, the user: "for the first few, the ones that don't do much damage,
 * put our little guy on a hill and in front of him he sees a city - up to the point where the meteors are too strong to
 * watch from there; in the first shot when it zooms in we should see our character and then go into a first person view").
 * 2.8 - 4.8 s: the camera comes down out of the sky to just behind his shoulder (he is the SVG Narrator, drawn big
 * over the picture); 4.8 - 5.6 s: into his eyes; then his view: the shooting star, the car-sized one, Chelyabinsk
 * (glass), Tunguska (trees down, weak buildings tip), and Apophis on the horizon, whose front flattens the city -
 * then the video cuts to space. Units km; he stands at the origin on top of a mound, looking along -z.
 */
import { useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { add, mul, norm, rng, sub, type Vec } from '../lib/impact'
import { STEPS } from '../lib/magnitude'
import { makeDebrisMaterial } from './ImpactScene'
import { Fireball, makeGroundMaterial, makeSkyMaterial, Streak, windowTexture } from './GroundScene'

const sm = (e0: number, e1: number, x: number) => { const u = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return u * u * (3 - 2 * u) }

export const HILL_TOP = 0.119
/** Where each of the first five goes off, as seen from the hill (km): high air bursts, then Apophis on the horizon. */
const BLASTS: Vec[] = [[-12, 35, -60], [-8, 22, -45], [7, 13, -45], [-6, 8, -20], [5, 0, -55]]
const FLASH_SIZE = [0.12, 0.5, 1, 1.3, 1.7]
const FLASH_FADE = [8, 4, 3.2, 2.5, 1.5]
/** The blast front sweeping in from the far side of the city towards the hill (its z, km) for steps 2, 3, 4. */
export const frontOf = (k: number, a: number) => (k === 2 ? -3.6 + (a - 0.5) * 2.2 : k === 3 ? -3.6 + (a - 0.4) * 3.0 : -3.6 + (a - 0.9) * 2.6)

/** The hill under him: a smooth mound centred at (0, 0.25) km, 0.119 km high at his feet. */
export function hillHeight(x: number, z: number) {
  const u = Math.hypot(x / 0.8, (z - 0.25) / 0.8)
  return u >= 1 ? 0 : 0.125 * Math.sqrt(1 - u * u)
}

function City({ t }: { t: number }) {
  const tex = useMemo(() => windowTexture(), [])
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, emissive: new THREE.Color(1, 0.95, 0.8), emissiveMap: tex, emissiveIntensity: 0.12 }), [tex])
  const box = useMemo(() => new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), [])
  const blocks = useMemo(() => {
    const r = rng(21), out: { x: number; z: number; w: number; d: number; h: number; weak: number; tilt: number }[] = []
    for (let z = -0.75; z > -3.3; z -= 0.09) for (let x = -1.4; x < 1.4; x += 0.085) if (r() < 0.62) out.push({ x: x + r() * 0.02, z: z + r() * 0.02, w: 0.035 + r() * 0.03, d: 0.035 + r() * 0.03, h: 0.02 + Math.pow(r(), 2.2) * 0.11, weak: r(), tilt: r() - 0.5 })
    return out
  }, [])
  const mesh = useMemo(() => { const m = new THREE.InstancedMesh(box, mat, blocks.length); m.frustumCulled = false; return m }, [box, mat, blocks.length])
  const a2 = t - STEPS[2].t, a3 = t - STEPS[3].t, a4 = t - STEPS[4].t
  const f2 = frontOf(2, a2), f3 = frontOf(3, a3), f4 = frontOf(4, a4)
  const o = new THREE.Object3D()
  blocks.forEach((b, i) => {
    const hit2 = a2 > 0.5 && b.z < f2, hit3 = a3 > 0.4 && b.z < f3, hit4 = a4 > 0.9 && b.z < f4
    const since3 = hit3 ? Math.min(1, (f3 - b.z) / 0.5) : 0
    const since4 = hit4 ? Math.min(1, (f4 - b.z) / 0.35) : 0
    // Shaking as each front passes; Tunguska tips the weak ones and knocks some down; Apophis flattens everything.
    const j = (hit2 ? Math.max(0, 1 - (f2 - b.z) / 0.4) * 0.004 : 0) + (hit3 ? (1 - since3) * 0.008 : 0) + (hit4 ? (1 - since4) * 0.012 : 0)
    const tilt = (b.weak < 0.45 ? since3 * 0.2 : since3 * 0.05) + since4 * 0.7
    const squash = (b.weak < 0.25 ? 1 - 0.55 * since3 : 1) * (1 - 0.85 * since4)
    o.position.set(b.x + Math.sin(t * 70 + i) * j, 0, b.z + Math.cos(t * 63 + i) * j)
    o.scale.set(b.w, Math.max(0.002, b.h * squash), b.d)
    o.rotation.set(tilt * (0.6 + b.tilt), 0, tilt * b.tilt)
    o.updateMatrix()
    mesh.setMatrixAt(i, o.matrix)
  })
  mesh.instanceMatrix.needsUpdate = true
  // Glass bursting out as the Chelyabinsk and Tunguska fronts pass each building.
  const glassMat = useMemo(() => makeDebrisMaterial(), [])
  const glass = useMemo(() => new THREE.BufferGeometry(), [])
  const shards = useMemo(() => { const q = rng(9); return blocks.flatMap((b) => Array.from({ length: 16 }, () => ({ b, vx: (q() - 0.5) * 0.08, vy: 0.03 + q() * 0.07, vz: 0.05 + q() * 0.09, h: q(), s: 0.003 + q() * 0.004 }))) }, [blocks])
  const gp: number[] = [], gh: number[] = [], gs: number[] = []
  const fronts: [number, number, boolean][] = [[f2, 2.2, a2 > 0.5], [f3, 3.0, a3 > 0.4]]
  for (const [front, speed, on] of fronts) {
    if (!on) continue
    for (const s of shards) {
      if (s.b.z > front) continue
      const a = (front - s.b.z) / speed
      if (a > 1.6) continue
      const y = s.b.h * (0.2 + 0.8 * s.h) + s.vy * a - 0.125 * a * a
      if (y < 0) continue
      gp.push(s.b.x + s.vx * a, y, s.b.z + s.b.d / 2 + s.vz * a); gh.push(0.95); gs.push(s.s)
    }
  }
  if (gp.length) {
    glass.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3))
    glass.setAttribute('aHeat', new THREE.Float32BufferAttribute(gh, 1))
    glass.setAttribute('aSize', new THREE.Float32BufferAttribute(gs, 1))
    glassMat.uniforms.uScale.value = 1100
  }
  return (
    <>
      <primitive object={mesh} />
      {gp.length > 0 && <points geometry={glass} material={glassMat} frustumCulled={false} renderOrder={5} />}
      {a3 > 0.4 && f3 < 0.3 && <Fireball pos={[0, 0.05, f3 - 0.05]} size={1.4} age={1.6} cool={0.25} seed={4} fade={0.6} />}
      {a4 > 0.9 && f4 < 0.6 && <Fireball pos={[0, 0.12, f4 - 0.1]} size={3.2} age={1.8} cool={0.4} seed={5} fade={0.95} />}
    </>
  )
}

/** Trees round the city and down the hill: Tunguska lays them flat away from it, Apophis's front takes them away. */
function Trees({ t }: { t: number }) {
  const cone = useMemo(() => new THREE.ConeGeometry(0.35, 1, 6).translate(0, 0.62, 0), [])
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }), [])
  const trees = useMemo(() => {
    const r = rng(37), out: { x: number; z: number; h: number }[] = []
    while (out.length < 2400) {
      const x = (r() - 0.5) * 6, z = 0.2 - r() * 4.2
      if (Math.abs(x) < 1.45 && z < -0.7 && z > -3.35) continue // the city
      if (hillHeight(x, z) > 0.001 || Math.hypot(x, z) < 0.6) continue // nothing on his hill or right in front of him (cones filled his view)
      out.push({ x, z, h: 0.018 + r() * 0.014 })
    }
    return out
  }, [])
  const mesh = useMemo(() => { const m = new THREE.InstancedMesh(cone, mat, trees.length); m.frustumCulled = false; return m }, [cone, mat, trees.length])
  const green = new THREE.Color(0x1f3a1c), dead = new THREE.Color(0x4a3a24)
  const a3 = t - STEPS[3].t, a4 = t - STEPS[4].t
  const gz = BLASTS[3]
  const reach = Math.hypot(gz[0], gz[2]) - 4.2 + Math.max(0, a3 - 0.4) * 3.0 // the Tunguska front, out from ground zero
  const f4 = frontOf(4, a4)
  const o = new THREE.Object3D()
  trees.forEach((tr, i) => {
    const dx = tr.x - gz[0], dz = tr.z - gz[2], d = Math.hypot(dx, dz)
    const fall = a3 > 0.4 ? Math.min(1, Math.max(0, (reach - d) / 0.3)) : 0
    const gone = a4 > 0.9 && tr.z < f4 ? Math.min(1, (f4 - tr.z) / 0.3) : 0
    o.position.set(tr.x, hillHeight(tr.x, tr.z), tr.z)
    o.quaternion.setFromAxisAngle(new THREE.Vector3(dz / d, 0, -dx / d), (Math.PI / 2) * 0.97 * (1 - Math.pow(1 - fall, 3)))
    o.scale.setScalar(tr.h * (1 - gone) + 1e-6)
    o.updateMatrix()
    mesh.setMatrixAt(i, o.matrix)
    mesh.setColorAt(i, green.clone().lerp(dead, Math.max(fall, gone)))
  })
  mesh.instanceMatrix.needsUpdate = true
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  return <primitive object={mesh} />
}

export function HillView({ t }: { t: number }) {
  const { camera } = useThree()
  const sky = useMemo(() => makeSkyMaterial(), [])
  const ground = useMemo(() => makeGroundMaterial(false), [])
  const hill = useMemo(() => makeGroundMaterial(false), [])
  const ages = [0, 1, 2, 3, 4].map((k) => t - STEPS[k].t)
  // Camera: down out of the sky to just behind his shoulder (2.8 - 4.8 s), then into his eyes (4.8 - 5.6 s).
  const over: Vec = [0, HILL_TOP + 0.0032, 0.0036], eyes: Vec = [0, HILL_TOP + 0.0018, 0]
  const land = Math.min(1, Math.max(0, (t - 2.8) / 1.8)), landE = 1 - Math.pow(1 - land, 3)
  const into = Math.min(1, Math.max(0, (t - 4.8) / 0.8)), intoE = into * into * (3 - 2 * into)
  const start: Vec = [0.05, 0.55, 0.9]
  let pos: Vec = t < 4.8 ? add(start, mul(sub(over, start), landE)) : add(over, mul(sub(eyes, over), intoE))
  // The ground shakes as each front reaches the hill.
  let shake = 0
  for (const k of [2, 3, 4]) {
    const a = ages[k]
    if (frontOf(k, a) > 0 && a < 6) shake += [0, 0, 0.0004, 0.0009, 0.002][k] * Math.exp(-Math.max(0, a - (k === 2 ? 2.1 : k === 3 ? 1.6 : 2.3)) * 1.5)
  }
  pos = add(pos, [Math.sin(t * 61) * shake, Math.cos(t * 53) * shake, 0])
  const cam = camera as THREE.PerspectiveCamera
  cam.position.set(...pos)
  cam.fov = 58
  cam.near = 0.0008
  cam.far = 9000
  cam.up.set(0, 1, 0)
  cam.lookAt(0, 0.04 + (1 - landE) * 0.1, -2.6)
  cam.updateProjectionMatrix()
  cam.updateMatrixWorld()

  let flash = 0, strongest = 0
  ages.forEach((a, k) => { if (a >= 0) { const f = FLASH_SIZE[k] * Math.exp(-a * FLASH_FADE[k]); if (f > flash) { flash = f; strongest = k } } })
  const a4 = ages[4]
  const dust = sm(1.4, 2.4, a4)
  sky.uniforms.uFlash.value = flash
  sky.uniforms.uFire.value = sm(0.2, 1.2, a4) * 0.55
  sky.uniforms.uSteam.value = dust * 0.85
  ;(sky.uniforms.uFlashDir.value as THREE.Vector3).set(...norm(BLASTS[strongest]))
  for (const g of [ground, hill]) {
    g.uniforms.uFlash.value = flash
    g.uniforms.uFire.value = sm(0.6, 2, a4) * 0.6
    g.uniforms.uTime.value = t
    ;(g.uniforms.uFog.value as THREE.Color).set(0.72, 0.8, 0.88).lerp(new THREE.Color(0.55, 0.45, 0.38), dust)
  }
  return (
    <>
      <ambientLight intensity={0.35 + flash * 2} />
      <directionalLight position={[-0.4, 0.8, 0.3]} intensity={2.2} />
      <mesh material={sky} renderOrder={-1}><sphereGeometry args={[2500, 48, 24]} /></mesh>
      <mesh material={ground} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -2000]}><planeGeometry args={[8000, 8000, 1, 1]} /></mesh>
      <mesh material={hill} position={[0, 0, 0.25]} scale={[0.8, 0.125, 0.8]}><sphereGeometry args={[1, 96, 48, 0, Math.PI * 2, 0, Math.PI / 2]} /></mesh>
      <City t={t} />
      <Trees t={t} />
      {ages.map((a, k) => (k < 4
        ? <Streak key={k} age={a} to={BLASTS[k]} from={add(BLASTS[k], [-30, 22, 15])} size={[0.3, 0.4, 0.5, 0.7][k]} />
        : <Streak key={k} age={a} to={BLASTS[4]} from={add(BLASTS[4], [-40, 45, 10])} size={1.6} />))}
      {[1, 2, 3].map((k) => ages[k] >= 0 && ages[k] < 4 && <Fireball key={k} pos={BLASTS[k]} size={[0, 4, 10, 14][k] * (0.4 + 0.6 * (1 - Math.exp(-ages[k] * 3)))} age={ages[k]} cool={1.2} seed={10 + k} fade={Math.max(0, 1 - ages[k] / 3.5)} />)}
      {a4 >= 0 && <Fireball pos={[5, 2 + a4 * 7, -55]} size={18 + a4 * 26} age={a4 * 0.7} cool={3} seed={14} />}
    </>
  )
}
