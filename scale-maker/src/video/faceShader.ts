/**
 * The @zoomfrom body (Earth, usually), drawn per pixel on one full-screen rectangle at EVERY size -
 * the hold, the dive into its face and the last shot. A mesh sphere many screens across swallows
 * the canvas's camera (its depth is fixed when the canvas is made) and runs out of precision; this
 * needs neither, so the globe keeps growing for the whole dive (Earth to an ant is ~10^10 px across
 * by the end) and there is never a hand-over from one way of drawing it to another. (A flat wash of
 * the texture's average was tried first and rejected: the picture jumped 39 -> 61 bright.)
 *
 * Made to look good, not just correct (the user, 2026-10-04: "more visibly appealing, with shine
 * and clouds"):
 *  - the day map, the 8k one for Earth when it is there (detail 4x further down the dive);
 *  - CLOUDS, a layer of their own drifting a little faster than the ground, thinning out as the
 *    camera descends through them (gone once one cloud texel is ~12 px);
 *  - the sun's GLINT on the oceans (found by colour: dark and blue), and a broad sheen;
 *  - an ATMOSPHERE: a blue haze round the lit limb and a thin glow just outside it;
 *  - CITY LIGHTS on the night side;
 *  - DETAIL past the map's own: once a texel spans more than a few pixels, octaves of noise fixed
 *    to the ground fade in, one after another, so the surface keeps its texture all the way down.
 * Rotation: `uTurn` about the axis, `uTilt` towards the viewer - set so the dive lands on a chosen
 * place (layout.ts diveTarget), and frozen during the dive (a turning globe ~10^6 px across would
 * sweep the ground past at ~10^5 px a second).
 */
import * as THREE from 'three'
import { simplex4 } from './starShader'

const vertex = /* glsl */ `
varying vec2 vXY;
void main() {
  vXY = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

const fragment = /* glsl */ `
#define PI 3.14159265
uniform sampler2D uMap;
uniform sampler2D uClouds;
uniform sampler2D uNight;
uniform float uHasClouds;
uniform float uHasNight;
uniform vec2 uCentre;   // the sphere's centre, canvas px (y up, 0 at the middle of the frame)
uniform float uR;       // its radius, px
uniform float uTurn;    // about its axis, radians (three's SphereGeometry mapping)
uniform float uTilt;    // towards the viewer, radians (positive brings the north towards the camera)
uniform float uCloudDrift; // the clouds' own extra turn, radians
uniform vec3 uSun;      // towards the light, normalised
uniform float uSunStrength;
uniform float uAmbient;
uniform float uTexels;  // the day map's width in texels
uniform vec3 uTint;
varying vec2 vXY;
${simplex4}

vec3 toSrgb(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(12.92 * c, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

/** Screen normal -> the texture's uv, undoing the tilt and then the turn. */
vec2 uvOf(vec3 n, float extraTurn) {
  float ct = cos(uTilt), st = sin(uTilt);
  vec3 a = vec3(n.x, ct * n.y + st * n.z, -st * n.y + ct * n.z);
  float tr = uTurn + extraTurn;
  float c = cos(tr), s = sin(tr);
  vec3 m = vec3(c * a.x - s * a.z, a.y, s * a.x + c * a.z);
  float phi = atan(m.z, -m.x);
  if (phi < 0.0) phi += 2.0 * PI;
  float theta = acos(clamp(m.y, -1.0, 1.0));
  return vec2(phi / (2.0 * PI), 1.0 - theta / PI);
}

/** The grain fixed to the ground: octaves of noise at the scales the screen can show, fading in and out by size. */
float detail(vec2 q, float pxPerUnit) {
  // Features from ~6 px to ~200 px across: octave k has a wavelength of 1/2^k radii.
  float top = log2(pxPerUnit / 6.0);
  float sum = 0.0, wsum = 0.0;
  for (int i = 0; i < 6; i++) {
    float k = floor(top) - float(i);
    float f = exp2(k);
    // Faded in at the fine end and out at the coarse end, so no octave ever pops.
    // The coarser octaves count for more: patches the size of fields, then texture within them.
    float w = (i == 0 ? fract(top) : 1.0) * (i == 5 ? 1.0 - fract(top) : 1.0) * (0.5 + 0.15 * float(i));
    // q is in radii from the dive point and f ~ R/6 px, so q * f is ~ px / 6: small on screen at any
    // depth. (Wrapping it with mod(289) drew a cross through the middle - the noise does not repeat.)
    vec2 p = q * f;
    sum += w * snoise(vec4(p, k * 0.37, 1.7));
    wsum += w * w;
  }
  // By the root of the summed squares: six averaged noises cancel out to almost flat otherwise.
  return sum / max(sqrt(wsum), 1e-3);
}

void main() {
  vec2 d = vXY - uCentre;
  float dist = length(d);
  float rq = dist / uR;                         // 1 at the limb
  // ---- the atmosphere's thin glow just outside the limb, lit side only
  if (rq > 1.0) {
    float h = (rq - 1.0) * uR;                  // px outside the limb
    float reach = max(3.0, uR * 0.035);
    vec3 nl = vec3(d / dist, 0.0);
    float lit = smoothstep(-0.25, 0.45, dot(nl, uSun));
    float gl = exp(-h / reach) * lit * uHasClouds * 0.8;
    if (gl < 0.003) discard;
    gl_FragColor = vec4(toSrgb(vec3(0.32, 0.58, 1.0) * 0.9) * gl, gl);
    return;
  }
  vec2 q = d / uR;
  float nz = sqrt(max(0.0, 1.0 - dot(q, q)));
  vec3 n = vec3(q, nz);
  vec2 uv = uvOf(n, 0.0);
  // How many texels one pixel spans (worked out, not from screen derivatives - those jump where
  // the longitude wraps and would draw a seam): along the surface 1 px = 1/R radians.
  float texelPx = (2.0 * PI * uR) / uTexels;
  // The step in uv from one pixel to the next - the same for every map, whatever its size.
  vec2 g = vec2(1.0 / (2.0 * PI * uR * max(nz, 0.05)), 0.0);
  vec3 albedo = texture2DGradEXT(uMap, uv, g, g.yx).rgb * uTint;

  // Past the map's own detail: grain fixed to the ground, stronger the blurrier the map gets.
  float deep = smoothstep(2.0, 14.0, texelPx);
  if (deep > 0.0) {
    float gr = detail(q, uR);
    float lum0 = dot(albedo, vec3(0.3, 0.59, 0.11));
    // Fields and patches: brighter and darker, drier (warmer) and greener, from the same grain.
    // (0.32 alone left the ground one flat colour 20 doublings down - measured on the ant dive.)
    float gr2 = detail(q * 3.7 + 11.0, uR);
    albedo *= 1.0 + deep * (0.55 * gr + 0.2 * gr2);
    albedo = mix(albedo, albedo * vec3(1.25, 1.05, 0.75), deep * 0.6 * smoothstep(0.0, 0.6, gr2) * step(0.04, lum0));
    albedo = mix(albedo, albedo * vec3(0.8, 1.1, 0.85), deep * 0.5 * smoothstep(0.0, 0.6, -gr2) * step(0.04, lum0));
  }

  float ndl = dot(n, uSun);
  float diffuse = max(ndl, 0.0);
  vec3 surf = albedo * (uAmbient + uSunStrength * diffuse) / PI * 1.3;

  // The oceans: dark and blue in the day map. The sun's glint, and a broad sheen.
  float lumA = dot(albedo, vec3(0.3, 0.59, 0.11));
  float ocean = smoothstep(0.02, 0.06, albedo.b - max(albedo.r, albedo.g * 0.9)) * (1.0 - smoothstep(0.12, 0.3, lumA)) * uHasClouds;
  vec3 hv = normalize(uSun + vec3(0.0, 0.0, 1.0));
  float nh = max(dot(n, hv), 0.0);
  surf += ocean * diffuse * (vec3(1.0, 0.95, 0.85) * pow(nh, 160.0) * 0.7 + vec3(0.55, 0.75, 1.0) * pow(nh, 10.0) * 0.1);

  // City lights on the night side, fading in past the terminator.
  if (uHasNight > 0.5) {
    vec3 lights = texture2DGradEXT(uNight, uv, g, g.yx).rgb;
    surf += lights * vec3(1.0, 0.78, 0.45) * 0.9 * (1.0 - smoothstep(-0.18, 0.08, ndl));
  }

  // Clouds: a layer of their own, drifting a little, thinning out as the camera comes down
  // through them (one cloud texel ~2 px: all there; ~12 px: gone).
  if (uHasClouds > 0.5) {
    vec2 cuv = uvOf(n, uCloudDrift);
    float cTexelPx = (2.0 * PI * uR) / 2048.0;
    float cloud = texture2DGradEXT(uClouds, cuv, g, g.yx).r;
    cloud = smoothstep(0.08, 0.85, cloud) * (1.0 - smoothstep(2.0, 12.0, cTexelPx));
    vec3 cloudLit = vec3(1.0) * (uAmbient * 0.6 + uSunStrength * diffuse) / PI * 1.25;
    surf = mix(surf, cloudLit, cloud * 0.92);
  }

  // The atmosphere seen through: a blue haze thickening towards the limb, on the lit side.
  float limb = pow(1.0 - nz, 2.5);
  float litLimb = smoothstep(-0.3, 0.5, ndl);
  surf = mix(surf, vec3(0.3, 0.55, 1.0) * (0.25 + 0.75 * litLimb) * 0.55, limb * 0.75 * litLimb * uHasClouds);

  // One pixel of soft edge at the limb.
  float a = clamp((1.0 - rq) * uR, 0.0, 1.0);
  gl_FragColor = vec4(toSrgb(surf) * a, a);
}
`

export type FaceMaps = { day: THREE.Texture; clouds: THREE.Texture | null; night: THREE.Texture | null }

export function makeFaceMaterial(maps: FaceMaps, sun: [number, number, number], strength: number, ambient: number, tint: [number, number, number] = [1, 1, 1]): THREE.ShaderMaterial {
  const l = Math.hypot(...sun)
  const image = maps.day.image as { width?: number } | undefined
  for (const t of [maps.day, maps.clouds, maps.night]) if (t) { t.wrapS = THREE.RepeatWrapping; t.needsUpdate = true }
  return new THREE.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    uniforms: {
      uMap: { value: maps.day },
      uClouds: { value: maps.clouds ?? maps.day },
      uNight: { value: maps.night ?? maps.day },
      uHasClouds: { value: maps.clouds ? 1 : 0 },
      uHasNight: { value: maps.night ? 1 : 0 },
      uCentre: { value: new THREE.Vector2() },
      uR: { value: 1 },
      uTurn: { value: 0 },
      uTilt: { value: 0 },
      uCloudDrift: { value: 0 },
      uSun: { value: new THREE.Vector3(sun[0] / l, sun[1] / l, sun[2] / l) },
      uSunStrength: { value: strength },
      uAmbient: { value: ambient },
      uTexels: { value: image?.width ?? 2048 },
      uTint: { value: new THREE.Vector3(...tint) },
    },
    transparent: true,
    premultipliedAlpha: true,
    depthWrite: false,
    depthTest: false,
  })
}

/** Each frame: where the centre is (canvas px, y up), how big the sphere is, how it is turned. */
export function setFaceFrame(m: THREE.ShaderMaterial, centre: { x: number; y: number }, r: number, turn: number, tilt: number, cloudDrift: number) {
  ;(m.uniforms.uCentre.value as THREE.Vector2).set(centre.x, centre.y)
  m.uniforms.uR.value = r
  m.uniforms.uTurn.value = turn
  m.uniforms.uTilt.value = tilt
  m.uniforms.uCloudDrift.value = cloudDrift
}
