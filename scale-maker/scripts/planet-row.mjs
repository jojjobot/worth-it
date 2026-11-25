// The seven other planets lying side by side, touching, at true relative size (2026-11-25, video 80 "Every planet fits
// between us and the Moon": the user wanted object 6 - "All seven planets in a row | 380016 km" - to look like what it is,
// not a ball). Writes assets/objects/all-seven-planets-in-a-row.png; the `image` shape finds it by the line's name and
// sizes it by its LONGEST side (the row's length). Each planet = its Solar System Scope map on an orthographic ball, lit
// from the upper left like the app's globes. Mean diameters in km (JPL; Jupiter 139,822 so the row sums to 380,016).
// No rings: the sum is of the planets' own diameters. Needs ffmpeg.   node scripts/planet-row.mjs
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { png, readMap } from './lib/raw-image.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const TEX = path.join(ROOT, 'assets', 'textures')
export const ROW = [
  ['mercury.jpg', 4879], ['venus.jpg', 12104], ['mars.jpg', 6779], ['jupiter.jpg', 139822],
  ['saturn.jpg', 116464], ['uranus.jpg', 50724], ['neptune.jpg', 49244],
]
const WIDTH = 4000
const total = ROW.reduce((s, [, d]) => s + d, 0)
const scale = WIDTH / total
const H = Math.ceil(Math.max(...ROW.map(([, d]) => d)) * scale) + 2
const L = (() => { const v = [-0.55, 0.45, 0.7]; const n = Math.hypot(...v); return v.map((c) => c / n) })()
const AMBIENT = 0.14

const out = new Uint8Array(WIDTH * H * 4)
let x0 = 0
ROW.forEach(([file, d], i) => {
  const map = readMap(execFileSync, path.join(TEX, file), 2048, 1024)
  const r = (d * scale) / 2, cx = x0 + r, cy = H / 2
  const turn = i * 1.3 // a different face of each
  for (let y = Math.floor(cy - r - 1); y <= Math.ceil(cy + r + 1); y++) {
    for (let x = Math.floor(cx - r - 1); x <= Math.ceil(cx + r + 1); x++) {
      if (x < 0 || x >= WIDTH || y < 0 || y >= H) continue
      const dx = (x + 0.5 - cx) / r, dy = (cy - (y + 0.5)) / r, q = dx * dx + dy * dy
      const cover = Math.min(1, Math.max(0, (1 - Math.sqrt(q)) * r + 0.5))
      if (cover <= 0) continue
      const dz = Math.sqrt(Math.max(0, 1 - q))
      const lon = Math.atan2(dx, dz) + turn, lat = Math.asin(Math.max(-1, Math.min(1, dy)))
      const [cr, cg, cb] = map.sample((lon / (2 * Math.PI) + 0.5) % 1, 0.5 - lat / Math.PI)
      const lamb = Math.max(0, dx * L[0] + dy * L[1] + dz * L[2])
      const light = Math.min(1.15, AMBIENT + 1.05 * lamb) * (0.75 + 0.25 * dz)
      const o = (y * WIDTH + x) * 4
      const a = cover * 255
      // touching neighbours: keep the stronger cover
      if (a < out[o + 3]) continue
      out[o] = Math.min(255, cr * light); out[o + 1] = Math.min(255, cg * light); out[o + 2] = Math.min(255, cb * light); out[o + 3] = a
    }
  }
  x0 += d * scale
})
const file = path.join(ROOT, 'assets', 'objects', 'all-seven-planets-in-a-row.png')
writeFileSync(file, png(WIDTH, H, out))
console.log(`${file}: ${WIDTH}x${H}, ${total.toLocaleString('en-US')} km`)
