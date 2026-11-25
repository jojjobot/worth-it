// Small helpers for the picture-making scripts: read any picture as raw RGB through ffmpeg, write an RGBA PNG.
import { deflateSync } from 'node:zlib'

/** A picture scaled to w x h, with bilinear sample(u, v) -> [r, g, b] (u wraps round, v clamps). */
export function readMap(execFileSync, file, w, h) {
  const buf = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-vf', `scale=${w}:${h}`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1'], { maxBuffer: w * h * 3 + 1024 })
  const px = (x, y, c) => buf[(y * w + x) * 3 + c]
  return {
    sample(u, v) {
      const fx = (((u % 1) + 1) % 1) * w - 0.5, fy = Math.min(h - 1, Math.max(0, v * h - 0.5))
      const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0
      const xa = (x0 + w) % w, xb = (x0 + 1) % w, ya = y0, yb = Math.min(h - 1, y0 + 1)
      return [0, 1, 2].map((c) => (px(xa, ya, c) * (1 - tx) + px(xb, ya, c) * tx) * (1 - ty) + (px(xa, yb, c) * (1 - tx) + px(xb, yb, c) * tx) * ty)
    },
  }
}

const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
const crc32 = (b) => { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
const chunk = (type, data) => { const o = Buffer.alloc(12 + data.length); o.writeUInt32BE(data.length, 0); o.write(type, 4, 'ascii'); Buffer.from(data).copy(o, 8); o.writeUInt32BE(crc32(o.subarray(4, 8 + data.length)), 8 + data.length); return o }

/** RGBA bytes (w * h * 4) -> a PNG file. */
export function png(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h)
  for (let y = 0; y < h; y++) Buffer.from(rgba.buffer, rgba.byteOffset + y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1)
  const hd = Buffer.alloc(13); hd.writeUInt32BE(w, 0); hd.writeUInt32BE(h, 4); hd.set([8, 6, 0, 0, 0], 8)
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', hd), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))])
}
