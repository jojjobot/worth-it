/**
 * A black hole, traced pixel by pixel. Each pixel of a camera-facing square is a ray of light
 * coming from far away; it is stepped towards the hole and bent by its gravity (the photon
 * equation for a Schwarzschild hole, a = -1.5 h^2 r / |r|^5 in horizon radii). Wherever it
 * crosses the disc's plane between the inner edge and the outer edge it picks up the disc's
 * light; if it falls inside the horizon it is black. Nothing about the famous look is painted
 * on - it falls out of the bending:
 *  - the SHADOW, where light falls in - pinned to `uShadowPx`, the size on the line (blackholes.ts);
 *  - the disc's FAR side, lifted over the top and under the bottom of the shadow;
 *  - the thin PHOTON RING hugging the shadow, from light that went round the hole first;
 *  - one side BRIGHTER: the disc turning towards you beams its light forward (Doppler);
 *  - the inner disc dimmed by its own gravity (redshift).
 * The disc's swirl is noise wound by how fast each radius turns (inner faster), so it shears
 * into streaks while the video plays. Jets are a faint glow along the poles, gathered on the way.
 *
 * Written straight to the screen as premultiplied sRGB, like the star shader (the canvas is
 * `flat`). Everything that moves comes from the time, so the preview and the export match.
 */
import * as THREE from 'three'
import { DISC_INNER, SHADOW, type HoleLook } from '../lib/blackholes'
import { simplex4 } from './starShader'

const num = (x: number) => x.toFixed(5)
const STEPS = 320
/** Jets reach this many disc radii from the centre (in horizon radii, x the disc's size), then stop. */
export const JET_REACH = 2.2
/** The jets' strength (was a fixed 0.3) and how bright their thin core is over the soft sheath. */
export const JET_GAIN = 1.1
export const JET_CORE = 1.6
/** The photon ring: its thickness as a share of the black disc's radius (brief: 1-2%), and how bright. */
export const RING = 0.015
export const RING_BRIGHT = 6

const vertex = /* glsl */ `
varying vec2 vXY;
void main() {
  vXY = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

const fragment = /* glsl */ `
uniform float uTime;
uniform float uShadowPx;
uniform float uHalfPx;
uniform float uTilt;
uniform float uRoll;
uniform float uDisc;
uniform float uDoppler;
uniform float uBright;
uniform float uSpin;
uniform float uJets;
uniform float uSeed;
uniform vec3 uInner;
uniform vec3 uMid;
uniform vec3 uOuter;
// RANKING video only (2026-11-08, "more detailed ... interesting to look at"): 1 = the shader draws the whole sky itself,
// stars and a nebula LENSED by the hole (an Einstein ring forms round it); uDetail adds fine filaments to the disc.
// Both 0 in the size videos, which draw exactly as before.
uniform float uSky;
uniform float uDetail;
varying vec2 vXY;
${simplex4}

vec3 toLinear(vec3 c) { return pow(c, vec3(2.2)); }
vec3 toSrgb(vec3 c) { return pow(max(c, vec3(0.0)), vec3(1.0 / 2.2)); }
float fbm(vec4 p) { return 0.6 * snoise(p) + 0.3 * snoise(p * 2.03 + 7.1) + 0.1 * snoise(p * 4.1 + 3.3); }

void main() {
  const float SHADOW = ${num(SHADOW)};
  const float INNER = ${num(DISC_INNER)};
  const float SPIN = 6.0;     // the disc's turn: angular speed x radius^1.5 (was 2.4)
  const float WINDOW = 4.0;   // seconds each copy of the swirl is wound over before it starts again
  const float CHURN = 0.18;   // how fast the gas changes shape as it goes round
  const int HOTSPOTS = 3;     // white-hot clumps orbiting the disc
  const float PULSE = 1.8;    // seconds a breath of light takes
  const float PI = 3.14159265, TAU = 6.2831853;
  const float JET_REACH = ${num(JET_REACH)};
  const float JET_GAIN = ${num(JET_GAIN)};
  const float JET_CORE = ${num(JET_CORE)};
  const float RING = ${num(RING)};
  const float RING_BRIGHT = ${num(RING_BRIGHT)};
  // This pixel, in horizon radii from the centre, turned by the roll.
  vec2 q = vXY / uShadowPx * SHADOW;
  float cr = cos(uRoll), sr = sin(uRoll);
  q = vec2(cr * q.x - sr * q.y, sr * q.x + cr * q.y);
  float b = length(q);
  // Too far out to touch the disc (bending only pulls light IN) or the jets: nothing here.
  if (uSky < 0.5 && b > (uJets > 0.0 ? JET_REACH * uDisc : uDisc * 1.15 + 2.0)) discard;
  bool escaped = false;
  bool fell = false;

  // The disc's plane: tilted uTilt from face-on, seen from -z.
  vec3 N = vec3(0.0, sin(uTilt), -cos(uTilt));
  vec3 T = vec3(1.0, 0.0, 0.0);
  vec3 B = normalize(cross(N, T));
  float D = max(30.0, uDisc * 2.5);
  vec3 pos = vec3(q, -D);
  vec3 vel = vec3(0.0, 0.0, 1.0);
  float h2 = dot(q, q);
  vec3 ini = toLinear(uInner), mid = toLinear(uMid), outc = toLinear(uOuter);
  vec3 jetColour = mix(toLinear(vec3(0.62, 0.78, 1.0)), mid, 0.25);
  if (uDetail > 1.5) jetColour = mix(toLinear(vec3(0.3, 0.55, 1.0)), mid, 0.2);

  vec3 col = vec3(0.0);
  float alpha = 0.0;
  vec3 jetGlow = vec3(0.0); // the jets' light, gathered apart and given its own alpha after the march
  // uDetail 2 = the CINEMATIC look (size videos with settings.holeDetail); 1 = the ranking video's filaments only.
  float cine = step(1.5, uDetail);
  vec3 haze = vec3(0.0); // cinematic: the glowing gas above and below the disc, gathered along the bent ray
  // A slow breath of light, 0..1: the disc and the glow round the shadow brighten and fade with it.
  float pulse = pow(0.5 + 0.5 * sin(TAU * uTime / PULSE + uSeed * 10.0), 2.0);
  for (int i = 0; i < ${STEPS}; i++) {
    float r = length(pos);
    // Fell in: the rest of this pixel is black - but only INSIDE the drawn disc. The stepping puts
    // the capture edge a hair off 2.598, and the black disc must be exactly the size on the line,
    // so the edge is decided by b below, never by where the stepping happened to lose a ray.
    if (r < 1.0) { if (b < SHADOW) alpha = 1.0; fell = true; break; }
    float dt = clamp(0.06 * r, 0.012, 2.0);
    vec3 nv = vel - 1.5 * h2 * pos / pow(r, 5.0) * dt;
    vec3 np = pos + nv * dt;

    // Crossing the disc's plane: pick up its light where it is.
    float d0 = dot(pos, N), d1 = dot(np, N);
    if (d0 * d1 < 0.0) {
      vec3 hit = mix(pos, np, d0 / (d0 - d1));
      float rr = length(hit);
      if (rr > INNER * 0.85 && rr < uDisc) {
        float phi = atan(dot(hit, B), dot(hit, T));
        // The disc turns - inner radii faster (Kepler) - and its gas slowly churns as it goes.
        // Turned by time alone, the inner/outer difference winds the pattern into hairlines as a
        // video runs, so (as the storms do) the winding is BOUNDED: the whole disc turns at the
        // mid-radius speed, and only the difference from it is applied, over a window of WINDOW
        // seconds, in two copies that take turns, cross-faded so neither restart shows.
        // 2026-10-07: 2.5x the old speed (inner edge ~1.2 rad/s) - before, a 2 s hold barely moved.
        float omega = SPIN * pow(rr, -1.5), omegaMid = SPIN * pow(5.0, -1.5);
        float nk[2], sk[2], fk[2];
        vec2 w;
        for (int k = 0; k < 2; k++) {
          float u = uTime / WINDOW + 0.5 * float(k) + uSeed;
          float ph = fract(u);
          float wk = 1.0 - abs(2.0 * ph - 1.0);
          float tau = (ph - 0.5) * WINDOW;
          float cyc = floor(u) * 3.1 + float(k) * 11.0;
          float a = phi - uSpin * (omegaMid * uTime + (omega - omegaMid) * tau);
          float boil = uTime * CHURN;
          nk[k] = fbm(vec4(cos(a) * 1.6, sin(a) * 1.6, log(rr) * 5.0, uSeed + cyc + boil));
          sk[k] = fbm(vec4(cos(a) * 0.8, sin(a) * 0.8, log(rr) * 16.0, uSeed + 3.7 + cyc + boil));
          fk[k] = uDetail > 0.0 ? fbm(vec4(cos(a) * 4.5, sin(a) * 4.5, log(rr) * 55.0, uSeed + 9.1 + cyc + boil * 1.6)) : 0.0;
          if (k == 0) w.x = wk; else w.y = wk;
        }
        // Two copies blended by weight lose contrast mid-fade; dividing by the weights' length gives it back.
        float n = (nk[0] * w.x + nk[1] * w.y) / max(0.5, length(w)) * 0.5 + 0.5;
        float streak = (sk[0] * w.x + sk[1] * w.y) / max(0.5, length(w)) * 0.5 + 0.5;
        float t = clamp((rr - INNER) / (uDisc - INNER), 0.0, 1.0);
        vec3 base = mix(ini, mid, smoothstep(0.0, 0.3, t));
        base = mix(base, outc, smoothstep(0.3, 1.0, t));
        // Brightest at the inner edge, falling away outwards; a soft inner edge.
        float profile = pow(INNER / rr, 2.2) * smoothstep(INNER * 0.85, INNER * 1.12, rr);
        // The side turning towards you is beamed brighter, the other dimmer.
        vec3 along = normalize(cross(N, hit)) * uSpin;
        float beta = sqrt(0.5 / rr);
        float gamma = 1.0 / sqrt(1.0 - beta * beta);
        float delta = 1.0 / (gamma * (1.0 - beta * dot(along, -normalize(nv))));
        float beam = mix(1.0, pow(delta, 3.0), uDoppler);
        float redshift = sqrt(max(0.0, 1.0 - 1.0 / rr));
        // Dark lanes between bright streaks (was 0.35 + 1.1 n s): on a near-white disc the turn did not show.
        // 2026-11-04 (the inner disc read as grey plastic): only the bright streaks run white - a dark lane keeps the
        // look's own colour, where it used to be the inner white turned down, which is grey.
        float lane = n * streak * streak;
        float cineEdge = 0.0, cineGap = 1.0;
        // Fine filaments and knots threaded through the streaks (ranking video only).
        float fine = (fk[0] * w.x + fk[1] * w.y) / max(0.5, length(w)) * 0.5 + 0.5;
        lane *= mix(1.0, 0.35 + 1.3 * smoothstep(0.35, 0.8, fine), min(uDetail, 1.0));
        if (cine > 0.5) {
          // CINEMATIC (2026-12-14, the user's Gargantua / artist's-impression references): hundreds of thin
          // concentric ringlets (noise along the radius only, so the turn never smears them), a turbulent
          // second layer of flame-like knots, two faint spiral arms and dark dust lanes cut through it all.
          float lr = log(rr);
          float ringlets = 0.5 + 0.5 * snoise(vec4(lr * 38.0, 0.0, uSeed * 3.0, 1.7));
          ringlets = 0.45 + 0.85 * ringlets * ringlets + 0.35 * (0.5 + 0.5 * snoise(vec4(lr * 105.0, 2.0, uSeed, 4.1)));
          float ac = phi - uSpin * omegaMid * uTime;
          float flame = 0.5 + 0.5 * fbm(vec4(cos(ac) * 6.0, sin(ac) * 6.0, lr * 34.0, uSeed + 5.3 + uTime * 0.12));
          float arms = 0.5 + 0.5 * sin(2.0 * ac + uSpin * lr * 9.0 + n * 2.5);
          float dust = smoothstep(0.32, 0.6, 0.5 + 0.5 * fbm(vec4(cos(ac) * 2.6, sin(ac) * 2.6, lr * 11.0, uSeed + 13.0)));
          lane = lane * ringlets * (0.55 + 0.9 * flame) * (0.75 + 0.5 * arms) * mix(0.25, 1.0, dust);
          lane = pow(lane, 1.6) * 2.0;      // more contrast: bright bands burn, the gaps go dark
          cineEdge = smoothstep(0.55 + 0.3 * flame, 1.0, t);   // a ragged, wispy outer edge instead of a smooth lens
          cineGap = mix(0.62, 1.0, smoothstep(0.04, 0.45, lane)); // see-through gaps between the bands
        }
        base = mix(mix(mid, outc, 0.25 + 0.5 * t), base, smoothstep(0.1, 0.42, lane));
        // Cinematic colour: white-hot at the inner edge, through the look's colour, to a deep ember outside.
        if (cine > 0.5) base = mix(ini, mix(mid, outc * 0.7, smoothstep(0.3, 1.0, t)), smoothstep(0.0, 0.12, t));
        vec3 light = base * profile * beam * redshift * (0.12 + 1.9 * lane) * uBright * 3.2;
        if (cine > 0.5) light *= 1.25 + 1.2 * smoothstep(0.12, 0.0, t);
        // Towards you the colour runs a little hotter, away from you deeper. (Mixed to plain grey at up to 0.45 it washed the colour out.)
        light *= 1.0 + 0.5 * clamp(delta - 1.0, 0.0, 1.0);
        float density = clamp((0.3 + 0.9 * n) * (1.0 - smoothstep(0.7, 1.0, t)) * smoothstep(INNER * 0.85, INNER * 1.05, rr), 0.0, 1.0);
        if (cine > 0.5) density *= (1.0 - cineEdge) * cineGap;
        light *= 1.0 + 0.22 * pulse;
        // Hot spots (2026-10-07, "give viewers a reason to stay"): white-hot clumps whipping round
        // the middle of the disc - where it is orange, not already white - each with a tail
        // behind it, every 2-4 s a lap. Sgr A* really has them (GRAVITY watched flares orbit it).
        // Lensing carries each one over the top of the shadow as it goes behind.
        for (int s = 0; s < HOTSPOTS; s++) {
          float fs = float(s);
          float rs = min(uDisc * 0.72, 4.6 + 1.5 * fs);
          float lap = 2.2 + 0.9 * fs;
          float at = fract(uSeed * (3.7 + fs)) * TAU + uSpin * TAU * uTime / lap;
          float ahead = mod((phi - at) * uSpin + PI, TAU) - PI; // + in front of it, - behind
          float along = ahead * rr;
          float sa = ahead > 0.0 ? 0.45 : 2.4;                   // a sharp head, a long tail
          float I = exp(-pow(along / sa, 2.0) - pow((rr - rs) / 0.42, 2.0));
          light += mix(mid, vec3(1.0), smoothstep(0.45, 1.0, I)) * I * 5.0 * beam;
          density = max(density, clamp(I * 1.4, 0.0, 1.0));
        }
        col += (1.0 - alpha) * light * density;
        alpha += (1.0 - alpha) * density;
      }
    }

    // Cinematic haze: hot gas puffed up above and below the disc, thickest at the inner edge, so the disc GLOWS
    // instead of ending in a hard painted edge - and, gathered along the bent ray, the lensed arc over the top glows too.
    if (cine > 0.5) {
      float hd = dot(np, N);
      float hr = length(np - N * hd);
      if (hr > INNER * 0.8 && hr < uDisc * 1.25) {
        float ht = clamp((hr - INNER) / (uDisc - INNER), 0.0, 1.0);
        vec3 hc = mix(mix(ini, mid, 0.55), outc, smoothstep(0.0, 1.0, ht));
        float fall = pow(INNER / hr, 1.7) * smoothstep(INNER * 0.8, INNER * 1.1, hr) * (1.0 - smoothstep(0.75, 1.0, hr / (uDisc * 1.25)));
        float thin = exp(-abs(hd) / (0.18 + 0.05 * hr));
        float wide = exp(-abs(hd) / (0.9 + 0.22 * hr));
        haze += (1.0 - alpha) * hc * fall * (0.22 * thin + 0.025 * wide) * dt * uBright * (1.0 + 0.25 * pulse);
      }
    }

    // Jets: a glow along both poles, gathered as the light passes through them.
    // 2026-10-24 (the user: "make the light easier visible"): a bright thin core inside the soft sheath,
    // JET_GAIN x the old strength, and gathered into jetGlow so it gets its own alpha below.
    if (uJets > 0.0) {
      float up = dot(np, N);
      float far = abs(up);
      float off = length(np - N * up);
      // Narrow, widening slowly, and gone well before JET_REACH - a jet that never ends would
      // haze the whole picture whenever the hole is big on screen.
      float width = 0.3 + 0.06 * far;
      float flicker = 0.7 + 0.3 * snoise(vec4(far * 0.35 - uTime * 1.5, off * 0.5, uSeed, 1.0));
      float fade = exp(-far / (uDisc * 1.1)) * smoothstep(1.5, 4.0, far)
        * (1.0 - smoothstep(0.6, 0.95, far / (JET_REACH * uDisc))) * flicker;
      float sheath = exp(-pow(off / width, 2.0));
      // The core is thinner than a step far out, so the march caught it every few steps and the jet came
      // out DOTTED (first render, 2026-10-24): never thinner than the step, dimmed by as much, same light.
      float coreW = 0.1 + 0.015 * far, coreSeen = max(coreW, 0.7 * dt);
      float sheathSeen = max(width, 0.7 * dt);
      sheath = exp(-pow(off / sheathSeen, 2.0)) * width / sheathSeen;
      float core = exp(-pow(off / coreSeen, 2.0)) * coreW / coreSeen;
      if (cine > 0.5) {
        // Cinematic: the jet TWISTS - a double helix of brighter plasma winding up it and travelling outwards.
        // Two bright strands winding round the axis (a tube's position, not the angle - the angle is noise right on
        // the axis and drew the jet as a string of beads).
        vec3 perp = np - N * up;
        vec2 pp = vec2(dot(perp, T), dot(perp, B));
        float phase = far * 0.35 * sign(up) - uTime * 2.2 + uSeed * 7.0;
        float rad = width * 0.55;
        float sw = max(width * 0.35, 0.7 * dt);
        float s1 = exp(-dot(pp - rad * vec2(cos(phase), sin(phase)), pp - rad * vec2(cos(phase), sin(phase))) / (sw * sw));
        float s2 = exp(-dot(pp + rad * vec2(cos(phase), sin(phase)), pp + rad * vec2(cos(phase), sin(phase))) / (sw * sw));
        sheath = sheath * 0.8 + (s1 + s2) * 1.3 * (width * 0.35) / sw;
      }
      jetGlow += (1.0 - alpha) * (jetColour * sheath + mix(jetColour, vec3(1.0), 0.6) * core * JET_CORE) * fade * uJets * dt * JET_GAIN;
    }

    pos = np;
    vel = nv;
    if (r > D * 1.05 && dot(pos, vel) > 0.0) { escaped = true; break; } // got away
    if (alpha > 0.995) break;
  }
  // The jets' light with an alpha of its own: light with no alpha is dropped when the page lays the
  // 3D canvas over the picture (as the photon ring found), which is why the jets hardly showed.
  float jetA = clamp(max(jetGlow.r, max(jetGlow.g, jetGlow.b)), 0.0, 1.0);
  col += (1.0 - alpha) * jetGlow;
  alpha += (1.0 - alpha) * jetA;
  // The haze, the same way: light with an alpha of its own.
  // Over the black shadow the haze is all but gone: the shadow must read as BLACK, like Gargantua's.
  haze *= fell ? 0.08 : 0.8;
  col += haze;
  alpha += (1.0 - alpha) * clamp(max(haze.r, max(haze.g, haze.b)) * 1.2, 0.0, 1.0);
  // The light it gives off: a glow hugging the shadow's edge, breathing with the pulse. Added
  // light only (alpha untouched, the output is premultiplied), so it covers nothing behind it.
  // It starts AT the black disc's edge, never inside it (it used to start at 90%, greying the edge).
  float px = SHADOW / uShadowPx;          // one screen pixel, in horizon radii
  float rim = exp(-max(b - SHADOW, 0.0) / 1.4) * smoothstep(SHADOW, SHADOW + 0.08 * SHADOW, b);
  col += mix(mid, vec3(1.0), 0.3) * rim * (0.18 + 0.5 * pulse) * uBright * (cine > 0.5 ? 0.25 : 1.0);
  // The black disc: exactly the size on the line, solid black wherever no disc light is in front.
  // Anti-aliased over the one pixel just INSIDE the edge, so nothing outside it is ever darkened.
  if (b < SHADOW) alpha = max(alpha, 1.0 - smoothstep(SHADOW - px, SHADOW, b));
  // The photon ring: light that went round the hole, a thin very bright line hugging the black
  // disc - RING of its radius thick (never under a pixel), starting exactly at its edge.
  float ringW = max(RING * SHADOW, 1.2 * px);
  float ring = smoothstep(SHADOW, SHADOW + px * 0.7, b) * (1.0 - smoothstep(SHADOW + ringW, SHADOW + ringW + px, b));
  // It is BEHIND the disc's near side: only what the disc in front leaves uncovered (1 - alpha)
  // shows - drawn over everything, the white circle cut across the bright band in front.
  // Opaque where it shows: light with no alpha behind it is dropped when the page lays the 3D canvas
  // over the picture (premultiplied colour above its alpha) - first render, the ring hardly showed.
  float ringSeen = ring * (1.0 - alpha);
  // 2026-11-04 (an even white line round the disc looked drawn on): the side turning towards you burns, the other side
  // is faint - the same lopsidedness as the disc - and it flickers a little along its length.
  float ringAng = atan(q.y, q.x);
  float ringSide = 0.5 + 0.5 * cos(ringAng) * uSpin;
  float ringLife = 0.75 + 0.25 * snoise(vec4(cos(ringAng) * 3.0, sin(ringAng) * 3.0, uTime * 0.5, uSeed));
  col += mix(mid, vec3(1.0), 0.65) * ringSeen * RING_BRIGHT * uBright * mix(0.05, 1.0, ringSide * ringSide) * ringLife;
  alpha += ringSeen * mix(0.35, 1.0, ringSide);
  // Light too faint to see counts as nothing (sRGB would lift it into a haze), and the square's
  // own edge is feathered so nothing ever ends in a straight line.
  // The sky behind, seen along the BENT ray: where it lands on a far backdrop plane (orthographic camera - every ray
  // starts parallel, so only the bending moves it). Stars near the hole are pulled round it into arcs and an Einstein ring.
  if (uSky > 0.5 && escaped) {
    float L = 50.0;   // the backdrop's distance: sets the Einstein ring at sqrt(2L) = 10 horizon radii, just round the shadow
    vec2 sky = pos.xy + vel.xy * (L - pos.z) / max(vel.z, 0.05);
    vec2 skyPx = sky * (uShadowPx / SHADOW) * 0.35;  // in screen-ish pixels, so the star spacing stays the same at any zoom
    vec3 skyCol = vec3(0.0);
    // Nebula: the hole's own colours, faint, two scales of noise.
    float neb = fbm(vec4(skyPx * 0.0016, uSeed * 0.3, uTime * 0.01));
    float neb2 = fbm(vec4(skyPx * 0.0045 + 7.0, uSeed * 0.3 + 2.0, uTime * 0.015));
    skyCol += mix(outc, mid, smoothstep(0.1, 0.7, neb2)) * pow(max(0.0, neb * 0.5 + 0.45), 3.0) * 0.22;
    // Stars: one chance per cell, three cell sizes (many faint, few bright), twinkling.
    for (int l = 0; l < 3; l++) {
      float cell = l == 0 ? 9.0 : (l == 1 ? 23.0 : 61.0);
      vec2 g = skyPx / cell;
      vec2 id = floor(g);
      vec2 fr = fract(g);
      float hsh = fract(sin(dot(id + float(l) * 17.0 + uSeed, vec2(127.1, 311.7))) * 43758.5453);
      float hsh2 = fract(sin(dot(id + float(l) * 31.0 + uSeed, vec2(269.5, 183.3))) * 43758.5453);
      vec2 at = vec2(hsh, hsh2) * 0.7 + 0.15;
      float d = length((fr - at) * cell);
      float keep = step(l == 0 ? 0.72 : (l == 1 ? 0.6 : 0.5), hsh * 0.6 + hsh2 * 0.4);
      float size = l == 0 ? 0.7 : (l == 1 ? 1.1 : 1.8);
      float tw = 0.65 + 0.35 * sin(uTime * (2.0 + 5.0 * hsh) + hsh2 * 40.0);
      vec3 tint = mix(vec3(1.0, 0.85, 0.7), vec3(0.75, 0.85, 1.0), hsh2);
      skyCol += tint * keep * exp(-d * d / (size * size)) * tw * (l == 0 ? 0.55 : (l == 1 ? 1.0 : 2.2));
    }
    col += (1.0 - alpha) * skyCol;
  }
  if (uSky > 0.5) alpha = 1.0;
  col = max(col - 0.002, vec3(0.0));
  float edge = 1.0 - smoothstep(0.88, 1.0, max(abs(vXY.x), abs(vXY.y)) / uHalfPx);
  col *= edge;
  alpha *= edge;
  if (cine > 0.5) {
    // Cinematic: compress by the brightest channel so a bright colour stays that COLOUR (per channel it all ran
    // to white-grey), then let only the very hottest light bloom towards white.
    float L = max(col.r, max(col.g, col.b));
    col *= (1.0 - exp(-1.5 * L)) / max(L, 1e-4);
    col = mix(col, vec3(max(col.r, max(col.g, col.b))), smoothstep(1.4, 4.0, L) * 0.6);
    float gray = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col = max(mix(vec3(gray), col, 1.3), vec3(0.0)); // richer colour
  } else {
    col = 1.0 - exp(-col * 1.5); // never clips flat white
  }
  gl_FragColor = vec4(toSrgb(col), alpha);
}
`

export function makeHoleMaterial(look: HoleLook): THREE.ShaderMaterial {
  const rad = Math.PI / 180
  return new THREE.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    uniforms: {
      uTime: { value: 0 },
      uShadowPx: { value: 1 },
      uHalfPx: { value: 1 },
      uTilt: { value: look.tilt * rad },
      uRoll: { value: look.roll * rad },
      uDisc: { value: look.disc },
      uDoppler: { value: look.doppler },
      uBright: { value: look.bright },
      uSpin: { value: look.spin },
      uJets: { value: look.jets },
      uSeed: { value: look.seed / 37 },
      uInner: { value: new THREE.Vector3(...look.inner) },
      uMid: { value: new THREE.Vector3(...look.mid) },
      uOuter: { value: new THREE.Vector3(...look.outer) },
      uSky: { value: 0 },
      uDetail: { value: 0 },
    },
    transparent: true,
    premultipliedAlpha: true,
    depthWrite: false,
    depthTest: false,
  })
}

/** Each frame: the time, and how big the shadow is on screen. */
export function setHoleFrame(m: THREE.ShaderMaterial, seconds: number, shadowPx: number, halfPx: number) {
  m.uniforms.uTime.value = seconds
  m.uniforms.uShadowPx.value = shadowPx
  m.uniforms.uHalfPx.value = halfPx
}
