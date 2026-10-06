// node scripts/crater-test.mjs <out.png> [size] ["Name|km|colour|style" ...] - draws craters with the
// crater generator, each on black, side by side, so the shading can be looked at as a picture.
import { writeFileSync } from 'node:fs'
import { craterLook, drawCrater } from '../src/lib/crater.ts'
import { encodePng } from '../server/png.js'

const [out, sizeArg, ...specs] = process.argv.slice(2)
const size = Number(sizeArg) || 900
const list = (specs.length ? specs : ['Tycho|85|#e8e4dc|fresh']).map((s) => s.split('|'))
const W = size * list.length
const pic = new Uint8ClampedArray(W * size * 4)
list.forEach(([name, km, colour, style], n) => {
  const t = Date.now()
  const c = drawCrater(craterLook(style, name, colour, Number(km)), size)
  console.log(`${name}: ${Date.now() - t} ms`)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const s = (y * size + x) * 4, d = (y * W + n * size + x) * 4, a = c[s + 3] / 255
    for (let k = 0; k < 3; k++) pic[d + k] = c[s + k] * a
    pic[d + 3] = 255
  }
})
writeFileSync(out, encodePng(pic, W, size))
