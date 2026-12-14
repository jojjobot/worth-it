/**
 * The textured 3D spheres. ONE WebGL canvas over the whole frame, not one per planet, with
 * an orthographic camera measured in screen pixels - so a sphere lands exactly where
 * layout.ts put the flat circle, and the camera pull-back, labels and ground are untouched.
 * The background is transparent: the scene's own background shows through.
 *
 * Everything that moves is worked out from the frame number, so the preview and the export
 * turn each planet identically.
 */
import { useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { ThreeCanvas } from '@remotion/three'
import { continueRender, delayRender, useCurrentFrame, useVideoConfig } from 'remotion'
import * as THREE from 'three'
import { useThree } from '@react-three/fiber'
import { HEIGHT, ORBIT_DECO, WIDTH, type RingDraw } from '../lib/layout'
import { CraftMesh, type CraftBall } from './Craft3D'
import { STAR_CHARACTERS, glowReach, haloShape, hasSpots, starCharacter, starColour, starLook, starVariety } from '../lib/stars'
import { ANKI_STAR, makeGlowMaterial, makeStarMaterial, setGlowFrame, setStarFrame } from './starShader'
import { BuildAhead, WhenBuilt } from './WhenBuilt'
import { makeHoleMaterial, setHoleFrame } from './blackHoleShader'
import { holeLook, type HoleLook } from '../lib/blackholes'
import { makeMicroMaterial, setMicroFrame } from './microShader'
import type { MicroLook } from '../lib/micro'
import { makeStormMaterial, setStormFrame } from './stormShader'
import { makeFaceMaterial, setFaceFrame } from './faceShader'
import { PUNCH_LIGHT, PUNCH_RINGS, tintFor } from '../lib/punch'
import type { StormLook } from '../lib/storm'
import type { CosmicLook } from '../lib/cosmic'
import { makeCosmicMaterial, setCosmicFrame } from './cosmicShader'
import { orbiterAt, RING_TURN_SECONDS, type RingLook } from '../lib/ring'
import { makeProfileTexture, makeRingMaterial, setRingFrame } from './ringShader'
import { isSaturn, lifeVertex, planetLifeFragment, ringLifeFragment } from './saturnLife'

/** The lighting. `sun` is a direction (x right, y up, z towards the viewer). */
const LIGHT = { sun: [-1, 0.75, 0.55] as [number, number, number], strength: 2.6, ambient: 0.1 }
/** The lamp for the Style: Punch lights harder with less fill, so the terminator is a clear line. */
const lightFor = (punch: boolean) => (punch ? { ...LIGHT, ...PUNCH_LIGHT } : LIGHT)
/**
 * "Evenly lit" (settings.evenLight, 2026-10-25, the user: glowier, like An-Ki's Outerverse): mostly fill light and a soft
 * lamp, so every globe glows all round instead of showing a dark night side. Off: the lamp above.
 */
const EVEN_LIGHT = { ...LIGHT, strength: 1.6, ambient: 3.5 }
/**
 * "Soft light" (settings.softLight, 2026-11-21, the user: "overwork the textures" - evenly lit washed Europa out to white):
 * the lamp from the upper left at full strength and enough fill that the night side stays a dim, readable colour, never
 * black - like the planets in An-Ki's "Venus to the Sun". Ring shadows at EVEN_SHADE.
 */
const SOFT_LIGHT = { ...LIGHT, strength: 2.3, ambient: 0.75 }
/**
 * The Showcase look (settings.showcase, 2026-11-22, the user: "better looking and higher quality"): Punch's hard lamp but
 * enough fill that the night side shows its surface faintly - with Punch's 0.035 it went pitch black and the rim light drew
 * a grey ring round nothing.
 */
/**
 * An-Ki look (settings.ankiLook, 2026-12-04): the lamp sits just above-left of the CAMERA, so every globe shows its whole
 * face with a natural soft darkening towards the edge - measured off An-Ki's 5.1M "Largest vs Smallest", where 30-50% of
 * each of our planets was night side and theirs showed the full map.
 */
const FACE_LIGHT = { sun: [-0.25, 0.3, 1] as [number, number, number], strength: 2.5, ambient: 0.32 }
const FACE_EARTH = { ...FACE_LIGHT, strength: 3.1, ambient: 0.2 }
const SHOWCASE_LIGHT = { ...LIGHT, ...PUNCH_LIGHT, ambient: 0.16 }
/** Showcase: crater relief (bump-lit from the map itself) on every rocky or icy world, not just the Moon, Mars and Mercury. */
const SHOWCASE_RELIEF = { match: /(^|[^a-z])(2k_)?(vesta|ceres|pluto|charon|mimas|tethys|dione|rhea|iapetus|enceladus|titania|oberon|umbriel|ariel|miranda|triton|callisto|ganymede|europa|io|phobos|deimos|eros|bennu|ryugu|crowd|plastic|salt)(-surface)?\.jpg/i, bump: 0.6, turnSeconds: 10 } // + the made 'stuff' balls (2026-12-05)
/** Showcase: a thin glowing atmosphere (the same fresnel shell as Mars') on the worlds that have one. Colours are a look, not a measurement. */
const SHOWCASE_AIR: { match: RegExp; air: [number, number, number] }[] = [
  { match: /(^|[^a-z])(2k_)?venus(_atmosphere)?\.jpg/i, air: [1.0, 0.86, 0.55] },
  { match: /(^|[^a-z])(2k_)?pluto\.jpg/i, air: [0.3, 0.42, 0.62] },
  { match: /(^|[^a-z])(2k_)?titan\.jpg/i, air: [1.0, 0.62, 0.25] },
  { match: /(^|[^a-z])(2k_)?uranus(-bands)?\.jpg/i, air: [0.55, 0.95, 1.0] },
  { match: /(^|[^a-z])(2k_)?neptune\.jpg/i, air: [0.35, 0.58, 1.0] },
  { match: /(^|[^a-z])(2k_)?jupiter\.jpg/i, air: [1.0, 0.88, 0.7] },
]
/** One full turn every this many seconds. 30 s was invisible in a 2-5 s hold (2026-10-17, the user: movement that is obviously noticeable); 10 s = 36 degrees a second. */
const TURN_SECONDS = 10

export type Ball3D = {
  key: string
  /** Centre and radius in screen pixels. */
  cx: number
  cy: number
  r: number
  /** A planet's surface picture (null for a star). */
  texture: string | null
  /** The rings (picture, inner/outer edge in radii, tilt), or null for none. */
  ring: RingDraw | null
  /** A star's temperature. Drawn self-lit by the star shader, not by the lamp. */
  kelvin: number | null
  /**
   * Which star this is in the row (0 = the first star), so the characters go in turn over the STARS: by line
   * number, two stars with a planet or hole between them could wear the same one (2026-10-21: Sun and Antares).
   */
  star?: number
  /** star3d: a colour typed on the line, instead of the temperature's. */
  starColour?: string | null
  /**
   * A colour typed on a sphere3d line, 0-1 with its brightest channel at 1: it MULTIPLIES the texture, so
   * the bands stay and take its colour (2026-10-18: three exoplanets all wore jupiter.jpg). None = as is.
   */
  colour?: [number, number, number]
  /** A black hole: its look, and how far (px) its square reaches each way from the centre. `r` is the shadow's radius. */
  hole?: { look: HoleLook; half: number }
  /** Something microscopic: its look, half its body's bigger side (px) and half its square (px). */
  micro?: { look: MicroLook; body: number; half: number; haze?: number }
  /** A storm: its look, half its box on screen (px) and half the rectangle drawn (px). */
  storm?: { look: StormLook; half: { x: number; y: number }; rect: { x: number; y: number } }
  /** Neon line-work (cosmic): its look, and half its drawn square (px). `r` is the shape's radius. */
  cosmic?: { look: CosmicLook; half: number; alpha: number }
  /**
   * A ring system: its look, and the body in the middle (radius px; `texture` null = plain ball,
   * its picture not found). `r` is the ring's OUTER radius on screen.
   */
  ringSystem?: { look: RingLook; body: { r: number; texture: string | null } | null; orbiter?: { r: number; texture: string | null } | null }
  /**
   * The @zoomfrom body, drawn per pixel at any size (faceShader.ts): its turn and tilt, the clouds'
   * drift, and the extra maps it wears (Earth's clouds and city lights) - null where there are none.
   */
  face?: { turn: number; tilt: number; cloud: number; clouds: string | null; night: string | null }
}

/** A planet's face, worked out per pixel over the whole frame (faceShader.ts) - any size at all. */
function FaceMesh({ ball, map, clouds, night, punch, anki = false }: { ball: Ball3D; map: THREE.Texture; clouds: THREE.Texture | null; night: THREE.Texture | null; punch: boolean; anki?: boolean }) {
  // An-Ki look: the detailed Earth lit from the front too (its own shader ignores the canvas lamp); a little stronger, as its sum is darker.
  const light = anki ? FACE_EARTH : lightFor(punch)
  const tint = tintFor(ball.texture, punch)
  const material = useMemo(() => makeFaceMaterial({ day: map, clouds, night }, light.sun, light.strength, light.ambient, tint), [map, clouds, night, light.strength, light.ambient, tint.join()])
  useEffect(() => () => material.dispose(), [material])
  const f = ball.face!
  setFaceFrame(material, { x: ball.cx - WIDTH / 2, y: HEIGHT / 2 - ball.cy }, ball.r, f.turn, f.tilt, f.cloud)
  return (
    <mesh material={material} renderOrder={0}>
      <planeGeometry args={[WIDTH, HEIGHT]} />
    </mesh>
  )
}

/** A storm: one camera-facing rectangle, drawn - and kept turning - by the storm shader. */
function StormMesh({ ball, seconds, punch }: { ball: Ball3D; seconds: number; punch: boolean }) {
  const look = ball.storm!.look
  const material = useMemo(() => makeStormMaterial(look), [look])
  useEffect(() => () => material.dispose(), [material])
  setStormFrame(material, seconds, ball.storm!.half, ball.storm!.rect, punch)
  return (
    <mesh position={[ball.cx - WIDTH / 2, HEIGHT / 2 - ball.cy, 0]} material={material} renderOrder={2}>
      <planeGeometry args={[2 * ball.storm!.rect.x, 2 * ball.storm!.rect.y]} />
    </mesh>
  )
}

/** Neon line-work: one camera-facing square, drawn - and kept moving, pulsing on the beat - by the cosmic shader. */
function CosmicMesh({ ball, seconds, beat }: { ball: Ball3D; seconds: number; beat: { period: number; offset: number } | null }) {
  const look = ball.cosmic!.look
  const material = useMemo(() => makeCosmicMaterial(look), [look])
  useEffect(() => () => material.dispose(), [material])
  setCosmicFrame(material, seconds, ball.r, beat, ball.cosmic!.alpha, ball.cosmic!.half / Math.max(ball.r, 1e-6))
  return (
    <mesh position={[ball.cx - WIDTH / 2, HEIGHT / 2 - ball.cy, 0]} material={material} renderOrder={2}>
      <planeGeometry args={[2 * ball.cosmic!.half, 2 * ball.cosmic!.half]} />
    </mesh>
  )
}

/** A microscopic thing: one camera-facing square, drawn by the micro shader. */
function MicroMesh({ ball, seconds }: { ball: Ball3D; seconds: number }) {
  const look = ball.micro!.look
  const material = useMemo(() => makeMicroMaterial(look), [look])
  useEffect(() => () => material.dispose(), [material])
  setMicroFrame(material, seconds, ball.micro!.body, ball.micro!.half, ball.micro!.haze ?? 1)
  const side = 2 * ball.micro!.half
  return (
    <mesh position={[ball.cx - WIDTH / 2, HEIGHT / 2 - ball.cy, 0]} material={material} renderOrder={2}>
      <planeGeometry args={[side, side]} />
    </mesh>
  )
}

/** A black hole: one camera-facing square, every pixel of it traced by the black hole shader. */
/** Cinematic black holes are seen at least this many degrees from face-on (90 = edge-on). */
const CINE_TILT = 84

function HoleMesh({ ball, seconds, detail = false }: { ball: Ball3D; seconds: number; detail?: boolean }) {
  const look = ball.hole!.look
  const material = useMemo(() => makeHoleMaterial(look), [look])
  useEffect(() => () => material.dispose(), [material])
  setHoleFrame(material, seconds, ball.r, ball.hole!.half)
  // Look step "Detailed black hole discs" (settings.holeDetail): the ranking video's fine filaments in the disc.
  // 2026-12-14: it is now the CINEMATIC look (uDetail 2: ringlets, flames, dust lanes, glowing haze, twisting jets),
  // seen nearer edge-on like the user's Gargantua references - every look at least CINE_TILT from face-on.
  material.uniforms.uDetail.value = detail ? 2 : 0
  material.uniforms.uTilt.value = (detail ? Math.max(look.tilt, CINE_TILT) : look.tilt) * Math.PI / 180
  const side = 2 * ball.hole!.half
  return (
    <mesh position={[ball.cx - WIDTH / 2, HEIGHT / 2 - ball.cy, 0]} material={material} renderOrder={2}>
      <planeGeometry args={[side, side]} />
    </mesh>
  )
}

/** The black hole's shader (one program, whatever the look), built before the first hole slides in. */
const holeMaterials = () => [makeHoleMaterial(holeLook(0, 'ahead', null))]

/** One of every star character, so all their shaders are built before the first star slides in. */
function starMaterials() {
  const look = starLook(5772, 0)
  return Array.from({ length: STAR_CHARACTERS.length }, (_, k) => makeStarMaterial(look, starVariety(1), starCharacter(k, 1), 1, null))
}

/** A steady number from a star's key, so its face of the texture is the same in every frame and render. */
function seedOf(key: string): number {
  let h = 2166136261
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619)
  return ((h >>> 0) % 1000) / 10
}

/**
 * One star: the Sun's texture recoloured to its temperature, turned to its own face, turning at
 * its own slow speed - and its glow behind it. Materials made once, then only fed the time.
 */
function StarMesh({ ball, surface, seconds, spots, anki = false }: { ball: Ball3D; surface: THREE.Texture | null; seconds: number; spots: boolean; anki?: boolean }) {
  const kelvin = ball.kelvin!
  const seed = seedOf(ball.key)
  const variety = useMemo(() => starVariety(seed), [seed])
  // Its character goes in turn over the stars in the row (else by line: the key starts with the line number).
  const k = ball.star ?? (parseInt(ball.key, 10) || 0)
  const character = useMemo(() => starCharacter(k, seed), [k, seed])
  const { material, glow } = useMemo(() => {
    if (surface) { surface.wrapS = THREE.RepeatWrapping; surface.needsUpdate = true } // its own longitude wraps round
    return { material: makeStarMaterial(starLook(kelvin, k, ball.starColour), variety, character, seed, surface), glow: makeGlowMaterial(starColour(kelvin, k, ball.starColour)) }
  }, [kelvin, k, ball.starColour, seed, variety, character, surface])
  useEffect(() => () => { material.dispose(); glow.dispose() }, [material, glow])
  setStarFrame(material, seconds, hasSpots(kelvin, spots), anki)
  const shape = haloShape(kelvin, ball.r)
  setGlowFrame(glow, ball.r, shape, anki ? ANKI_STAR.glow : 1)
  const side = 2 * ball.r * (1 + glowReach(shape))
  return (
    <group position={[ball.cx - WIDTH / 2, HEIGHT / 2 - ball.cy, 0]}>
      {/* The glow: a square through the centre, facing the camera; the star's front half hides its middle. */}
      <mesh material={glow} renderOrder={1}>
        <planeGeometry args={[side, side]} />
      </mesh>
      <mesh material={material} rotation={[0, (seconds / variety.turnSeconds) * 2 * Math.PI, 0]}>
        <sphereGeometry args={[ball.r, 96, 96]} />
      </mesh>
    </group>
  )
}

/**
 * A flat ring of radius 1 at the outer edge, its hole `hole` of that. RingGeometry's own
 * texture mapping lays a picture ACROSS the disc; the ring picture is a strip running from
 * the inner edge (left) to the outer edge (right), so every point is re-mapped by how far out
 * it is. One per hole size, made once.
 */
const ringGeometries = new Map<number, THREE.RingGeometry>()
function ringGeometry(hole: number) {
  let g = ringGeometries.get(hole)
  if (g) return g
  g = new THREE.RingGeometry(hole, 1, 256, 1)
  const pos = g.attributes.position
  const uv = g.attributes.uv
  const v = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i)
    uv.setXY(i, (v.length() - hole) / (1 - hole), 0.5)
  }
  ringGeometries.set(hole, g)
  return g
}

/** Towards the sun, in the canvas's own space (the directional light shines from LIGHT.sun). */
const SUN_DIR = new THREE.Vector3(...LIGHT.sun).normalize()
/** How much a fully solid bit of ring (or the planet) darkens what it shades: not quite all - the ambient remains. */
const SHADE = 0.85
/** ...and how dark with "Evenly lit": a faint shade, or the band stays pitch black on a globe lit all round. */
const EVEN_SHADE = 0.25

/**
 * The shadow band. Worked out, not a shadow map: a shadow map would also let a big planet
 * throw shadows across its NEIGHBOURS, and here each object is lit as if by its own sun.
 *  - on the PLANET: from each point, follow the line towards the sun to the ring plane; how
 *    solid the ring picture is at that distance from the centre is how dark the point gets.
 *  - on the RINGS: from each point, does the line towards the sun pass through the planet?
 * Both hook into three's own material (onBeforeCompile), so the lighting is otherwise untouched.
 */
type ShadowUniforms = {
  uCentre: { value: THREE.Vector3 }
  uNormal: { value: THREE.Vector3 }
  uSun: { value: THREE.Vector3 }
  uRadius: { value: number }
  uInner: { value: number }
  uOuter: { value: number }
  uRingMap: { value: THREE.Texture | null }
  /** Saturn's movement (saturnLife.ts): seconds into the video, and the ring's hole as a share of its outer edge. */
  uTime: { value: number }
  uHole: { value: number }
  /** How dark a full shadow makes it (SHADE, or EVEN_SHADE when evenly lit). */
  uShade: { value: number }
}

const worldVarying = (shader: THREE.WebGLProgramParametersWithUniforms) => {
  shader.vertexShader = 'varying vec3 vShadowWorld;\n' + shader.vertexShader.replace(
    '#include <project_vertex>',
    '#include <project_vertex>\n  vShadowWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;',
  )
}
const SHADOW_HEAD = `
varying vec3 vShadowWorld;
uniform vec3 uCentre;
uniform vec3 uNormal;
uniform vec3 uSun;
uniform float uRadius;
uniform float uInner;
uniform float uOuter;
uniform sampler2D uRingMap;
uniform float uShade;
`

/** The planet's material with the rings' shadow falling across it. */
function planetMaterial(map: THREE.Texture, u: ShadowUniforms, life = false) {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 1, metalness: 0 })
  // three caches programs by onBeforeCompile's TEXT, which is the same with and without the movement.
  m.customProgramCacheKey = () => 'planet:' + (life ? 'life' : 'still')
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u)
    worldVarying(shader)
    if (life) {
      shader.vertexShader = lifeVertex(shader.vertexShader)
      shader.fragmentShader = planetLifeFragment(shader.fragmentShader)
    }
    shader.fragmentShader = SHADOW_HEAD + shader.fragmentShader.replace('#include <dithering_fragment>', `
  {
    float facing = dot(uSun, uNormal);
    if (abs(facing) > 1e-4) {
      float t = dot(uCentre - vShadowWorld, uNormal) / facing;
      if (t > 0.0) {
        float r = length(vShadowWorld + uSun * t - uCentre) / uRadius;
        float across = (r - uInner) / (uOuter - uInner);
        if (across > 0.0 && across < 1.0) {
          gl_FragColor.rgb *= 1.0 - uShade * texture2D(uRingMap, vec2(across, 0.5)).a;
        }
      }
    }
  }
  #include <dithering_fragment>`)
  }
  return m
}

/** The rings' material, with the planet's shadow falling across them. */
function ringMaterial(map: THREE.Texture, u: ShadowUniforms, punch = false, life = false) {
  // The sun grazes the ring plane, which left the rings dull grey; a little of the ring's
  // own colour as glow brings them up to the planet's brightness. Punch: brighter still, and the
  // gaps between the bands cleaner - faint ringlets dropped, the bands made more solid.
  const m = new THREE.MeshStandardMaterial({
    map, emissiveMap: map, emissive: new THREE.Color('#ffffff'), emissiveIntensity: punch ? PUNCH_RINGS.emissive : 0.45,
    transparent: true, side: THREE.DoubleSide, depthWrite: false, roughness: 1, metalness: 0,
  })
  // Both looks share onBeforeCompile's source text, which is what three caches programs by.
  m.customProgramCacheKey = () => 'rings:' + (punch ? 'punch' : 'natural') + (life ? ':life' : '')
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u)
    worldVarying(shader)
    if (punch) {
      shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>',
        `#include <map_fragment>\n  diffuseColor.a = smoothstep(${PUNCH_RINGS.gapLow.toFixed(3)}, ${PUNCH_RINGS.gapHigh.toFixed(3)}, diffuseColor.a);`)
    }
    if (life) {
      shader.vertexShader = lifeVertex(shader.vertexShader)
      shader.fragmentShader = ringLifeFragment(shader.fragmentShader)
    }
    shader.fragmentShader = SHADOW_HEAD + shader.fragmentShader.replace('#include <dithering_fragment>', `
  {
    vec3 toCentre = uCentre - vShadowWorld;
    float along = dot(toCentre, uSun);
    if (along > 0.0) {
      float miss = length(toCentre - uSun * along) / uRadius; // how far the sun-line passes from the centre
      gl_FragColor.rgb *= 1.0 - uShade * (1.0 - smoothstep(0.97, 1.0, miss));
    }
  }
  #include <dithering_fragment>`)
  }
  return m
}

/**
 * Rocky worlds get more to look at (2026-10-16, the user: the Moon and Mars opening was "kinda boring"):
 * RELIEF from their own map (bump-lit, so craters and canyons catch the low sun), a turn you can SEE
 * (`turnSeconds`, not the gas giants' slow 30 s), and a thin glowing ATMOSPHERE where they have one.
 * Found by the texture's file name; nothing else changes.
 */
const ROCKY: { match: RegExp; bump: number; turnSeconds: number; air: [number, number, number] | null }[] = [
  { match: /(^|[^a-z])(2k_)?moon\.jpg/i, bump: 0.7, turnSeconds: 10, air: null },
  { match: /(^|[^a-z])(2k_)?mars\.jpg/i, bump: 0.8, turnSeconds: 10, air: [1.0, 0.48, 0.24] },
  { match: /(^|[^a-z])(2k_)?mercury\.jpg/i, bump: 0.7, turnSeconds: 10, air: null },
]
const rockyOf = (texture: string | null, showcase = false) => {
  if (!texture) return null
  const own = ROCKY.find((r) => r.match.test(texture))
  if (own || !showcase) return own ?? null
  // Cached per texture: Globe keys its material on this object, and a new one every frame would rebuild it every frame.
  if (!SHOWCASE_CACHE.has(texture)) {
    const air = SHOWCASE_AIR.find((a) => a.match.test(texture))?.air ?? null
    const relief = SHOWCASE_RELIEF.match.test(texture)
    // Air but no relief (the gas giants, Venus's clouds): bump 0 and the ordinary slow turn (turnSeconds 0).
    SHOWCASE_CACHE.set(texture, relief ? { match: SHOWCASE_RELIEF.match, bump: SHOWCASE_RELIEF.bump, turnSeconds: SHOWCASE_RELIEF.turnSeconds, air } : air ? { match: /$^/, bump: 0, turnSeconds: 0, air } : null)
  }
  return SHOWCASE_CACHE.get(texture) ?? null
}
const SHOWCASE_CACHE = new Map<string, (typeof ROCKY)[number] | null>()
/** The atmosphere: a shell AIR.size x the radius, bright at the limb (fresnel), only on the sunlit side. */
const AIR = { size: 1.045, power: 3.0, strength: 1.4 }
function airMaterial(colour: [number, number, number]) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide,
    uniforms: { uColour: { value: new THREE.Vector3(...colour) }, uSun: { value: SUN_DIR.clone() } },
    vertexShader: `varying vec3 vN; void main() { vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 uColour; uniform vec3 uSun; varying vec3 vN;
      void main() {
        // Brightest AT the planet's edge, fading to nothing outwards (2026-12-09): brightest at the shell's own outer edge,
        // it drew a detached outline round Neptune, Jupiter and Titan with a dark gap inside it.
        float rho = sqrt(max(0.0, 1.0 - vN.z * vN.z)); float limb = ${(1 / AIR.size).toFixed(4)};
        float rim = rho < limb ? 0.55 * pow(rho / limb, 9.0) : 0.55 * pow(clamp((1.0 - rho) / (1.0 - limb), 0.0, 1.0), 1.6);
        float day = smoothstep(-0.25, 0.6, dot(vN, uSun));
        float a = clamp(rim * day * ${AIR.strength.toFixed(2)}, 0.0, 1.0);
        gl_FragColor = vec4(uColour * a, a);
      }`,
  })
}

/** A textured planet, and its rings if it has them, each shading the other. */
/** How strongly a lava world's own map glows (2026-11-25; 1 = the map at full brightness with no lamp). */
const LAVA_GLOW = 0.55

function Globe({ ball, map, ringMap, moonMap = null, turn, seconds, punch, even = false, showcase = false, anki = false }: { ball: Ball3D; map: THREE.Texture; ringMap: THREE.Texture | undefined; moonMap?: THREE.Texture | null; turn: number; seconds: number; punch: boolean; even?: boolean; showcase?: boolean; anki?: boolean }) {
  const ring = ringMap ? ball.ring : null
  // `| orbit` / `| moon:` (layout ORBIT_DECO): a ring of orbit-line.png with a moon riding it. The planet is NOT tipped
  // with it (tipped 72 degrees it would show its pole), only real rings tip their planet.
  const orbitDeco = !!ring?.moon
  const tilt = ((ring?.tilt ?? 0) * Math.PI) / 180
  // Lying flat (edge-on) is -90 degrees about x; tipped `tilt` back towards the viewer, so the
  // rings show as an open ellipse, the far half behind the planet.
  const rotation = new THREE.Euler(-Math.PI / 2 + tilt, 0, 0)
  const uniforms = useMemo<ShadowUniforms>(() => ({
    uCentre: { value: new THREE.Vector3() }, uNormal: { value: new THREE.Vector3() }, uSun: { value: SUN_DIR.clone() },
    uRadius: { value: 1 }, uInner: { value: 1 }, uOuter: { value: 2 }, uRingMap: { value: null },
    uTime: { value: 0 }, uHole: { value: 0.5 }, uShade: { value: SHADE },
  }), [])
  uniforms.uShade.value = even ? EVEN_SHADE : SHADE
  // Saturn moves: flowing bands, orbiting ring clumps, spokes (saturnLife.ts). Nothing else does.
  const life = isSaturn(ball.texture)
  uniforms.uTime.value = seconds
  // Punch: the planets whose look IS their colour pushed further (Mars redder, ice giants cyan).
  const own = ball.colour ?? [1, 1, 1]
  const tint = tintFor(ball.texture, punch).map((v, i) => v * own[i]) as [number, number, number]
  const rocky = rockyOf(ball.texture, showcase)
  const spin = rocky?.turnSeconds ? (seconds / rocky.turnSeconds) * 2 * Math.PI : turn
  const planet = useMemo(() => {
    const m = ring || life ? planetMaterial(map, uniforms, life) : new THREE.MeshStandardMaterial({ map, roughness: 1, metalness: 0 })
    if (rocky && rocky.bump > 0 && !ring && !life) { m.bumpMap = map; m.bumpScale = rocky.bump }
    // A lava world (lava-world.jpg, 55 Cancri e) shines by its own heat: the glowing seams and seas light up the night
    // side too, the dark crust stays dark (emissive = the map itself).
    if (/lava/i.test(ball.texture ?? '')) { m.emissiveMap = map; m.emissive.set('#ffffff'); m.emissiveIntensity = LAVA_GLOW }
    m.color.setRGB(...tint)
    return m
  }, [map, !!ring, life, uniforms, tint.join(), rocky])
  // An-Ki look: no atmosphere shell - lit from the front its fresnel edge drew an outline all the way round (Jupiter, Mars).
  const air = useMemo(() => (rocky?.air && !anki ? airMaterial(rocky.air) : null), [rocky, anki])
  useEffect(() => () => air?.dispose(), [air])
  const rings = useMemo(() => (ring && ringMap ? ringMaterial(ringMap, uniforms, punch, life) : null), [ringMap, !!ring, uniforms, punch, life])
  useEffect(() => () => { planet.dispose(); rings?.dispose() }, [planet, rings])
  const at = new THREE.Vector3(ball.cx - WIDTH / 2, HEIGHT / 2 - ball.cy, 0)
  if (ring) {
    uniforms.uCentre.value.copy(at)
    uniforms.uNormal.value.set(0, 0, 1).applyEuler(rotation)
    uniforms.uRadius.value = ball.r
    uniforms.uInner.value = ring.inner
    uniforms.uOuter.value = ring.outer
    uniforms.uRingMap.value = ringMap ?? null
    uniforms.uHole.value = ring.inner / ring.outer
  }
  return (
    <group position={at}>
      {/* A ringed planet is tipped with its rings, so its bands run parallel to them (and the
          flowing bands and the spin can be SEEN curving round it). */}
      <group rotation={[orbitDeco ? 0 : tilt, 0, 0]}>
        <mesh rotation={[0, spin, 0]} material={planet}>
          <sphereGeometry args={[ball.r, 64, 64]} />
        </mesh>
      </group>
      {orbitDeco && ring && <OrbitMoon r={ball.r} ring={ring} rotation={rotation} map={moonMap} seconds={seconds} />}
      {air && (
        <mesh material={air} renderOrder={1}>
          <sphereGeometry args={[ball.r * AIR.size, 64, 64]} />
        </mesh>
      )}
      {ring && rings && (
        <mesh geometry={ringGeometry(ring.inner / ring.outer)} scale={[ball.r * ring.outer, ball.r * ring.outer, 1]} rotation={rotation} material={rings} />
      )}
    </group>
  )
}

/**
 * The moon riding a planet's decorative orbit (ORBIT_DECO): in the ring's own plane, mid-way across the line, one lap
 * in `lap` s from the front lower right, anticlockwise seen from above. Its own picture, lit by the same lamp; without one
 * a small glowing dot. Depth-tested like everything else, so it passes behind the planet.
 */
function OrbitMoon({ r, ring, rotation, map, seconds }: { r: number; ring: RingDraw; rotation: THREE.Euler; map: THREE.Texture | null; seconds: number }) {
  const material = useMemo(() => (map ? new THREE.MeshStandardMaterial({ map, roughness: 1, metalness: 0 }) : new THREE.MeshBasicMaterial({ color: new THREE.Color(0.85, 0.95, 1) })), [map])
  useEffect(() => () => material.dispose(), [material])
  const R = r * (ring.inner + ring.outer) / 2
  const a = (seconds / ORBIT_DECO.lap) * 2 * Math.PI - Math.PI / 2
  const at = new THREE.Vector3(Math.cos(a) * R, Math.sin(a) * R, 0).applyEuler(rotation)
  const size = r * ORBIT_DECO.moon * (map ? 1 : 0.6)
  return (
    <mesh position={at} rotation={[0, (seconds / 10) * 2 * Math.PI, 0]} material={material}>
      <sphereGeometry args={[size, 32, 32]} />
    </mesh>
  )
}

/**
 * A ring system: the tilted band (ringShader.ts), turning slowly in its own plane, and the body in
 * its middle if the line names one - its equator lined up with the rings, each shading the other.
 * The planet takes the rings' shadow from the same profile strip the rings are drawn from.
 */
function RingSystemMesh({ ball, map, orbiterMap, seconds, punch }: { ball: Ball3D; map: THREE.Texture | null; orbiterMap: THREE.Texture | null; seconds: number; punch: boolean }) {
  const { look, body, orbiter } = ball.ringSystem!
  const tilt = (look.tilt * Math.PI) / 180
  // Lying flat (edge-on) is -90 degrees about x; tipped `tilt` back towards the viewer.
  const rotation = new THREE.Euler(-Math.PI / 2 + tilt, 0, 0)
  const profile = useMemo(() => makeProfileTexture(look), [look])
  const ring = useMemo(() => makeRingMaterial(look, profile, SUN_DIR), [look, profile])
  const uniforms = useMemo<ShadowUniforms>(() => ({
    uCentre: { value: new THREE.Vector3() }, uNormal: { value: new THREE.Vector3() }, uSun: { value: SUN_DIR.clone() },
    uRadius: { value: 1 }, uInner: { value: 1 }, uOuter: { value: 2 }, uRingMap: { value: null }, uTime: { value: 0 }, uHole: { value: 0.5 }, uShade: { value: SHADE },
  }), [])
  // No picture for the body: a plain ball in the ring's own colour, lightened.
  const plain = useMemo(() => {
    const c = look.colour.map((v) => Math.round((0.55 * v + 0.45) * 255))
    const t = new THREE.DataTexture(new Uint8Array([c[0], c[1], c[2], 255]), 1, 1, THREE.RGBAFormat)
    t.colorSpace = THREE.SRGBColorSpace
    t.needsUpdate = true
    return t
  }, [look])
  const tint = tintFor(body?.texture ?? null, punch)
  const planet = useMemo(() => {
    if (!body) return null
    const m = planetMaterial(map ?? plain, uniforms)
    m.color.setRGB(...tint)
    // A star in the middle (body:star.jpg / sun.jpg, 2026-11-18) shines by itself: no dark night side.
    if (map && isStarFile(body.texture)) {
      m.emissiveMap = map
      m.emissive.set('#ffffff')
      m.emissiveIntensity = 1
    }
    return m
  }, [!!body, map, plain, uniforms, tint.join()])
  // The planet riding on the ring (orbiter:), lit by the same lamp; a star shines by itself.
  const rider = useMemo(() => {
    if (!orbiter) return null
    const m = new THREE.MeshStandardMaterial({ map: orbiterMap ?? plain, roughness: 1, metalness: 0 })
    m.color.setRGB(...tintFor(orbiter.texture, punch))
    if (orbiterMap && isStarFile(orbiter.texture)) {
      m.emissiveMap = orbiterMap
      m.emissive.set('#ffffff')
    }
    return m
  }, [!!orbiter, orbiterMap, plain, punch, orbiter?.texture])
  useEffect(() => () => { rider?.dispose() }, [rider])
  useEffect(() => () => { ring.dispose(); profile.dispose(); plain.dispose(); planet?.dispose() }, [ring, profile, plain, planet])

  const at = new THREE.Vector3(ball.cx - WIDTH / 2, HEIGHT / 2 - ball.cy, 0)
  const turn = (seconds / RING_TURN_SECONDS) * 2 * Math.PI
  setRingFrame(ring, turn, ball.r, look.hole, punch, body ? { centre: at, r: body.r } : null)
  if (body) {
    uniforms.uCentre.value.copy(at)
    uniforms.uNormal.value.set(0, 0, 1).applyEuler(rotation)
    uniforms.uRadius.value = body.r
    uniforms.uInner.value = (ball.r * look.hole) / body.r
    uniforms.uOuter.value = ball.r / body.r
    uniforms.uRingMap.value = profile
  }
  return (
    <group position={at}>
      {body && planet && (
        // Spun about its own pole, then tipped with the rings so its equator lies in their plane.
        <mesh rotation={new THREE.Euler(tilt, (seconds / TURN_SECONDS) * 2 * Math.PI, 0)} material={planet}>
          <sphereGeometry args={[body.r, 64, 64]} />
        </mesh>
      )}
      <mesh geometry={ringGeometry(look.hole)} scale={[ball.r, ball.r, 1]} rotation={rotation} material={ring} renderOrder={2} />
      {orbiter && rider && (() => {
        const o = orbiterAt(seconds, look)
        return (
          <mesh position={[o.x * ball.r, -o.y * ball.r, o.z * ball.r]} rotation={new THREE.Euler(tilt, (seconds / TURN_SECONDS) * 2 * Math.PI, 0)} material={rider} renderOrder={3}>
            <sphereGeometry args={[orbiter.r, 48, 48]} />
          </mesh>
        )
      })()}
    </group>
  )
}

/** A texture URL whose file is the Sun's or a star's picture (sun.jpg, 2k_sun.jpg, star.jpg). */
const isStarFile = (url: string | null) => /^(2k_)?(sun|star)/i.test(decodeURIComponent(url ?? '').split('/').pop() ?? '')

/** Loaded textures (null = would not load), kept for the life of the page or render tab. */
const loaded = new Map<string, THREE.Texture | null>()

/**
 * Every texture loaded ONCE, and the frame held until they are ON the canvas. Two traps,
 * both of which cost the export Mercury's opening frames:
 *  - the hold must be taken while the component is first made, not in an effect - an
 *    effect runs after the first frame was already captured;
 *  - while exporting, ThreeCanvas redraws ONLY when the frame number changes, so textures
 *    arriving mid-frame never reach the picture. <DrawNow> redraws the canvas itself and
 *    only then lets go of the hold.
 */
export function useTextures(urls: string[]) {
  const key = urls.join('\n')
  const waiting = () => urls.some((u) => !loaded.has(u))
  const [hold, setHold] = useState<number | null>(() => (waiting() ? delayRender('Loading planet textures') : null))
  const [, redraw] = useState(0)

  useEffect(() => {
    const todo = urls.filter((u) => !loaded.has(u))
    if (!todo.length) return
    if (hold === null) setHold(delayRender('Loading planet textures')) // new textures after an edit
    const loader = new THREE.TextureLoader()
    loader.setCrossOrigin('anonymous')
    for (const url of todo) {
      loader.load(
        url,
        (t) => {
          t.colorSpace = THREE.SRGBColorSpace
          t.anisotropy = 8
          loaded.set(url, t)
          redraw((n) => n + 1)
        },
        undefined,
        // A texture that will not load must not hang the render; that planet is skipped.
        () => { loaded.set(url, null); redraw((n) => n + 1) },
      )
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  const version = urls.filter((u) => loaded.has(u)).length
  /** Called by <DrawNow> once the canvas has been redrawn with what is loaded. */
  const drawn = () => {
    if (hold !== null && !waiting()) {
      continueRender(hold)
      setHold(null)
    }
  }
  return { maps: loaded, version, drawn }
}

/** Inside the canvas: redraw it whenever textures arrive, then report back. */
export function DrawNow({ version, onDrawn }: { version: number; onDrawn: () => void }) {
  const { advance } = useThree()
  useLayoutEffect(() => {
    advance(performance.now())
    onDrawn()
    // Only when something new has arrived - not an extra redraw on every frame.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version])
  return null
}

export function Planets3D({ balls, textures, filter, spots = false, deepest = 0, punch = false, beat = null, even = false, soft = false, anki = false, holeDetail = false, showcase = false, crafts, holesAhead = false, onHolesReady }: {
  /** Preview: start building the black hole shader now - a hole comes on later in the video. */
  holesAhead?: boolean
  /** ...and say when it is built. */
  onHolesReady?: () => void
  /** The Showcase look (SHOWCASE_LIGHT, SHOWCASE_RELIEF, SHOWCASE_AIR). Soft and Evenly lit win over its lamp. */
  showcase?: boolean
  /** Soft light (SOFT_LIGHT): lit side + dim night side. Beats `even`. */
  soft?: boolean
  /** An-Ki look (FACE_LIGHT + bright-rimmed stars). Beats soft and even. */
  anki?: boolean
  balls: Ball3D[]; textures: string[]; filter?: string
  /** Fine filaments in black hole discs (settings.holeDetail). */
  holeDetail?: boolean
  /** Evenly lit (EVEN_LIGHT): no dark night side. */
  even?: boolean
  /** Beat sync's beat (seconds a beat, first beat), for the cosmic shapes' pulse; null = none. */
  beat?: { period: number; offset: number } | null
  /** The Style is Punch: the harder lamp, the tinted planets, the brighter rings (src/lib/punch.ts). */
  punch?: boolean
  /** The Look step's "Starspots on cool stars" tick. */
  spots?: boolean
  /**
   * The biggest radius (px) this canvas will EVER be asked to draw. The camera is only set up
   * when the canvas is made, so a sphere that grows later - the zoom-from body, many screens
   * across - would otherwise swallow the camera and vanish.
   */
  deepest?: number
  /** 3D spacecraft (Craft3D.tsx), lit by the same lamp (distance videos). */
  crafts?: CraftBall[]
}) {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const { maps, version, drawn } = useTextures(textures)
  // Deep enough for the biggest sphere (or ring) on screen, so none is clipped front or back.
  const depth = Math.max(1000, deepest, ...balls.map((b) => b.r * (b.ring?.outer ?? 1))) * 2 + 10
  const light = anki ? FACE_LIGHT : soft ? SOFT_LIGHT : even ? EVEN_LIGHT : showcase ? SHOWCASE_LIGHT : lightFor(punch)

  return (
    <ThreeCanvas
      width={WIDTH}
      height={HEIGHT}
      orthographic
      flat
      camera={{ position: [0, 0, depth], near: 0.1, far: depth * 2, zoom: 1 }}
      style={{ position: 'absolute', left: 0, top: 0, pointerEvents: 'none', filter }}
    >
      {/* Sun from the upper left and a little in front: the day/night line (terminator) then
          crosses the lower right of every planet, which is what makes it read as a ball and
          not a sticker. The low ambient keeps the night side from going pure black. */}
      <ambientLight intensity={light.ambient} />
      <directionalLight position={light.sun} intensity={light.strength} />
      {balls.map((b) => {
        if (b.hole) return <WhenBuilt key={b.key}><HoleMesh ball={b} seconds={frame / fps} detail={holeDetail} /></WhenBuilt>
        if (b.micro) return <WhenBuilt key={b.key}><MicroMesh ball={b} seconds={frame / fps} /></WhenBuilt>
        if (b.storm) return <WhenBuilt key={b.key}><StormMesh ball={b} seconds={frame / fps} punch={punch} /></WhenBuilt>
        if (b.cosmic) return <WhenBuilt key={b.key}><CosmicMesh ball={b} seconds={frame / fps} beat={beat} /></WhenBuilt>
        if (b.ringSystem) {
          const bodyMap = b.ringSystem.body?.texture ? maps.get(b.ringSystem.body.texture) ?? null : null
          // Its picture still on its way: wait for it rather than draw a plain ball for a frame.
          if (b.ringSystem.body?.texture && !maps.has(b.ringSystem.body.texture)) return null
          const riderTex = b.ringSystem.orbiter?.texture ?? null
          if (riderTex && !maps.has(riderTex)) return null
          return <WhenBuilt key={b.key}><RingSystemMesh ball={b} map={bodyMap} orbiterMap={riderTex ? maps.get(riderTex) ?? null : null} seconds={frame / fps} punch={punch} /></WhenBuilt>
        }
        // Self-lit: the lamp above does not touch a ShaderMaterial, so no terminator.
        if (b.kelvin !== null) return <WhenBuilt key={b.key}><StarMesh ball={b} surface={(b.texture && maps.get(b.texture)) || null} seconds={frame / fps} spots={spots} anki={anki} /></WhenBuilt>
        const map = b.texture ? maps.get(b.texture) : undefined
        if (!map) return null
        if (b.face) return <WhenBuilt key={b.key}><FaceMesh ball={b} map={map} clouds={(b.face.clouds && maps.get(b.face.clouds)) || null} night={(b.face.night && maps.get(b.face.night)) || null} punch={punch} anki={anki} /></WhenBuilt>
        const ringMap = b.ring ? maps.get(b.ring.url) ?? undefined : undefined
        const moonUrl = b.ring?.moon?.url ?? null
        // Its moon's picture still on its way: wait rather than draw a dot for a frame.
        if (moonUrl && !maps.has(moonUrl)) return null
        const moonMap = moonUrl ? maps.get(moonUrl) ?? null : null
        return <Globe key={b.key} ball={b} map={map} ringMap={ringMap} moonMap={moonMap} turn={(frame / fps) * ((2 * Math.PI) / TURN_SECONDS)} seconds={frame / fps} punch={punch} even={even || soft || anki} showcase={showcase} anki={anki} />
      })}
      {crafts?.map((c) => <CraftMesh key={c.key} craft={c} seconds={frame / fps} />)}
      {textures.some((t) => /sun\.jpg/i.test(t)) && <BuildAhead materials={starMaterials} />}
      {holesAhead && <BuildAhead materials={holeMaterials} onReady={onHolesReady} />}
      <DrawNow version={version} onDrawn={drawn} />
    </ThreeCanvas>
  )
}
