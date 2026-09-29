/**
 * The star3d surface, drawn per pixel. A star is its own light: no lamp, no day and night
 * side. What it has instead is LIMB DARKENING - dimmer towards the edge of the disc because
 * the line of sight there only reaches the cooler upper layers. That depends on the angle to
 * the VIEWER, not on any light, and it is what makes a glowing ball read as a sphere.
 *
 * The camera is orthographic and looks straight down -z, so the angle to the viewer is just
 * the view-space normal's z. The formula and its constant come from src/lib/stars.ts - the
 * flat stand-in samples the same one - and the colour arrives in LINEAR light, so the sum is
 * done in linear light and converted to sRGB once, here, at the very end.
 */
import * as THREE from 'three'
import { LIMB_U, type Rgb } from '../lib/stars'

const vertex = /* glsl */ `
varying vec3 vNormal;
void main() {
  vNormal = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

const fragment = /* glsl */ `
uniform vec3 uColour;   // linear light, brightest channel 1
uniform float uLimb;    // I(mu) = 1 - u (1 - mu)
varying vec3 vNormal;

vec3 toSrgb(vec3 c) {
  vec3 lo = 12.92 * c;
  vec3 hi = 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055;
  return mix(lo, hi, step(vec3(0.0031308), c));
}

void main() {
  float mu = clamp(normalize(vNormal).z, 0.0, 1.0);
  float light = 1.0 - uLimb * (1.0 - mu);
  gl_FragColor = vec4(toSrgb(clamp(uColour * light, 0.0, 1.0)), 1.0);
}
`

/**
 * One material per star. Written straight to the screen in sRGB (no three.js colour
 * management, no tone mapping: the canvas is `flat`), so the centre of the disc is exactly
 * kelvinToHex() - the same colour the flat preview and the list icon show.
 */
export function makeStarMaterial(colour: Rgb): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColour: { value: new THREE.Vector3(...colour) },
      uLimb: { value: LIMB_U },
    },
    vertexShader: vertex,
    fragmentShader: fragment,
  })
}
