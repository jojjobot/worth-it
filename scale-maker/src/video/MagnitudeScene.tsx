/**
 * MAGNITUDE video: OutwardAnimates' "What if an Earthquake hit Magnitude 18" rebuilt with METEORS (src/lib/magnitude.ts
 * decides everything). The look copied from it: a serif title fixed at the top, a dial gauge (here on the LEFT, the
 * user's call) whose needle runs off the scale past 10, the number counting up under it with small-caps lines and red
 * "THE RECORD" / "PAST THE MAX" tags, italic captions on a soft dark smudge, a hazy, slightly desaturated picture.
 * Facts pop up as the count passes them. The 3D (Earth, rocks, blasts) reuses the impact video's pieces.
 */
import { useMemo, type CSSProperties, type ReactElement } from 'react'
import { AbsoluteFill, Img, interpolate, useCurrentFrame, useVideoConfig } from 'remotion'
import { ThreeCanvas } from '@remotion/three'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { HEIGHT, WIDTH } from '../lib/layout'
import { add, cross, mul, norm, rng, sub, type Vec } from '../lib/impact'
import { burstHeight, burstScale, cloudAt, dipAt, FACTS, insertAt, povAt, SUN_DIR, hitPoint, magAt, magCamera, RECORD, rockAt, setStory, stateAt, stepAt, STEP_KINDS, STEPS, STORY_TEXT, timeOf, type Story } from '../lib/magnitude'
import { DrawNow, useTextures } from './Planets3D'
import { GroundScene } from './GroundScene'
import { HillView } from './HillView'
import { Narrator } from './Narrator'
import { Facing, FIRE, makeAtmosphereMaterial, makeDebrisMaterial, makeFireballMaterial, makeGlowMaterial, makeNightMaterial, makeTrailMaterial, NOISE, rockGeometry } from './ImpactScene'

export type MagnitudeProps = { engine: string; debug?: string; story?: Story | null }

const SERIF = '"Palatino Linotype", "Book Antiqua", Palatino, Georgia, serif'
const SUN: Vec = SUN_DIR
const tex = (engine: string, f: string) => `${engine}/api/textures/file/${encodeURIComponent(f)}`
/** The ground-impact rungs of the CURRENT story (a story can change them - always read it fresh). */
const groundSteps = () => STEPS.map((s, k) => ({ s, k })).filter((x) => x.s.kind === 'ground')
const N = STEP_KINDS.filter((k) => k === 'ground').length

// ------------------------------------------------------------------ the ground: scars, steam, melt, cracks

function makeGroundMaterial() {
  return new THREE.ShaderMaterial({
    vertexShader: /* glsl */ `varying vec3 vN; void main() { vN = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec3 vN;
      uniform vec3 uDir[${N}]; uniform float uSize[${N}]; uniform float uAge[${N}];
      uniform vec3 uMeltDir; uniform float uMelt; uniform float uBoil; uniform float uCrack; uniform float uTime;
      ${NOISE}
      ${FIRE}
      void main() {
        vec3 n = normalize(vN);
        vec3 col = vec3(0.0); float a = 0.0;
        vec3 q = mat3(0.80, 0.36, -0.48, -0.60, 0.48, -0.64, 0.0, 0.80, 0.60) * n;
        float cr = fbm(q * 38.0);
        for (int i = 0; i < ${N}; i++) {
          float s = uSize[i], age = uAge[i];
          if (age < 0.0) continue;
          float rr = acos(clamp(dot(n, uDir[i]), -1.0, 1.0)) / s;
          float heat = exp(-age / 3.0);
          float sc = (1.0 - smoothstep(0.55, 1.5, rr + (cr - 0.5) * 0.5)) * 0.8 * smoothstep(0.0, 0.25, age);
          col = mix(col, vec3(0.05, 0.035, 0.03), sc * (1.0 - a)); a = a + sc * (1.0 - a);
          float core = 1.0 - smoothstep(0.25, 0.7, rr + (cr - 0.5) * 0.35);
          float glow = core * max(heat, 0.3 * smoothstep(0.55, 0.8, cr));
          col = mix(col, fire(0.35 + 0.65 * heat * (0.6 + 0.6 * cr)), glow); a = max(a, glow);
          float front = 0.45 + age * 1.5;
          float ring = exp(-pow((rr - front) / 0.16, 2.0)) * exp(-age * 0.9) * (1.0 - smoothstep(3.5, 5.0, front));
          col += vec3(1.0, 0.72, 0.42) * ring * 1.1; a = max(a, ring);
        }
        // Boiling oceans: the planet goes white under steam (the Short's 15.2 shot).
        if (uBoil > 0.0) {
          float st = smoothstep(0.35, 0.75, fbm(q * 5.0 + vec3(0.0, uTime * 0.03, 0.0)));
          float w = uBoil * (0.65 + 0.35 * st);
          col = mix(col, vec3(0.93, 0.93, 0.95), w * (1.0 - a * 0.5)); a = max(a, w);
        }
        if (uMelt > 0.0) {
          float ang = acos(clamp(dot(n, uMeltDir), -1.0, 1.0));
          float edge = uMelt + (cr - 0.5) * 0.25;
          float m = 1.0 - smoothstep(edge - 0.18, edge, ang);
          vec3 w3 = vec3(fbm(q * 3.0 + 1.7), fbm(q * 3.0 + 9.2), fbm(q * 3.0 + 4.4)) - 0.5;
          float cracks = pow(smoothstep(0.42, 0.76, fbm(q * 7.0 + w3 * 2.6 + vec3(uTime * 0.06))), 1.4);
          float boil = fbm(q * 19.0 + w3 * 3.0 - vec3(0.0, uTime * 0.15, 0.0));
          vec3 lava = mix(vec3(0.16, 0.035, 0.02), fire(0.45 + 0.5 * boil), cracks);
          lava += fire(0.9) * exp(-pow((ang - edge) / 0.05, 2.0)) * step(uMelt, 3.2) * 0.9;
          col = mix(col, lava, m); a = max(a, m);
        }
        // The end: glowing cracks run over the whole globe before it comes apart.
        if (uCrack > 0.0) {
          float k = 1.0 - smoothstep(0.0, 0.05, abs(fbm(q * 4.0 + 2.0) - 0.5));
          col = mix(col, fire(0.95), k * uCrack); a = max(a, k * uCrack);
        }
        gl_FragColor = vec4(min(col, vec3(1.0)), clamp(a, 0.0, 1.0));
      }`,
    uniforms: {
      uDir: { value: groundSteps().map(({ k }) => new THREE.Vector3(...hitPoint(k))) },
      uSize: { value: groundSteps().map(({ s }) => s.blast) },
      uAge: { value: groundSteps().map(() => -1) },
      uMeltDir: { value: new THREE.Vector3(...hitPoint(9)) },
      uMelt: { value: 0 }, uBoil: { value: 0 }, uCrack: { value: 0 }, uTime: { value: 0 },
    },
    transparent: true, depthWrite: false,
  })
}

// ------------------------------------------------------------------ 3D

function Rig({ t }: { t: number }) {
  const { camera } = useThree()
  const c = magCamera(t)
  const cam = camera as THREE.PerspectiveCamera
  cam.position.set(...c.pos)
  cam.fov = c.fov
  cam.near = 0.0005
  cam.far = 200
  cam.up.set(...c.up)
  cam.lookAt(...c.target)
  cam.updateProjectionMatrix()
  cam.updateMatrixWorld()
  return null
}

function Earth({ t, maps, urls }: { t: number; maps: Map<string, THREE.Texture | null>; urls: Record<string, string> }) {
  const day = maps.get(urls.day) ?? null, clouds = maps.get(urls.clouds) ?? null, night = maps.get(urls.night) ?? null
  const earthMat = useMemo(() => new THREE.MeshStandardMaterial({ map: day ?? undefined, roughness: 0.92, metalness: 0 }), [day])
  const cloudMat = useMemo(() => new THREE.MeshStandardMaterial({ map: clouds ?? undefined, alphaMap: clouds ?? undefined, transparent: true, depthWrite: false, roughness: 1 }), [clouds])
  const nightMat = useMemo(() => (night ? makeNightMaterial(night) : null), [night])
  const ground = useMemo(() => makeGroundMaterial(), [])
  const atmo = useMemo(() => makeAtmosphereMaterial(), [])
  const st = stateAt(t)
  const melt = Math.min(1, st.melt / Math.PI)
  ground.uniforms.uAge.value = groundSteps().map(({ s }) => t - s.t)
  ground.uniforms.uMelt.value = st.melt
  ground.uniforms.uBoil.value = st.boil * (1 - melt)
  ground.uniforms.uCrack.value = st.breakAge > -1.2 ? Math.min(1, (st.breakAge + 1.2) / 1.0) : 0
  ground.uniforms.uTime.value = t
  if (nightMat) (nightMat.uniforms.uSun.value as THREE.Vector3).set(...SUN)
  atmo.uniforms.uMelt.value = Math.max(melt, st.boil * 0.3)
  cloudMat.opacity = 1 - Math.min(1, st.boil * 1.5 + melt * 2)
  // Comes apart: the globe shrinks away inside the flash while its pieces fly out (Chunks, Debris).
  const scale = st.broken ? Math.max(0.0001, 1 - st.breakAge / 0.9) : 1
  if (scale < 0.002) return null
  return (
    <group scale={scale}>
      <mesh material={earthMat}><sphereGeometry args={[1, 192, 192]} /></mesh>
      {nightMat && <mesh material={nightMat}><sphereGeometry args={[1.0012, 160, 160]} /></mesh>}
      <mesh material={ground} renderOrder={1}><sphereGeometry args={[1.0025, 192, 192]} /></mesh>
      {clouds && <mesh material={cloudMat} renderOrder={2}><sphereGeometry args={[1.006, 128, 128]} /></mesh>}
      <mesh material={atmo} renderOrder={1}><sphereGeometry args={[1.04, 96, 96]} /></mesh>
    </group>
  )
}

function Rocks({ t, maps, engine }: { t: number; maps: Map<string, THREE.Texture | null>; engine: string }) {
  const { camera } = useThree()
  const lumpy = useMemo(() => [rockGeometry(1, 0.55), rockGeometry(3, 0.6)], [])
  const sphere = useMemo(() => new THREE.SphereGeometry(1, 96, 96), [])
  const glow = useMemo(() => makeGlowMaterial(), [])
  const trail = useMemo(() => makeTrailMaterial(), [])
  const mats = useMemo(() => new Map<string, THREE.MeshStandardMaterial>(), [])
  const matFor = (file: string | undefined) => {
    const key = file ?? 'none'
    let m = mats.get(key)
    const map = file ? maps.get(tex(engine, file)) ?? null : null
    if (!m || (map && m.map !== map)) {
      m = new THREE.MeshStandardMaterial({ map: map ?? undefined, color: map ? 0xffffff : 0x7a706a, roughness: 1, emissive: new THREE.Color(1, 0.82, 0.7), emissiveMap: map ?? undefined, emissiveIntensity: map ? 0.3 : 0.05 })
      mats.set(key, m)
    }
    return m
  }
  const geom = useMemo(() => new THREE.BufferGeometry(), [])
  const p: number[] = [], m: number[] = [], idx: number[] = []
  const eye: Vec = [camera.position.x, camera.position.y, camera.position.z]
  const out: ReactElement[] = []
  STEPS.forEach((s, k) => {
    const r = rockAt(k, t)
    if (!r) return
    const L = Math.min(r.giant ? 3.2 : 1.4, r.speed * 0.4 + r.r * 8) * r.burning
    const head = add(r.pos, mul(r.dir, r.r * 0.4)), tail = add(r.pos, mul(r.dir, -L))
    const side = norm(cross(r.dir, norm(sub(head, eye))))
    const w0 = r.r * (r.giant ? 0.85 : 1.9), w1 = w0 * (r.giant ? 0.55 : 0.25)
    const base = p.length / 3
    p.push(...add(head, mul(side, w0)), ...add(head, mul(side, -w0)), ...add(tail, mul(side, w1)), ...add(tail, mul(side, -w1)))
    const a = r.burning * (r.giant ? 2.4 : 1.4)
    m.push(0, 1, a, 0, -1, a, 1, 1, a, 1, -1, a)
    idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2)
    const round = r.giant || (s.texture === 'ceres.jpg')
    out.push(
      <group key={k}>
        <mesh geometry={round ? sphere : lumpy[k % 2]} material={matFor(s.texture)} position={r.pos} scale={r.r} rotation={[t * 0.4 + k, t * 0.3, 0]} />
        <Facing pos={add(r.pos, mul(r.dir, r.r * 0.8))} size={r.r * (r.giant ? 2.2 : 3.4) * r.burning} material={glow} order={5} />
      </group>,
    )
  })
  if (idx.length) {
    geom.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
    geom.setAttribute('aT', new THREE.Float32BufferAttribute(m, 3))
    geom.setIndex(idx)
  }
  return <>{out}{idx.length > 0 && <mesh geometry={geom} material={trail} renderOrder={3} frustumCulled={false} />}</>
}

/** One blast per step: an air burst (flash + fireball high up), a ground blast (dome + flash) or the giant ones. */
function Blast({ k, t }: { k: number; t: number }) {
  const { camera } = useThree()
  const s = STEPS[k]
  const fire = useMemo(() => makeFireballMaterial(k * 2.3 + 1), [k])
  const flash = useMemo(() => makeGlowMaterial(), [])
  const age = t - s.t
  const giant = s.kind === 'giant' || s.kind === 'break'
  const life = giant ? 5 : 3
  if (age < 0 || age > life) return null
  const hit = hitPoint(k)
  const n = norm(hit)
  const eye: Vec = [camera.position.x, camera.position.y, camera.position.z]
  const seen = Math.max(0, Math.min(1, (n[0] * eye[0] + n[1] * eye[1] + n[2] * eye[2] - 1 + 0.3) / 0.3))
  const size = s.kind === 'burst' ? burstHeight(k) * 1.4 * burstScale(k) : giant ? 1.3 : s.blast * 1.6
  const grow = (giant ? 0.1 : 0.25) * size + size * (1 - Math.exp(-age * (giant ? 1.6 : 3.2)))
  const at = s.kind === 'burst' ? mul(n, 1 + burstHeight(k)) : add(n, mul(n, grow * 0.35))
  fire.uniforms.uAge.value = age
  fire.uniforms.uCool.value = giant ? 2.4 : 1.1
  fire.uniforms.uFade.value = (1 - Math.min(1, Math.max(0, (age - life * 0.55) / (life * 0.45)))) * (giant ? 1 : seen)
  flash.uniforms.uI.value = (giant ? 3 : 2) * Math.exp(-age * (giant ? 3 : 6))
  return (
    <>
      <Facing pos={at} size={grow} material={fire} order={4} />
      <Facing pos={at} size={size * (s.kind === 'burst' ? 4 : 2.6)} material={flash} order={5} />
    </>
  )
}

/** Glowing debris: thrown up by the ground blasts, flung out by the giants, and everywhere when Earth breaks. */
function Debris({ t, scale }: { t: number; scale: number }) {
  const material = useMemo(() => makeDebrisMaterial(), [])
  const geom = useMemo(() => new THREE.BufferGeometry(), [])
  const seeds = useMemo(() => STEPS.map((s, k) => {
    const r = rng(300 + k)
    const count = s.kind === 'break' ? 6000 : s.kind === 'giant' ? 2600 : s.kind === 'ground' ? 160 : 0
    return Array.from({ length: count }, () => ({ phi: r() * Math.PI * 2, el: s.kind === 'ground' ? 0.5 + r() * 0.9 : 0.05 + r() * 0.9, v: 0.3 + r() * 1.5, s: 0.003 + r() * 0.008, cool: 0.6 + r() * 1.4, dir: norm([r() * 2 - 1, r() * 2 - 1, r() * 2 - 1] as Vec) }))
  }), [])
  const pos: number[] = [], heat: number[] = [], size: number[] = []
  STEPS.forEach((s, k) => {
    const a = t - s.t
    if (a < 0 || !seeds[k].length) return
    const n = norm(hitPoint(k)), east = norm(cross([0, 1, 0], n)), north = cross(n, east)
    for (const p of seeds[k]) {
      let at: Vec
      if (s.kind === 'break') {
        at = mul(p.dir, 0.7 + (p.v * 1.4 * (1 - Math.exp(-a * 0.5))) / 0.5)
      } else if (s.kind === 'giant') {
        const tang = add(mul(east, Math.cos(p.phi)), mul(north, Math.sin(p.phi)))
        const dir = add(mul(n, Math.sin(p.el)), mul(tang, Math.cos(p.el)))
        at = add(n, mul(dir, (p.v * (1 - Math.exp(-a * 0.45))) / 0.45))
      } else {
        if (a > 2.6) continue
        const tang = add(mul(east, Math.cos(p.phi)), mul(north, Math.sin(p.phi)))
        const up = p.v * 0.5 * s.blast * 4 * Math.sin(p.el) * a - 0.5 * 0.9 * s.blast * 4 * a * a
        if (up < -0.002) continue
        at = add(add(n, mul(n, up)), mul(tang, p.v * Math.cos(p.el) * a * s.blast * 2.2))
      }
      pos.push(...at)
      heat.push(s.kind === 'ground' ? Math.exp(-a / p.cool) : 0.4 + 0.6 * Math.exp(-a / (p.cool * 2.2)))
      size.push(p.s * (s.kind === 'ground' ? 0.6 + s.blast * 6 : s.kind === 'break' ? 3.2 : 2.4))
    }
  })
  if (!pos.length) return null
  geom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geom.setAttribute('aHeat', new THREE.Float32BufferAttribute(heat, 1))
  geom.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1))
  material.uniforms.uScale.value = scale
  return <points geometry={geom} material={material} renderOrder={6} frustumCulled={false} />
}

/** The pieces Earth breaks into: lumps of glowing crust flying out. */
function Chunks({ t, maps, urls }: { t: number; maps: Map<string, THREE.Texture | null>; urls: Record<string, string> }) {
  const geoms = useMemo(() => [rockGeometry(11, 0.6), rockGeometry(12, 0.7), rockGeometry(13, 0.5)], [])
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: 0x1a1412, roughness: 1, emissive: new THREE.Color(0.9, 0.22, 0.04), emissiveIntensity: 0.28 }), [])
  const parts = useMemo(() => { const r = rng(77); return Array.from({ length: 46 }, () => ({ dir: norm([r() * 2 - 1, r() * 2 - 1, r() * 2 - 1] as Vec), size: 0.06 + r() * 0.16, v: 0.25 + r() * 0.7, spin: r() * 3 })) }, [])
  const a = t - STEPS[11].t
  if (a < 0) return null
  return <>{parts.map((p, i) => (
    <mesh key={i} geometry={geoms[i % 3]} material={mat} position={mul(p.dir, 0.55 + p.v * a)} scale={p.size} rotation={[p.spin * a, p.spin * 0.7 * a + i, 0]} />
  ))}</>
}

function Moon({ map }: { map: THREE.Texture | null }) {
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ map: map ?? undefined, roughness: 1 }), [map])
  if (!map) return null
  return <mesh material={mat} position={[-4.2, 2.6, -6.5]}><sphereGeometry args={[0.27, 64, 64]} /></mesh>
}

function World({ t, engine, debug }: { t: number; engine: string; debug: string }) {
  const urls = useMemo(() => ({ day: tex(engine, 'earth-8k.jpg'), clouds: tex(engine, 'earth-clouds.jpg'), night: tex(engine, 'earth-night.jpg'), moon: tex(engine, 'moon.jpg') }), [engine])
  const all = useMemo(() => [...Object.values(urls), ...[...new Set(STEPS.map((s) => s.texture).filter(Boolean) as string[])].map((f) => tex(engine, f))], [urls, engine])
  const { maps, version, drawn } = useTextures(all)
  const c = magCamera(t)
  const scale = HEIGHT / (2 * Math.tan(((c.fov / 2) * Math.PI) / 180))
  const moonGone = t >= STEPS[9].t - 4.5
  // A ground close-up replaces the space view while it runs (src/lib/magnitude.ts INSERTS).
  const ins = insertAt(t)
  if (ins) return (
    <>
      {ins.scene === 'hill' ? <HillView t={t} /> : <GroundScene insert={ins} t={t} moonMap={maps.get(urls.moon) ?? null} debug={debug} />}
      <DrawNow version={version} onDrawn={drawn} />
    </>
  )
  return (
    <>
      <Rig t={t} />
      <ambientLight intensity={0.06} />
      <directionalLight position={SUN} intensity={2.6} />
      <Earth t={t} maps={maps} urls={urls} />
      {!moonGone && <Moon map={maps.get(urls.moon) ?? null} />}
      <Rocks t={t} maps={maps} engine={engine} />
      {STEPS.map((_, k) => <Blast key={k} k={k} t={t} />)}
      <Debris t={t} scale={scale} />
      <Chunks t={t} maps={maps} urls={urls} />
      <DrawNow version={version} onDrawn={drawn} />
    </>
  )
}

// ------------------------------------------------------------------ the overlay (the Short's look)

/** Screen shake after each landing, stronger the bigger it was. */
function shakeAt(t: number) {
  let s = 0
  for (const st of STEPS) {
    const a = t - st.t
    if (a >= 0 && a < 2.5) s += Math.max(0, st.m - 4) * 1.6 * Math.exp(-a * 2.2)
  }
  return Math.min(s, 30)
}

function Gauge({ m, t }: { m: number; t: number }) {
  const R = 118, cx = 150, cy = 150
  const angOf = (v: number) => (-135 + (Math.min(v, 10) / 10) * 270) * (Math.PI / 180)
  const pt = (v: number, r: number) => [cx + r * Math.sin(angOf(v)), cy - r * Math.cos(angOf(v))]
  const past = m >= 10
  const jitter = past ? Math.sin(t * 47) * 2.5 + Math.sin(t * 31) * 1.5 : 0
  const needle = (-135 + (Math.min(m, 10) / 10) * 270 + jitter) * (Math.PI / 180)
  const colours = ['#5fa8e8', '#5fc4d8', '#6fd08a', '#9bd65a', '#d8d84a', '#f0b23c', '#f08a34', '#ec5a30', '#e03a2c', '#d22a2a']
  return (
    <svg width={300} height={300} style={{ position: 'absolute', left: 54, top: 300, overflow: 'visible', filter: past ? `drop-shadow(0 0 ${14 + 6 * Math.sin(t * 6)}px rgba(255,60,40,0.75))` : 'drop-shadow(0 6px 18px rgba(0,0,0,0.6))' }}>
      <circle cx={cx} cy={cy} r={140} fill="rgba(14,16,22,0.88)" stroke={past ? '#d22a2a' : 'rgba(255,255,255,0.35)'} strokeWidth={3} />
      {colours.map((c, i) => {
        const [x0, y0] = pt(i, R), [x1, y1] = pt(i + 1, R)
        return <path key={i} d={`M ${x0} ${y0} A ${R} ${R} 0 0 1 ${x1} ${y1}`} stroke={c} strokeWidth={10} fill="none" opacity={0.95} />
      })}
      {Array.from({ length: 11 }, (_, v) => {
        const [x0, y0] = pt(v, R - 14), [x1, y1] = pt(v, R - 30), [tx, ty] = pt(v, R - 46)
        return (
          <g key={v}>
            <line x1={x0} y1={y0} x2={x1} y2={y1} stroke="#e8e4dc" strokeWidth={3} />
            <text x={tx} y={ty + 7} fill="#e8e4dc" fontSize={19} fontFamily={SERIF} textAnchor="middle">{v}</text>
          </g>
        )
      })}
      <line x1={cx} y1={cy} x2={cx + (R - 18) * Math.sin(needle)} y2={cy - (R - 18) * Math.cos(needle)} stroke={past ? '#ff4a3a' : '#fff'} strokeWidth={5} strokeLinecap="round" />
      <circle cx={cx} cy={cy} r={11} fill={past ? '#ff4a3a' : '#fff'} />
      <text x={cx} y={cy + 62} fill={past ? '#ff6a55' : '#fff'} fontSize={34} fontFamily={SERIF} textAnchor="middle" fontWeight={700}>M {m.toFixed(1)}</text>
      <text x={cx} y={cy + 88} fill="rgba(232,228,220,0.75)" fontSize={15} fontFamily={SERIF} textAnchor="middle" letterSpacing="0.25em">MAGNITUDE</text>
      {past && <text x={cx} y={cy + 172} fill="#ff5a48" fontSize={17} fontFamily={SERIF} textAnchor="middle" letterSpacing="0.22em">OFF THE SCALE</text>}
    </svg>
  )
}

const smallCaps = (size: number, extra: CSSProperties = {}): CSSProperties => ({ fontFamily: SERIF, fontSize: size, letterSpacing: '0.2em', textTransform: 'uppercase', ...extra })

function Readout({ m, t }: { m: number; t: number }) {
  const step = stepAt(t)
  const tag = m >= 10 ? 'PAST THE MAX' : m >= RECORD ? 'THE RECORD' : null
  const times = m > RECORD ? Math.pow(10, 1.5 * (m - RECORD)) : 0
  const fmt = (x: number) => x >= 1e12 ? `${(x / 1e12).toFixed(1)} TRILLION` : x >= 1e9 ? `${(x / 1e9).toFixed(1)} BILLION` : x >= 1e6 ? `${(x / 1e6).toFixed(1)} MILLION` : Math.round(x).toLocaleString('en-US')
  return (
    <div style={{ position: 'absolute', left: 64, top: 690, width: 640, color: '#f2eee6', textShadow: '0 2px 12px rgba(0,0,0,0.85)' }}>
      {tag && <div style={{ ...smallCaps(17, { display: 'inline-block', background: '#c8262a', color: '#fff', padding: '4px 12px', borderRadius: 3, marginBottom: 12, textShadow: 'none' }) }}>{tag}</div>}
      <div style={smallCaps(17, { opacity: 0.7 })}>Magnitude</div>
      <div style={{ fontFamily: SERIF, fontSize: 78, lineHeight: 1.05 }}>{m.toFixed(1)}</div>
      {step && <div style={smallCaps(20, { opacity: 0.9, marginTop: 6 })}>{step.label}</div>}
      {times >= 1.5 && <div style={smallCaps(15, { opacity: 0.65, marginTop: 6 })}>{fmt(times)}× the energy of the record</div>}
    </div>
  )
}

/** The italic caption on a soft dark smudge, fading in as each one lands. */
function Caption({ t }: { t: number }) {
  const step = stepAt(t)
  if (!step || t > STEPS[STEPS.length - 1].t + 4.2) return null
  const next = STEPS[STEPS.indexOf(step) + 1]
  const a = t - step.t
  const out = next ? next.t - 0.4 : 999
  const o = Math.min(1, a / 0.5) * (t > out ? Math.max(0, 1 - (t - out) / 0.4) : 1)
  return (
    <div style={{ position: 'absolute', left: 90, width: WIDTH - 180, top: 1250, textAlign: 'center', opacity: o, filter: `blur(${(1 - Math.min(1, a / 0.5)) * 6}px)` }}>
      <div style={{ position: 'absolute', left: '8%', right: '8%', top: -30, bottom: -30, background: 'radial-gradient(ellipse at center, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0) 70%)' }} />
      <div style={{ position: 'relative', fontFamily: SERIF, fontStyle: 'italic', fontSize: 44, color: '#f4f0e8', textShadow: '0 2px 10px rgba(0,0,0,0.8)' }}>{step.caption}</div>
    </div>
  )
}

/** A fun fact pops up as the count passes it, holds, and goes. */
function Facts({ t }: { t: number }) {
  const live = FACTS.map((f) => ({ ...f, at: timeOf(f.m) })).filter((f) => t >= f.at && t < f.at + 3.8)
  if (!live.length) return null
  const f = live[live.length - 1]
  const a = t - f.at
  const pop = interpolate(a, [0, 0.18, 0.32], [0.6, 1.06, 1], { extrapolateRight: 'clamp' })
  const o = Math.min(1, a / 0.15) * Math.min(1, (3.8 - a) / 0.35)
  return (
    <div style={{ position: 'absolute', left: 60, width: 640, top: 1440, display: 'flex', justifyContent: 'flex-start', opacity: o, transform: `scale(${pop})`, transformOrigin: 'left center' }}>
      <div style={{ background: 'rgba(12,14,20,0.78)', border: '1px solid rgba(255,214,150,0.55)', borderRadius: 10, padding: '18px 30px', textAlign: 'center', boxShadow: '0 10px 40px rgba(0,0,0,0.6)' }}>
        <div style={smallCaps(17, { color: '#ffcf8a', marginBottom: 8 })}>✦ Same energy as ✦</div>
        <div style={{ fontFamily: SERIF, fontStyle: 'italic', fontSize: 38, color: '#fff', lineHeight: 1.2 }}>{f.text}</div>
      </div>
    </div>
  )
}

function Title({ t, m, shake }: { t: number; m: number; shake: number }) {
  const past = m >= 10
  const colour = past ? '#ffb3a0' : '#f4f0e8'
  const text = STORY_TEXT.title
  return (
    <div style={{ position: 'absolute', top: 196, width: WIDTH, textAlign: 'center', fontFamily: SERIF, fontSize: 58, letterSpacing: '0.16em', color: colour, textShadow: past ? '0 0 18px rgba(255,80,60,0.6)' : '0 2px 14px rgba(0,0,0,0.7)' }}>
      {text.split('').map((ch, i) => (
        <span key={i} style={{ display: 'inline-block', transform: `translate(${(Math.sin(t * 40 + i * 1.7) * shake * 0.12).toFixed(2)}px, ${(Math.cos(t * 37 + i * 2.3) * shake * 0.12).toFixed(2)}px)` }}>{ch === ' ' ? ' ' : ch}</span>
      ))}
    </div>
  )
}

/** What the narrator sees: how bright it is, how fiery, whether he shields his eyes, how far he has been blown away. */
function narratorLight(t: number) {
  let flash = 0, shield = 0
  for (const s of STEPS) {
    const a = t - s.t
    if (a < 0 || a > 4) continue
    const big = s.kind === 'break' || s.kind === 'giant' ? 1 : s.kind === 'ground' ? 0.5 + 0.05 * (s.m - 9) : 0.25
    flash = Math.max(flash, big * Math.exp(-a * 2.5))
    // he lifts his arm for the big ones, holds it, lowers it
    if (s.m >= 12) shield = Math.max(shield, Math.min(1, a / 0.35) * (a < 2.2 ? 1 : Math.max(0, 1 - (a - 2.2) / 0.8)))
  }
  const st = stateAt(t)
  const fire = Math.max(Math.min(1, st.melt / 1.2), t > STEPS[6].t && t < STEPS[6].t + 4 ? 0.5 : 0)
  const blown = st.broken ? Math.min(1, Math.max(0, (st.breakAge - 0.3) / 2.2)) : 0
  return { flash, fire, shield: blown > 0 ? 1 : shield, blown }
}

/** The small-caps "where are we" line during a ground close-up. */
function Where({ t }: { t: number }) {
  const ins = insertAt(t)
  if (!ins) return null
  const o = Math.min(1, (t - ins.from) / 0.4) * Math.min(1, (ins.to - t) / 0.3)
  return <div style={{ position: 'absolute', top: 1160, width: WIDTH, textAlign: 'center', opacity: o, ...smallCaps(22, { color: '#f4f0e8', textShadow: '0 2px 10px rgba(0,0,0,0.9)' }) }}>{ins.where}</div>
}

function Intro({ t }: { t: number }) {
  const o = Math.min(1, t / 0.5) * Math.max(0, Math.min(1, (4.6 - t) / 0.7))
  if (o <= 0) return null
  return (
    <div style={{ position: 'absolute', top: 300, left: 110, width: WIDTH - 220, textAlign: 'center', fontFamily: SERIF, fontSize: 52, color: '#f4f0e8', opacity: o, lineHeight: 1.25, textShadow: '0 2px 16px rgba(0,0,0,0.85)' }}>
      {STORY_TEXT.intro}
    </div>
  )
}

function Sky({ t, engine }: { t: number; engine: string }) {
  const c = magCamera(t)
  const d = norm(sub(c.target, c.pos))
  const yaw = Math.atan2(d[0], d[2]), pitch = Math.asin(Math.max(-1, Math.min(1, d[1])))
  const W = WIDTH * 3, H = HEIGHT * 2
  const x = -((yaw / (2 * Math.PI) + 0.5) * (W - WIDTH)) % (W - WIDTH)
  const y = -(pitch / Math.PI + 0.5) * (H - HEIGHT)
  return <Img src={tex(engine, 'stars.jpg')} style={{ position: 'absolute', left: x, top: y, width: W, height: H, objectFit: 'cover', filter: 'brightness(2) contrast(1.1)' }} />
}

export function MagnitudeScene({ engine, debug = '', story = null }: MagnitudeProps) {
  setStory(story) // first: everything below reads the story's rungs, words and song
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const t = frame / fps
  const m = magAt(t)
  const shake = shakeAt(t)
  const sx = Math.sin(t * 53) * shake * 0.5, sy = Math.cos(t * 47) * shake * 0.5
  // White flashes: each landing a little, the giants and the break a lot.
  let flash = 0
  for (const s of STEPS) {
    const a = t - s.t
    if (a < 0 || a > 2) continue
    const big = s.kind === 'break' ? 1 : s.kind === 'giant' ? 0.9 : s.kind === 'ground' ? 0.25 + 0.04 * (s.m - 9) : 0.18
    flash = Math.max(flash, big * Math.exp(-a * (s.kind === 'break' ? 2.2 : 4)))
  }
  const end = Math.max(0, Math.min(1, (t - (STEPS[11].t + 4.5)) / 1.5))
  return (
    <AbsoluteFill style={{ background: '#000', overflow: 'hidden' }}>
      <AbsoluteFill style={{ transform: `translate(${sx}px, ${sy}px) scale(1.03)` }}>
        <Sky t={t} engine={engine} />
        <ThreeCanvas width={WIDTH} height={HEIGHT} flat camera={{ fov: 46, near: 0.0005, far: 200, position: [0, 0, 4] }} style={{ position: 'absolute', left: 0, top: 0, filter: 'saturate(0.86) contrast(1.05)' }}>
          <World t={t} engine={engine} debug={debug} />
        </ThreeCanvas>
      </AbsoluteFill>
      {/* The Short's soft, hazy grade: a vignette and a faint haze over the top. */}
      <AbsoluteFill style={{ background: 'radial-gradient(ellipse at 50% 55%, rgba(0,0,0,0) 50%, rgba(0,0,0,0.6) 100%)' }} />
      <AbsoluteFill style={{ background: 'linear-gradient(rgba(10,12,18,0.55) 0%, rgba(10,12,18,0) 22%)' }} />
      {/* the narrator: watching from space, not in the ground close-ups or the opening dive */}
      {!insertAt(t) && t > 4 && <Narrator t={t} light={narratorLight(t)} />}
      {/* on the hill: over his shoulder as the dive lands, then the camera passes into his helmet (he grows and fades) */}
      {t >= 2.8 && t < 5.6 && <Narrator t={t} light={{ flash: 0, fire: 0, shield: 0, blown: 0 }} pose={{ x: 470, y: 2470 + 900 * povAt(t), scale: 2.5 + 4 * povAt(t), opacity: Math.min(1, (t - 2.8) / 0.5) * (1 - povAt(t)), ledge: false }} />}
      {cloudAt(t) > 0.01 && <AbsoluteFill style={{ background: 'radial-gradient(ellipse at 50% 50%, #ffffff 0%, #e8edf2 70%, #c9d3dc 100%)', opacity: cloudAt(t) }} />}
      {flash > 0.002 && <AbsoluteFill style={{ background: '#fff6e8', opacity: insertAt(t) ? flash * 0.4 : flash }} />}
      {dipAt(t) > 0.01 && <AbsoluteFill style={{ background: '#000', opacity: dipAt(t) }} />}
      <Title t={t} m={m} shake={shake} />
      <Intro t={t} />
      {t >= 4.2 && <div style={{ opacity: Math.min(1, (t - 4.2) / 0.6) }}><Gauge m={m} t={t} /><Readout m={m} t={t} /></div>}
      <Where t={t} />
      <Caption t={t} />
      <Facts t={t} />
      {end > 0 && (
        <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', opacity: end }}>
          <div style={{ marginTop: 520, fontFamily: SERIF, fontStyle: 'italic', fontSize: 46, color: '#f4f0e8', textShadow: '0 2px 14px rgba(0,0,0,0.9)', textAlign: 'center', width: WIDTH - 200 }}>
            {STORY_TEXT.endLine}
          </div>
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  )
}
