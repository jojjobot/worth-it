/**
 * Microscopic objects, drawn pixel by pixel on one camera-facing square (like the black hole).
 * No textures: nobody has photographed an atom to wrap round a ball.
 *
 *  - cell      2D: a soft disc whose outline wobbles a few percent, a darker membrane band at the
 *              rim, low-frequency unevenness, a lighter middle - or, for a red blood cell, the
 *              biconcave dimple (its height profile is thick at the rim, thin in the middle,
 *              and it is lit from that profile).
 *  - bacterium 3D: a capsule (ray-marched), granular inside, tumbling slowly; two flagella
 *              trail from its back end as waving 2D curves behind it.
 *  - virus     3D: an icosahedron (20 flat facets) studded with ~100 spike proteins, turning
 *              slowly so the facets catch the light in turn.
 *  - helix     3D: DNA - two backbones wound round one axis with the major/minor groove, and
 *              base-pair rungs between them in four colours, turning on its long axis.
 *  - atom      2D: a probability cloud (dense in the middle, fading out, slowly drifting) round
 *              a small bright nucleus with a soft glow. No electrons on orbits - wrong and dated.
 *  - mineral   3D: an irregular chunk cut by 18 planes from its seed, each facet a slightly
 *              different shade, tumbling.
 *  - comet     3D: a craggy nucleus (two lobes, Hartley 2's bone and 67P's duck by name) turning about its long axis,
 *              dark rock with bright ice, vents whose jets come on as they turn into the sun and curl as it spins,
 *              a glowing coma and two tails pointing away from the sun. The NUCLEUS is the size typed; coma, jets
 *              and tails are not counted, and are not to scale (the real ones are thousands of times bigger).
 * All: lit from the same upper left as the planets, a rim light so they read as solid on black,
 * a faint glow (much weaker than a star's) so they separate from the sky, and slow movement from
 * the TIME only - so the preview and the export match frame for frame. Every shade comes from
 * the one base colour.
 *
 * Written straight to the screen as premultiplied sRGB, like the star and black hole shaders.
 */
import * as THREE from 'three'
import { simplex4 } from './starShader'
import { MINERAL_PLANES, mineralPlanes, type MicroKind, type MicroLook } from '../lib/micro'

const KIND_NUMBER: Record<MicroKind, number> = { cell: 0, bacterium: 1, virus: 2, helix: 3, atom: 4, mineral: 5, comet: 6 }

const num = (x: number) => x.toFixed(6)
// The planets' sun direction (Planets3D LIGHT.sun), normalised here: GLSL constants cannot call normalize.
const SUN = (() => {
  const v = [-1, 0.75, 0.55]
  const l = Math.hypot(...v)
  return v.map((c) => num(c / l)).join(', ')
})()

const vertex = /* glsl */ `
varying vec2 vXY;
void main() {
  vXY = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

const fragment = (kind: number) => /* glsl */ `
#define KIND ${kind}
#define PI 3.14159265
uniform float uTime;
uniform float uBodyPx;   // half the body's bigger side, px: the body fits in |q| <= 1
uniform float uHalfPx;   // half the square, px
uniform vec3 uColour;    // sRGB 0-1
uniform float uSeed;
uniform float uDimple;
uniform float uEgg;
uniform vec4 uPlanes[${MINERAL_PLANES}];
varying vec2 vXY;
${simplex4}

vec3 toLinear(vec3 c) { return pow(max(c, vec3(0.0)), vec3(2.2)); }
vec3 toSrgb(vec3 c) { return pow(max(c, vec3(0.0)), vec3(1.0 / 2.2)); }
const vec3 SUN = vec3(${SUN});

mat3 rotX(float a) { float c = cos(a), s = sin(a); return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }
mat3 rotY(float a) { float c = cos(a), s = sin(a); return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); }
mat3 rotZ(float a) { float c = cos(a), s = sin(a); return mat3(c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0); }
float hash1(float n) { return fract(sin(n * 12.9898 + uSeed * 78.233) * 43758.5453); }
// Turns a colour round the grey axis: the base colour's neighbours, for facets and base pairs.
vec3 hueShift(vec3 c, float a) {
  const vec3 k = vec3(0.57735);
  float ca = cos(a);
  return c * ca + cross(k, c) * sin(a) + k * dot(k, c) * (1.0 - ca);
}

/** The shared lighting: the planets' sun, a little ambient, a rim light round the edge, a soft highlight. */
vec3 lit(vec3 base, vec3 n, float gloss) {
  float diff = max(dot(n, SUN), 0.0);
  float rim = pow(1.0 - clamp(n.z, 0.0, 1.0), 3.0);
  vec3 h = normalize(SUN + vec3(0.0, 0.0, 1.0));
  float spec = pow(max(dot(n, h), 0.0), 36.0) * gloss;
  vec3 rimCol = mix(base, vec3(1.0), 0.55);
  return base * (0.17 + 0.9 * diff) + rimCol * rim * 0.5 + vec3(spec);
}

// ---------------------------------------------------------------- the 3D kinds: distance fields
float mat; // which part was hit: 0 body, 1 spikes / rungs ...
// The tumble, built ONCE per pixel in main(): rebuilt inside map() it cost six sin/cos on every
// one of ~110 steps, and made the bacterium and the mineral 4x slower than the rest (measured).
mat3 R = mat3(1.0);
mat3 objRot() { return R; }
float rungK;
float rungSide;

#if KIND == 1
mat3 buildRot() {
  return rotZ(0.14 * sin(uTime * 0.09 + uSeed * 3.0)) * rotY(0.42 * sin(uTime * 0.11 + uSeed * 6.0)) * rotX(uTime * 0.22 + uSeed * 9.0);
}
const float CAP_R = 0.47;
const float CAP_A = 0.53;
float map(vec3 p) {
  vec3 o = objRot() * p;
  vec3 a = vec3(-CAP_A, 0.0, 0.0), b = vec3(CAP_A, 0.0, 0.0);
  vec3 pa = o - a, ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  mat = 0.0;
  return length(pa - ba * h) - CAP_R;
}
#endif

#if KIND == 2
mat3 buildRot() { return rotX(0.45 + 0.12 * sin(uTime * 0.07 + uSeed * 4.0)) * rotY(uTime * 0.16 + uSeed * 6.28); }
const float PHI = 1.618034;
float ico(vec3 p) {
  // An icosahedron's faces face the dodecahedron's 10 vertex directions (and their opposites).
  float d = 0.0;
  d = max(d, abs(dot(p, vec3(0.57735, 0.57735, 0.57735))));
  d = max(d, abs(dot(p, vec3(0.57735, 0.57735, -0.57735))));
  d = max(d, abs(dot(p, vec3(0.57735, -0.57735, 0.57735))));
  d = max(d, abs(dot(p, vec3(-0.57735, 0.57735, 0.57735))));
  d = max(d, abs(dot(p, normalize(vec3(0.0, 1.0 / PHI, PHI)))));
  d = max(d, abs(dot(p, normalize(vec3(0.0, 1.0 / PHI, -PHI)))));
  d = max(d, abs(dot(p, normalize(vec3(1.0 / PHI, PHI, 0.0)))));
  d = max(d, abs(dot(p, normalize(vec3(-1.0 / PHI, PHI, 0.0)))));
  d = max(d, abs(dot(p, normalize(vec3(PHI, 0.0, 1.0 / PHI)))));
  d = max(d, abs(dot(p, normalize(vec3(-PHI, 0.0, 1.0 / PHI)))));
  return d - 0.64;
}
float segment(vec3 p, vec3 a, vec3 b, float r) {
  vec3 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return length(pa - ba * h) - r;
}
// Spike proteins on bands of latitude, each band as many as fit round it: ~100 over the surface.
float spikes(vec3 p) {
  float r = length(p);
  vec3 d = p / max(r, 1e-5);
  float th = acos(clamp(d.y, -1.0, 1.0));
  float ph = atan(d.z, d.x);
  const float BANDS = 9.0;
  float dth = PI / BANDS;
  float best = 1e9;
  float b0 = floor(th / dth);
  for (int j = -1; j <= 1; j++) {
    float b = clamp(b0 + float(j), 0.0, BANDS - 1.0);
    float tb = (b + 0.5) * dth;
    float n = max(1.0, floor(2.0 * BANDS * sin(tb) + 0.5));
    float dph = 2.0 * PI / n;
    float off = b * 0.37 + uSeed * 6.0;
    float k = floor((ph - off) / dph + 0.5);
    float pk = off + k * dph;
    vec3 axis = vec3(sin(tb) * cos(pk), cos(tb), sin(tb) * sin(pk));
    best = min(best, segment(p, axis * 0.6, axis * 0.88, 0.022));
    best = min(best, length(p - axis * 0.92) - 0.05);
  }
  return best;
}
float map(vec3 p) {
  vec3 o = objRot() * p;
  float body = ico(o);
  float sp = spikes(o);
  mat = sp < body ? 1.0 : 0.0;
  return min(body, sp);
}
#endif

#if KIND == 3
const float HELIX_A = 0.235;   // the backbones' distance from the axis
const float TUBE = 0.062;      // backbone thickness
const float PITCH = 0.66;      // one full turn: three turns over the strand's length
const float GROOVE = 2.35;     // the second backbone's offset: the major and minor grooves
const float ENDS = 0.93;
float spinNow() { return uTime * 0.45 + uSeed * 6.28; }
float strand(vec3 p, float off) {
  float rho = length(p.xz);
  float ph = atan(p.z, p.x);
  float th = 2.0 * PI * p.y / PITCH + off + spinNow();
  float d = mod(ph - th + PI, 2.0 * PI) - PI;
  float c = 1.0 / sqrt(1.0 + pow(2.0 * PI * HELIX_A / PITCH, 2.0));
  return length(vec2(rho - HELIX_A, d * HELIX_A * c)) - TUBE;
}
float map(vec3 p) {
  float s = min(strand(p, 0.0), strand(p, GROOVE));
  s = max(s, abs(p.y) - ENDS);
  // Ten base pairs a turn: a rung straight across between the two backbones at each.
  float sp = PITCH / 10.0;
  float k = floor(p.y / sp + 0.5);
  float rung = 1e9;
  float side = 0.0;
  for (int j = -1; j <= 1; j++) {
    float kk = k + float(j);
    float y = kk * sp;
    if (abs(y) > ENDS - 0.04) continue;
    float th = 2.0 * PI * y / PITCH + spinNow();
    vec3 a = vec3(HELIX_A * cos(th), y, HELIX_A * sin(th));
    vec3 b = vec3(HELIX_A * cos(th + GROOVE), y, HELIX_A * sin(th + GROOVE));
    vec3 pa = p - a, ba = b - a;
    float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
    float d = length(pa - ba * h) - 0.026;
    if (d < rung) { rung = d; rungK = kk; side = h; }
  }
  rungSide = side;
  mat = rung < s ? 1.0 : 0.0;
  return min(s, rung);
}
#endif

#if KIND == 5
mat3 buildRot() { return rotY(uTime * 0.12 + uSeed * 6.28) * rotX(uTime * 0.075 + uSeed * 3.0) * rotZ(uSeed * 2.0); }
const vec3 STRETCH = vec3(1.0, 0.8, 0.9);
float facet;
float map(vec3 p) {
  vec3 o = (objRot() * p) / STRETCH;
  float d = -1e9;
  for (int i = 0; i < ${MINERAL_PLANES}; i++) {
    float e = dot(o, uPlanes[i].xyz) - uPlanes[i].w;
    if (e > d) { d = e; facet = float(i); }
  }
  mat = 0.0;
  // The stretch shortens distances by at most 0.8. A rare far corner is trimmed at radius 1, the
  // edge of what is ray-marched, rather than cut off flat by it.
  return max(d * 0.8, length(p) - 1.0);
}
#endif

#if KIND == 6
uniform vec4 uLobeA;
uniform vec4 uLobeB;
uniform float uNeck;
uniform vec3 uVentAt[4];
uniform vec3 uVentDir[4];
uniform vec3 uGas;
uniform vec3 uDust;
uniform float uRoll;
uniform float uSpin;
uniform float uHaze; // 0 while it waits off screen, 1 once it has come in: its gas must not shine into the shot before it
mat3 buildRot() { return rotX(uTime * uSpin + uSeed * 6.28) * rotZ(uRoll); }
float smin(float a, float b, float k) { float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
// The lumps of the outline: sines, not noise - map() runs on every step of the march.
float lumps(vec3 o) {
  vec3 s = vec3(uSeed * 17.0, uSeed * 29.0, uSeed * 41.0);
  return 0.05 * sin(o.x * 4.7 + s.x) * sin(o.y * 5.3 + s.y) * sin(o.z * 4.1 + s.z)
    + 0.022 * sin(o.x * 11.3 + s.y) * sin(o.y * 13.1 + s.z) * sin(o.z * 9.7 + s.x)
    + 0.008 * sin(o.x * 27.0 + s.z) * sin(o.y * 23.0 + s.x) * sin(o.z * 31.0 + s.y);
}
float map(vec3 p) {
  vec3 o = objRot() * p;
  float d = smin(length(o - uLobeA.xyz) - uLobeA.w, length(o - uLobeB.xyz) - uLobeB.w, uNeck > 0.0 ? 0.06 : 0.22);
  if (uNeck > 0.0) {
    vec3 pa = o - uLobeA.xyz, ba = uLobeB.xyz - uLobeA.xyz;
    float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
    d = smin(d, length(pa - ba * h) - uNeck, 0.1);
  }
  mat = 0.0;
  return max((d + lumps(o)) * 0.85, length(p) - 1.0);
}
// The surface's height: only worked out where a ray landed.
float heightAt(vec3 o) {
  float w = uSeed * 9.0;
  float ridge = 1.0 - abs(snoise(vec4(o * 4.6, w + 6.0)));
  return 0.5 * snoise(vec4(o * 3.1, w)) + 0.32 * snoise(vec4(o * 7.3, w + 2.0)) + 0.18 * snoise(vec4(o * 17.0, w + 4.0)) + 0.3 * ridge * ridge * ridge;
}
#endif

#if KIND == 1 || KIND == 2 || KIND == 3 || KIND == 5 || KIND == 6
vec3 normalAt(vec3 p, float e) {
  vec2 k = vec2(1.0, -1.0);
  return normalize(k.xyy * map(p + k.xyy * e) + k.yyx * map(p + k.yyx * e) + k.yxy * map(p + k.yxy * e) + k.xxx * map(p + k.xxx * e));
}
#endif

void main() {
  vec2 q = vXY / uBodyPx;
  float px = 1.0 / uBodyPx;         // one screen pixel, in body units
  vec3 base = toLinear(uColour);
  vec3 col = vec3(0.0);             // the body (linear, not premultiplied)
  float a = 0.0;                    // its coverage
  float gap = 1.0;                  // distance outside the body, for the glow
  float glowAt = 1.0;               // how strong the glow is next to it

#if KIND == 0
  // ---- cell
  float r0 = length(q);
  float ang = atan(q.y, q.x);
  float R = 0.92 * (1.0 + 0.035 * snoise(vec4(cos(ang) * 1.3, sin(ang) * 1.3, uTime * 0.12, uSeed * 10.0)));
  float r = r0 / R;
  a = 1.0 - smoothstep(1.0 - 1.2 * px / R, 1.0 + 0.4 * px / R, r);
  gap = max(0.0, r0 - R);
  if (a > 0.0) {
    float rr = min(r, 0.999);
    // The height across it: a red blood cell is thick at the rim and thin in the middle.
    float e = 0.004;
    float h1, h2;
    if (uDimple > 0.5) {
      h1 = (0.2 + 0.8 * (rr - e) * (rr - e)) * sqrt(max(1.0 - (rr - e) * (rr - e), 0.0));
      h2 = (0.2 + 0.8 * (rr + e) * (rr + e)) * sqrt(max(1.0 - (rr + e) * (rr + e), 0.0));
    } else {
      h1 = pow(max(1.0 - (rr - e) * (rr - e), 0.0), 0.6);
      h2 = pow(max(1.0 - (rr + e) * (rr + e), 0.0), 0.6);
    }
    float slope = clamp((h2 - h1) / (2.0 * e) * 0.55, -6.0, 6.0);
    vec2 dir = r0 > 1e-4 ? q / r0 : vec2(0.0);
    float bumps = snoise(vec4(q * 2.2, uTime * 0.05, uSeed * 7.0));
    vec3 n = normalize(vec3(-slope * dir + 0.08 * vec2(bumps, snoise(vec4(q * 2.2 + 5.0, uTime * 0.05, uSeed * 7.0))), 1.0));
    vec3 c = base * (0.9 + 0.14 * bumps);
    float middle = 1.0 - smoothstep(0.0, 0.5, r);
    if (uDimple > 0.5) c *= 1.0 - 0.22 * middle;                 // the dimple
    else c = mix(c, mix(c, vec3(1.0), 0.45), 0.3 * middle);      // a lighter middle
    float membrane = smoothstep(0.8, 0.95, r);
    c *= 1.0 - 0.38 * membrane;                                  // the membrane: a darker band at the rim
    if (uEgg > 0.5) {
      // A human egg: a clear glassy shell (zona pellucida), a grainy yolk inside it, a nucleus off-centre.
      float zona = smoothstep(0.74, 0.79, r) * (1.0 - smoothstep(0.96, 1.0, r));
      float grain = snoise(vec4(q * 14.0, uTime * 0.08, uSeed * 3.0)) * 0.5 + snoise(vec4(q * 31.0, uTime * 0.1, uSeed * 3.0 + 1.0)) * 0.35;
      vec3 yolk = base * (0.78 + 0.32 * grain) * (1.0 - 0.25 * smoothstep(0.55, 0.76, r));
      vec2 nq = q - vec2(0.2, -0.16);
      float nr = length(nq);
      float nucleus = 1.0 - smoothstep(0.17, 0.19, nr);
      float nucleolus = 1.0 - smoothstep(0.045, 0.06, length(nq - vec2(0.04, 0.03)));
      yolk = mix(yolk, mix(base, vec3(1.0), 0.55) * (0.9 + 0.1 * grain), nucleus * 0.85);
      yolk = mix(yolk, base * 0.45, nucleolus);
      vec3 shell = mix(base, vec3(1.0), 0.72) * (0.85 + 0.25 * snoise(vec4(q * 6.0, uTime * 0.05, uSeed)));
      shell *= 0.75 + 0.35 * smoothstep(0.79, 0.88, r) * (1.0 - smoothstep(0.9, 0.97, r));
      c = mix(yolk, shell, zona);
      col = lit(c, n, 0.45);
    } else
    col = lit(c, n, 0.25);
  }
#endif

#if KIND == 4
  // ---- atom: no edge, no surface - a cloud of where the electron might be
  float r = length(q);
  float dens = exp(-r * 3.4) * (1.0 - smoothstep(0.7, 1.0, r));
  dens *= 0.82 + 0.3 * snoise(vec4(q * 2.4, uTime * 0.06, uSeed * 5.0));
  dens *= 0.9 + 0.18 * snoise(vec4(q * 9.0, uTime * 0.12, uSeed * 5.0 + 3.0));
  float cloudA = clamp(1.0 - exp(-max(dens, 0.0) * 2.6), 0.0, 1.0);
  vec3 cloud = base * (0.45 + 1.1 * clamp(dens, 0.0, 1.0));
  // The faint rim light a ball of mist would have: brighter towards where its edge would be.
  float nz = sqrt(max(1.0 - r * r, 0.0));
  cloud += mix(base, vec3(1.0), 0.55) * pow(1.0 - nz, 3.0) * 0.25;
  float rn = 0.045;
  float core = 1.0 - smoothstep(rn - px, rn + px, r);
  float halo = exp(-r / 0.06) * 0.7;
  vec3 nucleus = mix(base, vec3(1.0), 0.75) * 1.5;
  // Built premultiplied, then un-premultiplied for the shared ending.
  vec3 cloudPre = cloud * cloudA + nucleus * (core + halo);
  // The proton (warm, pulsing) and ONE electron on its orbit - drawn like the textbook picture.
  float beat = 0.85 + 0.15 * sin(uTime * 4.0);
  vec3 proton = vec3(1.0, 0.22, 0.16);
  float pCore = 1.0 - smoothstep(0.09 - px, 0.09 + px, r);
  float pHalo = exp(-r / 0.06) * 0.55 * beat;
  float tiltA = 0.5 + uSeed * 1.5;
  mat2 rot = mat2(cos(tiltA), -sin(tiltA), sin(tiltA), cos(tiltA));
  vec2 u = rot * q;
  float orbitR = 0.7, squash = 0.36;
  float ell = length(vec2(u.x, u.y / squash));
  float lineW = max(0.006, 1.2 * px);
  float back = u.y > 0.0 ? 0.45 : 1.0;                     // the far half of the orbit is dimmer
  float ring = (1.0 - smoothstep(lineW, lineW + 1.5 * px, abs(ell - orbitR) * squash * 1.6)) * 0.75 * back;
  float ringGlow = exp(-abs(ell - orbitR) * squash * 40.0) * 0.35 * back;
  float w = uTime * 6.2831853 / 2.4 + uSeed * 6.2831853;
  vec2 eU = vec2(orbitR * cos(w), orbitR * squash * sin(w));
  float eBack = sin(w) > 0.0 ? 0.6 : 1.0;
  float ed = length(u - eU);
  float eCore = (1.0 - smoothstep(0.05 - px, 0.05 + px, ed)) * eBack;
  float eHalo = exp(-ed / 0.05) * 0.9 * eBack;
  vec3 ringCol = mix(base, vec3(1.0), 0.6) * 1.2;
  vec3 eCol = mix(base, vec3(1.0), 0.35) * 1.8;
  cloudPre = (cloud * cloudA) * 0.75 + proton * (pCore + pHalo) + ringCol * (ring + ringGlow) + eCol * (eCore + eHalo);
  a = clamp(cloudA * 0.75 + pCore + pHalo * 0.8 + ring + ringGlow * 0.7 + eCore + eHalo * 0.8, 0.0, 1.0);
  col = a > 1e-4 ? cloudPre / a : vec3(0.0);
  gap = max(0.0, r - 0.9);
  glowAt = 0.5;
#endif

#if KIND == 1 || KIND == 2 || KIND == 3 || KIND == 5 || KIND == 6
  // ---- the solid ones: one ray straight in from the camera for each pixel
  vec3 ro = vec3(q, 2.0);
#if KIND == 1 || KIND == 2 || KIND == 5 || KIND == 6
  R = buildRot();
#endif
  float bound = length(q);
#if KIND == 3
  bound = length(vec2(q.x / 0.36, max(abs(q.y) - 0.9, 0.0) * 4.0));
#endif
  float closest = 1e9;
  vec3 pClose = ro;
  bool hit = false;
  vec3 nHit = vec3(0.0, 0.0, 1.0);
#if KIND == 5
  // A convex chunk needs no marching: the ray enters it at the LAST plane it crosses inwards
  // and leaves at the FIRST it crosses outwards - solved exactly against all 18 at once. (Marched,
  // the nearest-plane distance crawled near the edges: 77 s for 180 frames, the next slowest 41.)
  float tIn = -1e9, tOut = 1e9, inPlane = 0.0;
  vec3 o = (R * ro) / STRETCH;
  vec3 d = (R * vec3(0.0, 0.0, -1.0)) / STRETCH;
  for (int i = 0; i < ${MINERAL_PLANES}; i++) {
    float dn = dot(uPlanes[i].xyz, d);
    float dist = uPlanes[i].w - dot(uPlanes[i].xyz, o);
    if (abs(dn) < 1e-7) { if (dist < 0.0) tIn = 1e9; continue; }
    float tt = dist / dn;
    if (dn < 0.0) { if (tt > tIn) { tIn = tt; inPlane = float(i); } }
    else tOut = min(tOut, tt);
  }
  if (tIn < tOut) {
    hit = true;
    pClose = ro + vec3(0.0, 0.0, -tIn);
    // How thick the chunk is along this ray, in pixels: thin at the silhouette, which smooths its edge.
    closest = -1.0;
    a = clamp((tOut - tIn) * uBodyPx / 2.5, 0.0, 1.0);
    facet = inPlane;
    // The facet's normal back in the picture: undo the stretch (inverse-transpose), then the turn.
    vec3 nObj = 0.0 * uPlanes[0].xyz;
    for (int i = 0; i < ${MINERAL_PLANES}; i++) if (float(i) == inPlane) nObj = uPlanes[i].xyz;
    nHit = normalize((nObj / STRETCH) * R);
  }
  if (false) {
#else
  if (bound < 1.08) {
#endif
    float eps = max(0.3 * px, 0.0004);
#if KIND == 3
    const float STEP = 0.6;
#elif KIND == 2 || KIND == 6
    const float STEP = 0.85;
#else
    const float STEP = 0.95;
#endif
    float inside = sqrt(max(1.02 - dot(q, q), 0.0));
    float t = 2.0 - inside;          // enters the bounding sphere
    float tEnd = 2.0 + inside;       // ...and leaves it
    for (int i = 0; i < 110; i++) {
      vec3 p = ro + vec3(0.0, 0.0, -t);
      float d = map(p);
      if (d < closest) { closest = d; pClose = p; }
      if (d < eps) { hit = true; break; }
      t += d * STEP;
      if (t > tEnd) break;
    }
  }
  // The glow's distance: from the body in the plane through its middle - ONE measure everywhere.
  // (Mixed with the ray's closest pass, which only exists inside the bounding sphere, the glow
  // jumped at that sphere's edge: first a dark disc, then a faint dark arc.)
  gap = max(map(vec3(q, 0.0)), 0.0);
#if KIND != 5
  // A ray that reached the surface covers its pixel fully. (Graded by how close it stopped,
  // rays ending a fraction of a pixel short left thin see-through rings across the body.)
  a = hit ? 1.0 : 1.0 - smoothstep(0.0, 1.2 * px, max(closest, 0.0));
#endif
  if (a > 0.0) {
#if KIND == 5
    vec3 n = nHit;
#else
    // The normal FIRST: its samples overwrite mat / facet / rung, which map(pClose) then sets back.
    vec3 n = normalAt(pClose, max(px * 0.5, 0.0008));
    map(pClose);
#endif
    vec3 c = base;
    float gloss = 0.3;
#if KIND == 1
    vec3 o = objRot() * pClose;
    float grain = snoise(vec4(o * 9.0, uTime * 0.04 + uSeed * 30.0)) * 0.6 + snoise(vec4(o * 19.0, 1.0 + uSeed * 30.0)) * 0.4;
    c = base * (0.88 + 0.22 * grain);
    c = mix(c, mix(base, vec3(1.0), 0.3), 0.2 * smoothstep(0.2, 0.0, abs(o.y)));  // a lighter core line
#endif
#if KIND == 2
    c = mat > 0.5 ? mix(hueShift(base, 0.5), vec3(1.0), 0.3) : base;
    gloss = mat > 0.5 ? 0.2 : 0.45;
#endif
#if KIND == 3
    if (mat > 0.5) {
      // Four bases, two per rung (A-T, G-C): each half its own colour, from the base colour.
      float pick = floor(hash1(rungK) * 2.0);
      float half1 = rungSide < 0.5 ? 0.0 : 1.0;
      float which = mod(pick * 2.0 + half1, 4.0);
      c = which < 0.5 ? hueShift(base, 1.2) : which < 1.5 ? hueShift(base, -1.2) : which < 2.5 ? hueShift(base, 2.4) : hueShift(base, -2.4);
      c = mix(c, vec3(1.0), 0.15);
    } else {
      c = mix(base, vec3(1.0), 0.12);
    }
    gloss = 0.5;
#endif
#if KIND == 5
    facet = inPlane; // map() for the glow above re-picked it
    float shade = 0.82 + 0.36 * hash1(facet + 1.0);
    c = hueShift(base, (hash1(facet + 7.0) - 0.5) * 0.25) * shade;
    vec3 grainAt = objRot() * pClose;
    c *= 0.94 + 0.12 * snoise(vec4(grainAt * 14.0, uSeed * 40.0));
    gloss = 0.55;
#endif
#if KIND == 6
    {
      // The surface, in the comet's own coordinates, so it turns with it.
      vec3 o = objRot() * pClose;
      vec3 no = objRot() * n;
      float e = 0.012;
      float h0 = heightAt(o);
      vec3 g = vec3(heightAt(o + vec3(e, 0.0, 0.0)), heightAt(o + vec3(0.0, e, 0.0)), heightAt(o + vec3(0.0, 0.0, e))) - h0;
      g /= e;
      g -= no * dot(g, no);
      vec3 nb = normalize((normalize(no - 0.075 * g)) * objRot());
      float ice = smoothstep(0.38, 0.56, snoise(vec4(o * 2.4, uSeed * 5.0 + 7.0))) * smoothstep(-0.15, 0.3, h0);
      vec3 rock = toLinear(uColour) * (0.14 + 0.4 * clamp(h0 * 0.5 + 0.5, 0.0, 1.0));
      vec3 surf = mix(rock, vec3(0.8, 0.9, 1.0), ice * 0.8);
      float diff = max(dot(nb, SUN), 0.0);
      float rimLight = pow(1.0 - clamp(n.z, 0.0, 1.0), 2.5);
      vec3 hv = normalize(SUN + vec3(0.0, 0.0, 1.0));
      vec3 gasL = toLinear(uGas);
      col = surf * (0.02 + 2.2 * diff) + surf * gasL * 0.12 + gasL * rimLight * 0.14 + vec3(ice * pow(max(dot(nb, hv), 0.0), 40.0) * 0.8);
      // The vents glow where the gas comes out.
      for (int i = 0; i < 4; i++) {
        vec3 dv = o - uVentAt[i];
        col += gasL * exp(-dot(dv, dv) * 70.0) * 1.6 * smoothstep(-0.1, 0.45, dot(uVentDir[i] * objRot(), SUN));
      }
    }
#else
    col = lit(c, n, gloss);
#endif
  }

#if KIND == 1
  // The flagella: two waving strands trailing from the back end, BEHIND the body.
  {
    // objRot() takes the screen into the bacterium; v * M is its inverse (M is a rotation).
    vec2 tail = (vec3(-(CAP_A + CAP_R) * 0.97, 0.0, 0.0) * objRot()).xy;
    vec2 along = normalize(tail + vec2(1e-5));
    float len = 0.85;
    vec3 fl = vec3(0.0);
    float fa = 0.0;
    for (int f = 0; f < 2; f++) {
      float side = f == 0 ? 1.0 : -1.0;
      float tilt = side * 0.32;
      vec2 u = vec2(along.x * cos(tilt) - along.y * sin(tilt), along.x * sin(tilt) + along.y * cos(tilt));
      vec2 v = vec2(-u.y, u.x);
      vec2 rel = q - tail;
      float s = dot(rel, u);
      if (s < 0.0 || s > len) continue;
      float k = 11.0;
      float amp = 0.07 * smoothstep(0.0, 0.25, s);
      float ph = s * k - uTime * 1.6 + float(f) * 2.1 + uSeed * 6.0;
      float y = amp * sin(ph);
      float dy = amp * k * cos(ph);
      float dist = abs(dot(rel, v) - y) / sqrt(1.0 + dy * dy);
      float w = max(0.012, 0.6 * px);
      float cov = (1.0 - smoothstep(w, w + px, dist)) * (1.0 - s / len) * 0.85;
      fa = max(fa, cov);
    }
    vec3 flc = lit(base * 0.9, vec3(0.0, 0.0, 1.0), 0.0);
    col = mix(flc, col, a);
    a = a + fa * (1.0 - a);
  }
#endif
#endif

  // ---- shared ending: a faint glow outside the body (a star's is far brighter), then the body over it
  // It fades over a seventh of the body's half-size, but never over more than 60 screen px: a
  // virus parked just off the left edge at 235,000 px (the Sun-to-atom slide) otherwise laid
  // a pink wash over the whole picture. At hold sizes (~400 px) the cap never bites.
#if KIND == 6
  glowAt = 0.0; // the coma is its glow
#endif
  float glowA = 0.16 * glowAt * exp(-gap * max(7.0, uBodyPx / 60.0)) * (1.0 - a);
  vec3 glowC = toLinear(mix(uColour, vec3(1.0), 0.35));
  vec3 pre = col * a + glowC * glowA;
  float alpha = a + glowA;
#if KIND == 6
  {
    vec3 gasL = toLinear(uGas), dustL = toLinear(uDust);
    vec3 behind = vec3(0.0), front = vec3(0.0);
    // Flying in far bigger than the screen, its haze would flood the picture.
    float calm = 1.0 - smoothstep(850.0, 1700.0, uBodyPx);
    float r0 = length(q);
    vec2 outward = q / max(r0, 1e-4);
    // The coma: gas streaming outwards, slowly boiling.
    float cn = 0.72 + 0.4 * snoise(vec4(outward * 1.4, r0 * 1.3 - uTime * 0.35, uSeed * 3.0));
    behind += gasL * (0.3 * exp(-r0 * r0 / 1.15) + 0.05 * exp(-r0 / 1.0)) * cn;
    // The tails point away from the sun: a thin straight gas one and a broad curved dust one.
    vec2 T = -normalize(SUN.xy);
    vec2 V = vec2(-T.y, T.x);
    float s = dot(q, T), off = dot(q, V);
    if (s > 0.0) {
      float start = smoothstep(0.1, 0.8, s);
      float rays = 0.65 + 0.5 * snoise(vec4(s * 1.6 - uTime * 0.9, off * 10.0, uSeed * 5.0, 0.0));
      behind += gasL * start * exp(-s / 0.95) * exp(-pow(off / (0.09 + 0.09 * s), 2.0)) * rays * 0.5;
      float bent = off + 0.11 * s * s;
      float wisps = 0.8 + 0.25 * snoise(vec4(s * 1.1 - uTime * 0.4, bent * 3.5, uSeed * 7.0, 1.0));
      behind += dustL * start * exp(-s / 0.8) * exp(-pow(bent / (0.14 + 0.16 * s), 2.0)) * wisps * 0.24;
    }
    // The jets: only from the sunlit side, so they come on and go off as the comet turns.
    for (int i = 0; i < 4; i++) {
      vec3 dir = uVentDir[i] * R;
      vec3 from = uVentAt[i] * R;
      float on = smoothstep(-0.1, 0.45, dot(dir, SUN));
      float sideways = length(dir.xy);
      if (on <= 0.0 || sideways < 0.05) continue;
      vec2 u = dir.xy / sideways;
      vec2 v = vec2(-u.y, u.x);
      vec2 rel = q - from.xy;
      float along = dot(rel, u);
      if (along <= 0.0) continue;
      // It curls behind the turning comet, like water from a sprinkler.
      float across = dot(rel, v) + (uSpin > 0.0 ? 0.18 : -0.18) * along * along;
      float width = 0.02 + 0.11 * along;
      float flick = 0.8 + 0.28 * snoise(vec4(along * 1.8 - uTime * 2.4, across / width * 1.3, float(i), uSeed * 11.0));
      float I = exp(-along / (0.62 * sideways)) * exp(-pow(across / width, 2.0)) * flick * on * smoothstep(0.0, 0.03, along) * 1.7;
      // Coming towards you it passes in front of the nucleus; going away, behind it.
      vec3 light = mix(gasL, vec3(1.0), 0.35 * exp(-along * 2.5)) * I;
      if (dir.z > 0.0) front += light; else behind += light;
    }
    calm *= (1.0 - smoothstep(1.5, 2.3, r0)) * uHaze;
    behind *= calm;
    front *= calm;
    vec3 gas = behind * (1.0 - a) + front;
    float gasA = clamp(max(gas.r, max(gas.g, gas.b)), 0.0, 1.0);
    pre += gas;
    alpha += (1.0 - alpha) * gasA;
  }
#endif
  float edge = 1.0 - smoothstep(0.9, 1.0, max(abs(vXY.x), abs(vXY.y)) / uHalfPx);
  alpha *= edge;
  vec3 straight = alpha > 1e-5 ? (pre * edge) / alpha : vec3(0.0);
  straight = 1.0 - exp(-straight * 1.6); // never clips flat white
  gl_FragColor = vec4(toSrgb(straight) * alpha, alpha);
}
`

export function makeMicroMaterial(look: MicroLook): THREE.ShaderMaterial {
  const planes = mineralPlanes(look.seed).map(([x, y, z, w]) => new THREE.Vector4(x, y, z, w))
  const c = look.comet
  const cometUniforms: Record<string, THREE.IUniform> = c ? {
    uLobeA: { value: new THREE.Vector4(...c.a) },
    uLobeB: { value: new THREE.Vector4(...c.b) },
    uNeck: { value: c.neck },
    uVentAt: { value: c.ventAt.map((v) => new THREE.Vector3(...v)) },
    uVentDir: { value: c.ventDir.map((v) => new THREE.Vector3(...v)) },
    uGas: { value: new THREE.Vector3(...c.gas) },
    uDust: { value: new THREE.Vector3(...c.dust) },
    uRoll: { value: (c.roll * Math.PI) / 180 },
    uSpin: { value: c.spin },
    uHaze: { value: 1 },
  } : {}
  return new THREE.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment(KIND_NUMBER[look.kind]),
    uniforms: {
      uTime: { value: 0 },
      uBodyPx: { value: 1 },
      uHalfPx: { value: 1 },
      uColour: { value: new THREE.Vector3(...look.colour) },
      uSeed: { value: look.seed },
      uDimple: { value: look.dimple ? 1 : 0 },
      uEgg: { value: look.egg ? 1 : 0 },
      uPlanes: { value: planes },
      ...cometUniforms,
    },
    transparent: true,
    premultipliedAlpha: true,
    depthWrite: false,
    depthTest: false,
  })
}

/** Each frame: the time, half the body's bigger side on screen, and half the square. */
export function setMicroFrame(m: THREE.ShaderMaterial, seconds: number, bodyPx: number, halfPx: number, haze = 1) {
  if (m.uniforms.uHaze) m.uniforms.uHaze.value = haze
  m.uniforms.uTime.value = seconds
  m.uniforms.uBodyPx.value = bodyPx
  m.uniforms.uHalfPx.value = halfPx
}
