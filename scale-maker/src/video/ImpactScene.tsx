/**
 * IMPACT video (src/lib/impact.ts decides everything; this file only draws it). One perspective WebGL canvas:
 * Earth (day map, clouds, city lights on the night side, atmosphere rim), rocks with fiery trails, and per
 * impact a flash, a fireball dome, a glowing scar with a shock ring, and flying debris. The giant impact melts the
 * planet outward from where it lands. Everything comes from the frame number - preview == export.
 */
import { useMemo } from 'react'
import { AbsoluteFill, Img, useCurrentFrame, useVideoConfig } from 'remotion'
import { ThreeCanvas } from '@remotion/three'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { HEIGHT, WIDTH } from '../lib/layout'
import {
  barAt, cameraAt, giantAt, GIANT, IMPACTS, impactsAt, impactor, norm, rocksAt, rng, setImpactor, spinAt, sub, cross, add, mul, dot, type RockAt, type Vec,
} from '../lib/impact'
import { DrawNow, useTextures } from './Planets3D'
import { HOOK_FONT, SAFE } from './hook/safe'

export type ImpactProps = { engine: string; impactor?: string }

/** Sunlight comes from the front left, so the first shots are day and the third shot looks at the night side. */
const SUN: Vec = norm([-0.6, 0.45, 0.7])
const tex = (engine: string, f: string) => `${engine}/api/textures/file/${encodeURIComponent(f)}`

// ------------------------------------------------------------------ GLSL bits

export const NOISE = /* glsl */ `
float h3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vnoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * vnoise(p); p *= 2.03; a *= 0.5; } return s; }
`
/** heat 0..1 -> smoke, dark red, orange, yellow, white. */
export const FIRE = /* glsl */ `
vec3 fire(float h) {
  vec3 c = mix(vec3(0.09, 0.075, 0.07), vec3(0.55, 0.07, 0.02), smoothstep(0.0, 0.25, h));
  c = mix(c, vec3(1.0, 0.42, 0.06), smoothstep(0.25, 0.5, h));
  c = mix(c, vec3(1.0, 0.82, 0.35), smoothstep(0.5, 0.75, h));
  return mix(c, vec3(1.0, 0.98, 0.92), smoothstep(0.75, 1.0, h));
}
`
const N_IMP = IMPACTS.length

/** Scars, shock rings and the giant melt, painted on a shell just over the ground (Earth's own frame). */
function makeSurfaceMaterial() {
  return new THREE.ShaderMaterial({
    vertexShader: /* glsl */ `varying vec3 vN; void main() { vN = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec3 vN;
      uniform vec3 uDir[${N_IMP}];
      uniform float uSize[${N_IMP}];
      uniform float uAge[${N_IMP}];
      uniform vec3 uGiant;
      uniform float uMelt;
      uniform float uShock;
      uniform float uTime;
      ${NOISE}
      ${FIRE}
      void main() {
        vec3 n = normalize(vN);
        vec3 col = vec3(0.0); float a = 0.0;
        float cr = fbm(n * 38.0);
        for (int i = 0; i < ${N_IMP}; i++) {
          float s = uSize[i], age = uAge[i];
          if (s <= 0.0 || age < 0.0) continue;
          float rr = acos(clamp(dot(n, uDir[i]), -1.0, 1.0)) / s;
          float heat = exp(-age / 2.4);
          // Scorched ground first, then the glowing crater over it, then the shock ring running outward.
          float sc = (1.0 - smoothstep(0.55, 1.5, rr + (cr - 0.5) * 0.5)) * 0.8 * smoothstep(0.0, 0.25, age);
          col = mix(col, vec3(0.05, 0.035, 0.03), sc * (1.0 - a)); a = a + sc * (1.0 - a);
          float core = 1.0 - smoothstep(0.25, 0.7, rr + (cr - 0.5) * 0.35);
          float glow = core * max(heat, 0.35 * smoothstep(0.55, 0.8, cr));
          col = mix(col, fire(0.35 + 0.65 * heat * (0.6 + 0.6 * cr)), glow); a = max(a, glow);
          float front = 0.45 + age * 1.7;
          float ring = exp(-pow((rr - front) / 0.16, 2.0)) * exp(-age * 1.1) * (1.0 - smoothstep(3.5, 5.0, front));
          col += vec3(1.0, 0.72, 0.42) * ring * 1.2; a = max(a, ring);
        }
        if (uMelt > 0.0) {
          float ang = acos(clamp(dot(n, uGiant), -1.0, 1.0));
          float edge = uMelt + (cr - 0.5) * 0.25;
          float m = 1.0 - smoothstep(edge - 0.18, edge, ang);
          // Domain-warped (noise fed by noise, turned off the grid axes): plain value noise read as blocks.
          vec3 q = mat3(0.80, 0.36, -0.48, -0.60, 0.48, -0.64, 0.0, 0.80, 0.60) * n;
          vec3 w = vec3(fbm(q * 3.0 + 1.7), fbm(q * 3.0 + 9.2), fbm(q * 3.0 + 4.4)) - 0.5;
          float cracks = pow(smoothstep(0.42, 0.76, fbm(q * 7.0 + w * 2.6 + vec3(uTime * 0.06))), 1.4);
          float boil = fbm(q * 19.0 + w * 3.0 - vec3(0.0, uTime * 0.15, 0.0));
          vec3 lava = mix(vec3(0.16, 0.035, 0.02), fire(0.45 + 0.5 * boil), cracks);
          lava += fire(0.9) * exp(-pow((ang - edge) / 0.05, 2.0)) * step(uMelt, 3.2) * 0.9;
          col = mix(col, lava, m); a = max(a, m);
          float sh = exp(-pow((ang - uShock) / 0.045, 2.0)) * (1.0 - uShock / 3.1416) ;
          col += vec3(1.0, 0.9, 0.75) * sh; a = max(a, sh);
        }
        gl_FragColor = vec4(min(col, vec3(1.0)), clamp(a, 0.0, 1.0));
      }`,
    uniforms: {
      uDir: { value: IMPACTS.map((im) => new THREE.Vector3(...im.at)) },
      uSize: { value: IMPACTS.map((im) => im.size) },
      uAge: { value: IMPACTS.map(() => -1) },
      uGiant: { value: new THREE.Vector3(...GIANT.at) },
      uMelt: { value: 0 },
      uShock: { value: 0 },
      uTime: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
  })
}

/** City lights, only where the ground is in night (sun direction in world space). */
export function makeNightMaterial(map: THREE.Texture) {
  return new THREE.ShaderMaterial({
    vertexShader: /* glsl */ `varying vec2 vUv; varying vec3 vW; void main() { vUv = uv; vW = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vW; uniform sampler2D uMap; uniform vec3 uSun; uniform float uOn;
      void main() {
        float night = smoothstep(0.08, -0.22, dot(normalize(vW), uSun));
        vec3 c = texture2D(uMap, vUv).rgb;
        c = pow(c, vec3(1.6)) * 2.2 * vec3(1.0, 0.85, 0.6);
        gl_FragColor = vec4(c * night * uOn, 1.0);
      }`,
    uniforms: { uMap: { value: map }, uSun: { value: new THREE.Vector3(...SUN) }, uOn: { value: 1 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  })
}

/** The atmosphere: a rim of light round the planet (back faces of a slightly bigger sphere). Turns orange as it melts. */
export function makeAtmosphereMaterial() {
  return new THREE.ShaderMaterial({
    vertexShader: /* glsl */ `varying vec3 vN; varying vec3 vV; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `
      varying vec3 vN; varying vec3 vV; uniform float uMelt;
      void main() {
        // Back faces: k = 0 at the shell's outer edge, ~0.35 at the planet's limb (the rest is behind the planet).
        float k = clamp(-dot(vN, vV), 0.0, 1.0);
        float rim = pow(smoothstep(0.0, 0.27, k), 3.5);
        vec3 c = mix(vec3(0.3, 0.6, 1.0), vec3(1.0, 0.45, 0.12), uMelt);
        gl_FragColor = vec4(c * rim * 0.85, 1.0);
      }`,
    uniforms: { uMelt: { value: 0 } },
    side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  })
}

/** A camera-facing fireball: turbulent edge, hot core cooling to smoke. Premultiplied. */
export function makeFireballMaterial(seed: number) {
  return new THREE.ShaderMaterial({
    vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv; uniform float uAge; uniform float uCool; uniform float uFade; uniform float uSeed;
      ${NOISE}
      ${FIRE}
      void main() {
        vec2 p = vUv * 2.0 - 1.0; float r = length(p);
        float n = fbm(vec3(p * 2.6, uSeed + uAge * 0.7));
        float n2 = fbm(vec3(p * 6.5 + 3.0, uSeed * 1.7 + uAge * 1.3));
        float edge = 0.8 + (n - 0.5) * 0.4;
        float inside = 1.0 - smoothstep(edge - 0.16, edge, r);
        float heat = clamp(1.25 - r * 1.15 + (n2 - 0.5) * 0.7, 0.0, 1.0) * exp(-uAge / uCool);
        vec3 c = fire(heat);
        float al = inside * uFade * mix(0.7, 1.0, smoothstep(0.0, 0.3, heat));
        gl_FragColor = vec4(c * al, al);
      }`,
    uniforms: { uAge: { value: 0 }, uCool: { value: 1.4 }, uFade: { value: 1 }, uSeed: { value: seed } },
    transparent: true, depthWrite: false, depthTest: false, premultipliedAlpha: true, blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  })
}

/** A soft additive glow disc (flashes, a rock's burning head). */
export function makeGlowMaterial() {
  return new THREE.ShaderMaterial({
    vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv; uniform vec3 uColour; uniform float uI;
      void main() { vec2 p = vUv * 2.0 - 1.0; float r2 = dot(p, p); float g = exp(-r2 * 5.0) + 0.6 * exp(-r2 * 40.0); gl_FragColor = vec4(uColour * g * uI, 1.0); }`,
    uniforms: { uColour: { value: new THREE.Color(1, 0.85, 0.6) }, uI: { value: 1 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  })
}

/** Glowing debris points (additive), heat per point. */
export function makeDebrisMaterial() {
  return new THREE.ShaderMaterial({
    vertexShader: /* glsl */ `
      attribute float aHeat; attribute float aSize; varying float vHeat; uniform float uScale;
      void main() { vHeat = aHeat; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = max(1.5, aSize * uScale / -mv.z); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `
      varying float vHeat; ${FIRE}
      void main() { float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.05, d); gl_FragColor = vec4(fire(0.3 + 0.7 * vHeat) * a * (0.35 + 0.65 * vHeat), 1.0); }`,
    uniforms: { uScale: { value: 2500 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  })
}

/** The fiery streak behind every rock: one geometry, rebuilt each frame. */
export function makeTrailMaterial() {
  return new THREE.ShaderMaterial({
    vertexShader: /* glsl */ `attribute vec3 aT; varying vec3 vT; void main() { vT = aT; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec3 vT;
      void main() {
        float u = vT.x, v = vT.y;
        vec3 c = mix(vec3(1.0, 0.95, 0.82), vec3(1.0, 0.45, 0.1), smoothstep(0.0, 0.35, u));
        c = mix(c, vec3(0.6, 0.12, 0.04), smoothstep(0.35, 1.0, u));
        float a = pow(1.0 - u, 1.7) * (1.0 - v * v) * vT.z;
        gl_FragColor = vec4(c * a, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  })
}

// ------------------------------------------------------------------ rocks

/** A lumpy rock: an icosphere pushed in and out by value noise (seeded, so the same every frame). */
export function rockGeometry(seed: number, lumpy: number) {
  // Welded first: an icosphere has its own copy of every corner per face, which pushed apart drew flat facets.
  const ico = new THREE.IcosahedronGeometry(1, 5)
  ico.deleteAttribute('normal')
  ico.deleteAttribute('uv')
  const g = mergeVertices(ico)
  const p = g.attributes.position as THREE.BufferAttribute
  const r = rng(seed)
  const o = [r() * 50, r() * 50, r() * 50]
  const h = (x: number, y: number, z: number) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s) }
  const noise = (x: number, y: number, z: number) => {
    const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), fx = x - ix, fy = y - iy, fz = z - iz
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), sz = fz * fz * (3 - 2 * fz)
    const l = (a: number, b: number, u: number) => a + (b - a) * u
    return l(l(l(h(ix, iy, iz), h(ix + 1, iy, iz), sx), l(h(ix, iy + 1, iz), h(ix + 1, iy + 1, iz), sx), sy),
      l(l(h(ix, iy, iz + 1), h(ix + 1, iy, iz + 1), sx), l(h(ix, iy + 1, iz + 1), h(ix + 1, iy + 1, iz + 1), sx), sy), sz)
  }
  const stretch = [1 + 0.35 * r(), 0.85 + 0.2 * r(), 0.75 + 0.2 * r()]
  const uv: number[] = []
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    const k = 1 + lumpy * ((noise(x * 1.6 + o[0], y * 1.6 + o[1], z * 1.6 + o[2]) - 0.5) * 0.9 + (noise(x * 4.5 + o[1], y * 4.5 + o[2], z * 4.5 + o[0]) - 0.5) * 0.3)
    p.setXYZ(i, x * k * stretch[0], y * k * stretch[1], z * k * stretch[2])
    uv.push(0.5 + Math.atan2(z, x) / (2 * Math.PI), 0.5 + Math.asin(Math.max(-1, Math.min(1, y))) / Math.PI)
  }
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.computeVertexNormals()
  return g
}

// ------------------------------------------------------------------ the scene

function CameraRig({ t }: { t: number }) {
  const { camera } = useThree()
  const c = cameraAt(t)
  const cam = camera as THREE.PerspectiveCamera
  cam.position.set(...c.pos)
  cam.fov = c.fov
  cam.near = 0.01
  cam.far = 200
  cam.up.set(0, 1, 0)
  cam.lookAt(...c.target)
  cam.updateProjectionMatrix()
  cam.updateMatrixWorld()
  return null
}

/** A square that always faces the camera (copies the camera's turn; CameraRig has already set it this frame). */
export function Facing({ pos, size, material, order = 3 }: { pos: Vec; size: number; material: THREE.Material; order?: number }) {
  const { camera } = useThree()
  return (
    <mesh position={pos} quaternion={camera.quaternion.clone()} scale={[size, size, 1]} material={material} renderOrder={order}>
      <planeGeometry args={[2, 2]} />
    </mesh>
  )
}

function Explosion({ i, age, world, size, giant }: { i: number; age: number; world: Vec; size: number; giant: boolean }) {
  const { camera } = useThree()
  const fireball = useMemo(() => makeFireballMaterial(i * 3.7 + 1), [i])
  const flash = useMemo(() => makeGlowMaterial(), [])
  const life = giant ? 5 : 2.2
  if (age < 0 || age > life) return null
  const n = norm(world)
  // The dome rises off the ground and grows fast, then slowly, then fades to smoke.
  const grow = giant ? 1.25 * (1 - Math.exp(-age * 1.6)) + 0.1 : size * (0.25 + 1.2 * (1 - Math.exp(-age * 3.5)))
  const lift = giant ? 0.35 * (1 - Math.exp(-age * 1.2)) : grow * 0.35
  fireball.uniforms.uAge.value = age
  fireball.uniforms.uCool.value = giant ? 2.4 : 1.1
  // Drawn without a depth test (a depth-tested square cut the dome off in a straight line where it met the ground),
  // so one whose impact point faces away from the camera is faded out by hand - the planet would hide it.
  const eye: Vec = [camera.position.x, camera.position.y, camera.position.z]
  // A point n on the globe faces the camera when dot(n, eye) > 1; a little past the limb still shows (the dome rises).
  const seen = Math.max(0, Math.min(1, (dot(n, eye) - 1 + 0.3) / 0.3))
  fireball.uniforms.uFade.value = (1 - Math.min(1, Math.max(0, (age - life * 0.55) / (life * 0.45)))) * (giant ? 1 : seen)
  flash.uniforms.uI.value = (giant ? 3 : 1.4) * Math.exp(-age * (giant ? 3 : 11)) * (giant ? 1 : seen)
  return (
    <>
      <Facing pos={add(n, mul(n, lift))} size={grow} material={fireball} order={4} />
      <Facing pos={add(n, mul(n, 0.05))} size={(giant ? 2.8 : size * 2.8) * (0.6 + 0.4 * Math.min(1, age * 6))} material={flash} order={5} />
    </>
  )
}

/** Every impact's debris as one point cloud. Small ones fall back (ballistic); the giant's flies out and slows. */
function Debris({ t, scale }: { t: number; scale: number }) {
  const material = useMemo(() => makeDebrisMaterial(), [])
  const seeds = useMemo(() => IMPACTS.map((im, k) => {
    const r = rng(100 + k)
    const count = im.giant ? 2600 : k === 0 ? 220 : 70
    return Array.from({ length: count }, () => ({ phi: r() * Math.PI * 2, el: (im.giant ? 0.05 + r() * 0.9 : 0.5 + r() * 0.9), v: im.giant ? 0.3 + r() * 1.5 : (0.25 + r() * 0.9) * (k === 0 ? 1.3 : 0.8), s: 0.003 + r() * (im.giant ? 0.009 : 0.006), cool: 0.6 + r() * 1.4 }))
  }), [])
  const geom = useMemo(() => new THREE.BufferGeometry(), [])
  const pos: number[] = [], heat: number[] = [], size: number[] = []
  impactsAt(t).forEach((im, k) => {
    const life = im.giant ? 10 : 2.6
    if (im.age < 0 || im.age > life) return
    const n = norm(im.world), east = norm(cross([0, 1, 0], n)), north = cross(n, east)
    for (const p of seeds[k]) {
      const a = im.age
      const tang = add(mul(east, Math.cos(p.phi)), mul(north, Math.sin(p.phi)))
      const dir = add(mul(n, Math.sin(p.el)), mul(tang, Math.cos(p.el)))
      let at: Vec
      if (im.giant) {
        // Flung out, slowing, then carried round the planet (a swirling debris cloud - the Moon-forming kind).
        const k2 = 0.45
        const out = add(n, mul(dir, (p.v * (1 - Math.exp(-a * k2))) / k2))
        const turn = 0.12 * a * (0.6 + p.v * 0.5)
        const c = Math.cos(turn), s2 = Math.sin(turn)
        at = [out[0] * c + out[2] * s2, out[1], -out[0] * s2 + out[2] * c]
      } else {
        const g = 0.9
        const up = p.v * Math.sin(p.el) * a - 0.5 * g * a * a
        if (up < -0.02) continue
        at = add(add(n, mul(n, up)), mul(tang, p.v * Math.cos(p.el) * a * (im.size * 2.2)))
      }
      pos.push(...at)
      heat.push(im.giant ? 0.45 + 0.55 * Math.exp(-a / (p.cool * 2.2)) : Math.exp(-a / p.cool))
      size.push(p.s * (im.giant ? 2.4 : 0.8 + im.size * 3))
    }
  })
  geom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geom.setAttribute('aHeat', new THREE.Float32BufferAttribute(heat, 1))
  geom.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1))
  material.uniforms.uScale.value = scale
  if (!pos.length) return null
  return <points geometry={geom} material={material} renderOrder={6} frustumCulled={false} />
}

function Trails({ rocks }: { rocks: RockAt[] }) {
  const { camera } = useThree()
  const material = useMemo(() => makeTrailMaterial(), [])
  const geom = useMemo(() => new THREE.BufferGeometry(), [])
  const p: number[] = [], m: number[] = [], idx: number[] = []
  const eye: Vec = [camera.position.x, camera.position.y, camera.position.z]
  for (const r of rocks) {
    if (r.burning <= 0.01) continue
    const giant = !!r.giant
    const L = Math.min(giant ? 3.2 : 1.4, r.speed * (giant ? 0.9 : 0.4) + r.r * 6) * r.burning
    const head = add(r.pos, mul(r.dir, r.r * 0.4))
    const tail = add(r.pos, mul(r.dir, -L))
    const side = norm(cross(r.dir, norm(sub(head, eye))))
    const w0 = r.r * (giant ? 0.85 : 1.8), w1 = w0 * (giant ? 0.55 : 0.25)
    const base = p.length / 3
    p.push(...add(head, mul(side, w0)), ...add(head, mul(side, -w0)), ...add(tail, mul(side, w1)), ...add(tail, mul(side, -w1)))
    const a = r.alpha * r.burning * (giant ? 2.4 : 1)
    m.push(0, 1, a, 0, -1, a, 1, 1, a, 1, -1, a)
    idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2)
  }
  if (!idx.length) return null
  geom.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
  geom.setAttribute('aT', new THREE.Float32BufferAttribute(m, 3))
  geom.setIndex(idx)
  return <mesh geometry={geom} material={material} renderOrder={3} frustumCulled={false} />
}

function Rocks({ rocks, map, giantMap, round }: { rocks: RockAt[]; map: THREE.Texture | null; giantMap: THREE.Texture | null; round: boolean }) {
  const geoms = useMemo(() => [rockGeometry(1, 0.55), rockGeometry(2, 0.5), rockGeometry(3, 0.6), rockGeometry(4, 0.45), rockGeometry(9, 0.7)], [])
  const material = useMemo(() => new THREE.MeshStandardMaterial({ map: map ?? undefined, color: new THREE.Color(0.85, 0.8, 0.75), roughness: 1, metalness: 0, emissive: new THREE.Color(1, 0.35, 0.06), emissiveIntensity: 0 }), [map])
  const glow = useMemo(() => makeGlowMaterial(), [])
  // The giant rock glows faintly all over (entry heat) as well as at its front.
  // Its own map also glows faintly (emissiveMap), so seen from behind - on its night side - the Moon still reads as
  // the Moon and Mars as Mars instead of a flat brown ball; tinted warm by the entry heat.
  const hot = useMemo(() => new THREE.MeshStandardMaterial({ map: giantMap ?? undefined, roughness: 1, metalness: 0, emissive: new THREE.Color(1, 0.82, 0.7), emissiveMap: giantMap ?? undefined, emissiveIntensity: 0.32 }), [giantMap])
  const sphere = useMemo(() => new THREE.SphereGeometry(1, 96, 96), [])
  return (
    <>
      {rocks.map((r) => {
        const giant = !!r.giant
        const spin = r.key * 1.3
        return (
          <group key={r.key}>
            <mesh geometry={giant && round ? sphere : geoms[giant ? 4 : r.key % 4]} material={giant ? hot : material} position={r.pos} scale={r.r} rotation={[spin + r.pos[0] * 2, spin * 0.7 + r.pos[1] * 3, r.pos[2]]} renderOrder={2} />
            {!giant && <Facing pos={r.pos} size={r.r * 3.2 * r.burning} material={glow} order={5} />}
            {giant && <Facing pos={add(r.pos, mul(r.dir, r.r * 0.9))} size={r.r * 2.2 * r.burning} material={glow} order={5} />}
          </group>
        )
      })}
    </>
  )
}

function Earth({ t, maps, urls }: { t: number; maps: Map<string, THREE.Texture | null>; urls: Record<string, string> }) {
  const day = maps.get(urls.day) ?? null
  const clouds = maps.get(urls.clouds) ?? null
  const night = maps.get(urls.night) ?? null
  const earthMat = useMemo(() => new THREE.MeshStandardMaterial({ map: day ?? undefined, roughness: 0.92, metalness: 0 }), [day])
  const cloudMat = useMemo(() => new THREE.MeshStandardMaterial({ map: clouds ?? undefined, alphaMap: clouds ?? undefined, transparent: true, depthWrite: false, roughness: 1 }), [clouds])
  const nightMat = useMemo(() => (night ? makeNightMaterial(night) : null), [night])
  const surface = useMemo(() => makeSurfaceMaterial(), [])
  const atmo = useMemo(() => makeAtmosphereMaterial(), [])
  const g = giantAt(t)
  const melt = Math.min(1, g.melt / Math.PI)
  const ages = impactsAt(t)
  surface.uniforms.uAge.value = ages.map((a) => a.age)
  surface.uniforms.uMelt.value = g.melt
  surface.uniforms.uShock.value = g.shock
  surface.uniforms.uTime.value = t
  atmo.uniforms.uMelt.value = melt
  cloudMat.opacity = 1 - Math.min(1, melt * 2.2)
  if (nightMat) nightMat.uniforms.uOn.value = 1 - Math.min(1, melt * 3)
  return (
    <group rotation={[0, spinAt(t), 0]}>
      <mesh material={earthMat} renderOrder={0}><sphereGeometry args={[1, 128, 128]} /></mesh>
      {nightMat && <mesh material={nightMat} renderOrder={1}><sphereGeometry args={[1.0015, 128, 128]} /></mesh>}
      <mesh material={surface} renderOrder={1}><sphereGeometry args={[1.003, 160, 160]} /></mesh>
      {clouds && <mesh material={cloudMat} rotation={[0, t * 0.01, 0]} renderOrder={2}><sphereGeometry args={[1.008, 96, 96]} /></mesh>}
      <mesh material={atmo} renderOrder={1}><sphereGeometry args={[1.04, 96, 96]} /></mesh>
    </group>
  )
}

function Moon({ map }: { map: THREE.Texture | null }) {
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ map: map ?? undefined, roughness: 1 }), [map])
  if (!map) return null
  return <mesh material={mat} position={[-3.4, 1.1, -4.5]}><sphereGeometry args={[0.27, 64, 64]} /></mesh>
}

function World({ t, engine }: { t: number; engine: string }) {
  const urls = useMemo(() => ({ day: tex(engine, 'earth-8k.jpg'), clouds: tex(engine, 'earth-clouds.jpg'), night: tex(engine, 'earth-night.jpg'), rock: tex(engine, 'bennu.jpg'), moon: tex(engine, 'moon.jpg'), giant: tex(engine, impactor().texture) }), [engine, impactor().texture])
  const { maps, version, drawn } = useTextures(Object.values(urls))
  const c = cameraAt(t)
  const scale = HEIGHT / (2 * Math.tan(((c.fov / 2) * Math.PI) / 180))
  const rocks = rocksAt(t)
  const g = giantAt(t)
  const hit: Vec = mul(norm(impactsAt(GIANT.t)[IMPACTS.indexOf(GIANT)].world), 1.3)
  return (
    <>
      <CameraRig t={t} />
      <ambientLight intensity={0.05} />
      <directionalLight position={SUN} intensity={2.7} />
      {g.age >= 0 && <pointLight position={hit} intensity={30 * Math.exp(-g.age * 1.2)} decay={0} distance={0} color={new THREE.Color(1, 0.6, 0.25)} />}
      <Earth t={t} maps={maps} urls={urls} />
      {impactor().key !== 'moon' && <Moon map={maps.get(urls.moon) ?? null} />}
      <Rocks rocks={rocks} map={maps.get(urls.rock) ?? null} giantMap={maps.get(urls.giant) ?? null} round={impactor().round} />
      <Trails rocks={rocks} />
      {impactsAt(t).map((im) => <Explosion key={im.i} i={im.i} age={im.age} world={im.world} size={im.size} giant={im.giant} />)}
      <Debris t={t} scale={scale} />
      <DrawNow version={version} onDrawn={drawn} />
    </>
  )
}

/** The starfield moves with where the camera LOOKS, so cuts and turns read against the sky. */
function Sky({ t, engine }: { t: number; engine: string }) {
  const c = cameraAt(t)
  const d = norm(sub(c.target, c.pos))
  const yaw = Math.atan2(d[0], d[2]), pitch = Math.asin(Math.max(-1, Math.min(1, d[1])))
  const W = WIDTH * 3, H = HEIGHT * 2
  const x = -((yaw / (2 * Math.PI) + 0.5) * (W - WIDTH)) % (W - WIDTH)
  const y = -(pitch / Math.PI + 0.5) * (H - HEIGHT)
  return <Img src={tex(engine, 'stars.jpg')} style={{ position: 'absolute', left: x, top: y, width: W, height: H, objectFit: 'cover', filter: 'brightness(2.2) contrast(1.15)' }} />
}

function Bar({ t }: { t: number }) {
  const b = barAt(t)
  return (
    <div style={{ position: 'absolute', left: 0, top: 0, width: WIDTH, zIndex: 3 }}>
      <div style={{ height: SAFE.top - 30, background: 'transparent' }} />
      <div style={{ background: '#fff', color: '#0b0d12', textAlign: 'center', padding: '18px 40px 22px', fontFamily: HOOK_FONT, boxShadow: '0 10px 30px rgba(0,0,0,0.45)' }}>
        <div style={{ fontSize: 58, fontWeight: 900, lineHeight: 1.1, letterSpacing: '0.04em' }}>{b.top}</div>
        <div style={{ fontSize: 50, fontWeight: 800, lineHeight: 1.15, letterSpacing: '0.02em' }}>{b.line}</div>
      </div>
    </div>
  )
}

export function ImpactScene({ engine, impactor: which }: ImpactProps) {
  setImpactor(which) // first: everything below reads the timeline
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const t = frame / fps
  const g = giantAt(t)
  const first = t - IMPACTS[0].t
  const flash = Math.max(g.flash * 0.95, first >= 0 ? 0.3 * Math.exp(-first * 9) : 0)
  return (
    <AbsoluteFill style={{ background: '#000', overflow: 'hidden' }}>
      <Sky t={t} engine={engine} />
      <ThreeCanvas width={WIDTH} height={HEIGHT} flat camera={{ fov: 42, near: 0.01, far: 200, position: [0, 0, 4] }} style={{ position: 'absolute', left: 0, top: 0 }}>
        <World t={t} engine={engine} />
      </ThreeCanvas>
      {flash > 0.002 && <AbsoluteFill style={{ background: '#fff4e0', opacity: flash }} />}
      <Bar t={t} />
    </AbsoluteFill>
  )
}
