/**
 * The star3d surface, drawn per pixel. A star is its own light: no lamp, no day and night
 * side. What it has instead:
 *
 *  - LIMB DARKENING - dimmer towards the edge of the disc because the line of sight there only
 *    reaches the cooler upper layers. It depends on the angle to the VIEWER, not on any light,
 *    and it is what makes a glowing ball read as a sphere. The camera is orthographic and looks
 *    straight down -z, so that angle is just the view-space normal's z.
 *  - GRANULATION - convection cells: bright middles, darker lanes where two cells meet. The
 *    cells are laid ON the sphere (GRANULES.count centres, `granuleCentres` in stars.ts) and
 *    every pixel finds its two nearest. A 3D cell pattern cut by the sphere was tried first:
 *    wherever a cell only grazed the surface it left a thin sliver that read as a stray lane
 *    across the cells, and no tuning removes that. Each cell rises and fades on its own clock
 *    and its centre wobbles a little, so the surface BOILS in place instead of sliding.
 *
 * The numbers come from src/lib/stars.ts - the flat stand-in reads the same ones - and the
 * colour arrives in LINEAR light, so the light is summed in linear light and turned into sRGB
 * once, at the end. The cells' brightness is varied on SCREEN (after that conversion), which is
 * what "+-15%" means to the eye. Time is the frame number, so preview and export boil alike.
 */
import * as THREE from 'three'
import { GLOW, GRANULES, LIMB_U, SPOTS, type HaloShape, type Rgb } from '../lib/stars'

const vertex = /* glsl */ `
varying vec3 vNormal;
varying vec3 vPos;
void main() {
  vNormal = normalize(normalMatrix * normal);
  vPos = normalize(position); // a point on the unit sphere: the cells are fixed to the star
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

// 4D simplex noise: "webgl-noise" by Ian McEwan and Stefan Gustavson (Ashima Arts),
// MIT licence, https://github.com/ashima/webgl-noise - unchanged apart from layout.
const simplex4 = /* glsl */ `
vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
float mod289(float x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
float permute(float x) { return mod289(((x * 34.0) + 1.0) * x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }
float taylorInvSqrt(float r) { return 1.79284291400159 - 0.85373472095314 * r; }
vec4 grad4(float j, vec4 ip) {
  const vec4 ones = vec4(1.0, 1.0, 1.0, -1.0);
  vec4 p, s;
  p.xyz = floor(fract(vec3(j) * ip.xyz) * 7.0) * ip.z - 1.0;
  p.w = 1.5 - dot(abs(p.xyz), ones.xyz);
  s = vec4(lessThan(p, vec4(0.0)));
  p.xyz = p.xyz + (s.xyz * 2.0 - 1.0) * s.www;
  return p;
}
float snoise(vec4 v) {
  const vec4 C = vec4(0.138196601125011, 0.276393202250021, 0.414589803375032, -0.447213595499958);
  vec4 i = floor(v + dot(v, vec4(0.309016994374947451)));
  vec4 x0 = v - i + dot(i, C.xxxx);
  vec4 i0;
  vec3 isX = step(x0.yzw, x0.xxx);
  vec3 isYZ = step(x0.zww, x0.yyz);
  i0.x = isX.x + isX.y + isX.z;
  i0.yzw = 1.0 - isX;
  i0.y += isYZ.x + isYZ.y;
  i0.zw += 1.0 - isYZ.xy;
  i0.z += isYZ.z;
  i0.w += 1.0 - isYZ.z;
  vec4 i3 = clamp(i0, 0.0, 1.0);
  vec4 i2 = clamp(i0 - 1.0, 0.0, 1.0);
  vec4 i1 = clamp(i0 - 2.0, 0.0, 1.0);
  vec4 x1 = x0 - i1 + C.xxxx;
  vec4 x2 = x0 - i2 + C.yyyy;
  vec4 x3 = x0 - i3 + C.zzzz;
  vec4 x4 = x0 + C.wwww;
  i = mod289(i);
  float j0 = permute(permute(permute(permute(i.w) + i.z) + i.y) + i.x);
  vec4 j1 = permute(permute(permute(permute(
        i.w + vec4(i1.w, i2.w, i3.w, 1.0))
      + i.z + vec4(i1.z, i2.z, i3.z, 1.0))
      + i.y + vec4(i1.y, i2.y, i3.y, 1.0))
      + i.x + vec4(i1.x, i2.x, i3.x, 1.0));
  vec4 ip = vec4(1.0 / 294.0, 1.0 / 49.0, 1.0 / 7.0, 0.0);
  vec4 p0 = grad4(j0, ip);
  vec4 p1 = grad4(j1.x, ip);
  vec4 p2 = grad4(j1.y, ip);
  vec4 p3 = grad4(j1.z, ip);
  vec4 p4 = grad4(j1.w, ip);
  vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  p4 *= taylorInvSqrt(dot(p4, p4));
  vec3 m0 = max(0.6 - vec3(dot(x0, x0), dot(x1, x1), dot(x2, x2)), 0.0);
  vec2 m1 = max(0.6 - vec2(dot(x3, x3), dot(x4, x4)), 0.0);
  m0 = m0 * m0;
  m1 = m1 * m1;
  return 49.0 * (dot(m0 * m0, vec3(dot(p0, x0), dot(p1, x1), dot(p2, x2)))
               + dot(m1 * m1, vec2(dot(p3, x3), dot(p4, x4))));
}
`

const N = GRANULES.count
const num = (x: number) => x.toFixed(5)
/** The average distance between neighbouring cell centres on the unit sphere. */
const SPACING = Math.sqrt((4 * Math.PI) / N)

const fragment = /* glsl */ `
uniform vec3 uColour;      // linear light, brightest channel 1
uniform float uLimb;       // I(mu) = 1 - u (1 - mu)
uniform float uTime;       // seconds, from the frame number
uniform float uRadiusPx;   // how big the star is on screen: cells under a few px fade out
uniform float uSeed;       // so no two stars boil alike
uniform float uGranules;   // 0 = a smooth disc, 1 = full granulation
uniform float uSpots;      // 1 = starspots (a cool star with the Look step's tick on), 0 = none
uniform vec4 uCells[${N}]; // xyz = a cell centre on the unit sphere, w = its own clock (0-1)
varying vec3 vNormal;
varying vec3 vPos;

${simplex4}

const float TAU = 6.28318530718;

vec3 toSrgb(vec3 c) {
  vec3 lo = 12.92 * c;
  vec3 hi = 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055;
  return mix(lo, hi, step(vec3(0.0031308), c));
}

// -1 (a dark lane) .. +1 (the middle of a bright cell).
float granulation() {
  float life = uTime / ${num(GRANULES.lifeSeconds)};
  float spacing = ${num(SPACING)};
  // A layer too small on screen to see would only shimmer, so it fades out.
  float big = smoothstep(${num(GRANULES.fadePx[0])}, ${num(GRANULES.fadePx[1])}, uRadiusPx * spacing);
  float fine = smoothstep(${num(GRANULES.fadePx[0])}, ${num(GRANULES.fadePx[1])}, uRadiusPx * spacing * 0.25);

  vec3 q = normalize(vPos);
  // Bend the cells a little with a slow, large noise, so their edges are not dead straight.
  vec3 wq = q * 1.75 + uSeed;
  vec3 warp = vec3(snoise(vec4(wq, life * 0.2)), snoise(vec4(wq + 17.0, life * 0.2)), snoise(vec4(wq + 41.0, life * 0.2)));
  vec3 p = normalize(q + ${num(GRANULES.warp)} * spacing * warp);

  // The two nearest centres: the biggest dot product is the nearest on a sphere.
  float d1 = -2.0;
  float d2 = -2.0;
  float clock = 0.0;
  for (int i = 0; i < ${N}; i++) {
    float d = dot(p, uCells[i].xyz);
    if (d > d1) { d2 = d1; d1 = d; clock = uCells[i].w; }
    else if (d > d2) { d2 = d; }
  }
  // Straight-line distances on the unit sphere.
  float r1 = sqrt(max(0.0, 2.0 - 2.0 * d1));
  float r2 = sqrt(max(0.0, 2.0 - 2.0 * d2));
  // Dark in the lane (where the two nearest are equally near), rising into the cell...
  float lane = smoothstep(0.0, ${num(GRANULES.lane)} * spacing, r2 - r1);
  // ...brightest in its middle, where hot gas wells up...
  float dome = 1.0 - ${num(GRANULES.dome)} * smoothstep(0.0, 0.6 * spacing, r1);
  // ...and each cell rises and fades on its own clock, one whole life every lifeSeconds.
  float glow = 0.5 + 0.5 * sin((life + clock) * TAU);
  float cell = lane * dome * (1.0 - ${num(GRANULES.cellSwing)} + ${num(GRANULES.cellSwing)} * glow);
  // Finer mottling inside the cells: plain noise, boiling faster.
  float mottle = snoise(vec4(q * (4.0 / spacing) + uSeed, life * 2.0));
  float g = (cell - ${num(GRANULES.middle)}) * 2.0 * big + ${num(GRANULES.fine)} * mottle * fine;
  return clamp(g * ${num(GRANULES.spread)}, -1.0, 1.0);
}

// 0 = no spot here .. 1 = the dark middle of one. Big, few, soft-edged, drifting slowly.
float starspot() {
  vec3 q = normalize(vPos);
  float drift = uTime / ${num(SPOTS.driftSeconds)};
  float n = snoise(vec4(q * ${num(SPOTS.size)} + uSeed + 100.0, drift));
  return smoothstep(${num(SPOTS.threshold)}, ${num(SPOTS.threshold + SPOTS.soft)}, n);
}

void main() {
  float mu = clamp(normalize(vNormal).z, 0.0, 1.0);
  float light = 1.0 - uLimb * (1.0 - mu);
  vec3 screen = toSrgb(clamp(uColour * light, 0.0, 1.0));
  float cells = uGranules > 0.0 ? granulation() * uGranules : 0.0;
  // Room is kept for the brightest cells: the average sits at 1 / (1 + contrast).
  screen *= ${num(GRANULES.headroom)} * (1.0 + ${num(GRANULES.contrast)} * cells);
  if (uSpots > 0.0) screen *= 1.0 - ${num(SPOTS.darker)} * starspot();
  gl_FragColor = vec4(clamp(screen, 0.0, 1.0), 1.0);
}
`

/**
 * One material per star (its size on screen, its seed and its cells are its own). Written
 * straight to the screen in sRGB - no three.js colour management, no tone mapping: the canvas
 * is `flat`. The cell centres are handed over every frame by `setStarFrame`.
 */
export function makeStarMaterial(colour: Rgb, seed: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColour: { value: new THREE.Vector3(...colour) },
      uLimb: { value: LIMB_U },
      uTime: { value: 0 },
      uRadiusPx: { value: 100 },
      uSeed: { value: seed },
      uGranules: { value: 1 },
      uSpots: { value: 0 },
      uCells: { value: Array.from({ length: N }, () => new THREE.Vector4()) },
    },
    vertexShader: vertex,
    fragmentShader: fragment,
  })
}

// ---------------------------------------------------------------------------------------
// The glow (step 3): a flat square facing the camera, through the star's centre, so the
// star's own front half hides its middle. The same corona + halo as glowAt() in stars.ts.
// ---------------------------------------------------------------------------------------

const glowVertex = /* glsl */ `
varying vec2 vAt; // in star radii from the centre
uniform float uSpan;
void main() {
  vAt = position.xy / uSpan;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

const glowFragment = /* glsl */ `
uniform vec3 uScreen;   // the star's colour ON SCREEN (sRGB 0-1)
uniform float uWidth;   // halo: where it is down to 5%, radii past the edge
uniform float uSharp;   // halo: 1 = gentle exponential .. 2 = Gaussian
uniform float uCorona;  // corona: where it is down to 1/e, radii past the edge
varying vec2 vAt;
void main() {
  float x = length(vAt) - 1.0;
  if (x < 0.0) discard; // behind the disc
  float corona = ${num(GLOW.corona.strength)} * exp(-x / uCorona);
  float halo = ${num(GLOW.halo.strength)} * exp(-3.0 * pow(x / uWidth, uSharp));
  float a = min(1.0, corona + halo);
  // Premultiplied: the canvas is laid over the page's own background and stars.
  gl_FragColor = vec4(uScreen * a, a);
}
`

/** One glow material per star; its size and shape are set each frame by `setGlowFrame`. */
export function makeGlowMaterial(screen: [number, number, number]): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uScreen: { value: new THREE.Vector3(...screen) },
      uWidth: { value: 0.3 },
      uSharp: { value: 1 },
      uCorona: { value: 0.04 },
      uSpan: { value: 1 },
    },
    vertexShader: glowVertex,
    fragmentShader: glowFragment,
    transparent: true,
    premultipliedAlpha: true,
    depthWrite: false,
  })
}

/** This frame's glow: the star's radius in pixels, and the shape at that size (see haloShape). */
export function setGlowFrame(m: THREE.ShaderMaterial, radiusPx: number, shape: HaloShape) {
  m.uniforms.uSpan.value = radiusPx
  m.uniforms.uWidth.value = shape.width
  m.uniforms.uSharp.value = shape.sharp
  m.uniforms.uCorona.value = shape.corona
}

/** This frame's time, size on screen and cell centres (from `granuleCentres`). */
export function setStarFrame(m: THREE.ShaderMaterial, seconds: number, radiusPx: number, centres: Float32Array, spots: boolean) {
  m.uniforms.uTime.value = seconds
  m.uniforms.uSpots.value = spots ? 1 : 0
  m.uniforms.uRadiusPx.value = radiusPx
  const cells = m.uniforms.uCells.value as THREE.Vector4[]
  for (let i = 0; i < N; i++) cells[i].fromArray(centres, i * 4)
}
