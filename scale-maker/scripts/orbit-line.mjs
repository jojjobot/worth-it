// The orbit line drawn round a planet by `| orbit` / `| moon:<file>` (2026-11-22, the user: "put the planets into orbits").
// A ring picture like generic-ring.png (a 1024 x 16 strip, inner edge -> outer edge), but only a thin bright line in the
// middle with a soft glow either side - an orbit drawn on a diagram, not a band of dust. Pale cyan-white. Made here, no
// download, no credit needed; the same file every time. Run: node scripts/orbit-line.mjs (also run by fetch-textures).
import { deflateSync } from 'node:zlib'
import { writeFileSync, mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

export const ORBIT_LINE = { file: 'orbit-line.png', width: 1024, height: 16, core: 0.03, glow: 0.2, colour: [170, 225, 255], strength: 0.8 }

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
function crc32(buf) {
  let c = 0xffffffff
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length)
  out.writeUInt32BE(data.length, 0)
  out.write(type, 4, 'ascii')
  data.copy(out, 8)
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length)
  return out
}

/** Alpha across the strip: a hard core at the middle, a Gaussian glow round it, nothing at the edges. */
export function orbitAlpha(u) {
  const d = Math.abs(u - 0.5)
  const core = d < ORBIT_LINE.core / 2 ? 1 : Math.exp(-Math.pow((d - ORBIT_LINE.core / 2) / 0.012, 2))
  const glow = 0.45 * Math.exp(-Math.pow(d / (ORBIT_LINE.glow / 2), 2))
  return ORBIT_LINE.strength * Math.min(1, core + glow)
}

export function makeOrbitLine() {
  const { width, height, colour } = ORBIT_LINE
  const row = Buffer.alloc(1 + width * 4)
  for (let i = 0; i < width; i++) {
    const a = orbitAlpha((i + 0.5) / width)
    row[1 + i * 4] = colour[0]
    row[2 + i * 4] = colour[1]
    row[3 + i * 4] = colour[2]
    row[4 + i * 4] = Math.round(a * 255)
  }
  const raw = Buffer.concat(Array.from({ length: height }, () => row))
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header.set([8, 6, 0, 0, 0], 8)
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'textures')
  mkdirSync(dir, { recursive: true })
  writeFileSync(path.join(dir, ORBIT_LINE.file), makeOrbitLine())
  console.log(`Wrote ${path.join(dir, ORBIT_LINE.file)}`)
}
