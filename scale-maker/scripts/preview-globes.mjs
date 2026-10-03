// node scripts/preview-globes.mjs assets/textures a.jpg b.jpg ... -> globes-preview.jpg in the project folder.
// Each texture on a sphere lit from the upper left, tilted 25 degrees to show the north pole -
// a quick look at seams and filled poles without starting the app.
import { spawnSync } from 'node:child_process'
const dir = process.argv[2], names = process.argv.slice(3)
const TW = 2048, TH = 1024, S = 360
const tilt = 25 * Math.PI / 180
const out = Buffer.alloc(S * names.length * S * 3)
names.forEach((n, k) => {
  const tex = spawnSync('ffmpeg', ['-v', 'error', '-i', `${dir}/${n}`, '-vf', `scale=${TW}:${TH}`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 28 }).stdout
  for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
    const x = (px - S / 2 + 0.5) / (S / 2 - 4), y = -(py - S / 2 + 0.5) / (S / 2 - 4)
    const r2 = x * x + y * y
    const o = 3 * (py * S * names.length + k * S + px)
    if (r2 > 1) continue
    const z = Math.sqrt(1 - r2)
    // tilt toward the viewer about the x axis
    const y2 = y * Math.cos(tilt) + z * Math.sin(tilt), z2 = -y * Math.sin(tilt) + z * Math.cos(tilt)
    const lat = Math.asin(y2), lon = Math.atan2(x, z2)
    const u = Math.floor(((lon / (2 * Math.PI)) + 0.5) * TW) % TW, v = Math.min(TH - 1, Math.floor((0.5 - lat / Math.PI) * TH))
    const light = Math.max(0.08, 0.35 * x * -1 + 0.45 * y + 0.8 * z) // upper left, like the app
    const t = 3 * (v * TW + u)
    for (let c = 0; c < 3; c++) out[o + c] = Math.min(255, tex[t + c] * Math.min(1.2, light))
  }
})
spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${S * names.length}x${S}`, '-i', '-', 'globes-preview.jpg'], { input: out })
