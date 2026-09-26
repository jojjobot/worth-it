// The pictures in assets/silhouettes, and how wide each one is for its height.
// The shape is read from the file itself - a PNG's header, an SVG's viewBox - so a
// silhouette is always drawn at its own proportions, never stretched.
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ASSETS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets')
/** One-colour cut-outs, filled with the object colour. Used automatically by a rect. */
export const SILHOUETTES = path.join(ASSETS, 'silhouettes')
/** Real pictures, drawn as they are. Used by the `image` shape. */
export const OBJECTS = path.join(ASSETS, 'objects')
/** Equirectangular maps wrapped onto the `sphere3d` shape (plus Saturn's ring strip). */
export const TEXTURES = path.join(ASSETS, 'textures')

function pngAspect(buf) {
  // Width and height sit at bytes 16-23 of every PNG, straight after the signature.
  if (buf.length < 24 || buf.toString('ascii', 1, 4) !== 'PNG') return null
  const w = buf.readUInt32BE(16)
  const h = buf.readUInt32BE(20)
  return w > 0 && h > 0 ? w / h : null
}

function svgAspect(text) {
  const tag = /<svg\b[^>]*>/i.exec(text)?.[0]
  if (!tag) return null
  const vb = /viewBox\s*=\s*["']\s*[-\d.e]+[\s,]+[-\d.e]+[\s,]+([\d.e]+)[\s,]+([\d.e]+)/i.exec(tag)
  if (vb && +vb[1] > 0 && +vb[2] > 0) return +vb[1] / +vb[2]
  const w = /\bwidth\s*=\s*["']\s*([\d.]+)/i.exec(tag)
  const h = /\bheight\s*=\s*["']\s*([\d.]+)/i.exec(tag)
  if (w && h && +w[1] > 0 && +h[1] > 0) return +w[1] / +h[1]
  return null
}

/**
 * { "blue-whale": { file: "blue-whale.svg", aspect: 3.4 } } - plus the files that were
 * there but could not be read, so the page can say so instead of quietly drawing a box.
 * `prefer` is which one wins when an object has both a .png and a .svg.
 */
export const listSilhouettes = () => listPictures(SILHOUETTES, '.svg') // stays sharp at any size
export const listObjects = () => listPictures(OBJECTS, '.png') // the brief: blue-whale.png, THEN .svg

function listPictures(folder, prefer) {
  const found = {}
  const unreadable = []
  let names = []
  try { names = readdirSync(folder) } catch { /* no folder yet: no pictures */ }
  for (const file of names) {
    const ext = path.extname(file).toLowerCase()
    if (ext !== '.png' && ext !== '.svg') continue
    const slug = path.basename(file, path.extname(file)).toLowerCase()
    let aspect = null
    try {
      const buf = readFileSync(path.join(folder, file))
      aspect = ext === '.png' ? pngAspect(buf) : svgAspect(buf.toString('utf8'))
    } catch { /* unreadable */ }
    if (!aspect) { unreadable.push(file); continue }
    if (found[slug] && ext !== prefer) continue
    found[slug] = { file, aspect }
  }
  return { found, unreadable }
}
