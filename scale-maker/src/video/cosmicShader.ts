import * as THREE from 'three'
import { COSMIC_KINDS, COSMIC_REACH, type CosmicLook } from '../lib/cosmic'

/**
 * The `cosmic` shape (see src/lib/cosmic.ts): one camera-facing square per object, every pixel
 * worked out from the TIME only, so preview and export match frame for frame. Output is sRGB
 * written directly (the canvas is flat) and premultiplied, so it adds light and hides nothing.
 */
const vertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

const fragment = (kind: number) => /* glsl */ `
precision highp float;
#define KIND ${kind}
varying vec2 vUv;
uniform float uTime;
uniform float uSeed;
uniform float uReach;
uniform float uPx;       // the shape's radius on screen, px - keeps lines about the same width at any size
uniform float uBeatP;    // seconds a beat (0 = no beat sync: a steady breath instead)
uniform float uBeatO;
uniform vec3 uColour;
uniform float uAlpha;   // one-inside-the-next's fade

float h1(float n) { return fract(sin(n) * 43758.5453); }
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + 1.0), f.x), f.y);
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { s += a * n2(p); p = p * 2.03 + 1.7; a *= 0.5; }
  return s;
}
// Turn a colour's hue by a radians (YIQ), keeping its brightness.
vec3 hue(vec3 c, float a) {
  const mat3 toY = mat3(0.299, 0.596, 0.211, 0.587, -0.274, -0.523, 0.114, -0.322, 0.312);
  const mat3 toR = mat3(1.0, 1.0, 1.0, 0.956, -0.272, -1.106, 0.621, -0.647, 1.703);
  vec3 y = toY * c;
  float h = atan(y.z, y.y) + a, ch = length(y.yz);
  return clamp(toR * vec3(y.x, ch * cos(h), ch * sin(h)), 0.0, 1.0);
}
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
// A line of width w (in radii) at distance d, soft-edged by about a pixel.
float line(float d, float w) { float px = 1.0 / max(uPx, 1.0); return 1.0 - smoothstep(w, w + 1.5 * px, d); }

void main() {
  vec2 p = (vUv * 2.0 - 1.0) * uReach;
  float r = length(p);
  float a = atan(p.y, p.x);
  float t = uTime;
  // On the beat: a sharp kick that dies away; without beat sync, a steady breath.
  float beat = uBeatP > 0.0 ? exp(-mod(t - uBeatO, uBeatP) * 5.0) : 0.5 + 0.5 * sin(t * 3.0);
  // The colours shimmer: the hue swings either side of the colour typed, across the shape and in time.
  float shim = 0.45 * sin(t * 2.3 + r * 7.0 + uSeed) + 0.3 * sin(t * 3.7 - a * 3.0 + uSeed);
  vec3 base = hue(uColour, shim);
  vec3 alt = hue(uColour, 2.4 + 0.6 * sin(t * 1.3 + uSeed));
  vec3 hot = mix(base, vec3(1.0), 0.65);
  float lw = max(0.006, 1.6 / max(uPx, 1.0)); // the thinnest line: never under ~1.6 px
  vec3 col = vec3(0.0);

#if KIND == 0
  // BURST: spikes from a hot core, lengths set per spike and flickering; a second set turning the other way.
  float n = 96.0;
  float s = (a + 3.14159265) / 6.2831853 * n + t * 0.6;
  float id = floor(s + 0.5);
  float d = abs(s - id) * 6.2831853 / n * r;
  float len = (0.78 + 0.27 * h1(id + uSeed * 13.1)) * (0.9 + 0.1 * sin(t * 7.0 + id * 1.7));
  float spikes = line(d, lw * (1.0 + 1.5 * (1.0 - r))) * smoothstep(len, len - 0.3, r) * smoothstep(0.02, 0.12, r);
  float n2s = 53.0;
  float s2 = (a + 3.14159265) / 6.2831853 * n2s - t * 0.9;
  float id2 = floor(s2 + 0.5);
  float d2 = abs(s2 - id2) * 6.2831853 / n2s * r;
  float len2 = 0.5 + 0.5 * h1(id2 * 3.7 + uSeed);
  float spikes2 = line(d2, lw) * smoothstep(len2, len2 - 0.4, r);
  float core = exp(-r * r * 9.0) * (1.1 + 0.6 * beat);
  float halo = exp(-r * 2.0) * 0.4;
  col = base * spikes * 1.3 + alt * spikes2 * 0.9 + hot * core + base * halo;
#elif KIND == 1
  // WIRE: a globe of latitude/longitude lines turning on a tipped axis; its back half faint through the front.
  float inner = 0.0;
  if (r < 1.0) {
    float z = sqrt(1.0 - r * r);
    for (int side = 0; side < 2; side++) {
      vec3 q = vec3(p, side == 0 ? z : -z);
      q.yz = rot(0.45) * q.yz;
      q.xz = rot(t * 0.45 + uSeed) * q.xz;
      float lat = asin(clamp(q.y, -1.0, 1.0));
      float lon = atan(q.x, q.z);
      float la = abs(fract(lat / 3.14159265 * 12.0 + 0.5) - 0.5) * 3.14159265 / 12.0;
      float lo = abs(fract(lon / 6.2831853 * 20.0 + 0.5) - 0.5) * 6.2831853 / 20.0 * cos(lat);
      float grid = max(line(la, lw * 1.2), line(lo, lw * 1.2));
      inner += side == 0 ? grid : grid * 0.3;
    }
    col += mix(alt, base, z) * inner * 1.2;
    col += base * 0.1 * (1.0 - r);
  }
  float rim = line(abs(r - 1.0), lw * 2.0);
  col += hot * rim * (0.9 + 0.5 * beat);
  col += base * exp(-max(r - 1.0, 0.0) * 9.0) * 0.45 * step(1.0, r);
  col += hot * exp(-r * r * 30.0) * 0.6 * beat;
#elif KIND == 2
  // WEB: a drifting cosmic web - ridged noise as glowing filaments, brighter knots where they cross.
  vec2 q = rot(t * 0.08 + uSeed) * p * 2.6 + vec2(t * 0.12, -t * 0.09) + uSeed;
  float w = 1.0 - abs(2.0 * fbm(q) - 1.0);
  float w2 = 1.0 - abs(2.0 * fbm(q * 1.9 + 4.3 - t * 0.05) - 1.0);
  float fil = pow(w, 9.0) + 0.6 * pow(w2, 12.0);
  float knots = pow(w * w2, 18.0) * 3.0;
  float mask = smoothstep(1.02, 0.8, r);
  float tint = fbm(q * 0.6 + 9.0);
  col = mix(base, alt, smoothstep(0.35, 0.65, tint)) * fil * 1.4 * mask;
  col += hot * knots * mask * (0.8 + 0.6 * beat);
  col += base * 0.12 * fbm(q * 0.5) * mask;
  col += base * line(abs(r - 1.0), lw * 1.5) * 0.5;
  col += base * exp(-max(r - 1.0, 0.0) * 7.0) * 0.25 * step(1.0, r);
#else
  // RINGS: ripples running outward, and two tilted dashed rings spinning opposite ways.
  float rr = fract(r * 5.0 - t * 0.7);
  float ripple = line(abs(rr - 0.5) / 5.0, lw * 1.3) * smoothstep(1.0, 0.75, r);
  col = mix(base, alt, rr) * ripple * 0.8;
  for (int k = 0; k < 2; k++) {
    float dir = k == 0 ? 1.0 : -1.0;
    vec2 e = rot(0.5 + 1.2 * float(k) + uSeed) * p;
    e.y /= 0.38;
    float er = length(e);
    float ea = atan(e.y, e.x);
    float dash = step(0.45, fract(ea / 6.2831853 * 18.0 - t * 0.5 * dir));
    float ring = line(abs(er - 0.97), lw * 4.0) * dash;
    float glow = exp(-abs(er - 0.97) * 14.0) * 0.25;
    col += (k == 0 ? hot : alt) * (ring * 1.2 + glow);
  }
  col += hot * exp(-r * r * 22.0) * (0.9 + 0.6 * beat);
  col += base * exp(-r * 2.2) * 0.3;
#endif

  col *= 0.85 + 0.45 * beat;
  col *= smoothstep(uReach, uReach * 0.82, r);
  // Flying in many screens big, its hot middle would flood the frame white: dimmed (after the cap, or the
  // dimming is lost above full brightness) until it is about screen-sized.
  col = min(col, vec3(1.0)) * uAlpha * mix(1.0, 0.35, smoothstep(320.0, 1400.0, uPx));
  float alpha = max(col.r, max(col.g, col.b));
  gl_FragColor = vec4(col, alpha);
}
`

export function makeCosmicMaterial(look: CosmicLook): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment(COSMIC_KINDS.indexOf(look.kind)),
    uniforms: {
      uTime: { value: 0 },
      uSeed: { value: look.seed },
      uReach: { value: COSMIC_REACH },
      uPx: { value: 100 },
      uBeatP: { value: 0 },
      uBeatO: { value: 0 },
      uColour: { value: new THREE.Vector3(...look.colour) },
      uAlpha: { value: 1 },
    },
    transparent: true,
    premultipliedAlpha: true,
    depthWrite: false,
    depthTest: false,
  })
}

/** Each frame: the time, the shape's radius on screen (px) and the beat (period 0 = none). */
export function setCosmicFrame(m: THREE.ShaderMaterial, seconds: number, radiusPx: number, beat: { period: number; offset: number } | null, alpha = 1, reach = COSMIC_REACH) {
  m.uniforms.uReach.value = reach
  m.uniforms.uAlpha.value = alpha
  m.uniforms.uTime.value = seconds
  m.uniforms.uPx.value = radiusPx
  m.uniforms.uBeatP.value = beat ? beat.period : 0
  m.uniforms.uBeatO.value = beat ? beat.offset : 0
}
