/**
 * The GROUND close-ups of the magnitude video (src/lib/magnitude.ts INSERTS): what each blast does where people would
 * be. Units are km, the camera stands at the origin looking along -z. Drawn inside MagnitudeScene's canvas instead of
 * the space view while a close-up runs. Everything from the time (age = seconds since its step landed; negative =
 * the rock is still coming).
 */
import { useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { rng, norm, add, mul, sub, cross, type Vec } from '../lib/impact'
import type { Insert } from '../lib/magnitude'
import { FIRE, makeDebrisMaterial, makeFireballMaterial, makeGlowMaterial, makeTrailMaterial, NOISE, Facing } from './ImpactScene'

const sm = (e0: number, e1: number, x: number) => { const u = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return u * u * (3 - 2 * u) }

/** Sky dome: blue to pale at the horizon, pushed to white by a flash, to red by fire, to grey by steam, to dusk. */
export function makeSkyMaterial() {
  return new THREE.ShaderMaterial({
    vertexShader: /* glsl */ `varying vec3 vD; void main() { vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec3 vD; uniform float uFlash; uniform float uFire; uniform float uSteam; uniform float uDusk; uniform vec3 uFlashDir;
      void main() {
        float e = clamp(vD.y, -0.2, 1.0);
        vec3 zen = mix(vec3(0.16, 0.34, 0.68), vec3(0.04, 0.05, 0.12), uDusk);
        vec3 hor = mix(vec3(0.72, 0.8, 0.88), vec3(0.9, 0.5, 0.32), uDusk);
        vec3 c = mix(hor, zen, pow(max(e, 0.0), 0.55));
        c = mix(c, mix(vec3(0.45, 0.08, 0.03), vec3(1.0, 0.45, 0.12), smoothstep(0.25, -0.05, e)), uFire);
        c = mix(c, vec3(0.82, 0.83, 0.85), uSteam);
        float toward = pow(max(dot(vD, uFlashDir), 0.0), 6.0);
        c += vec3(1.0, 0.95, 0.85) * uFlash * (0.55 + 1.6 * toward);
        gl_FragColor = vec4(c, 1.0);
      }`,
    uniforms: { uFlash: { value: 0 }, uFire: { value: 0 }, uSteam: { value: 0 }, uDusk: { value: 0 }, uFlashDir: { value: new THREE.Vector3(0, 0.3, -1).normalize() } },
    side: THREE.BackSide, depthWrite: false,
  })
}

/** Ground: grass and dirt from noise (or SEA), faded into the horizon colour with distance; scorched/lit by fire. */
export function makeGroundMaterial(sea: boolean) {
  return new THREE.ShaderMaterial({
    vertexShader: /* glsl */ `varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      varying vec3 vW; uniform float uFlash; uniform float uFire; uniform float uSteam; uniform float uTime; uniform vec3 uFog;
      ${NOISE}
      ${FIRE}
      void main() {
        vec2 p = vW.xz;
        float d = length(p);
        vec3 c;
        ${sea ? `
        float w = fbm(vec3(p * 1.8 + vec2(uTime * 0.25, uTime * 0.1), uTime * 0.3));
        c = mix(vec3(0.03, 0.12, 0.22), vec3(0.12, 0.3, 0.42), w);
        float bub = smoothstep(0.55, 0.8, fbm(vec3(p * 9.0, uTime * 2.0)));
        c = mix(c, vec3(0.9, 0.92, 0.95), uSteam * (0.45 + 0.55 * bub));` : `
        float n = fbm(vec3(p * 0.9, 1.0)), m = fbm(vec3(p * 7.0, 3.0));
        c = mix(vec3(0.16, 0.24, 0.1), vec3(0.3, 0.32, 0.16), n);
        c = mix(c, vec3(0.36, 0.3, 0.22), smoothstep(0.55, 0.75, m) * 0.6);
        float burn = smoothstep(0.5, 0.75, fbm(vec3(p * 3.0, uTime * 0.6)));
        c = mix(c, mix(vec3(0.08, 0.05, 0.04), fire(0.6 + 0.3 * burn), burn), uFire);`}
        c *= 1.0 + uFlash * 2.5;
        float fog = 1.0 - exp(-d / ${sea ? '6.0' : '9.0'});
        gl_FragColor = vec4(mix(c, uFog, fog), 1.0);
      }`,
    uniforms: { uFlash: { value: 0 }, uFire: { value: 0 }, uSteam: { value: 0 }, uTime: { value: 0 }, uFog: { value: new THREE.Color(0.7, 0.78, 0.86) } },
  })
}

/** Windows: a little canvas of lit and dark panes, tiled up every building. */
export function windowTexture() {
  const c = document.createElement('canvas')
  c.width = 64; c.height = 128
  const g = c.getContext('2d')!
  g.fillStyle = '#9a958c'; g.fillRect(0, 0, 64, 128)
  const r = rng(5)
  for (let y = 4; y < 128; y += 12) for (let x = 4; x < 64; x += 12) { g.fillStyle = r() < 0.35 ? '#e9d9a6' : '#3c4a5c'; g.fillRect(x, y, 7, 8) }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

/** A meteor crossing the sky towards `to`, arriving at age 0. */
export function Streak({ age, to, from, size }: { age: number; to: Vec; from: Vec; size: number }) {
  const { camera } = useThree()
  const trail = useMemo(() => makeTrailMaterial(), [])
  const glow = useMemo(() => makeGlowMaterial(), [])
  const geom = useMemo(() => new THREE.BufferGeometry(), [])
  const flight = 1.0
  if (age < -flight || age >= 0) return null
  const u = (age + flight) / flight
  const head = add(from, mul(sub(to, from), Math.pow(u, 1.3)))
  const dir = norm(sub(to, from))
  const L = len3(sub(to, from)) * 0.35
  const tail = sub(head, mul(dir, L))
  const eye: Vec = [camera.position.x, camera.position.y, camera.position.z]
  const side = norm(cross(dir, norm(sub(head, eye))))
  const w0 = size, w1 = size * 0.2
  geom.setAttribute('position', new THREE.Float32BufferAttribute([...add(head, mul(side, w0)), ...add(head, mul(side, -w0)), ...add(tail, mul(side, w1)), ...add(tail, mul(side, -w1))], 3))
  geom.setAttribute('aT', new THREE.Float32BufferAttribute([0, 1, 2, 0, -1, 2, 1, 1, 2, 1, -1, 2], 3))
  geom.setIndex([0, 1, 2, 1, 3, 2])
  return (
    <>
      <mesh geometry={geom} material={trail} frustumCulled={false} renderOrder={3} />
      <Facing pos={head} size={size * 5} material={glow} order={4} />
    </>
  )
}
const len3 = (a: Vec) => Math.hypot(a[0], a[1], a[2])

/** A fireball / blast cloud that is hidden behind buildings and the horizon (depth-tested). */
export function Fireball({ pos, size, age, cool, seed, fade = 1 }: { pos: Vec; size: number; age: number; cool: number; seed: number; fade?: number }) {
  const m = useMemo(() => { const x = makeFireballMaterial(seed); x.depthTest = true; return x }, [seed])
  m.uniforms.uAge.value = Math.max(0, age)
  m.uniforms.uCool.value = cool
  m.uniforms.uFade.value = fade
  return <Facing pos={pos} size={size} material={m} order={2} />
}

// ------------------------------------------------------------------ the scenes

function City({ age }: { age: number }) {
  const tex = useMemo(() => windowTexture(), [])
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, emissive: new THREE.Color(1, 0.95, 0.8), emissiveMap: tex, emissiveIntensity: 0.12 }), [tex])
  const box = useMemo(() => new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), [])
  const blocks = useMemo(() => {
    const r = rng(21), out: { x: number; z: number; w: number; d: number; h: number }[] = []
    for (let z = -0.22; z > -2.6; z -= 0.09) for (let x = -1.3; x < 1.3; x += 0.085) if (r() < 0.62) out.push({ x: x + r() * 0.02, z: z + r() * 0.02, w: 0.035 + r() * 0.03, d: 0.035 + r() * 0.03, h: 0.02 + Math.pow(r(), 2.2) * 0.11 })
    return out
  }, [])
  const mesh = useMemo(() => { const m = new THREE.InstancedMesh(box, mat, blocks.length); m.frustumCulled = false; return m }, [box, mat, blocks.length])
  // The shock front sweeps from the far edge to the camera: from age 0.5 to 1.8.
  const front = -2.8 + (age - 0.5) * 2.2
  const o = new THREE.Object3D()
  const r = rng(3)
  blocks.forEach((b, i) => {
    const hit = age > 0.5 && b.z < front
    const since = hit ? Math.min(1, (front - b.z) / 0.4) : 0
    const j = hit ? (1 - since) * 0.004 : 0
    o.position.set(b.x + Math.sin(age * 70 + i) * j, 0, b.z + Math.cos(age * 63 + i) * j)
    o.scale.set(b.w, b.h, b.d)
    o.rotation.set(hit ? 0.04 * since * (r() - 0.5) : 0, 0, 0)
    o.updateMatrix()
    mesh.setMatrixAt(i, o.matrix)
  })
  mesh.instanceMatrix.needsUpdate = true
  // Glass: every building the front passes throws out a spray of shards that falls.
  const glassMat = useMemo(() => { const m = makeDebrisMaterial(); return m }, [])
  const glass = useMemo(() => new THREE.BufferGeometry(), [])
  const shards = useMemo(() => { const q = rng(9); return blocks.flatMap((b) => Array.from({ length: 22 }, () => ({ b, vx: (q() - 0.5) * 0.08, vy: 0.03 + q() * 0.07, vz: 0.05 + q() * 0.09, h: q(), s: 0.003 + q() * 0.004 }))) }, [blocks])
  const gp: number[] = [], gh: number[] = [], gs: number[] = []
  for (const s of shards) {
    if (!(age > 0.5 && s.b.z < front)) continue
    const a = (front - s.b.z) / 2.2
    if (a > 1.6) continue
    const y = s.b.h * (0.2 + 0.8 * s.h) + s.vy * a - 0.5 * 0.25 * a * a
    if (y < 0) continue
    gp.push(s.b.x + s.vx * a, y, s.b.z + s.b.d / 2 + s.vz * a); gh.push(0.95); gs.push(s.s)
  }
  if (gp.length) {
    glass.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3))
    glass.setAttribute('aHeat', new THREE.Float32BufferAttribute(gh, 1))
    glass.setAttribute('aSize', new THREE.Float32BufferAttribute(gs, 1))
    glassMat.uniforms.uScale.value = 1200
  }
  return (
    <>
      <primitive object={mesh} />
      {gp.length > 0 && <points geometry={glass} material={glassMat} frustumCulled={false} renderOrder={5} />}
      {/* the low dust wall riding the shock front */}
      {age > 0.5 && front < 0.2 && <Fireball pos={[0, 0.08, front - 0.05]} size={2.4} age={1.6} cool={0.25} seed={4} fade={0.8} />}
    </>
  )
}

function Forest({ age }: { age: number }) {
  const cone = useMemo(() => new THREE.ConeGeometry(0.35, 1, 6).translate(0, 0.62, 0), [])
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }), [])
  const trees = useMemo(() => { const r = rng(31), out: { x: number; z: number; h: number }[] = []; for (let n = 0; n < 2600; n++) out.push({ x: (r() - 0.5) * 3.4, z: -0.04 - Math.pow(r(), 0.8) * 3.6, h: 0.022 + r() * 0.016 }); return out }, [])
  const mesh = useMemo(() => { const m = new THREE.InstancedMesh(cone, mat, trees.length); m.frustumCulled = false; return m }, [cone, mat, trees.length])
  const green = new THREE.Color(0x1f3a1c), dead = new THREE.Color(0x4a3a24)
  // Ground zero 12 km ahead; the blast reaches out radially and lays every tree flat AWAY from it.
  const gz: Vec = [-10, 0, -6]
  const reach = 7.6 + (age - 0.6) * 3.4
  const o = new THREE.Object3D()
  trees.forEach((tr, i) => {
    const dx = tr.x - gz[0], dz = tr.z - gz[2], d = Math.hypot(dx, dz)
    const fall = Math.min(1, Math.max(0, (reach - d) / 0.25))
    const ang = (Math.PI / 2) * (1 - Math.pow(1 - fall, 3)) * 0.97
    o.position.set(tr.x, 0, tr.z)
    o.rotation.set(0, 0, 0)
    // tip over about the axis across the line from ground zero
    const axis = new THREE.Vector3(dz / d, 0, -dx / d)
    o.quaternion.setFromAxisAngle(axis, ang)
    o.scale.set(tr.h, tr.h, tr.h)
    o.updateMatrix()
    mesh.setMatrixAt(i, o.matrix)
    mesh.setColorAt(i, green.clone().lerp(dead, fall))
  })
  mesh.instanceMatrix.needsUpdate = true
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  return (
    <>
      <primitive object={mesh} />
    </>
  )
}

/** Burning debris raining back down after the dinosaur-killer (ejecta re-entering), streaks falling everywhere. */
function DebrisRain({ age }: { age: number }) {
  const { camera } = useThree()
  const trail = useMemo(() => makeTrailMaterial(), [])
  const geom = useMemo(() => new THREE.BufferGeometry(), [])
  const drops = useMemo(() => { const r = rng(55); return Array.from({ length: 160 }, () => ({ x: (r() - 0.5) * 40, z: -2 - r() * 40, t0: 1.0 + r() * 2.6, v: 6 + r() * 6, sx: (r() - 0.5) * 3 })) }, [])
  const p: number[] = [], m: number[] = [], idx: number[] = []
  const eye: Vec = [camera.position.x, camera.position.y, camera.position.z]
  for (const d of drops) {
    const a = age - d.t0
    if (a < 0 || a > 1.6) continue
    const y = 14 - d.v * a * 1.6
    if (y < 0) continue
    const head: Vec = [d.x + d.sx * a, y, d.z]
    const dir = norm([d.sx * 0.1, -1, 0.15])
    const tail = sub(head, mul(dir, 2.5))
    const side = norm(cross(dir, norm(sub(head, eye))))
    const w = 0.07, base = p.length / 3
    p.push(...add(head, mul(side, w)), ...add(head, mul(side, -w)), ...add(tail, mul(side, w * 0.2)), ...add(tail, mul(side, -w * 0.2)))
    m.push(0, 1, 1.6, 0, -1, 1.6, 1, 1, 1.6, 1, -1, 1.6)
    idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2)
  }
  if (!idx.length) return null
  geom.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
  geom.setAttribute('aT', new THREE.Float32BufferAttribute(m, 3))
  geom.setIndex(idx)
  return <mesh geometry={geom} material={trail} frustumCulled={false} renderOrder={4} />
}

function MoonRising({ age, map }: { age: number; map: THREE.Texture | null }) {
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ map: map ?? undefined, roughness: 1, emissive: new THREE.Color(1, 1, 1), emissiveMap: map ?? undefined, emissiveIntensity: 0.25 }), [map])
  // Its apparent size grows from normal (half a degree) to filling the sky: distance shrinks towards contact.
  const u = Math.min(1, Math.max(0, (age + 3.75) / 3.75))
  const dist = 380000 * Math.pow(1 - u, 2.2) + 2400
  const R = 1737
  const k = 60 / dist // drawn at 60 km away, scaled to keep the same angle
  return <mesh material={mat} position={[0, Math.sin(0.55) * 60, -Math.cos(0.55) * 60]} scale={Math.min(55, R * k)} rotation={[0.3, age * 0.15, 0]}><sphereGeometry args={[1, 96, 96]} /></mesh>
}

// ------------------------------------------------------------------ the close-up

export function GroundScene({ insert, t, moonMap, debug = '' }: { insert: Insert & { age: number; u: number }; t: number; moonMap: THREE.Texture | null; debug?: string }) {
  const off = (part: string) => debug.split(',').includes(part)
  const { camera } = useThree()
  const sky = useMemo(() => makeSkyMaterial(), [])
  const ground = useMemo(() => makeGroundMaterial(insert.scene === 'ocean'), [insert.scene])
  const a = insert.age
  const s = insert.scene
  // Camera: standing on the ground (a hill over the city/forest), looking at the horizon; up at the sky for the Moon.
  const eyeH = s === 'city' ? 0.09 : s === 'forest' ? 0.035 : s === 'ocean' ? 0.025 : 0.02
  const lookUp = s === 'moon' ? 0.42 : s === 'ejecta' ? 0.12 : 0.08
  const shock = s === 'city' ? 1.75 : s === 'forest' ? 1.7 : s === 'ejecta' ? 0.6 : s === 'ocean' ? 1.4 : 99
  const shake = a > shock && a < shock + 1.2 ? 0.0025 * Math.exp(-(a - shock) * 3) * (s === 'ejecta' ? 3 : 1) : 0
  const cam = camera as THREE.PerspectiveCamera
  cam.position.set(Math.sin(t * 61) * shake, eyeH + Math.cos(t * 53) * shake, 0.0 + insert.u * -0.02)
  cam.fov = 58
  cam.near = 0.004
  cam.far = 9000
  cam.up.set(0, 1, 0)
  cam.lookAt(0, eyeH + Math.tan(lookUp) * 10, -10)
  cam.updateProjectionMatrix()
  cam.updateMatrixWorld()

  // The flash (sky and ground blown out), then the fire / steam / dusk that follows.
  const flash = a >= 0 ? Math.exp(-a * (s === 'ejecta' ? 1.4 : 3.2)) * (s === 'forest' ? 1.2 : 1) : 0
  const fire = s === 'ejecta' ? sm(0.4, 2.2, a) : 0
  const steam = s === 'ocean' ? sm(0.8, 3.4, a) : 0
  sky.uniforms.uFlash.value = flash
  sky.uniforms.uFire.value = fire * 0.85
  sky.uniforms.uSteam.value = steam * 0.8
  sky.uniforms.uDusk.value = s === 'moon' ? 0.85 : 0
  ground.uniforms.uFlash.value = flash
  ground.uniforms.uFire.value = fire
  ground.uniforms.uSteam.value = steam
  ground.uniforms.uTime.value = t
  const fog = s === 'moon' ? new THREE.Color(0.55, 0.36, 0.28) : fire > 0 ? new THREE.Color(0.7, 0.3, 0.12).lerp(new THREE.Color(0.7, 0.78, 0.86), 1 - fire) : new THREE.Color(0.72, 0.8, 0.88).lerp(new THREE.Color(0.85, 0.86, 0.88), steam)
  ;(ground.uniforms.uFog.value as THREE.Color).copy(fog)

  const blast: Vec = s === 'city' ? [7, 13, -45] : s === 'forest' ? [-10, 8, -6] : s === 'ejecta' ? [0, 30, -700] : [0, 5, -400]
  return (
    <>
      <ambientLight intensity={0.35 + flash * 2} />
      <directionalLight position={[-0.4, 0.8, 0.3]} intensity={s === 'moon' ? 0.9 : 2.2} color={s === 'moon' ? new THREE.Color(1, 0.75, 0.6) : new THREE.Color(1, 0.97, 0.92)} />
      {!off('sky') && <mesh material={sky} renderOrder={-1}><sphereGeometry args={[2500, 48, 24]} /></mesh>}
      {!off('ground') && <mesh material={ground} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -2000]}><planeGeometry args={[8000, 8000, 1, 1]} /></mesh>}
      {s === 'city' && <City age={a} />}
      {s === 'forest' && <Forest age={a} />}
      {s !== 'moon' && <Streak age={a} to={blast} from={add(blast, s === 'ejecta' ? [-260, 220, 260] : [-30, 26, 18])} size={s === 'ejecta' ? 2.4 : s === 'city' ? 0.5 : 0.25} />}
      {/* the blast: an air burst high up (city, forest), a fireball over the horizon (ejecta, ocean) */}
      {a >= 0 && (s === 'city' || s === 'forest') && <Fireball pos={blast} size={(s === 'city' ? 10 : 4) * (0.4 + 0.6 * (1 - Math.exp(-a * 3)))} age={a} cool={1.2} seed={s === 'city' ? 2 : 3} fade={Math.max(0, 1 - a / 3)} />}
      {a >= 0 && s === 'ejecta' && <Fireball pos={[0, 40 + a * 70, -700]} size={120 + a * 200} age={a * 0.6} cool={3} seed={6} />}
      {a >= 0 && s === 'ocean' && <Fireball pos={[0, 2 + a * 25, -400]} size={60 + a * 110} age={a * 0.5} cool={3} seed={8} />}
      {s === 'ejecta' && <DebrisRain age={a} />}
      {s === 'moon' && !off('moon') && <MoonRising age={a} map={moonMap} />}
    </>
  )
}
