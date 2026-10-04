/**
 * The zoom-from body's FACE once it covers the picture: the sphere worked out per pixel on one
 * full-screen rectangle, instead of a mesh. A mesh sphere many screens across swallows the camera
 * (its depth is fixed when the canvas is made) and runs out of float precision; this needs neither,
 * so the globe can keep growing for the whole dive - Earth to an ant is a sphere ~10^10 px across
 * by the time it has faded - and nothing ever hands over to a flat colour. (A flat wash of the
 * texture's average was tried first: Earth's average has land and ice in it, the open ocean under
 * the dive does not, and the picture jumped from 39 to 61 bright in five frames.)
 *
 * The same texture, the same turn (three's SphereGeometry mapping, undone by hand) and the same
 * light as the mesh planets in Planets3D: MeshStandardMaterial's Lambert term,
 * albedo / pi x (ambient + strength x N.L), so the hand-over from the mesh is not seen.
 */
import * as THREE from 'three'

const vertex = /* glsl */ `
varying vec2 vXY;
void main() {
  vXY = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

/**
 * The Lambert term alone came out darker than the mesh planets (MeshStandardMaterial adds its
 * specular and energy-compensation terms on top): the open ocean read 38 bright on the mesh and
 * 32 here at the hand-over; x1.45 overshot to 40, x1.3 meets it. Measured on that render.
 */
const GAIN = 1.3

const fragment = /* glsl */ `
#define PI 3.14159265
#define GAIN ${GAIN.toFixed(3)}
uniform sampler2D uMap;
uniform vec2 uCentre;   // the sphere's centre, canvas px (y up, 0 at the middle of the frame)
uniform float uInvR;    // 1 / its radius in px
uniform float uTurn;    // its turn about the vertical axis, radians (the mesh's rotation.y)
uniform vec3 uSun;      // towards the light, normalised
uniform float uSunStrength;
uniform float uAmbient;
uniform float uTexels;  // the texture's width in texels
uniform vec3 uTint;     // the material colour the mesh planet multiplies its texture by (punch.ts tints)
varying vec2 vXY;

void main() {
  vec2 q = (vXY - uCentre) * uInvR;
  float rr = dot(q, q);
  if (rr >= 1.0) discard;
  vec3 n = vec3(q, sqrt(1.0 - rr));
  // Back into the sphere's own frame: undo rotation.y = uTurn.
  float c = cos(uTurn), s = sin(uTurn);
  vec3 m = vec3(c * n.x - s * n.z, n.y, s * n.x + c * n.z);
  // three's SphereGeometry: x = -cos(phi) sin(theta), y = cos(theta), z = sin(phi) sin(theta), uv = (phi / 2pi, 1 - theta / pi).
  float phi = atan(m.z, -m.x);
  if (phi < 0.0) phi += 2.0 * PI;
  float theta = acos(clamp(m.y, -1.0, 1.0));
  vec2 uv = vec2(phi / (2.0 * PI), 1.0 - theta / PI);
  // How many texels one pixel spans, worked out (not from screen derivatives, which jump where
  // the longitude wraps round and would draw a seam): along the surface, 1 px = 1/R radians.
  float span = uTexels / (2.0 * PI) * uInvR / max(n.z, 0.05);
  vec2 g = vec2(span / uTexels, 0.0);
  vec3 albedo = texture2DGradEXT(uMap, uv, g, g.yx).rgb * uTint;
  // The texture is sRGB; three decoded it to linear for the mesh, so this samples linear too.
  float lambert = (uAmbient + uSunStrength * max(dot(n, uSun), 0.0)) / PI;
  vec3 lin = albedo * lambert * GAIN;
  // The exact sRGB curve three uses for the mesh planets (not a 2.2 power: in the dark ocean the two differ most).
  vec3 cl = clamp(lin, 0.0, 1.0);
  vec3 srgb = mix(12.92 * cl, 1.055 * pow(cl, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, cl));
  gl_FragColor = vec4(srgb, 1.0);
}
`

export function makeFaceMaterial(map: THREE.Texture, sun: [number, number, number], strength: number, ambient: number, tint: [number, number, number] = [1, 1, 1]): THREE.ShaderMaterial {
  const l = Math.hypot(...sun)
  const image = map.image as { width?: number } | undefined
  return new THREE.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    uniforms: {
      uMap: { value: map },
      uCentre: { value: new THREE.Vector2() },
      uInvR: { value: 1 },
      uTurn: { value: 0 },
      uSun: { value: new THREE.Vector3(sun[0] / l, sun[1] / l, sun[2] / l) },
      uSunStrength: { value: strength },
      uAmbient: { value: ambient },
      uTexels: { value: image?.width ?? 2048 },
      uTint: { value: new THREE.Vector3(...tint) },
    },
    depthWrite: false,
    depthTest: false,
  })
}

/** Each frame: where the centre is (canvas px, y up), how big the sphere is, how far it has turned. */
export function setFaceFrame(m: THREE.ShaderMaterial, centre: { x: number; y: number }, r: number, turn: number) {
  ;(m.uniforms.uCentre.value as THREE.Vector2).set(centre.x, centre.y)
  m.uniforms.uInvR.value = 1 / r
  m.uniforms.uTurn.value = turn
}
