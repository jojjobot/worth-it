/**
 * Saturn, alive (2026-10-08, the user: "give the saturn texture some movement so ppl will be engaged").
 * Turning alone shows NOTHING on Saturn: its bands run all the way round and its ring picture is the
 * same at every angle. So the movement is drawn on top, all of it real Saturn behaviour, made obvious:
 *
 *  - the RINGS orbit: clumps (arcs of brighter / denser ring) carried round at the Kepler rate, the
 *    inner edge faster than the outer (r^-1.5), so the pattern visibly shears as it goes;
 *  - SPOKES: dark radial smudges across the B ring, riding round with it and fading in and out
 *    (Voyager and Cassini saw these);
 *  - the BANDS flow: cloud eddies carried along each band, neighbouring bands the opposite way
 *    (Saturn's jet streams), over the texture's own colours.
 *
 * Only on a globe whose texture is Saturn's (`isSaturn`) - everything else draws exactly as before.
 * Pure functions of the time in seconds, so the preview and the export show the same frame.
 */

/** All the movement numbers in one place. Speeds in radians per second. */
export const LIFE = {
  /** The rings' angular speed at their INNER edge; further out it falls as r^-1.5. */
  ringSpin: 0.32,
  /** How strongly the clumps lighten / darken the ring (and thin / thicken it). */
  clumps: 0.55,
  /** Spokes: how many, how dark at their darkest, how wide (radians), and where the B ring is (share of the ring strip). */
  spokes: { count: 6, dark: 0.62, width: 0.13, from: 0.28, to: 0.69 },
  /** The jets: the fastest band's speed, and how many bands from pole to pole (alternating direction). */
  bandFlow: 0.32,
  bands: 15,
  /** How strongly the cloud eddies lighten / darken the bands. */
  eddies: 0.22,
}

export const isSaturn = (texture: string | null) => !!texture && /saturn/i.test(decodeURIComponent(texture.split('/').pop() ?? '')) && !/ring/i.test(texture)

/** Small 3D value noise + fbm, shared by both shaders. About -1..1. */
const NOISE = `
float lifeHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float lifeNoise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(lifeHash(i), lifeHash(i + vec3(1,0,0)), f.x), mix(lifeHash(i + vec3(0,1,0)), lifeHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(lifeHash(i + vec3(0,0,1)), lifeHash(i + vec3(1,0,1)), f.x), mix(lifeHash(i + vec3(0,1,1)), lifeHash(i + vec3(1,1,1)), f.x), f.y), f.z) * 2.0 - 1.0;
}
float lifeFbm(vec3 p) { return 0.6 * lifeNoise(p) + 0.3 * lifeNoise(p * 2.07 + 13.1) + 0.15 * lifeNoise(p * 4.13 - 7.7); }
`

/** Vertex: hand the fragment shader the point in the mesh's OWN space (before any rotation). */
export const lifeVertex = (src: string) => 'varying vec3 vLife;\n' + src.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vLife = position;')

/** The rings: clumps orbiting at the Kepler rate, and the spokes. Runs right after the ring picture is read. */
export const ringLifeFragment = (src: string) =>
  'varying vec3 vLife;\nuniform float uTime;\nuniform float uHole;\nfloat lifeShade = 1.0;\n' + NOISE +
  src.replace('#include <dithering_fragment>', 'gl_FragColor.rgb *= lifeShade;\n  #include <dithering_fragment>').replace('#include <map_fragment>', `#include <map_fragment>
  {
    float r = length(vLife.xy);                       // 1 = the outer edge
    float across = (r - uHole) / (1.0 - uHole);       // 0 inner edge .. 1 outer edge, like the picture
    float th = atan(vLife.y, vLife.x);
    float w = ${LIFE.ringSpin.toFixed(3)} * pow(r / uHole, -1.5);
    float a = th - w * uTime;                          // the pattern carried round
    float clump = lifeFbm(vec3(cos(a) * 4.0, sin(a) * 4.0, r * 45.0));
    // The rings mostly GLOW (an emissive copy of the picture), so the light change goes on the final colour.
    lifeShade *= 1.0 + ${LIFE.clumps.toFixed(3)} * clump;
    diffuseColor.a *= 1.0 + ${(LIFE.clumps * 0.7).toFixed(3)} * clump;
    // Spokes ride round at the middle of the B ring's speed, each fading in and out on its own clock.
    float rb = uHole + (1.0 - uHole) * ${((LIFE.spokes.from + LIFE.spokes.to) / 2).toFixed(3)};
    float sa = th - ${LIFE.ringSpin.toFixed(3)} * pow(rb / uHole, -1.5) * uTime;
    float inB = smoothstep(${LIFE.spokes.from.toFixed(3)}, ${(LIFE.spokes.from + 0.08).toFixed(3)}, across) * (1.0 - smoothstep(${(LIFE.spokes.to - 0.1).toFixed(3)}, ${LIFE.spokes.to.toFixed(3)}, across));
    float spoke = 0.0;
    for (int k = 0; k < ${LIFE.spokes.count}; k++) {
      float fk = float(k);
      float centre = fk * 0.8976 + 0.37 * sin(fk * 2.3);
      float d = abs(mod(sa - centre + 3.14159265, 6.2831853) - 3.14159265);
      // A wedge, a little wider further out, smudged along its length.
      float wedge = exp(-pow(d / (${LIFE.spokes.width.toFixed(3)} * (0.7 + 0.6 * across)), 2.0));
      float life = 0.5 + 0.5 * sin(uTime * 0.9 + fk * 1.7);
      spoke = max(spoke, wedge * life * (0.75 + 0.25 * lifeNoise(vec3(across * 12.0, fk, uTime * 0.3))));
    }
    lifeShade *= 1.0 - ${LIFE.spokes.dark.toFixed(3)} * spoke * inB;
  }`)

/** The planet: cloud eddies carried along the bands, neighbouring bands the opposite way. */
export const planetLifeFragment = (src: string) =>
  'varying vec3 vLife;\nuniform float uTime;\n' + NOISE +
  src.replace('#include <map_fragment>', `#include <map_fragment>
  {
    vec3 n = normalize(vLife);
    float lat = asin(clamp(n.y, -1.0, 1.0));
    float lon = atan(n.z, n.x);
    float jet = ${LIFE.bandFlow.toFixed(3)} * sin(lat * ${LIFE.bands.toFixed(1)}) * (0.6 + 0.4 * cos(lat));
    float lo = lon + jet * uTime;
    // Stretched along the bands: long streaks and curls, not round blobs.
    float e = lifeFbm(vec3(cos(lo) * 4.0, sin(lo) * 4.0, lat * 30.0 + 0.4 * lifeNoise(vec3(cos(lo) * 9.0, sin(lo) * 9.0, lat * 12.0))));
    diffuseColor.rgb *= 1.0 + ${LIFE.eddies.toFixed(3)} * e;
  }`)
