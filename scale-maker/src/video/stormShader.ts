/**
 * Storms, drawn pixel by pixel on one camera-facing rectangle (like the micro shapes). No texture
 * files: every band, eye and streak is noise shaped by the kind, every shade comes from the one
 * base colour, and everything moves with the TIME only - so the preview and the export match frame
 * for frame.
 *
 *  - hurricane  spiral bands winding into a clear, darker eye, turning counter-clockwise (the
 *               northern hemisphere, seen from above). The cloud INSIDE the bands turns faster
 *               the nearer the eye it is - that shear is what makes it read as fluid, not a
 *               spinning sticker - and the outer edge breaks up into wisps.
 *  - oval       the Great Red Spot: turbulent bands flowing round the long axis, fastest near the
 *               lighter rim; with `bands`, a strip of the planet's own cloud belts behind it,
 *               bending round the spot, faded out inside the spot's own box.
 *  - hexagon    Saturn's: straight soft edges, a streaky jet stream racing round just inside them,
 *               a dark vortex in the middle; the shape itself turns very slowly, as one.
 *  - funnel     a tornado: a curved, tapering column with helical banding turning round its axis
 *               (faster where it is narrow), hanging from a dark cloud base, debris swirling at
 *               its foot.
 *
 * THE SHEAR. Turning the inner cloud faster for the whole video would wind the pattern tighter and
 * tighter until it was hairlines (the black hole's disc does exactly that). So the cloud is two
 * copies of the pattern, each sheared only over a window of SHEAR_WINDOW seconds and started
 * afresh; while one is mid-window the other is at its start or end, and they are faded into each
 * other by a triangle weight - the twist never builds up and no copy is ever seen resetting. The
 * shear costs one division per pixel; the noise costs the rest (two copies of it).
 *
 * Written straight to the screen as premultiplied sRGB, like the star, black hole and micro shaders.
 */
import * as THREE from 'three'
import { simplex4 } from './starShader'
import { BANDS_TALL, type StormKind, type StormLook } from '../lib/storm'

const KIND_NUMBER: Record<StormKind, number> = { hurricane: 0, oval: 1, hexagon: 2, funnel: 3 }
/** A funnel seen from above (StormLook.topDown) is drawn by the hurricane's code with its own numbers. */
const TOP_DOWN = 4

/** Seconds each copy of the cloud is sheared before it is started afresh. */
const SHEAR_WINDOW = 7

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
#define TAU 6.2831853
uniform float uTime;
uniform vec2 uHalf;      // half the storm's box, px (x = half its width)
uniform vec2 uRect;      // half the drawn rectangle, px
uniform vec3 uColour;    // sRGB 0-1
uniform float uSeed;
uniform float uBands;
uniform float uPunch;    // 1 = the Style is Punch: the defining feature pushed (a hurricane's eye bigger, darker, crisper)
varying vec2 vXY;
${simplex4}

vec3 toLinear(vec3 c) { return pow(max(c, vec3(0.0)), vec3(2.2)); }
vec3 toSrgb(vec3 c) { return pow(max(c, vec3(0.0)), vec3(1.0 / 2.2)); }

const float WINDOW = ${SHEAR_WINDOW.toFixed(1)};
const float BANDS_TALL = ${BANDS_TALL.toFixed(3)}; // an oval's banded strip, in its half-heights
float S; // the seed, spread out: every storm's own noise

/** Three octaves, about -1..1. */
float fbm(vec4 p) {
  return 0.57 * snoise(p) + 0.29 * snoise(p * vec4(2.03, 2.03, 2.03, 1.0) + vec4(5.2, 1.3, 7.7, 0.0)) + 0.14 * snoise(p * vec4(4.1, 4.1, 4.1, 1.0) + vec4(2.9, 8.1, 3.3, 0.0));
}
/** Two octaves: the big shapes, where fine detail would not show. */
float fbm2(vec4 p) {
  return 0.67 * snoise(p) + 0.33 * snoise(p * vec4(2.03, 2.03, 2.03, 1.0) + vec4(5.2, 1.3, 7.7, 0.0));
}

/** The two copies' weights (they add to 1), how far each is into its window (s), and its cycle. */
void windows(out vec2 w, out vec2 tau, out vec2 cyc) {
  for (int k = 0; k < 2; k++) {
    float u = uTime / WINDOW + 0.5 * float(k) + uSeed;
    float ph = fract(u);
    float wk = 1.0 - abs(2.0 * ph - 1.0);
    float tk = (ph - 0.5) * WINDOW;
    float ck = floor(u);
    if (k == 0) { w.x = wk; tau.x = tk; cyc.x = ck; } else { w.y = wk; tau.y = tk; cyc.y = ck; }
  }
}
/** Two copies blended by weight lose contrast in the middle of the fade; this gives it back. */
float blend2(float a, float b, vec2 w) { return (a * w.x + b * w.y) / max(0.5, length(w)); }

void main() {
  S = uSeed * 37.0;
  float px = 1.0 / uHalf.x;  // one pixel, in units of half the storm's width
  vec2 q = vXY / uHalf.x;    // x runs -1..1 across the storm
  vec2 w, tau, cyc;
  windows(w, tau, cyc);
  // Punch: the base colour pushed away from grey before anything is shaded from it - a whole-
  // picture saturation cannot give colour to a grey-blue hurricane, this can (blue-white).
  vec3 srgbBase = uColour;
  float baseLum = dot(srgbBase, vec3(0.299, 0.587, 0.114));
  vec3 base = toLinear(clamp(mix(vec3(baseLum), srgbBase, mix(1.0, 2.4, uPunch)), 0.0, 1.0));
  vec3 col = vec3(0.0);
  float a = 0.0;

#if KIND == 0 || KIND == 4
  // ------------------------------------------------------------------ hurricane (and, KIND 4, a
  // tornado seen from above: the same drawing, spinning far faster, wound tighter, a smaller dark
  // core, a ring of dust round its foot, and the ground showing between its bands)
  float r = length(q);
  float th = atan(q.y, q.x);
#if KIND == 4
  float eye = 0.075 * mix(1.0, 1.3, uPunch);
  float spin = 0.55;
  float shear = 0.3 * (1.0 / (r + 0.14) - 1.0 / 1.14);
  float arms = 2.0 + step(0.5, fract(uSeed * 13.0));   // two or three bands
  float wind = 1.7 + 0.3 * fract(uSeed * 3.0);
#else
  float eye = (0.065 + 0.015 * fract(uSeed * 7.0)) * mix(1.0, 1.45, uPunch);
  // Turning: the whole storm slowly, the cloud near the eye up to ~3x faster.
  float spin = 0.11;
  float shear = 0.11 * (1.0 / (r + 0.14) - 1.0 / 1.14);
  float arms = 3.0 + step(0.5, fract(uSeed * 13.0));   // three or four bands
  float wind = 1.15 + 0.25 * fract(uSeed * 3.0);        // how tightly they wind
#endif
  float cloud[2];
  float band[2];
  for (int k = 0; k < 2; k++) {
    float tk = k == 0 ? tau.x : tau.y;
    float ck = k == 0 ? cyc.x : cyc.y;
    float ang = th - spin * uTime - shear * tk;
    // The bands: logarithmic spirals that run clockwise going OUT (they trail the counter-
    // clockwise turn), bent by slow noise so no two arms match. They take a little of the
    // shear, the cloud in them all of it.
    float armAng = th - spin * uTime - 0.3 * shear * tk;
    float bend = fbm2(vec4(cos(armAng) * 1.3, sin(armAng) * 1.3, r * 2.2, S + ck * 3.1 + float(k) * 11.0));
    float ph = arms * (armAng + wind * log(max(r, 1e-3)) * 2.2) + 2.4 * bend;
    float arm = 0.5 + 0.5 * cos(ph);
    // Broad where they feed the core, thinning and breaking up towards the edge.
    arm = smoothstep(mix(-0.1, 0.5, smoothstep(0.3, 0.95, r)), 1.0, arm);
    // No two bands alike: each is fuller or thinner along its length (which band a point is on
    // is its spiral phase, so this follows the band round).
    float which = mod(floor(ph / TAU + 0.5), arms); // mod: the same band on both sides of the atan seam
    float own = 0.55 + 0.45 * fract(sin(which * 12.9898 + uSeed * 78.233) * 43758.5453);
    band[k] = arm * mix(1.0, own, smoothstep(0.3, 0.6, r));
    // The cloud itself: streaks drawn out along the flow (round the eye, not across it), plus
    // fine lumpy cumulus on top, carried round by the same turn.
    float streak = fbm(vec4(cos(ang) * 2.6, sin(ang) * 2.6, r * 8.0, S + ck * 5.7 + float(k) * 23.0));
    vec2 pr = r * vec2(cos(ang), sin(ang));
    float lumps = snoise(vec4(pr * 17.0, 0.5, S + ck * 2.3 + float(k) * 41.0));
    cloud[k] = 0.84 * streak + 0.16 * lumps;
  }
  float armV = blend2(band[0], band[1], w);
  float cl = blend2(cloud[0], cloud[1], w);
  // The central dense overcast: a big bright disc round the eye with a ragged edge, which the
  // bands feed into; beyond it the bands, then wisps.
  float cdoR = 0.34 + 0.06 * fract(uSeed * 5.0);
  float cdo = 1.0 - smoothstep(cdoR - 0.14, cdoR + 0.12, r + 0.12 * cl);
  // The outer edge breaks up into wisps: cut by the streaky noise, not by a circle.
  float env = 1.0 - smoothstep(0.42, 1.0, r + 0.3 * cl);
  float armStrength = 0.95 - 0.5 * smoothstep(0.3, 0.95, r);
  // A thin veil between the bands, so the gaps are not clean holes.
  float veil = 0.2 * (0.5 + 0.5 * cl) * (1.0 - smoothstep(0.4, 0.95, r));
  // Bands and core added like light (never a crease where a band joins the core).
  float body = 1.0 - (1.0 - cdo) * (1.0 - armV * armStrength) * (1.0 - veil);
  float dens = body * env;
  dens *= 0.66 + 0.52 * cl;
  // The eye wall: a bright ring right round the eye, then the clear eye itself.
  float wall = exp(-pow((r - eye * 1.4) / (eye * 0.85), 2.0));
  dens = max(dens, 0.85 * wall);
  dens *= smoothstep(eye * mix(0.65, 0.92, uPunch), eye * mix(1.35, 1.12, uPunch), r + 0.015 * cl);
  dens = clamp(dens, 0.0, 1.0);
  // Under the cloud: the sea, the base colour darkened - seen through the eye and between the
  // inner bands, fading out before the edge so the outer bands are wisps against the sky.
  float seaA = 0.9 * (1.0 - smoothstep(0.4, 0.85, r));
#if KIND == 4
  // Over land: the ground shows between the bands - only the core is dark.
  seaA = 0.95 * (1.0 - smoothstep(eye * 1.1, eye * 2.2, r));
#endif
  // Inside the eye the eye wall shades the side TOWARDS the light (the planets' sun, upper left).
  vec2 sun = normalize(vec2(-1.0, 0.75));
  float inEye = 1.0 - smoothstep(eye * 0.6, eye * 1.1, r);
  float eyeShade = 1.0 - 0.45 * inEye * smoothstep(-0.2, 0.9, dot(q / max(r, 1e-4), sun));
  vec3 sea = base * mix(0.22, 0.07, uPunch * inEye) * eyeShade;
  vec3 lo = base * 0.7;
  vec3 hi = mix(base, vec3(1.0), 0.78);
  // Relief: thick cloud facing the light (upper left) brighter, the far slope a little shaded -
  // from how the density changes from one pixel to the next, which costs nothing extra.
  vec2 slope = vec2(dFdx(dens), dFdy(dens)) / px;
  float relief = clamp(1.0 - 0.035 * dot(slope, sun), 0.86, 1.12);
  vec3 cloudC = mix(lo, hi, pow(dens, 0.6)) * (0.86 + 0.26 * cl) * relief;
  float cloudA = smoothstep(0.02, 0.5, dens);
  col = mix(sea, cloudC, cloudA);
  a = cloudA + seaA * (1.0 - cloudA);
#if KIND == 4
  // The dust and debris it drags round its foot: a ragged brown ring, under the cloud's edge.
  float dust = smoothstep(0.5, 0.72, r + 0.12 * cl) * (1.0 - smoothstep(0.86, 1.05, r + 0.15 * cl)) * (0.45 + 0.55 * (0.5 + 0.5 * cl));
  vec3 dirt = vec3(baseLum) * vec3(1.15, 0.92, 0.68);
  vec3 dustC = toLinear(clamp(dirt, 0.0, 1.0)) * (0.7 + 0.4 * cl);
  float dustA = dust * 0.75 * (1.0 - cloudA);
  col = mix(col, dustC, dustA / max(a + dustA * (1.0 - a), 1e-4));
  a = a + dustA * (1.0 - a);
#endif
#endif

#if KIND == 1
  // ------------------------------------------------------------------ oval
  float asp = uHalf.x / uHalf.y;               // ~1.54 for the Great Red Spot
  vec2 e = vec2(q.x, q.y * asp);               // the oval as a unit circle
  float rho = length(e);
  float psi = atan(e.y, e.x);
  // Counter-clockwise; calm in the middle, fastest towards the rim (the GRS's collar).
  float spin = 0.1;
  float shear = 0.16 * smoothstep(0.1, 0.9, rho);
  float tex[2];
  for (int k = 0; k < 2; k++) {
    float tk = k == 0 ? tau.x : tau.y;
    float ck = k == 0 ? cyc.x : cyc.y;
    float ang = psi - spin * uTime - shear * tk;
    // Sampled at the POINT, not at its angle - an angle has no meaning at the very middle, and
    // sampling by it drew a star there.
    vec2 pr = rho * vec2(cos(ang), sin(ang));
    tex[k] = fbm(vec4(pr * 2.6, rho * 5.0, S + ck * 5.7 + float(k) * 23.0));
  }
  float n = blend2(tex[0], tex[1], w);
  // Filaments wound loosely into the middle (a one-armed spiral), broken up by the turbulence.
  float rings = 0.5 + 0.5 * sin(rho * 16.0 + (psi - spin * uTime) + n * 3.4);
  float lum = dot(base, vec3(0.299, 0.587, 0.114));
  vec3 deep = base * 0.58;
  vec3 mid = base;
  vec3 light = mix(base, vec3(1.0), 0.45);
  vec3 spotC = mix(deep, mid, smoothstep(0.0, 0.55, rho));
  spotC = mix(spotC, mix(mid, light, 0.5), 0.4 * rings);
  spotC *= 0.88 + 0.24 * n;
  // The lighter rim (the collar).
  spotC = mix(spotC, light, 0.5 * exp(-pow((rho - 0.9) / 0.09, 2.0)));
  float spotA = 1.0 - smoothstep(0.92, 1.04, rho + 0.03 * n);
  col = spotC;
  a = spotA;
  if (uBands > 0.5) {
    // The planet's cloud belts behind it: cream zones and brown belts by latitude, each drifting
    // its own way (jets), bending round the spot - faded out in an oval INSIDE the spot's own
    // box, so it never reaches a neighbour and never shows a straight edge.
    float y = q.y * asp;                                     // in the spot's half-heights
    float bendAround = sign(y) * 0.55 * exp(-pow(q.x / 0.95, 2.0)) * exp(-pow(y / 1.1, 2.0));
    float lat = y - bendAround;
    float flowDir = sign(sin(lat * 2.3 + 0.7));
    float bn = fbm(vec4(q.x * 2.2 - flowDir * uTime * 0.05, lat * 6.0, 0.0, S + 40.0));
    float belt = 0.5 + 0.5 * sin(lat * 7.5 + 1.1 * bn + uSeed * 6.0);
    vec3 zone = mix(mix(vec3(lum), base, 0.45), vec3(1.0), 0.3);
    vec3 dark = mix(vec3(lum), base, 0.75) * 0.62;
    vec3 beltC = mix(zone, dark, smoothstep(0.2, 0.8, belt)) * (0.86 + 0.24 * bn);
    // A rounded rectangle (not an oval, which would leave only a rim of bands round the spot):
    // the full width above and below it, the corners and the ends faded.
    vec2 rr = abs(vec2(q.x, y / BANDS_TALL));
    float d = pow(pow(rr.x, 4.0) + pow(rr.y, 4.0), 0.25);
    float stripA = 1.0 - smoothstep(0.72, 1.0, d + 0.05 * bn);
    col = mix(beltC, spotC, spotA);
    a = spotA + stripA * (1.0 - spotA);
  }
#endif

#if KIND == 2
  // ------------------------------------------------------------------ hexagon
  // The shape turns VERY slowly, as one piece.
  float turn = 0.012 * uTime + uSeed * TAU;
  float c0 = cos(turn), s0 = sin(turn);
  vec2 p = mat2(c0, s0, -s0, c0) * q;
  // Hexagon "radius": 1 on the edge. Corners at 0, 60, 120... (corner to corner = the width).
  float R = 0.95;
  float hx = 0.0;
  for (int i = 0; i < 6; i++) {
    float an = (float(i) + 0.5) * PI / 3.0;
    hx = max(hx, dot(p, vec2(cos(an), sin(an))));
  }
  hx /= R * 0.8660254;
  float r = length(p);
  float th = atan(p.y, p.x);
  float tex[2];
  for (int k = 0; k < 2; k++) {
    float tk = k == 0 ? tau.x : tau.y;
    float ck = k == 0 ? cyc.x : cyc.y;
    // Inside: the cloud turns a little faster towards the vortex.
    float shear = 0.14 * (1.0 / (hx + 0.12) - 1.0 / 1.12);
    float ang = th - shear * tk;
    vec2 pr = r * vec2(cos(ang), sin(ang));
    tex[k] = fbm(vec4(pr * 3.0, hx * 4.0, S + ck * 5.7 + float(k) * 23.0));
  }
  float n = blend2(tex[0], tex[1], w);
  // The jet stream: thin streaks racing round - one speed across its narrow band, so nothing
  // winds up and it needs no second copy.
  float ja = th - 0.09 * uTime;
  float jn = fbm2(vec4(cos(ja) * 3.0, sin(ja) * 3.0, hx * 26.0, S + 60.0));
  float lum = dot(base, vec3(0.299, 0.587, 0.114));
  vec3 c = base * (0.8 + 0.35 * n);
  // Concentric banding that follows the six sides.
  c = mix(c, base * 0.7, 0.35 * (0.5 + 0.5 * sin(hx * 20.0 + n * 2.5)));
  // The jet stream band just inside the edge: cooler and lighter, streaked along the flow.
  float band = exp(-pow((hx - 0.85) / 0.075, 2.0));
  vec3 jetC = mix(base * 0.95, mix(vec3(lum), base, 0.6) * vec3(0.92, 0.98, 1.06), 0.45) * (0.8 + 0.45 * jn);
  c = mix(c, jetC, band * 0.7);
  c = mix(c, base * 0.62, 0.3 * exp(-pow((hx - 0.74) / 0.03, 2.0)));
  // The polar vortex in the middle: a dark eye, a bright ring round it, three arms wound in.
  float vr = r / 0.22;
  float arms3 = 0.5 + 0.5 * cos(3.0 * (th - 0.35 * uTime) + 4.0 * log(max(vr, 1e-3)) + 1.5 * n);
  float inV = 1.0 - smoothstep(0.7, 1.3, vr);
  vec3 vortC = mix(base * 0.62, mix(base, vec3(1.0), 0.25), arms3 * smoothstep(0.25, 0.6, vr));
  vortC = mix(vortC, mix(base, vec3(1.0), 0.35), exp(-pow((vr - 0.3) / 0.09, 2.0)));
  vortC = mix(vortC, base * 0.16, 1.0 - smoothstep(0.12, 0.22, vr));
  c = mix(c, vortC, inV);
  // A pole is a dome: a gentle fall-off away from the light.
  vec2 sun = normalize(vec2(-1.0, 0.75));
  c *= 0.9 + 0.14 * dot(q, sun);
  col = c;
  // Straight edges, softened - no outline.
  a = 1.0 - smoothstep(0.93, 1.03, hx + 0.015 * jn);
#endif

#if KIND == 3
  // ------------------------------------------------------------------ funnel
  // In half-HEIGHTS: y runs -1 (the ground) to 1 (the cloud base), x within +-W.
  vec2 f = vXY / uHalf.y;
  float W = uHalf.x / uHalf.y;
  float s = (f.y + 1.0) * 0.5;                              // 0 at the ground, 1 at the top
  // The centre line: fixed where it hangs from the cloud, swaying slowly at the foot, a rope
  // wiggle running up it.
  float sway = sin(1.3 + 0.45 * sin(uTime * 0.27 + uSeed * 6.0) + uSeed * 4.0);
  float xc = W * (0.24 * pow(1.0 - s, 1.5) * sway + 0.025 * (1.0 - s) * sin(s * 9.0 - uTime * 1.1 + uSeed * 5.0));
  float ragged = fbm2(vec4(f.y * 5.0, uTime * 0.15, 0.0, S + 3.0));
  float R = W * (mix(0.1, 0.6, pow(s, 1.7)) + 0.36 * smoothstep(0.8, 1.0, s)) * (1.0 + 0.07 * ragged);
  float u = (f.x - xc) / R;
  float nz = sqrt(max(0.0, 1.0 - u * u));
  float visAng = asin(clamp(u, -1.0, 1.0));
  float tex[2];
  for (int k = 0; k < 2; k++) {
    float tk = k == 0 ? tau.x : tau.y;
    float ck = k == 0 ? cyc.x : cyc.y;
    // Turning round its own axis, faster where it is narrow (the foot).
    float ang = visAng - 0.9 * uTime - 1.1 * (1.0 - s) * tk;
    // Helical bands: the angle and the height together, so turning moves them visibly.
    tex[k] = fbm(vec4(cos(ang) * 1.6, sin(ang) * 1.6, f.y * 9.0 + ang * 0.35, S + ck * 5.7 + float(k) * 23.0));
  }
  float n = blend2(tex[0], tex[1], w);
  float lum = dot(base, vec3(0.299, 0.587, 0.114));
  // Round: lit from the upper left, darker round the far side.
  float lightAmt = clamp(0.5 - 0.42 * u + 0.25 * nz, 0.0, 1.0);
  vec3 colC = mix(base * 0.5, mix(base, vec3(1.0), 0.3), lightAmt) * (0.82 + 0.36 * n);
  float colA = (1.0 - smoothstep(0.7, 1.0, abs(u) + 0.12 * n)) * smoothstep(0.0, 0.03, s);
  // The cloud base it hangs from: a dark, lumpy shelf across the top, thinning out to the sides.
  float cb = fbm2(vec4(f.x * 3.0 - uTime * 0.04, f.y * 6.0, 1.0, S + 9.0));
  float top = 0.985 - 0.07 * pow(abs(f.x) / W, 2.0) + 0.025 * cb;
  float shelf = smoothstep(0.83, 0.94, s + 0.05 * cb) * (1.0 - smoothstep(top - 0.05, top, s))
    * (1.0 - smoothstep(W * 0.35, W * 0.98, abs(f.x) + 0.18 * W * cb));
  vec3 shelfC = base * (0.42 + 0.22 * cb);
  // The debris cloud at its foot: front and back of a swirling ring, drifting opposite ways.
  vec2 dp = vec2((f.x - xc) / (W * 0.85), (f.y + 0.91) / 0.16);
  float dr = length(dp);
  float front = dp.y < 0.0 ? 1.0 : -1.0;
  float dn = fbm(vec4(dp.x * 2.2 + front * uTime * 0.6, dp.y * 2.5, uTime * 0.1, S + 17.0));
  float debA = (1.0 - smoothstep(0.4, 1.05, dr + 0.35 * dn)) * 0.9;
  vec3 dirt = vec3(lum) * vec3(1.2, 0.95, 0.7);
  vec3 debC = mix(base * 0.55, dirt * 0.75, 0.7) * (0.7 + 0.5 * dn);
  // Back to front: the shelf, the column, the front of the debris (its back is behind the column).
  col = shelfC; a = shelf;
  col = mix(col, colC, colA); a = colA + a * (1.0 - colA);
  float debFront = debA * (dp.y < 0.15 ? 1.0 : 0.55);
  col = mix(col, debC, debFront); a = debFront + a * (1.0 - debFront);
#endif

  // ---- shared ending: feathered into the rectangle's edge so nothing is ever cut straight off
  // The feather is the outer 7% of the rectangle - but never deeper than the margin past the storm's box
  // (+1.45% of it, as before), so a px-capped rectangle (stormRect) never fades the storm itself.
  vec2 feather = min(uRect * 0.07, uRect - uHalf + uHalf * 0.0145);
  float edge = 1.0 - max(smoothstep(uRect.x - feather.x, uRect.x, abs(vXY.x)), smoothstep(uRect.y - feather.y, uRect.y, abs(vXY.y)));
  a = clamp(a * edge, 0.0, 1.0);
  vec3 straight = clamp(col, 0.0, 1.0);
  gl_FragColor = vec4(toSrgb(straight) * a, a);
}
`

export function makeStormMaterial(look: StormLook): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment(look.topDown ? TOP_DOWN : KIND_NUMBER[look.kind]),
    uniforms: {
      uTime: { value: 0 },
      uHalf: { value: new THREE.Vector2(1, 1) },
      uRect: { value: new THREE.Vector2(1, 1) },
      uColour: { value: new THREE.Vector3(...look.colour) },
      uSeed: { value: look.seed },
      uBands: { value: look.bands ? 1 : 0 },
      uPunch: { value: 0 },
    },
    transparent: true,
    premultipliedAlpha: true,
    depthWrite: false,
    depthTest: false,
  })
}

/** Each frame: the time, half the storm's box on screen and half the drawn rectangle (px). */
export function setStormFrame(m: THREE.ShaderMaterial, seconds: number, half: { x: number; y: number }, rect: { x: number; y: number }, punch = false) {
  m.uniforms.uTime.value = seconds
  m.uniforms.uPunch.value = punch ? 1 : 0
  ;(m.uniforms.uHalf.value as THREE.Vector2).set(half.x, half.y)
  ;(m.uniforms.uRect.value as THREE.Vector2).set(rect.x, rect.y)
}
