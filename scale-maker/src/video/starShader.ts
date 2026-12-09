/**
 * The star3d surface, drawn per pixel. A star is its own light: no lamp, no day and night side.
 *
 *  - THE SURFACE is the Sun's own photographic texture (sun.jpg), RECOLOURED: each texel's
 *    brightness picks a colour on the star's three-colour ramp (dark / middle / light, from
 *    starLook() in src/lib/stars.ts). So every star has real-looking plasma - bright active
 *    regions, darker patches - in its own colours, and the Sun looks exactly like its texture.
 *    Each star is turned to its own longitude and flipped its own way (starVariety), so no two
 *    show the same face, and a faint slow wobble of the texture makes the surface seethe.
 *  - ITS CHARACTER (starCharacter): huge cells / granules / filaments / swirl bands worked out in
 *    3D noise on the sphere and mixed over the texture, churning visibly with the time.
 *  - LIMB DARKENING - dimmer towards the edge of the disc. It depends on the angle to the VIEWER,
 *    not on any light, and it is what makes a glowing ball read as a sphere. The camera is
 *    orthographic and looks straight down -z, so that angle is just the view-space normal's z.
 *  - STARSPOTS - optional, cool stars only (see SPOTS).
 *
 * Written straight to the screen in sRGB (the canvas is `flat`; a ShaderMaterial gets no
 * three.js colour conversion). Everything moving comes from the frame number, so the preview
 * and the export are the same.
 */
import * as THREE from 'three'
import { GLOW, LIMB_U, RAMP_MID, SPOTS, SURFACE, type HaloShape, type StarCharacter, type StarLook, type StarVariety } from '../lib/stars'

const num = (x: number) => x.toFixed(5)

/**
 * An-Ki look stars (2026-12-04): their VY Canis Majoris is brightest at the EDGE, saturated, in a wide glow. Light =
 * base + rim (1 - mu)^rimPow; saturation pushed by `saturate`; the glow (corona + halo) times `glow`; the ramp starts at `floor`
 * (0.4 of the way up) so the surface has no near-black veins - theirs are bright orange/yellow blobs.
 */
export const ANKI_STAR = { base: 0.95, rim: 0.75, rimPow: 3, saturate: 0.3, glow: 2.2, floor: 0.4 }

const vertex = /* glsl */ `
varying vec3 vNormal;
varying vec3 vPos;
varying vec2 vUv;
void main() {
  vNormal = normalize(normalMatrix * normal);
  vPos = normalize(position);
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

// 4D simplex noise: "webgl-noise" by Ian McEwan and Stefan Gustavson (Ashima Arts),
// MIT licence, https://github.com/ashima/webgl-noise - unchanged apart from layout.
export const simplex4 = /* glsl */ `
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

const fragment = /* glsl */ `
uniform sampler2D uSurface;  // sun.jpg
uniform float uHasSurface;   // 0 = the picture is not there: a plain disc in the middle colour
uniform vec3 uDark;          // the ramp, on screen (sRGB 0-1)
uniform vec3 uMid;
uniform vec3 uLight;
uniform float uContrast;
uniform float uOffset;       // this star's own longitude on the texture
uniform vec2 uFlip;          // 1 or -1 each way: its own way round
uniform float uTime;         // seconds, from the frame number
uniform float uSeed;
uniform float uLimb;         // I(mu) = 1 - u (1 - mu)
uniform float uEdge;         // 1 = An-Ki look: a bright rim instead of limb darkening, richer colour
uniform float uSpots;        // 1 = starspots (a cool star with the Look step's tick on)
// STYLE (a #define) = its character: 0 cells, 1 granules, 2 filaments, 3 swirl, 4 marble, 5 flares (starCharacter).
// One program per character, NOT one branch per style in a shared one: Windows builds every branch, which took 17 s and froze the
// whole browser the first time a star was drawn (measured 2026-12-09).
uniform float uScale;        // features across, as noise frequency on the unit sphere
uniform float uMix;          // how much of the character shows over the texture
uniform float uBoil;         // how fast it churns, radians a second
varying vec3 vNormal;
varying vec3 vPos;
varying vec2 vUv;

${simplex4}

vec3 toSrgb(vec3 c) {
  vec3 lo = 12.92 * c;
  vec3 hi = 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055;
  return mix(lo, hi, step(vec3(0.0031308), c));
}
vec3 toLinear(vec3 c) {
  vec3 lo = c / 12.92;
  vec3 hi = pow((c + 0.055) / 1.055, vec3(2.4));
  return mix(lo, hi, step(vec3(0.04045), c));
}

// The texture's own place on the ramp (before the contrast squeeze).
float texturePlace() {
  vec2 uv = vec2(0.5 + (vUv.x - 0.5) * uFlip.x + uOffset, 0.5 + (vUv.y - 0.5) * uFlip.y);
  // A faint, slow wobble of the picture: the surface seethes instead of sitting still.
  float t = uTime * 0.08;
  uv += 0.0025 * vec2(snoise(vec4(vPos * 5.0 + uSeed, t)), snoise(vec4(vPos * 5.0 + uSeed + 31.0, t)));
  // three hands the picture over in linear light: back to screen values, as it was measured.
  vec3 texel = toSrgb(texture2D(uSurface, uv).rgb);
  float luma = dot(texel, vec3(0.2126, 0.7152, 0.0722)) * 255.0;
  return (luma - ${num(SURFACE.lo)}) / ${num(SURFACE.hi - SURFACE.lo)};
}

vec3 hash3(vec3 p) {
  p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)));
  return fract(sin(p) * 43758.5453123);
}
// Cellular noise in 3D: distance to the nearest and second-nearest feature point. The points
// wander on their own little loops with t, so the cells churn - they change shape, not just move.
vec2 cells(vec3 p, float t) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  float d1 = 8.0;
  float d2 = 8.0;
  for (int x = -1; x <= 1; x++)
  for (int y = -1; y <= 1; y++)
  for (int z = -1; z <= 1; z++) {
    vec3 g = vec3(float(x), float(y), float(z));
    vec3 h = hash3(i + g);
    vec3 r = g + 0.5 + 0.38 * sin(t + 6.2831 * h) - f;
    float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
  }
  return sqrt(vec2(d1, d2));
}
float fbm(vec3 p, float t) {
  return 0.55 * snoise(vec4(p, t)) + 0.3 * snoise(vec4(p * 2.1, t * 1.3)) + 0.15 * snoise(vec4(p * 4.3, t * 1.7));
}

// This star's character (starCharacter in stars.ts) as a place on the ramp, 0..1.
float characterPlace() {
  vec3 p = vPos * uScale + uSeed;
  float t = uTime * uBoil;
#if STYLE == 0
    // cells: huge convection cells, bright middles, dark lanes, a little fine grain on top
    // Bent by noise first: straight-edged cells read as cracked tiles (the old Voronoi look, rejected).
    vec3 w = p + 0.45 * vec3(fbm(p * 0.9, t * 0.15), fbm(p * 0.9 + 7.0, t * 0.15), fbm(p * 0.9 + 13.0, t * 0.15));
    vec2 c = cells(w, t);
    float lane = smoothstep(0.0, 0.35, c.y - c.x);
    return 0.15 + 0.5 * lane + 0.35 * (1.0 - c.x) + 0.12 * snoise(vec4(vPos * 18.0, t));
#elif STYLE == 1
    // granules: fine boiling cells, brighter where big slow active regions are
    vec3 w = p + 0.5 * vec3(fbm(p * 0.6, t * 0.2), fbm(p * 0.6 + 7.0, t * 0.2), fbm(p * 0.6 + 13.0, t * 0.2));
    vec2 c = cells(w, t);
    float busy = 0.5 + 0.5 * snoise(vec4(vPos * 2.0 + uSeed, t * 0.1));
    return 0.1 + 0.55 * smoothstep(0.0, 0.45, c.y - c.x) * (0.6 + 0.6 * busy) + 0.2 * busy;
#elif STYLE == 2
    // filaments: two layers of ridged noise = bright veins twisting through a darker surface
    float a = 1.0 - abs(snoise(vec4(p, t * 0.25)));
    float b = 1.0 - abs(snoise(vec4(p * 2.3 + 11.0, t * 0.35)));
    return 0.15 + 0.6 * pow(a, 5.0) + 0.35 * pow(b, 4.0) + 0.15 * fbm(p * 1.5, t * 0.2);
#elif STYLE == 4
    // marble: noise folded into itself - long flowing ribbons of bright and dark plasma.
    // Kept to 5 noise calls: folding fbm into fbm (18 calls) made the export ~20x slower and it failed.
    vec3 q = vec3(snoise(vec4(p, t * 0.2)), snoise(vec4(p + 5.2, t * 0.2)), 0.0);
    float n = fbm(p + 1.8 * q, t * 0.3);
    return 0.5 + 0.9 * n + 0.2 * length(q);
#elif STYLE == 5
    // flares: a darker, finely churning surface broken by a few blazing plumes that flicker
    float base = 0.3 + 0.25 * snoise(vec4(p * 2.2, t * 0.3));
    float plume = smoothstep(0.25, 0.75, snoise(vec4(p * 0.8 + 3.0, t * 0.12)));
    float flicker = 0.75 + 0.25 * sin(t * 2.3 + 6.0 * snoise(vec4(p * 3.0, t * 0.5)));
    float vein = pow(1.0 - abs(snoise(vec4(p * 1.6, t * 0.3))), 6.0);
    return base + 0.7 * plume * flicker + 0.35 * vein;
#else
  // swirl: bands along the latitude, the equator turning ahead of the poles
  float lat = vPos.y;
  float ang = 1.6 * (1.0 - lat * lat) + 0.12 * t;
  vec3 q = vec3(cos(ang) * vPos.x - sin(ang) * vPos.z, vPos.y, sin(ang) * vPos.x + cos(ang) * vPos.z) * uScale + uSeed;
  float n = fbm(vec3(q.x * 0.7, q.y * 3.2, q.z * 0.7), t * 0.15);
  return 0.5 + 0.55 * n + 0.15 * sin(lat * uScale * 4.0 + 2.0 * n);
#endif
}

// Where on the ramp this point of the surface sits: 0 dark .. middle .. 1 light.
float rampPlace() {
  float place = uHasSurface > 0.5 ? mix(texturePlace(), characterPlace(), uMix) : characterPlace();
  return clamp(${num(RAMP_MID)} + (place - ${num(RAMP_MID)}) * uContrast, 0.0, 1.0);
}

vec3 ramp(float t) {
  return t < ${num(RAMP_MID)}
    ? mix(uDark, uMid, t / ${num(RAMP_MID)})
    : mix(uMid, uLight, (t - ${num(RAMP_MID)}) / ${num(1 - RAMP_MID)});
}

// 0 = no spot here .. 1 = the dark middle of one. Big, few, soft-edged, drifting slowly.
float starspot() {
  float drift = uTime / ${num(SPOTS.driftSeconds)};
  float n = snoise(vec4(vPos * ${num(SPOTS.size)} + uSeed + 100.0, drift));
  return smoothstep(${num(SPOTS.threshold)}, ${num(SPOTS.threshold + SPOTS.soft)}, n);
}

void main() {
  // An-Ki look: their stars are bright blobs with no near-black veins - the darkest part of the ramp is skipped.
  float place = rampPlace();
  vec3 colour = ramp(mix(place, ${num(ANKI_STAR.floor)} + (1.0 - ${num(ANKI_STAR.floor)}) * place, uEdge));
  // Limb darkening, in light (not on screen values).
  float mu = clamp(normalize(vNormal).z, 0.0, 1.0);
  float light = mix(1.0 - uLimb * (1.0 - mu), ${num(ANKI_STAR.base)} + ${num(ANKI_STAR.rim)} * pow(1.0 - mu, ${num(ANKI_STAR.rimPow)}), uEdge);
  float grey = dot(colour, vec3(0.299, 0.587, 0.114));
  colour = clamp(mix(vec3(grey), colour, 1.0 + ${num(ANKI_STAR.saturate)} * uEdge), 0.0, 1.0);
  vec3 screen = toSrgb(toLinear(colour) * light);
  if (uSpots > 0.0) screen *= 1.0 - ${num(SPOTS.darker)} * starspot();
  gl_FragColor = vec4(clamp(screen, 0.0, 1.0), 1.0);
}
`

/** One material per star: its colours, its own face of the texture, its character, its seed. */
export function makeStarMaterial(look: StarLook, variety: StarVariety, character: StarCharacter, seed: number, surface: THREE.Texture | null): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uSurface: { value: surface },
      uHasSurface: { value: surface ? 1 : 0 },
      uDark: { value: new THREE.Vector3(...look.dark) },
      uMid: { value: new THREE.Vector3(...look.mid) },
      uLight: { value: new THREE.Vector3(...look.light) },
      uContrast: { value: Math.min(1.3, look.contrast * character.contrast) },
      uOffset: { value: variety.offset },
      uFlip: { value: new THREE.Vector2(variety.flipU ? -1 : 1, variety.flipV ? -1 : 1) },
      uTime: { value: 0 },
      uSeed: { value: seed },
      uLimb: { value: LIMB_U },
      uEdge: { value: 0 },
      uSpots: { value: 0 },
      uScale: { value: character.scale },
      uMix: { value: character.mix },
      uBoil: { value: character.boil },
    },
    defines: { STYLE: character.style },
    vertexShader: vertex,
    fragmentShader: fragment,
  })
}

/** This frame's time, and whether its starspots show. */
export function setStarFrame(m: THREE.ShaderMaterial, seconds: number, spots: boolean, anki = false) {
  m.uniforms.uEdge.value = anki ? 1 : 0
  m.uniforms.uTime.value = seconds
  m.uniforms.uSpots.value = spots ? 1 : 0
}

// ---------------------------------------------------------------------------------------
// The glow: a flat square facing the camera, through the star's centre, so the star's own
// front half hides its middle. The same corona + halo as glowAt() in stars.ts.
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
uniform float uGain;    // 1 = as measured; the An-Ki look turns it up
varying vec2 vAt;
void main() {
  float x = length(vAt) - 1.0;
  if (x < 0.0) discard; // behind the disc
  float corona = ${num(GLOW.corona.strength)} * exp(-x / uCorona);
  float halo = ${num(GLOW.halo.strength)} * exp(-3.0 * pow(x / uWidth, uSharp));
  float a = min(1.0, (corona + halo) * uGain);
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
      uGain: { value: 1 },
    },
    vertexShader: glowVertex,
    fragmentShader: glowFragment,
    transparent: true,
    premultipliedAlpha: true,
    depthWrite: false,
  })
}

/** This frame's glow: the star's radius in pixels, and the shape at that size (see haloShape). */
export function setGlowFrame(m: THREE.ShaderMaterial, radiusPx: number, shape: HaloShape, gain = 1) {
  m.uniforms.uGain.value = gain
  m.uniforms.uSpan.value = radiusPx
  m.uniforms.uWidth.value = shape.width
  m.uniforms.uSharp.value = shape.sharp
  m.uniforms.uCorona.value = shape.corona
}
