/**
 * Ring systems (`ring`), drawn on a real tilted ring of geometry (the same RingGeometry Saturn's
 * rings use, its texture coordinate running inner edge -> outer edge), so a body in the middle
 * hides the far half and stands behind the near half with no extra work.
 *
 * The bands, gaps and see-through come from the ring's PROFILE (src/lib/ring.ts), a 1-pixel-tall
 * strip made from its name; this shader wraps it round and adds what a strip cannot hold:
 *  - CLUMPS along the arcs - faint brighter and thinner patches - which is what makes the slow
 *    turn in the ring plane visible at all (perfectly round bands look the same turned);
 *  - the EDGE GLOW: a bright line along the inner and outer edges, in the ring's colour lifted
 *    towards white, like the rim light on every other shape;
 *  - the body's SHADOW across the rings, worked out like the planet-with-rings one (does the line
 *    towards the sun pass through the body?).
 * Punch: gaps cleaner, bands more solid, edges brighter. Every shade is the one base colour.
 *
 * Written straight to the screen as premultiplied sRGB, like the storm, star and micro shaders.
 */
import * as THREE from 'three'
import { simplex4 } from './starShader'
import type { RingLook } from '../lib/ring'
import { profilePixels, ringProfile } from '../lib/ring'

const vertex = /* glsl */ `
varying vec2 vUv;
varying vec2 vLocal;
varying vec3 vWorld;
void main() {
  vUv = uv;
  vLocal = position.xy;
  vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

const fragment = /* glsl */ `
uniform sampler2D uProfile;
uniform vec3 uColour;    // sRGB 0-1
uniform float uSeed;
uniform float uTurn;     // radians turned in the ring plane so far
uniform float uFaint;
uniform float uPunch;
uniform float uSpanPx;   // inner edge to outer edge, px on screen
uniform float uEdgePx;   // how wide the edge line is, px
uniform float uBody;     // 1 = a body in the middle casts its shadow
uniform vec3 uCentre;
uniform vec3 uSun;
uniform float uBodyR;
varying vec2 vUv;
varying vec2 vLocal;
varying vec3 vWorld;
${simplex4}
vec3 toSrgb(vec3 c) { return pow(max(c, vec3(0.0)), vec3(1.0 / 2.2)); }

void main() {
  float across = clamp(vUv.x, 0.0, 1.0);
  vec4 prof = texture2D(uProfile, vec2(across, 0.5));
  float bright = prof.r * 1.6;
  float a = prof.a;

  // Clumps along the arcs, turning with the ring: long in the direction of travel, thin across.
  float ang = atan(vLocal.y, vLocal.x) + uTurn;
  vec2 dir = vec2(cos(ang), sin(ang));
  float s = uSeed * 37.0;
  // Low round the arc, high across it: streaks along the ring, not blobs. A faint ring is all streaks -
  // wisps of haze with near-nothing between them.
  float big = snoise(vec4(dir * 1.8, across * 16.0, s));
  float fine = snoise(vec4(dir * 3.5, across * 70.0, s + 11.0));
  if (uFaint > 0.5) {
    // Wisps: the noise as a MASK - streaks of haze, next to nothing between them.
    float wisp = smoothstep(-0.25, 0.75, 0.75 * big + 0.45 * fine);
    a *= 0.12 + 1.6 * wisp;
  } else {
    a *= max(0.0, 1.0 + 0.22 * big + 0.12 * fine);
  }
  bright *= 1.0 + 0.16 * big + 0.08 * fine;

  // Punch: the gaps cleaner (thin haze dropped), the bands more solid, a touch brighter.
  // (Not on a faint ring: there the haze IS the look, and solidifying it undid the wispiness.)
  if (uPunch > 0.5 && uFaint < 0.5) {
    a = mix(a, smoothstep(0.04, 0.75, a), 0.55);
    bright *= 1.12;
  }

  vec3 base = pow(uColour, vec3(2.2));
  vec3 col = base * bright;

  // The edge glow: a line just inside each edge, fading inwards.
  float dIn = across * uSpanPx;
  float dOut = (1.0 - across) * uSpanPx;
  float edge = exp(-dIn / uEdgePx) + exp(-dOut / uEdgePx);
  float edgeA = clamp(edge * mix(0.75, 0.25, uFaint) * (uPunch > 0.5 ? 1.2 : 1.0), 0.0, 1.0);
  vec3 edgeCol = mix(base, vec3(1.0), 0.6) * 1.25;

  // The body's shadow: from here, does the line towards the sun pass through it?
  float shade = 1.0;
  if (uBody > 0.5) {
    vec3 toCentre = uCentre - vWorld;
    float along = dot(toCentre, uSun);
    if (along > 0.0) {
      float miss = length(toCentre - uSun * along) / uBodyR;
      shade = 1.0 - 0.85 * (1.0 - smoothstep(0.97, 1.0, miss));
    }
  }

  a = clamp(a, 0.0, 1.0);
  float A = a + edgeA * (1.0 - a);
  if (A < 0.002) discard;
  vec3 straight = (col * a + edgeCol * edgeA * (1.0 - a)) / A * shade;
  gl_FragColor = vec4(toSrgb(clamp(straight, 0.0, 1.0)) * A, A);
}
`

/** The profile as a texture: brightness in RGB, solidity in A, inner edge left, outer edge right. */
export function makeProfileTexture(look: RingLook): THREE.DataTexture {
  const px = profilePixels(ringProfile(look))
  const t = new THREE.DataTexture(px, px.length / 4, 1, THREE.RGBAFormat)
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearFilter
  t.wrapS = THREE.ClampToEdgeWrapping
  t.wrapT = THREE.ClampToEdgeWrapping
  t.needsUpdate = true
  return t
}

export function makeRingMaterial(look: RingLook, profile: THREE.DataTexture, sun: THREE.Vector3): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    uniforms: {
      uProfile: { value: profile },
      uColour: { value: new THREE.Vector3(...look.colour) },
      uSeed: { value: look.seed },
      uTurn: { value: 0 },
      uFaint: { value: look.faint ? 1 : 0 },
      uPunch: { value: 0 },
      uSpanPx: { value: 1 },
      uEdgePx: { value: 1 },
      uBody: { value: 0 },
      uCentre: { value: new THREE.Vector3() },
      uSun: { value: sun.clone() },
      uBodyR: { value: 1 },
    },
    transparent: true,
    premultipliedAlpha: true,
    depthWrite: false,
    // ON, unlike the other shaders: the body in the middle must hide the far half of the ring.
    depthTest: true,
    side: THREE.DoubleSide,
  })
}

/**
 * Each frame: how far it has turned, the outer radius on screen (for the span and the edge
 * line's width) and the body, if any - centre and radius in px.
 */
export function setRingFrame(m: THREE.ShaderMaterial, turn: number, outerPx: number, hole: number, punch: boolean, body: { centre: THREE.Vector3; r: number } | null) {
  m.uniforms.uTurn.value = turn
  m.uniforms.uPunch.value = punch ? 1 : 0
  m.uniforms.uSpanPx.value = Math.max(1, outerPx * (1 - hole))
  // About 0.6% of the radius: 2.6 px on a ring 860 px across, never under 1 px or over 5.
  m.uniforms.uEdgePx.value = Math.min(5, Math.max(1, outerPx * 0.006))
  m.uniforms.uBody.value = body ? 1 : 0
  if (body) {
    ;(m.uniforms.uCentre.value as THREE.Vector3).copy(body.centre)
    m.uniforms.uBodyR.value = body.r
  }
}
