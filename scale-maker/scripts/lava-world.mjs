// A molten "lava world" map for 55 Cancri e (2026-11-25, video 79; the user: "more realistic and accurate textures").
// No picture of 55 Cancri e exists - this follows what is measured/modelled: a dayside so hot (~2,700 K) its surface is
// probably a magma ocean, with cooler dark crust. Dark basalt plates, glowing seams between them and wide molten seas,
// all from 3D noise on the sphere of directions, so the map has no seam at the wrap and no pinching at the poles.
// Illustrative, made by this app (no credit needed). Fixed seed. Writes assets/textures/lava-world.jpg (2048x1024).
//   node scripts/lava-world.mjs
import { execFileSync } from 'node:child_process'
import { writeFileSync, unlinkSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const W = 2048, H = 1024, SEED = 55

const hash = (x, y, z) => { let h = (x * 374761393 + y * 668265263 + z * 2147483647 + SEED * 144665) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 }
const fade = (t) => t * t * (3 - 2 * t)
function noise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), u = fade(x - xi), v = fade(y - yi), w = fade(z - zi)
  const l = (a, b, t) => a + (b - a) * t
  const c = (dx, dy, dz) => hash(xi + dx, yi + dy, zi + dz)
  return l(l(l(c(0, 0, 0), c(1, 0, 0), u), l(c(0, 1, 0), c(1, 1, 0), u), v), l(l(c(0, 0, 1), c(1, 0, 1), u), l(c(0, 1, 1), c(1, 1, 1), u), v), w)
}
function fbm(x, y, z, oct, keep = 0.55) {
  let s = 0, a = 1, n = 0, f = 1
  for (let i = 0; i < oct; i++) { s += a * noise(x * f + i * 17.1, y * f - i * 9.3, z * f + i * 5.7); n += a; a *= keep; f *= 2.03 }
  return s / n
}
const sm = (a, b, t) => { const x = Math.min(1, Math.max(0, (t - a) / (b - a))); return x * x * (3 - 2 * x) }
const mix = (a, b, t) => a.map((c, i) => c + (b[i] - c) * t)

const CRUST_DARK = [22, 15, 13], CRUST_LIGHT = [74, 52, 42]
const MAGMA = [[150, 22, 6], [240, 80, 14], [255, 168, 40], [255, 236, 150]]
const heatColour = (h) => { const t = Math.min(0.999, Math.max(0, h)) * 3, i = Math.floor(t); return mix(MAGMA[i], MAGMA[i + 1], t - i) }

const out = Buffer.alloc(W * H * 3)
for (let y = 0; y < H; y++) {
  const lat = (0.5 - (y + 0.5) / H) * Math.PI
  for (let x = 0; x < W; x++) {
    const lon = ((x + 0.5) / W) * 2 * Math.PI
    const px = Math.cos(lat) * Math.cos(lon), py = Math.sin(lat), pz = Math.cos(lat) * Math.sin(lon)
    // warp so plates and seas are not blobby
    const wx = px + 0.35 * (fbm(px * 2, py * 2, pz * 2, 3) - 0.5), wy = py + 0.35 * (fbm(px * 2 + 9, py * 2, pz * 2, 3) - 0.5), wz = pz + 0.35 * (fbm(px * 2, py * 2 + 9, pz * 2, 3) - 0.5)
    const sea = sm(0.5, 0.6, fbm(wx * 1.6, wy * 1.6, wz * 1.6, 5))          // wide molten seas
    const ridge = 1 - Math.abs(fbm(wx * 5, wy * 5, wz * 5, 5) * 2 - 1)        // plate edges -> glowing seams
    const seam = sm(0.92, 0.985, ridge)
    const swirl = fbm(wx * 9, wy * 9, wz * 9, 5)                              // flow inside the seas
    const grain = fbm(px * 40, py * 40, pz * 40, 3)                           // crust texture
    const crust = mix(CRUST_DARK, CRUST_LIGHT, sm(0.3, 0.75, grain))
    const glowNear = sm(0.78, 0.92, ridge) * 0.4                              // crust warmed next to a seam
    let c = mix(crust, [120, 30, 8], glowNear)
    c = mix(c, heatColour(0.3 + 0.42 * seam + 0.1 * swirl), seam)
    c = mix(c, heatColour(0.25 + 0.7 * swirl * swirl * 1.6), sea)
    const o = (y * W + x) * 3
    out[o] = c[0]; out[o + 1] = c[1]; out[o + 2] = c[2]
  }
}
const raw = path.join(os.tmpdir(), `lava-world-${process.pid}.rgb`)
writeFileSync(raw, out)
const file = path.join(ROOT, 'assets', 'textures', 'lava-world.jpg')
execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${W}x${H}`, '-i', raw, '-q:v', '2', file])
unlinkSync(raw)
console.log(file)
