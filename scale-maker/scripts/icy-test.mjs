// node scripts/icy-test.mjs <out-folder> ["Name|km|#colour|variant|AxBxC" ...] - draws icy moons straight
// to PNGs (no engine) and says how long each took. Default: one of each variant.
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { drawIcy, icyLook, icyPictureSize } from '../src/lib/icy.ts'
import { encodePng } from '../server/png.js'

const out = process.argv[2] ?? 'icy-test'
const lines = process.argv.slice(3).length ? process.argv.slice(3) : [
  'Rhea|1528|#dde6ea|cratered', 'Enceladus|504|#eef4f8|cracked', 'Prometheus|85.6|#cdd8e2|rubble|137x81x56.2', 'Titan|5149|#d9a84f|hazy',
]
mkdirSync(out, { recursive: true })
for (const line of lines) {
  const [name, km, colour, style, axes] = line.split('|')
  const ax = axes ? axes.split('x').map((v) => Number(v) * 1000) : null
  const look = icyLook(style, name, colour, Number(km) * 1000, ax)
  const t = performance.now()
  const rgba = drawIcy(look)
  const { w, h } = icyPictureSize(look)
  writeFileSync(path.join(out, `${name}.png`), encodePng(rgba, w, h))
  console.log(`${name} (${style}) ${w}x${h} in ${((performance.now() - t) / 1000).toFixed(1)} s`)
}
